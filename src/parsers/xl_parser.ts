/*
 * XL Parser — BSP Full Ticket Transaction Listing (Fixed-Width)
 * ==============================================================
 * File identification: first line starts with "A DATE=YYYYMMDD  TIME=HHMMSS"
 * Record layout: every data line is 4097 characters wide.
 *
 * Record types:
 *   "A " (pos 0-1) — File header: "A DATE=<date>  TIME=<time>"
 *   "XL" (pos 0-1) — Ticket record (data)
 *   "Z " (pos 0-1) — File trailer
 *
 * XL Record field layout (0-based positions, verified from sample data):
 *   0-1    Record type ("XL")
 *   2-5    Spaces
 *   6-20   Unknown/reserved (zeros)
 *   21-23  Spaces
 *   24-28  Batch ID (e.g. "L413B")
 *   29-36  Issue date YYYYMMDD
 *   37-38  Validating carrier (2-char IATA code)
 *   39-53  Ticket number (14 chars, e.g. "03223002385652")
 *   54-55  Ticket indicator (e.g. "IT")
 *   56-66  Agent/sequence reference
 *   67-70  Office/station code
 *   71-78  PNR locator (6 chars + spaces)
 *   79-109 Passenger name (30 chars)
 *   110-112 Origin city (3-char IATA)
 *   113-114 Validating carrier (repeat)
 *   115+   Fare construction string (variable, ends before amounts)
 *
 * NOTE: Positions beyond ~115 are semi-structured text containing:
 *   - Fare construction (NUC amounts, routing codes)
 *   - ROE (Rate of Exchange)
 *   - Base fare, taxes, total in local and billing currency
 *   Fields are parsed by pattern matching, not strict offset, because
 *   fare construction length varies.
 *
 * TODO: The exact field offsets for coupon-level segment data embedded
 *       in the XL line need deeper validation against the SABRE spec.
 *       Coupon data appears at the end of the line (after position ~500+).
 */

import * as path from "node:path";
import type { XlTicket, Tax, Coupon, ParseSummary } from "../schemas/index.ts";
import {
  createLineReader,
  createErrorLogger,
  NdjsonWriter,
  extractField,
  parseIataDate,
  parseAmount,
} from "../utils/index.ts";

// ── Field extraction helpers ─────────────────────────────────

function parseTaxesFromFareConstruction(fareStr: string): Tax[] {
  const taxes: Tax[] = [];
  // Taxes appear as patterns like "YQF 2600 XOF" or "YR 79600 XOF (PD)"
  const taxPattern = /([A-Z]{2,3}\d*)\s+(\d+(?:\.\d+)?)\s+([A-Z]{3})/g;
  let match: RegExpExecArray | null;
  while ((match = taxPattern.exec(fareStr)) !== null) {
    const code = match[1] ?? "";
    const amount = parseAmount(match[2] ?? "0");
    const currency = match[3] ?? "";
    if (code && amount !== null && currency) {
      taxes.push({ code, amount, currency });
    }
  }
  return taxes;
}

function parseCouponsFromXlLine(line: string): Coupon[] {
  // TODO: Coupon segment data is appended after fare construction in the XL record.
  // The structure repeats: carrier (2) + flight# (4) + class (1) + date (5) + origin (3) + dest (3) + status (2) + fare basis
  // This is a best-effort extraction; validate against SABRE XL spec.
  const coupons: Coupon[] = [];

  // Coupon block pattern: 2-letter carrier + flight number + booking class + date DDMMM + OD pair
  // e.g. "KP 0046 Q 02FEB ABJ FIH" — positions are variable after fare construction ends
  const cpnPattern = /\b([A-Z]{2})\s{1,3}(\d{2,4})\s+([A-Z])\s+(\d{2}[A-Z]{3})\s+([A-Z]{3})\s+([A-Z]{3})\b/g;
  let cpnNum = 1;
  let match: RegExpExecArray | null;
  while ((match = cpnPattern.exec(line)) !== null) {
    coupons.push({
      couponNumber: cpnNum++,
      carrier: match[1] ?? "",
      flightNumber: match[2] ?? "",
      bookingClass: match[3] ?? "",
      departureDate: parseIataDate(match[4] ?? ""),
      origin: match[5] ?? "",
      destination: match[6] ?? "",
      fareBasis: "",
      status: "",
    });
  }
  return coupons;
}

