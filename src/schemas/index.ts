// ============================================================
// BSP/SABRE GDS Parser — Shared TypeScript Schemas
// ============================================================

// ── Error & result types ────────────────────────────────────

export interface ParseError {
  lineNum: number;
  content: string;
  reason: string;
}

export interface ParseResult<T> {
  records: T[];
  errors: ParseError[];
}

export interface ParseSummary {
  inputFile: string;
  recordCount: number;
  errorCount: number;
  outputFile: string;
  errorFile: string;
}

// ── Shared sub-types ────────────────────────────────────────

export interface Tax {
  code: string;
  amount: number;
  currency: string;
  paidIndicator?: string;
}

export interface Coupon {
  couponNumber: number;
  status: string;
  carrier: string;
  flightNumber: string;
  bookingClass: string;
  departureDate: string | null;
  origin: string;
  destination: string;
  fareBasis: string;
  departureTime?: string;
  arrivalTime?: string;
  stopoverCode?: string;
  notValidBefore?: string;
  notValidAfter?: string;
}

// ── XL — Full Ticket Listing ────────────────────────────────

export interface XlTicket {
  recordType: "XL";
  batchId: string;
  issueDate: string | null;
  validatingCarrier: string;
  ticketNumber: string;
  conjunctionTickets: string;
  pnrLocator: string;
  passengerName: string;
  originCity: string;
  fareConstruction: string;
  baseFareAmount: number | null;
  baseFareCurrency: string;
  equivalentFareAmount: number | null;
  equivalentFareCurrency: string;
  totalAmount: number | null;
  totalCurrency: string;
  taxes: Tax[];
  coupons: Coupon[];
  formOfPayment: string;
  endorsements: string;
  agentIata: string;
  agentSine: string;
  issuingStation: string;
  rawLine: string;
}

// ── ASR — Agent Sales Report ─────────────────────────────────

export interface AsrFileHeader {
  recordType: "BFH";
  reportType: string;
  settlementPeriod: string;
  reportDate: string | null;
}

export interface AsrBatchHeader {
  recordType: "BOH";
  batchNumber: string;
  agentIata: string;
  settlementDate: string | null;
  location: string;
  currency: string;
}

export interface AsrTicketHeader {
  recordType: "BKT";
  documentType: string;
  agentIata: string;
  issueDate: string | null;
}

export interface AsrSaleRecord {
  recordType: "BKS";
  sequenceNumber: string;
  issueDate: string | null;
  agentIata: string;
  ticketNumber: string;
  passengerName: string;
  origin: string;
  destination: string;
  fareBasisCode: string;
  saleType: string;
  amounts: AsrAmount[];
  currency: string;
}

export interface AsrAmount {
  type: string;
  amount: number | null;
  currency: string;
}

export interface AsrCoupon {
  recordType: "BKI";
  sequenceNumber: string;
  agentIata: string;
  ticketNumber: string;
  couponNumber: number;
  origin: string;
  destination: string;
  carrier: string;
  flightNumber: string;
  bookingClass: string;
  departureDate: string | null;
  departureTime: string;
  fareBasis: string;
}

export interface AsrAuditRecord {
  recordType: "BAR";
  sequenceNumber: string;
  issueDate: string | null;
  agentIata: string;
  ticketNumber: string;
  totalAmount: number | null;
  currency: string;
}

export type AsrRecord =
  | AsrFileHeader
  | AsrBatchHeader
  | AsrTicketHeader
  | AsrSaleRecord
  | AsrCoupon
  | AsrAuditRecord;

// ── ACCB — Account Billing ───────────────────────────────────

export interface AccbRecord {
  recordType: "SA" | "SM";
  sequenceNumber: string;
  billingDate: string | null;
  agentIata: string;
  ticketNumber: string;
  passengerName: string;
  validatingCarrier: string;
  billedAmount: number | null;
  billedCurrency: string;
  equivalentAmount: number | null;
  equivalentCurrency: string;
  totalAmount: number | null;
  totalCurrency: string;
  formOfPayment: string;
  pnrLocator: string;
  issueDate: string | null;
  settlementCode: string;
  uuid: string;
  coupons: AccbCoupon[];
  rawLine: string;
}

export interface AccbCoupon {
  couponNumber: number;
  origin: string;
  destination: string;
  carrier: string;
  fareBasis: string;
  bookingClass: string;
  departureDate: string | null;
  arrivalDate: string | null;
  departureTime: string;
  arrivalTime: string;
}

// ── FLOWN VCR ────────────────────────────────────────────────

export interface FlownVcrHeader {
  carrier: string;
  reportDate: string | null;
  reportType: "FLOWN VCR" | "FLOWN VCR EXCEPTION";
}

export interface FlownVcrBatch {
  batchNumber: string;
  processingDate: string | null;
  station: string;
}

export interface FlownVcrCoupon {
  ticketNumber: string;
  couponNumber: number;
  batchNumber: string;
  processingDate: string | null;
  station: string;
  destination: string;
  bookingClass: string;
  fareBasis: string;
  fareCalcRoute: string;
  carrier: string;
  agentCode: string;
  passengerName: string;
  isException: boolean;
}

// ── XO CSV — Exchange Orders ─────────────────────────────────

