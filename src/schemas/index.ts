export type SupportedFileType = "xl";

export interface ParserDirectories {
  outputDir: string;
  logsDir: string;
}

export interface ParseSummary {
  parserId: SupportedFileType;
  inputPath: string;
  outputPath: string;
  errorLogPath: string;
  eventLogPath: string;
  recordsProcessed: number;
  recordsWritten: number;
  errorsWritten: number;
  ignoredLines: number;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  header: XlFileHeader | null;
  trailer: XlFileTrailer | null;
}

export interface ParseErrorLogEntry {
  lineNumber: number;
  recordType: string;
  reason: string;
  content: string;
}

export interface ProcessingEvent {
  timestamp: string;
  level: "INFO" | "WARN" | "ERROR";
  code: string;
  message: string;
  details?: Record<string, string | number | boolean | null>;
}

export interface MonetaryValue {
  amount: number | null;
  currency: string | null;
  raw: string;
}

export interface XlFileHeader {
  raw: string;
  generationDate: string | null;
  generationTime: string | null;
}

export interface XlFileTrailer {
  raw: string;
  xlRecordCount: number | null;
  fileRecordCount: number | null;
}

export interface XlCoupon {
  couponNumber: number;
  connectionReference: string | null;
  origin: string;
  destination: string;
  carrier: string;
  flightNumber: string;
  bookingClass: string;
  departureDate: string | null;
  departureTimeRaw: string;
  fareBasis: string;
  statusFlag: string | null;
  rawBlock: string;
}

export interface XlRecord {
  sourceFile: string;
  fileType: "xl";
  recordType: "XL";
  lineNumber: number;
  generationDate: string | null;
  generationTime: string | null;
  batchId: string;
  batchProcessingDate: string | null;
  validatingCarrier: string;
  documentNumber: string;
  documentQualifier: string;
  sourceReference: string;
  ticketReference: string;
  pnrLocator: string;
  passengerName: string;
  fareConstruction: string;
  financialSummaryBlock: string;
  restrictionBlock: string;
  agencyAccountingBlock: string;
  agencyName: string;
  agencyCity: string | null;
  reportingCarrier: string | null;
  reportingCurrency: string | null;
  reportingReference: string | null;
  baseFare: MonetaryValue | null;
  equivalentFare: MonetaryValue | null;
  taxAmount: number | null;
  totalAmount: number | null;
  ticketIssueDate: string | null;
  coupons: XlCoupon[];
  rawLine: string;
}
