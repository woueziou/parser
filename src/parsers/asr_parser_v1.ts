/*
 * BSP ASR Parser — v1
 * ===================
 *
 * Implements the spec defined in docs/prompt/asr/v1.md.
 *
 * Key design decisions
 * --------------------
 * - BOH (Document/Order Header) is the primary aggregation key.
 *   Every record that follows a BOH belongs to that ticket until the next
 *   BOH, BCH, or EOF.
 * - Output is an async generator of ParsedTicket, one per BOH group.
 * - The parser NEVER throws. All anomalies become structured ParseWarning
 *   values attached to the ticket in progress.
 * - EBCDIC overpunch encoding is decoded with the full table from the spec.
 *   ROE fields are never passed through decodeEBCDIC.
 * - BAR subtype 64 field offsets are inferred, not confirmed against a
 *   reference spec.  Every BAR-64 parse emits BAR64_OFFSET_ASSUMPTION.
 * - Skippable record types (BKP, BOT, BMP, BMD) are silently ignored.
 *
 * Field positions use the TypeScript substring(start, end) convention:
 *   zero-based, inclusive start, exclusive end.
 */

import * as path from "node:path";
import type { ParseSummary, ParserDirectories } from "../schemas/index.ts";
import type { ParserModule } from "./types.ts";
import type {
  FareCalculation,
  FlightSegment,
  ParsedTicket,
  ParseWarning,
  ParserContext,
  TaxLine,
  WarningCode,
} from "../types/asr_v1.ts";
import {
  EventLogger,
  JsonLinesWriter,
  buildErrorLogEntry,
  createLineReader,
  ensureDirectory,
} from "../utils/index.ts";

export type { FareCalculation, FlightSegment, ParsedTicket, ParseWarning, ParserContext, TaxLine, WarningCode };

// ─── Internal parser types ─────────────────────────────────────────────────────

interface FileHeader {
  sequenceNumber: string;
  sourceIdentifier: string;
  processingDate: Date | null;
  processingTime: string | null;
}

interface BatchHeader {
  sequenceNumber: string;
  batchDate: Date | null;
  isFinal: boolean;
}

interface DocumentHeader {
  sequenceNumber: string;
  documentNumber: string;
  issueDate: Date | null;
  originAirport: string;
  agentCode: string;
  currency: string;
  couponCount: number;
  ticketDate: Date | null;
  pointOfSaleAirport: string;
  cabinClassIndicator: string;
}

interface TicketRecord {
  sequenceNumber: string;
  documentType: string;
  pointOfIssueAirport: string;
  agentCode: string;
  issueDate: Date | null;
}

// ─── EBCDIC overpunch decoding ─────────────────────────────────────────────────

const OVERPUNCH_POSITIVE: Record<string, number> = {
  "{": 0, A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, I: 9,
};

const OVERPUNCH_NEGATIVE: Record<string, number> = {
  "}": 0, J: 1, K: 2, L: 3, M: 4, N: 5, O: 6, P: 7, Q: 8, R: 9,
};

/** Returns decoded amount (2 implied decimal places) or 0 on failure. */
export function decodeEBCDIC(raw: string): number {
  const s = raw.trim().toUpperCase();
  if (!s) return 0;

  const lastChar = s.slice(-1);
  const prefix = s.slice(0, -1);

  if (lastChar in OVERPUNCH_POSITIVE) {
    const digits = `${prefix}${OVERPUNCH_POSITIVE[lastChar]}`;
    const n = Number(digits);
    if (Number.isFinite(n)) return n / 100;
  }

  if (lastChar in OVERPUNCH_NEGATIVE) {
    const digits = `${prefix}${OVERPUNCH_NEGATIVE[lastChar]}`;
    const n = Number(digits);
    if (Number.isFinite(n)) return -(n / 100);
  }

  if (/^\d+$/.test(s)) {
    const n = Number(s);
    if (Number.isFinite(n)) return n / 100;
  }

  return 0;
}