// ── Main parser ───────────────────────────────────────────────

export async function parse(inputPath: string, outputDir: string): Promise<ParseSummary> {
  const baseName = path.basename(inputPath);
  const outputFile = path.join(outputDir, baseName + ".ndjson");
  const errorFile = path.join(outputDir, baseName + ".errors.jsonl");

  const writer = new NdjsonWriter(outputFile);
  await writer.init();
  const errLogger = createErrorLogger(errorFile);

  let recordCount = 0;
  let errorCount = 0;

  for await (const { line, lineNum } of createLineReader(inputPath)) {
    const prefix = line.slice(0, 2);

    if (prefix === "A " || prefix === "Z ") continue; // header/trailer

    if (prefix !== "XL") {
      errLogger.log(lineNum, line.slice(0, 80), `Unknown record prefix: "${prefix}"`);
      errorCount++;
      continue;
    }

    try {
      const batchId = extractField(line, 24, 5);
      const issueDateRaw = extractField(line, 29, 8);
      const validatingCarrier = extractField(line, 37, 2);
      const ticketNumber = extractField(line, 39, 14);
      const ticketIndicator = extractField(line, 53, 2);
      const agentRef = extractField(line, 55, 11);
      const stationCode = extractField(line, 66, 4);
      const pnrLocator = extractField(line, 70, 8);
      const passengerName = extractField(line, 78, 30);
      const originCity = extractField(line, 108, 3);

      // Fare construction is the remainder after position 111, trimmed
      // It contains carrier, routing, NUC amounts, ROE, and currency amounts
      const fareBlock = line.slice(111).trim();

      // Extract fare construction up to "END"
      const endIdx = fareBlock.indexOf("END");
      const fareConstruction = endIdx >= 0 ? fareBlock.slice(0, endIdx + 3).trim() : fareBlock.slice(0, 300).trim();

      // Extract ROE
      const roeMatch = fareBlock.match(/ROE(\d+(?:\.\d+)?)/);
      const _roe = roeMatch ? parseFloat(roeMatch[1] ?? "1") : 1;

      // Extract base fare amount + currency (appears before NUC or after END ROE)
      // Pattern: numeric amount + 3-letter currency code
      const amountPattern = /(\d+(?:\.\d+)?)\s*([A-Z]{3})\s/g;
      const amounts: Array<{ amount: number; currency: string }> = [];
      let amatch: RegExpExecArray | null;
      const searchBlock = fareBlock.slice(endIdx >= 0 ? endIdx : 0);
      while ((match = amountPattern.exec(searchBlock)) !== null) {
        const amt = parseFloat(match[1] ?? "0");
        amounts.push({ amount: amt, currency: match[2] ?? "" });
      }

      const baseFareEntry = amounts[0];
      const totalEntry = amounts[amounts.length - 1];
      const taxes = parseTaxesFromFareConstruction(fareBlock);
      const coupons = parseCouponsFromXlLine(line.slice(500));

      const ticket: XlTicket = {
        recordType: "XL",
        batchId,
        issueDate: parseIataDate(issueDateRaw),
        validatingCarrier,
        ticketNumber,
        conjunctionTickets: ticketIndicator,
        pnrLocator: pnrLocator.trim(),
        passengerName,
        originCity,
        fareConstruction,
        baseFareAmount: baseFareEntry?.amount ?? null,
        baseFareCurrency: baseFareEntry?.currency ?? "",
        equivalentFareAmount: amounts[1]?.amount ?? null,
        equivalentFareCurrency: amounts[1]?.currency ?? "",
        totalAmount: totalEntry?.amount ?? null,
        totalCurrency: totalEntry?.currency ?? "",
        taxes,
        coupons,
        formOfPayment: extractField(line, 900, 30),
        endorsements: extractField(line, 930, 70),
        agentIata: agentRef,
        agentSine: stationCode,
        issuingStation: stationCode,
        rawLine: line.slice(0, 200),
      };

      writer.write(ticket);
      recordCount++;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errLogger.log(lineNum, line.slice(0, 80), `Parse error: ${msg}`);
      errorCount++;
    }
  }

  await writer.close();
  await errLogger.flush();

  return {
    inputFile: inputPath,
    recordCount,
    errorCount,
    outputFile,
    errorFile,
  };
}