export interface XoCsvRecord {
  hostCarrier: string;
  transactionControlNumber: string;
  ticketNumber: string;
  transactionType: string;
  exchangeDocumentType: string;
  screenCode: string;
  dbOrNonDb: string;
  exchangeDocumentNumber: string;
  coupons: string;
  additionalDocumentsExist: boolean;
  newTicketIssueDate: string | null;
  newFareAmount: number | null;
  newFareCurrency: string;
  newEquivalentAmount: number | null;
  newEquivalentCurrency: string;
  newTaxAmount: number | null;
  newTaxCurrency: string;
  newTotalAmount: number | null;
  newTotalCurrency: string;
  exchangeFare: number | null;
  exchangeFareCurrency: string;
  exchangeEquivalentAmount: number | null;
  exchangeEquivalentCurrency: string;
  exchangeTotalTax: number | null;
  exchangeTotalTaxCurrency: string;
  exchangeTotal: number | null;
  exchangeTotalCurrency: string;
  fareDifference: number | null;
  fareDifferenceCurrency: string;
  taxDifference: number | null;
  taxDifferenceCurrency: string;
  totalDifference: number | null;
  totalDifferenceCurrency: string;
  changeFee: number | null;
  changeFeeCurrency: string;
  otherFee: number | null;
  otherFeeCurrency: string;
  grandTotal: number | null;
  grandTotalCurrency: string;
  homeCity: string;
  employeeAgentSine: string;
  stationNumber: string;
  stationCode: string;
  pnrLocator: string;
}

// ── XO Summary — Exchange Order Summary ──────────────────────

export interface XoSummaryRecord {
  tcn: string;
  transactionType: string;
  refundReference: string;
  station: string;
  surrenderedDocuments: XoSurrenderedDoc[];
  taxDifferences: XoTaxDiff[];
  coupons: XoSummaryCoupon[];
}

export interface XoSurrenderedDoc {
  iskNumber: number;
  docType: string;
  screenCode: string;
  dbOrNonDb: string;
  exchangeDocNumber: string;
  coupons: string;
  issueDate: string | null;
  fare: number | null;
  fareCurrency: string;
  tax: number | null;
  taxCurrency: string;
  total: number | null;
  totalCurrency: string;
}

export interface XoTaxDiff {
  taxCode: string;
  newAmount: number | null;
  newCurrency: string;
  exchangeAmount: number | null;
  exchangeCurrency: string;
  diffAmount: number | null;
  diffCurrency: string;
  useOrAdd: string;
}

export interface XoSummaryCoupon {
  iskNumber: number;
  cpnNumber: number;
  status: string;
  carrier: string;
  flightNumber: string;
  bookingClass: string;
  departureDate: string | null;
  departureTime: string;
  origin: string;
  arrivalTime: string;
  indicator: string;
  destination: string;
  fareBasis: string;
}

// ── EMD Used ─────────────────────────────────────────────────

export interface EmdUsedRecord {
  emdNumber: string;
  couponNumber: string;
  emdType: string;
  couponCount: string;
  carrier: string;
  origin: string;
  destination: string;
  currency: string;
  fareConstruction: string;
  amount: number | null;
  amountCurrency: string;
  batchNumber: string;
  processingDate: string | null;
  station: string;
}

// ── EMD Purge ────────────────────────────────────────────────

export interface EmdPurgeRecord {
  carrier: string;
  officeId: string;
  emdNumber: string;
  conjunctionNumber: string;
  issueDate: string | null;
  passengerName: string;
  pnrLocator: string;
  purgeReason: string;
  couponCount: number | null;
  couponStatus: string;
  refundIndicator: string;
  rawLine: string;
}

// ── Purge VCR ────────────────────────────────────────────────

export interface PurgeVcrRecord {
  carrier: string;
  officeId: string;
  ticketNumber: string;
  conjunctionNumber: string;
  agentIata: string;
  issueDate: string | null;
  passengerName: string;
  pnrLocator: string;
  couponMask: string;
  fareType: string;
  couponCount: number | null;
  couponStatus: string;
  validatingCarrier: string;
  fareBasis: string;
  rawLine: string;
}

// ── Fee Collection ───────────────────────────────────────────

export interface FeeCollRecord {
  hostCarrier: string;
  detailCode: string;
  stationNumeric: string;
  employeeAgentSine: string;
  dateCollected: string | null;
  msrDocumentNumber: string;
  feeAmountCollected: number | null;
  accountingCode: string;
  stationCode: string;
  transactionMethod: string;
  transactionControlNumber: string;
  homeCity: string;
  rawLine: string;
}

// ── Fee Override ─────────────────────────────────────────────

export interface FeeOvrdRecord {
  hostCarrier: string;
  detailCode: string;
  transactionControlNumber: string;
  pnrLocator: string;
  passengerName: string;
  fqtvCarrier: string;
  fqtvNumber: string;
  fqtvTierType: string;
  ticketNumber: string;
  overrideCode: string;
  overrideReasonDescription: string;
  rawLine: string;
}

// ── Exchange Count (daily + monthly) ─────────────────────────

export interface ExchangeCountRecord {
  carrier: string;
  reportPeriod: string | null;
  reportType: "DAILY" | "MONTHLY";
  counts: ExchangeCountEntry[];
}

export interface ExchangeCountEntry {
  count: number | null;
  tag: string;
  referenceLineNumber: number | null;
  description: string;
}