/** Same as decodeEBCDIC but also reports whether the encoding was valid. */
function decodeEBCDICChecked(raw: string): { value: number; valid: boolean } {
  const s = raw.trim().toUpperCase();
  if (!s) return { value: 0, valid: false };

  const lastChar = s.slice(-1);
  const prefix = s.slice(0, -1);

  if (lastChar in OVERPUNCH_POSITIVE) {
    const n = Number(`${prefix}${OVERPUNCH_POSITIVE[lastChar]}`);
    if (Number.isFinite(n)) return { value: n / 100, valid: true };
  }

  if (lastChar in OVERPUNCH_NEGATIVE) {
    const n = Number(`${prefix}${OVERPUNCH_NEGATIVE[lastChar]}`);
    if (Number.isFinite(n)) return { value: -(n / 100), valid: true };
  }

  if (/^\d+$/.test(s)) {
    const n = Number(s);
    if (Number.isFinite(n)) return { value: n / 100, valid: true };
  }

  return { value: 0, valid: false };
}

// ─── Date parsing ──────────────────────────────────────────────────────────────

const MONTH_ABBR_MAP: Record<string, number> = {
  JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5,
  JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11,
};

/** 'JAN' → 0, 'FEB' → 1, …, unrecognised → -1 */
export function parseMonthAbbr(abbr: string): number {
  return MONTH_ABBR_MAP[abbr.trim().toUpperCase().slice(0, 3)] ?? -1;
}

/**
 * Parses a YYMMDD string (e.g. '240125') into a Date.
 * Sentinel values '000000' and '999999' return null.
 * Year is always prefixed with '20' (21st-century assumption).
 */
export function parseBSPDate(raw: string): Date | null {
  const s = raw.trim();
  if (s === "000000" || s === "999999") return null;
  if (s.length !== 6 || !/^\d{6}$/.test(s)) return null;

  const year = 2000 + Number(s.slice(0, 2));
  const month = Number(s.slice(2, 4)) - 1;
  const day = Number(s.slice(4, 6));
  const d = new Date(year, month, day);

  if (d.getFullYear() !== year || d.getMonth() !== month || d.getDate() !== day) {
    return null;
  }
  return d;
}

/**
 * Parses a DDMMM date (e.g. '25JAN') using the BOH issue date for year
 * inference.  If the candidate date is more than 90 days before the issue
 * date, the year is rolled forward by one and YEAR_ROLLOVER_APPLIED is
 * emitted.
 */
export function parseSegmentDate(
  ddmmm: string,
  issueDate: Date | null,
): { date: Date | null; yearRollover: boolean } {
  const s = ddmmm.trim().toUpperCase();
  if (s.length !== 5) return { date: null, yearRollover: false };

  const day = Number(s.slice(0, 2));
  const month = parseMonthAbbr(s.slice(2));

  if (month === -1 || !Number.isFinite(day) || day < 1 || day > 31) {
    return { date: null, yearRollover: false };
  }

  const baseYear = issueDate ? issueDate.getFullYear() : new Date().getFullYear();
  const candidate = new Date(baseYear, month, day);

  if (issueDate) {
    const diffDays = (candidate.getTime() - issueDate.getTime()) / 86_400_000;
    if (diffDays < -90) {
      return { date: new Date(baseYear + 1, month, day), yearRollover: true };
    }
  }

  return { date: candidate, yearRollover: false };
}

/** Parses a YYYY-MM-DD string (used in BKT records). */
function parseISODate(raw: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!m) return null;

  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const d = new Date(year, month, day);

  if (d.getFullYear() !== year || d.getMonth() !== month || d.getDate() !== day) {
    return null;
  }
  return d;
}

// ─── Record parsers ────────────────────────────────────────────────────────────

/** BFH — File Header */
export function parseBFH(line: string): FileHeader {
  return {
    sequenceNumber: line.substring(3, 11).trim(),
    sourceIdentifier: line.substring(13, 18).trim(),
    processingDate: parseBSPDate(line.substring(23, 29)),
    processingTime: line.substring(29, 33).trim() || null,
  };
}

