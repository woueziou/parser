export type RecordType = 'BFH' | 'BCH' | 'BFT' | 'BOH' | 'BKT' | 'BKS' | 'BKI' | 'BAR' | 'BKF' | 'BKP' | 'BOT' | 'BMP' | 'BMD';

export type BOHFunctionCode = '03' | '22' | '28' | '32' | '33' | '44' | '66' | '99';
export type BKTFunctionCode = 'TK' | 'EM' | 'EX' | 'XX' | 'CC';
export type BKSFunctionCode = '24' | '00';
export type BKPFunctionCode = '24' | '00';
export type BOTFunctionCode = '00' | BOHFunctionCode;

export type BKS24Discriminator = '7' | '3' | '0';

export interface FieldLayout {
  name: string;
  offset: number;
  length: number;
}

export interface RecordLayout {
  recordType: RecordType;
  functionCode: string;
  discriminator?: string;
  fields: FieldLayout[];
}

export interface ClassifiedRecord {
  type: RecordType;
  functionCode: string;
  raw: string;
  lineNumber: number;
  isValid: boolean;
  quarantineReason?: string;
}

export interface AsrFileHeader {
  recordType: 'BFH';
  sequenceNumber: string;
  functionCode: string;
  formatVersion: string;
  fileDate: string;
}

export interface AsrControlHeader {
  recordType: 'BCH';
  sequenceNumber: string;
  functionCode: string;
  controlDate: string;
}

export interface AsrOffice {
  recordType: 'BOH';
  sequenceNumber: string;
  functionCode: BOHFunctionCode;
  agentCode: string;
  iataCode: string;
  officeDate: string;
  officeId: string;
  currencyCode: string;
  currencyRaw: string;
  nextDate: string;
  source: string;
}

export interface AsrTicket {
  recordType: 'BKT';
  sequenceNumber: string;
  functionCode: BKTFunctionCode;
  documentType: string;
  officeId: string;
  documentDate: string;
  reserved1: string;
  reserved2: string;
  reserved3: string;
}

export interface AsrSalesDetail {
  recordType: 'BKS';
  sequenceNumber: string;
  functionCode: '24';
  discriminator: BKS24Discriminator;
  referenceData: string;
  fields: Record<string, string>;
}

export interface AsrSalesRemark {
  recordType: 'BKS';
  sequenceNumber: string;
  functionCode: '00';
  remarkText: string;
}

export interface AsrItinerarySegment {
  recordType: 'BKI';
  sequenceNumber: string;
  functionCode: '24';
  segmentNumber: string;
  passengerType: string;
  origin: string;
  destination: string;
  airline: string;
  flightNumber: string;
  bookingClass: string;
  flightDate: string;
  departureTime: string;
  fareBasis: string;
}

export interface AsrAccounting {
  recordType: 'BAR';
  sequenceNumber: string;
  functionCode: '24';
  variant: 'accounting' | 'name';
  referenceData?: string;
  receiptData?: string;
  commissionDate?: string;
  currencyMod?: string;
  passengerName?: string;
}

export interface AsrFareCalculation {
  recordType: 'BKF';
  sequenceNumber: string;
  functionCode: '24';
  fareConstruction: string;
}

export interface AsrPaymentSummary {
  recordType: 'BKP';
  sequenceNumber: string;
  functionCode: '00';
  currencyCode: string;
  paymentForm: string;
  amount: string;
  referenceNumber: string;
}

export interface AsrPaymentDetail {
  recordType: 'BKP';
  sequenceNumber: string;
  functionCode: '24';
  referenceData: string;
  ticketNumber: string;
  paymentType: string;
  taxBreakdown: string;
}

export interface AsrOtherCharge {
  recordType: 'BOT';
  sequenceNumber: string;
  functionCode: string;
  variant: 'summary' | 'detail';
  monetaryFields: string[];
}

export interface AsrMiscPenalty {
  recordType: 'BMP';
  sequenceNumber: string;
  functionCode: '24';
  description: string;
  amount: string;
}

export interface AsrMiscDetail {
  recordType: 'BMD';
  sequenceNumber: string;
  functionCode: '24';
  detailData: string;
}

export interface AsrFileTrailer {
  recordType: 'BFT';
  sequenceNumber: string;
  functionCode: string;
  total1: string;
  total2: string;
  total3: string;
  total4: string;
  total5: string;
  total6: string;
}

export type ParsedRecord =
  | AsrFileHeader
  | AsrControlHeader
  | AsrOffice
  | AsrTicket
  | AsrSalesDetail
  | AsrSalesRemark
  | AsrItinerarySegment
  | AsrAccounting
  | AsrFareCalculation
  | AsrPaymentSummary
  | AsrPaymentDetail
  | AsrOtherCharge
  | AsrMiscPenalty
  | AsrMiscDetail
  | AsrFileTrailer;

export interface QuarantineEntry {
  fileName: string;
  lineNumber: number;
  rawLine: string;
  reason: string;
  ruleId: string;
  severity: 'error' | 'warning';
  timestamp: string;
  schemaVersion: string;
}

export interface TicketOutput {
  schemaVersion: string;
  fileName: string;
  salesDate: string;
  generationTimestamp: string;
  office: {
    officeId: string;
    currencyCode: string;
    currencyRaw: string;
    functionCode: string;
    agentCode: string;
    iataCode: string;
    officeDate: string;
    nextDate: string;
  };
  ticket: {
    functionCode: string;
    documentType: string;
    documentDate: string;
  };
  salesDetails: AsrSalesDetail[];
  salesRemarks: AsrSalesRemark[];
  itinerary: AsrItinerarySegment[];
  accounting: AsrAccounting | null;
  fareCalculation: AsrFareCalculation | null;
  payments: (AsrPaymentSummary | AsrPaymentDetail)[];
}

export interface OtherChargeOutput {
  schemaVersion: string;
  fileName: string;
  officeId: string;
  functionCode: string;
  summary: AsrOtherCharge | null;
  details: AsrOtherCharge[];
  penalties: AsrMiscPenalty[];
  miscDetails: AsrMiscDetail[];
}

export interface FileSummary {
  fileName: string;
  salesDate: string;
  generationTimestamp: string;
  fileSize: number;
  rowCount: number;
  ticketCount: number;
  officeCount: number;
  officeList: string[];
  quarantineCount: number;
  processingDurationMs: number;
  schemaVersion: string;
  processedAt: string;
}

export interface ProcessingState {
  lastProcessedDate: string;
  processedFiles: number;
  processedFileHashes: Record<string, string>;
  schemaVersion: string;
  lastRunTimestamp: string;
  warnings: string[];
}

export type ParserMode = 'incremental' | 'batch';

export interface ParserConfig {
  sourceDir: string;
  outputDir: string;
  quarantineDir: string;
  stateFile: string;
  logLevel: string;
  schemaVersion: string;
  strictMode: boolean;
  maxQuarantineRatio: number;
  maxFileSizeBytes: number;
}

export type ParserState = 'FILE_START' | 'HEADER_SEEN' | 'CONTROL_SEEN' | 'OFFICE_ACTIVE' | 'TICKET_ACTIVE' | 'SUB_OFFICE';
