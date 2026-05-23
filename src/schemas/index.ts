export type SupportedFileType = "asr_v1";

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

/** Used internally by utils for Sabre signed-amount helpers. */
export interface MonetaryValue {
  amount: number | null;
  currency: string | null;
  raw: string;
}