/** BCH — Batch Header */
export function parseBCH(line: string): BatchHeader {
  return {
    sequenceNumber: line.substring(3, 11).trim(),
    batchDate: parseBSPDate(line.substring(22, 28)),
    isFinal: line.substring(28, 29) === "F",
  };
}

/** BOH — Document/Order Header (primary aggregation key) */
export function parseBOH(line: string): DocumentHeader {
  const couponRaw = line.substring(51, 52).trim();
  return {
    sequenceNumber: line.substring(3, 11).trim(),
    documentNumber: line.substring(13, 21).trim(),
    issueDate: parseBSPDate(line.substring(21, 27)),
    originAirport: line.substring(27, 30).trim(),
    agentCode: line.substring(30, 32).trim(),
    currency: line.substring(48, 51).trim(),
    couponCount: /^\d+$/.test(couponRaw) ? Number(couponRaw) : 0,
    ticketDate: parseBSPDate(line.substring(53, 59)),
    pointOfSaleAirport: line.substring(59, 62).trim(),
    cabinClassIndicator: line.substring(64, 67).trim(),
  };
}

/** BKT — Ticket Record (subtype '06') */
export function parseBKT(line: string): TicketRecord {
  return {
    sequenceNumber: line.substring(3, 11).trim(),
    documentType: line.substring(13, 17).trim(),
    pointOfIssueAirport: line.substring(23, 26).trim(),
    agentCode: line.substring(26, 28).trim(),
    issueDate: parseISODate(line.substring(29, 39)),
  };
}

/**
 * BKS — Sales/Financial Detail dispatcher (subtype at [30,32]).
 *
 * Note from additional spec info: position [30] may also serve as a class
 * flag with the actual sub-type at [31,33].  The subtypes below use [30,32]
 * as specified in the main record layout section.
 */
export function parseBKS(line: string, lineNumber: number, ctx: ParserContext): void {
  if (!ctx.currentTicket) {
    ctx.emit({ code: "ORPHAN_RECORD", documentNumber: null, lineNumber, raw: line.substring(0, 50) });
    return;
  }

  const docNum = ctx.currentTicket.documentNumber ?? null;
  const bksSubtype = line.substring(30, 32).trim();

  switch (bksSubtype) {
    case "24": {
      // ticket identity
      const txTypeRaw = line.substring(48, 52).trim();
      const validTypes = ["SALE", "RFND", "EXCH", "VOID"] as const;
      const txType = (validTypes as readonly string[]).includes(txTypeRaw)
        ? (txTypeRaw as ParsedTicket["transactionType"])
        : null;

      ctx.currentTicket.transactionType ??= txType;
      ctx.currentTicket.pnr ??= line.substring(61, 67).trim() || null;
      ctx.currentTicket.classOfService ??= line.substring(72, 75).trim() || null;
      break;
    }

    case "30": {
      // one tax line — may carry two tax code+amount pairs
      const currency = line.substring(93, 96).trim() || null;
      const taxes: TaxLine[] = ctx.currentTicket.taxes ?? [];

      const code1 = line.substring(48, 52).trim();
      if (code1) {
        const amount1Raw = line.substring(52, 63);
        const { value: amount1, valid: valid1 } = decodeEBCDICChecked(amount1Raw);
        if (!valid1) {
          ctx.emit({ code: "INVALID_NUMERIC", documentNumber: docNum, lineNumber, raw: amount1Raw, detail: { taxCode: code1 } });
        }
        taxes.push({ code: code1, amount: amount1 });
      }

      const code2 = line.substring(63, 67).trim();
      if (code2) {
        const amount2Raw = line.substring(67, 78);
        const { value: amount2, valid: valid2 } = decodeEBCDICChecked(amount2Raw);
        if (!valid2) {
          ctx.emit({ code: "INVALID_NUMERIC", documentNumber: docNum, lineNumber, raw: amount2Raw, detail: { taxCode: code2 } });
        }
        taxes.push({ code: code2, amount: amount2 });
      }

      ctx.currentTicket.taxes = taxes;
      // Stash currency on the ticket if not already set
      if (currency && !ctx.currentTicket.currency) {
        ctx.currentTicket.currency = currency;
      }
      break;
    }

    case "39": {
      // totals summary — validation anchor only; do not use as authoritative
      // The recomputed total is calculated during finalizeTicket from BKS-30 lines.
      // Store the reported total for TOTALS_MISMATCH validation.
      // Exact field position not confirmed; scan for the first EBCDIC value.
      const scanZone = line.substring(30);
      const ebcdicMatch = /(\d{5,11}[A-IR{}])/.exec(scanZone);
      if (ebcdicMatch) {
        const { value } = decodeEBCDICChecked(ebcdicMatch[1] ?? "");
        ctx.currentTicket.reportedTotal = value;
      }
      break;
    }

    case "46": {
      // endorsements / restrictions — free text from [31] onward
      const text = line.substring(31).trimEnd().trim();
      if (text) {
        ctx.currentTicket.endorsements = text;
      }
      break;
    }

    default:
      // Other BKS subtypes (e.g. '31', '32', '45') are not part of the v1 spec.
      break;
  }
}

