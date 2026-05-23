/**
 * Domain types for the ASR v1 parser.
 *
 * These types represent the parsed output of a BSP ASR flat-file and are
 * designed to map directly to database tables (one ticket row, child rows for
 * segments, taxes, warnings, etc.).
 *
 * All monetary amounts are plain numbers with 2 implied decimal places
 * (i.e. dollars/cents), decoded from EBCDIC overpunch encoding in the parser.
 * Dates are native Date objects; callers should serialise as needed.
 */

// ─── Warning system ────────────────────────────────────────────────────────────

export type WarningCode =
  | "FILE_TRUNCATED"
  | "UNKNOWN_RECORD_TYPE"
  | "ORPHAN_RECORD"
  | "DUPLICATE_DOCUMENT"
  | "INVALID_NUMERIC"
  | "INVALID_DATE"
  | "NEGATIVE_AMOUNT_ON_SALE"
  | "MISSING_PASSENGER_NAME"
  | "MISSING_BKF"
  | "SEGMENT_COUPON_MISMATCH"
  | "TOTALS_MISMATCH"
  | "NUC_ROE_MISMATCH"
  | "BAR64_OFFSET_ASSUMPTION"
  | "SURFACE_SEGMENT"
  | "YEAR_ROLLOVER_APPLIED";

/** Structured anomaly attached to the ticket in progress. Never thrown. */
export interface ParseWarning {
  code: WarningCode;
  documentNumber: string | null;
  lineNumber: number;
  raw?: string;
  detail?: Record<string, unknown>;
}

// ─── Itinerary ─────────────────────────────────────────────────────────────────

/** One flight leg (BKI record). Maps to a child table of ParsedTicket. */
export interface FlightSegment {
  segmentNumber: number;
  departureAirport: string;
  arrivalAirport: string;
  marketingCarrier: string;
  operatingCarrier: string | null;
  /** null for ARNK surface/ground segments */
  flightNumber: string | null;
  bookingClass: string | null;
  departureDate: Date | null;
  /** Raw "HHMM" string as it appears in the file */
  departureTime: string | null;
  fareBasis: string | null;
  isConnection: boolean;
  isStopover: boolean;
  /** true when marketingCarrier = "ARNK" */
  isSurface: boolean;
}

// ─── Financials ────────────────────────────────────────────────────────────────

/** One tax/fee line (BKS-30 record). Maps to a child table of ParsedTicket. */
export interface TaxLine {
  code: string;
  /** EBCDIC-decoded, 2 implied decimals; may be negative on refunds */
  amount: number;
}

/**
 * Parsed BKF fare calculation line.
 * May be embedded in ParsedTicket or stored as a separate table.
 * ROE is a plain float — it was never passed through EBCDIC decoding.
 */
export interface FareCalculation {
  /** Original BKF fare string, unmodified */
  raw: string;
  /** Neutral Units of Construction total */
  nucTotal: number;
  /** Rate of Exchange, 6 decimal places */
  roe: number;
  /** nucTotal × roe */
  baseFareLocal: number;
}

// ─── Primary output ────────────────────────────────────────────────────────────

/**
 * One fully assembled ticket, yielded per BOH group.
 * Maps to the primary tickets table; child collections become foreign-key tables.
 */
export interface ParsedTicket {
  // ── Identity (BOH) ──────────────────────────────────────────────────────────
  documentNumber: string;
  issueDate: Date | null;
  ticketDate: Date | null;
  /** Origin airport — IATA code */
  origin: string;
  /** Point-of-sale airport — IATA code */
  pointOfSale: string;
  agentCode: string;
  /** ISO 4217 currency code (e.g. "ZAR") */
  currency: string;
  couponCount: number;
  transactionType: "SALE" | "RFND" | "EXCH" | "VOID" | null;
  pnr: string | null;
  classOfService: string | null;
  cabinClass: string | null;

  // ── Passengers (BAR-65, up to 40 per ticket) ────────────────────────────────
  /** Format: "SURNAME/FIRSTNAME MIDDLENAME TITLE" */
  passengers: string[];

  // ── Itinerary (BKI) ─────────────────────────────────────────────────────────
  segments: FlightSegment[];

  // ── Financials ───────────────────────────────────────────────────────────────
  taxes: TaxLine[];
  /** Decoded from BAR-64 (heuristic — see BAR64_OFFSET_ASSUMPTION) */
  baseFare: number | null;
  /** Authoritative: baseFare + sum(taxes), recomputed by the parser */
  totalFare: number | null;
  /** From BKS-39, for validation only — use totalFare as authoritative */
  reportedTotal: number | null;
  fareCalculation: FareCalculation | null;

  // ── Endorsements (BKS-46) ────────────────────────────────────────────────────
  endorsements: string | null;

  // ── Parser metadata ───────────────────────────────────────────────────────────
  batchDate: Date | null;
  /** true if the file ended mid-ticket (FILE_TRUNCATED) */
  _incomplete: boolean;
  /** All anomalies encountered while assembling this ticket */
  _warnings: ParseWarning[];
}

// ─── Parser runtime context (for testability of sub-parsers) ──────────────────

export interface ParserContext {
  currentTicket: Partial<ParsedTicket> | null;
  currentBatch: { batchDate: Date | null; isFinal: boolean } | null;
  seenDocuments: Set<string>;
  lineNumber: number;
  warnings: ParseWarning[];
  emit: (warning: ParseWarning) => void;
}