/**
 * BKI — Itinerary Segment (subtype '63').
 * Spec-mandated signature: warnings related to surface segments and year
 * rollover are not emitted here; use parseBKIWithWarnings in the state machine.
 */
export function parseBKI(line: string, issueDate: Date | null): FlightSegment {
  const carrier = line.substring(44, 46).trim();
  const isSurface = carrier === "ARNK";
  const connRaw = line.substring(32, 33);
  const segNumRaw = line.substring(30, 32).trim();
  const ddmmmRaw = line.substring(55, 60);
  const { date: departureDate } = parseSegmentDate(ddmmmRaw, issueDate);
  const operatingCarrierRaw = line.substring(78, 80).trim();

  return {
    segmentNumber: /^\d+$/.test(segNumRaw) ? Number(segNumRaw) : 0,
    departureAirport: line.substring(36, 39).trim(),
    arrivalAirport: line.substring(40, 43).trim(),
    marketingCarrier: carrier,
    operatingCarrier: operatingCarrierRaw || null,
    flightNumber: isSurface ? null : line.substring(47, 50).trim() || null,
    bookingClass: line.substring(53, 54).trim() || null,
    departureDate,
    departureTime: line.substring(60, 64).trim() || null,
    fareBasis: line.substring(72, 78).trim() || null,
    isConnection: connRaw === "X",
    isStopover: connRaw === "O",
    isSurface,
  };
}

/** BKI with integrated warning emission (used internally by the state machine). */
function parseBKIWithWarnings(
  line: string,
  issueDate: Date | null,
  lineNumber: number,
  ctx: ParserContext,
): FlightSegment {
  const docNum = ctx.currentTicket?.documentNumber ?? null;
  const carrier = line.substring(44, 46).trim();
  const isSurface = carrier === "ARNK";

  if (isSurface) {
    ctx.emit({ code: "SURFACE_SEGMENT", documentNumber: docNum, lineNumber, detail: { carrier } });
  }

  const connRaw = line.substring(32, 33);
  const segNumRaw = line.substring(30, 32).trim();
  const ddmmmRaw = line.substring(55, 60);
  const { date: departureDate, yearRollover } = parseSegmentDate(ddmmmRaw, issueDate);

  if (yearRollover) {
    ctx.emit({ code: "YEAR_ROLLOVER_APPLIED", documentNumber: docNum, lineNumber, detail: { ddmmm: ddmmmRaw } });
  }

  const operatingCarrierRaw = line.substring(78, 80).trim();

  return {
    segmentNumber: /^\d+$/.test(segNumRaw) ? Number(segNumRaw) : 0,
    departureAirport: line.substring(36, 39).trim(),
    arrivalAirport: line.substring(40, 43).trim(),
    marketingCarrier: carrier,
    operatingCarrier: operatingCarrierRaw || null,
    flightNumber: isSurface ? null : line.substring(47, 50).trim() || null,
    bookingClass: line.substring(53, 54).trim() || null,
    departureDate,
    departureTime: line.substring(60, 64).trim() || null,
    fareBasis: line.substring(72, 78).trim() || null,
    isConnection: connRaw === "X",
    isStopover: connRaw === "O",
    isSurface,
  };
}

/**
 * BAR — Agent Billing Records (subtype at [13,15]).
 *
 * Sub-type '64': financial summary.  Offsets are inferred from sample data,
 * not confirmed against a published reference.  Every parse emits
 * BAR64_OFFSET_ASSUMPTION.
 * Sub-type '65': passenger name line.
 */
export function parseBAR(line: string, lineNumber: number, ctx: ParserContext): void {
  if (!ctx.currentTicket) {
    ctx.emit({ code: "ORPHAN_RECORD", documentNumber: null, lineNumber, raw: line.substring(0, 50) });
    return;
  }

  const docNum = ctx.currentTicket.documentNumber ?? null;
  const barSubtype = line.substring(13, 15).trim();

  switch (barSubtype) {
    case "65": {
      // Passenger name: SURNAME/FIRSTNAME MIDDLENAME TITLE from [31] onward.
      // Uses indexOf('/') for first delimiter only (handles O'BRIEN etc.).
      const nameLine = line.substring(31).trimEnd().trim();
      if (nameLine) {
        const passengers = ctx.currentTicket.passengers ?? [];
        passengers.push(nameLine);
        ctx.currentTicket.passengers = passengers;
      }
      break;
    }

    case "64": {
      // BAR64_OFFSET_ASSUMPTION: field positions inferred, not spec-confirmed.
      ctx.emit({
        code: "BAR64_OFFSET_ASSUMPTION",
        documentNumber: docNum,
        lineNumber,
        detail: { note: "BAR-64 monetary field offsets are inferred from sample data and not confirmed against the IATA reference specification." },
      });

      // Heuristic: scan the known amount block area [30,110] for EBCDIC-encoded
      // amounts.  Collect all valid decoded values and use the largest positive
      // one as the base fare candidate (if not already provided).
      const scanZone = line.substring(30, 110);
      const positiveAmounts: number[] = [];

      for (const m of scanZone.matchAll(/(\d{4,11}[A-IJ-R{}])/g)) {
        const { value, valid } = decodeEBCDICChecked(m[1] ?? "");
        if (valid && value > 0) {
          positiveAmounts.push(value);
        }
      }

      if (positiveAmounts.length > 0) {
        positiveAmounts.sort((a, b) => b - a);
        ctx.currentTicket.baseFare ??= positiveAmounts[0] ?? null;
      }

      break;
    }

    default:
      break;
  }
}

/**
 * BKF — Fare Calculation Line (subtype '81').
 * ROE is a plain float — never decoded through decodeEBCDIC.
 */
export function parseBKF(line: string): FareCalculation | null {
  const fareStr = line.substring(31).trimEnd().trim();
  if (!fareStr) return null;

  const nucMatch = /NUC\s+([\d.]+)\s+END/i.exec(fareStr);
  if (!nucMatch) return null;

  const nucTotal = Number(nucMatch[1]);
  if (!Number.isFinite(nucTotal)) return null;

  const roeMatch = /ROE\s+([\d.]+)/i.exec(fareStr);
  if (!roeMatch) return null;

  const roe = Number(roeMatch[1]);
  if (!Number.isFinite(roe)) return null;

  return {
    raw: fareStr,
    nucTotal,
    roe,
    baseFareLocal: Math.round(nucTotal * roe * 100) / 100,
  };
}

// ─── Validation ────────────────────────────────────────────────────────────────

/** Runs after a ticket is complete. Returns additional warnings. */
export function validateTicket(ticket: ParsedTicket): ParseWarning[] {
  const warnings: ParseWarning[] = [];
  const docNum = ticket.documentNumber;

  if (ticket.passengers.length === 0) {
    warnings.push({ code: "MISSING_PASSENGER_NAME", documentNumber: docNum, lineNumber: 0 });
  }

  if (!ticket.fareCalculation) {
    warnings.push({ code: "MISSING_BKF", documentNumber: docNum, lineNumber: 0 });
  }

  if (ticket.couponCount > 0 && ticket.segments.length !== ticket.couponCount) {
    warnings.push({
      code: "SEGMENT_COUPON_MISMATCH",
      documentNumber: docNum,
      lineNumber: 0,
      detail: { expected: ticket.couponCount, actual: ticket.segments.length },
    });
  }

  if (ticket.transactionType === "SALE" && ticket.baseFare !== null && ticket.baseFare < 0) {
    warnings.push({
      code: "NEGATIVE_AMOUNT_ON_SALE",
      documentNumber: docNum,
      lineNumber: 0,
      detail: { baseFare: ticket.baseFare },
    });
  }

  if (
    ticket.reportedTotal !== null &&
    ticket.totalFare !== null &&
    Math.abs(ticket.totalFare - ticket.reportedTotal) > 0.01
  ) {
    warnings.push({
      code: "TOTALS_MISMATCH",
      documentNumber: docNum,
      lineNumber: 0,
      detail: { recomputed: ticket.totalFare, reported: ticket.reportedTotal },
    });
  }

  if (
    ticket.fareCalculation &&
    ticket.baseFare !== null &&
    Math.abs(ticket.fareCalculation.baseFareLocal - ticket.baseFare) > 0.5
  ) {
    warnings.push({
      code: "NUC_ROE_MISMATCH",
      documentNumber: docNum,
      lineNumber: 0,
      detail: {
        nucBaseFare: ticket.fareCalculation.baseFareLocal,
        barBaseFare: ticket.baseFare,
        diff: Math.abs(ticket.fareCalculation.baseFareLocal - ticket.baseFare),
      },
    });
  }

  return warnings;
}

// ─── Line-level dispatch ───────────────────────────────────────────────────────

const SKIPPABLE_RECORD_TYPES = new Set(["BKP", "BOT", "BMP", "BMD"]);

/** Dispatches a line that belongs to the TICKET_OPEN state. */
export function dispatchLine(line: string, lineNumber: number, ctx: ParserContext): void {
  const recordType = line.substring(0, 3);

  if (SKIPPABLE_RECORD_TYPES.has(recordType)) return;

  switch (recordType) {
    case "BKT": {
      // BKT refines the ticket: supplement issue date and agent code if missing.
      const bkt = parseBKT(line);
      if (ctx.currentTicket) {
        ctx.currentTicket.issueDate ??= bkt.issueDate;
        if (!ctx.currentTicket.agentCode && bkt.agentCode) {
          ctx.currentTicket.agentCode = bkt.agentCode;
        }
      }
      break;
    }

    case "BKS":
      parseBKS(line, lineNumber, ctx);
      break;

    case "BKI": {
      if (!ctx.currentTicket) {
        ctx.emit({ code: "ORPHAN_RECORD", documentNumber: null, lineNumber, raw: line.substring(0, 50) });
        return;
      }
      const segment = parseBKIWithWarnings(
        line,
        ctx.currentTicket.issueDate ?? null,
        lineNumber,
        ctx,
      );
      ctx.currentTicket.segments = [...(ctx.currentTicket.segments ?? []), segment];
      break;
    }

    case "BAR":
      parseBAR(line, lineNumber, ctx);
      break;

    case "BKF": {
      if (!ctx.currentTicket) {
        ctx.emit({ code: "ORPHAN_RECORD", documentNumber: null, lineNumber, raw: line.substring(0, 50) });
        return;
      }
      ctx.currentTicket.fareCalculation ??= parseBKF(line);
      break;
    }

    default:
      ctx.emit({
        code: "UNKNOWN_RECORD_TYPE",
        documentNumber: ctx.currentTicket?.documentNumber ?? null,
        lineNumber,
        raw: line.substring(0, 3),
        detail: { recordType },
      });
      break;
  }
}

// ─── Ticket finalisation ───────────────────────────────────────────────────────

function finalizeTicket(partial: Partial<ParsedTicket>, incomplete: boolean): ParsedTicket {
  const ticket = partial as ParsedTicket;
  ticket._incomplete = incomplete;
  ticket.passengers ??= [];
  ticket.segments ??= [];
  ticket.taxes ??= [];
  ticket._warnings ??= [];

  // Recompute totalFare from baseFare + taxes (authoritative)
  const taxSum = ticket.taxes.reduce((acc, t) => acc + t.amount, 0);
  ticket.totalFare = ticket.baseFare !== null ? Math.round((ticket.baseFare + taxSum) * 100) / 100 : null;

  // Attach validation warnings
  const extra = validateTicket(ticket);
  ticket._warnings = [...ticket._warnings, ...extra];

  return ticket;
}

// ─── Main async generator ──────────────────────────────────────────────────────

/** Main entry point — streams ParsedTicket values as they are completed. */
export async function* parseFile(filePath: string): AsyncGenerator<ParsedTicket> {
  const warnings: ParseWarning[] = [];

  const ctx: ParserContext = {
    currentTicket: null,
    currentBatch: null,
    seenDocuments: new Set(),
    lineNumber: 0,
    warnings,
    emit(warning) {
      warnings.push(warning);
      if (ctx.currentTicket) {
        ctx.currentTicket._warnings = [...(ctx.currentTicket._warnings ?? []), warning];
      }
    },
  };

  function flushCurrentTicket(incomplete = false): ParsedTicket | null {
    if (!ctx.currentTicket?.documentNumber) {
      ctx.currentTicket = null;
      return null;
    }
    const ticket = finalizeTicket(ctx.currentTicket, incomplete);
    ctx.currentTicket = null;
    return ticket;
  }

  for await (const { line, lineNumber } of createLineReader(filePath)) {
    ctx.lineNumber = lineNumber;

    if (!line.trim()) continue;

    const recordType = line.substring(0, 3);

    switch (recordType) {
      case "BFH":
        // File header — informational only; no ticket action
        break;

      case "BCH": {
        // Batch header — flush current ticket, update batch context
        const completed = flushCurrentTicket(false);
        if (completed) yield completed;
        ctx.currentBatch = parseBCH(line);
        break;
      }

      case "BOH": {
        // New ticket — flush previous and open a new context
        const completed = flushCurrentTicket(false);
        if (completed) yield completed;

        const docHeader = parseBOH(line);
        const docNum = docHeader.documentNumber;
        const ticketWarnings: ParseWarning[] = [];

        if (ctx.seenDocuments.has(docNum)) {
          // Flag the incoming duplicate; the already-yielded original cannot
          // be retroactively flagged in streaming mode.
          ticketWarnings.push({
            code: "DUPLICATE_DOCUMENT",
            documentNumber: docNum,
            lineNumber,
            detail: { documentNumber: docNum },
          });
        }
        ctx.seenDocuments.add(docNum);

        ctx.currentTicket = {
          documentNumber: docNum,
          issueDate: docHeader.issueDate,
          ticketDate: docHeader.ticketDate,
          origin: docHeader.originAirport,
          pointOfSale: docHeader.pointOfSaleAirport,
          agentCode: docHeader.agentCode,
          currency: docHeader.currency,
          couponCount: docHeader.couponCount,
          cabinClass: docHeader.cabinClassIndicator || null,
          transactionType: null,
          pnr: null,
          classOfService: null,
          passengers: [],
          segments: [],
          taxes: [],
          baseFare: null,
          totalFare: null,
          reportedTotal: null,
          fareCalculation: null,
          endorsements: null,
          batchDate: ctx.currentBatch?.batchDate ?? null,
          _incomplete: false,
          _warnings: ticketWarnings,
        };
        break;
      }

      case "BFT": {
        // File trailer — flush and continue (trailer itself is not stored)
        const completed = flushCurrentTicket(false);
        if (completed) yield completed;
        break;
      }

      default: {
        if (!ctx.currentTicket) {
          if (!SKIPPABLE_RECORD_TYPES.has(recordType)) {
            ctx.emit({
              code: "ORPHAN_RECORD",
              documentNumber: null,
              lineNumber,
              raw: line.substring(0, 50),
              detail: { recordType },
            });
          }
          break;
        }
        dispatchLine(line, lineNumber, ctx);
        break;
      }
    }
  }

  // EOF — flush any in-progress ticket
  if (ctx.currentTicket) {
    ctx.emit({
      code: "FILE_TRUNCATED",
      documentNumber: ctx.currentTicket.documentNumber ?? null,
      lineNumber: ctx.lineNumber,
    });
    const completed = flushCurrentTicket(true);
    if (completed) yield completed;
  }
}

// ─── ParserModule export ───────────────────────────────────────────────────────

export const asrParserV1: ParserModule = {
  parserId: "asr_v1",

  matchesFileName(fileName: string): boolean {
    return fileName.toLowerCase().includes("_asr_v1_");
  },

  matchesHeader(_firstLine: string): boolean {
    // Auto-detection by header is disabled for v1; use explicit filename match.
    return false;
  },

  async parse(inputPath: string, directories: ParserDirectories): Promise<ParseSummary> {
    await ensureDirectory(directories.outputDir);
    await ensureDirectory(directories.logsDir);

    const startedAt = new Date();
    const sourceFile = path.basename(inputPath);
    const outputPath = path.join(directories.outputDir, `${sourceFile}.v1.jsonl`);
    const errorLogPath = path.join(directories.logsDir, `${sourceFile}.v1.errors.jsonl`);
    const eventLogPath = path.join(directories.logsDir, `${sourceFile}.v1.events.jsonl`);

    const recordWriter = new JsonLinesWriter<ParsedTicket>(outputPath);
    const errorWriter = new JsonLinesWriter<ReturnType<typeof buildErrorLogEntry>>(errorLogPath);
    const eventLogger = new EventLogger(eventLogPath);

    let recordsProcessed = 0;
    let recordsWritten = 0;
    let errorsWritten = 0;
    let ignoredLines = 0;

    const ERROR_WARNING_CODES = new Set<WarningCode>([
      "UNKNOWN_RECORD_TYPE",
      "ORPHAN_RECORD",
      "DUPLICATE_DOCUMENT",
      "INVALID_NUMERIC",
      "INVALID_DATE",
      "TOTALS_MISMATCH",
      "NUC_ROE_MISMATCH",
      "SEGMENT_COUPON_MISMATCH",
      "NEGATIVE_AMOUNT_ON_SALE",
      "FILE_TRUNCATED",
    ]);

    await eventLogger.info("PARSER_START", "Started ASR v1 parsing", {
      inputPath,
      outputPath,
      errorLogPath,
      eventLogPath,
    });

    try {
      for await (const ticket of parseFile(inputPath)) {
        recordsProcessed += 1;
        await recordWriter.write(ticket);
        recordsWritten += 1;

        for (const warning of ticket._warnings) {
          if (ERROR_WARNING_CODES.has(warning.code)) {
            errorsWritten += 1;
            await errorWriter.write(
              buildErrorLogEntry(
                warning.lineNumber,
                warning.code,
                warning.detail ? JSON.stringify(warning.detail) : warning.code,
                warning.raw ?? ticket.documentNumber,
              ),
            );
          }

          if (ticket._incomplete) {
            ignoredLines += 1;
          }
        }
      }

      await eventLogger.info("PARSER_COMPLETE", "Completed ASR v1 parsing", {
        recordsProcessed,
        recordsWritten,
        errorsWritten,
        ignoredLines,
      });
    } finally {
      await recordWriter.close();
      await errorWriter.close();
      await eventLogger.close();
    }

    const finishedAt = new Date();

    return {
      parserId: "asr_v1",
      inputPath,
      outputPath,
      errorLogPath,
      eventLogPath,
      recordsProcessed,
      recordsWritten,
      errorsWritten,
      ignoredLines,
      startedAt: startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
      durationMs: finishedAt.getTime() - startedAt.getTime(),
    };
  },
};
