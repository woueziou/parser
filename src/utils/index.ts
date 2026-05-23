import * as fs from "node:fs";
import * as fsp from "node:fs/promises";
import * as readline from "node:readline";
import { Readable } from "node:stream";
import { once } from "node:events";
import {
  differenceInCalendarDays,
  format,
  isMatch,
  isValid,
  parse,
} from "date-fns";
import type { MonetaryValue, ParseErrorLogEntry, ProcessingEvent } from "../schemas/index.ts";

export interface LineWithNumber {
  line: string;
  lineNumber: number;
}

export async function ensureDirectory(directoryPath: string): Promise<void> {
  await fsp.mkdir(directoryPath, { recursive: true });
}

export function extractField(line: string, start: number, length: number): string {
  return line.slice(start, start + length).trim();
}

export function extractRawField(line: string, start: number, length: number): string {
  return line.slice(start, start + length);
}

export function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function toIsoDate(value: Date): string {
  return format(value, "yyyy-MM-dd");
}

export function parseYYYYMMDD(value: string): string | null {
  const trimmed = value.trim();
  if (!isMatch(trimmed, "yyyyMMdd")) {
    return null;
  }

  const parsed = parse(trimmed, "yyyyMMdd", new Date());
  return isValid(parsed) ? toIsoDate(parsed) : null;
}

export function parseISODateString(value: string): string | null {
  const trimmed = value.trim();
  if (!isMatch(trimmed, "yyyy-MM-dd")) {
    return null;
  }

  const parsed = parse(trimmed, "yyyy-MM-dd", new Date());
  return isValid(parsed) ? toIsoDate(parsed) : null;
}

export function parseIataDate(value: string): string | null {
  const trimmed = value.trim().toUpperCase();
  if (!trimmed) {
    return null;
  }

  if (isMatch(trimmed, "ddMMMyy")) {
    const parsed = parse(trimmed, "ddMMMyy", new Date());
    return isValid(parsed) ? toIsoDate(parsed) : null;
  }

  if (isMatch(trimmed, "ddMMMyyyy")) {
    const parsed = parse(trimmed, "ddMMMyyyy", new Date());
    return isValid(parsed) ? toIsoDate(parsed) : null;
  }

  return parseYYYYMMDD(trimmed);
}

export function parseIataDayMonthWithContext(value: string, contextIsoDate: string | null): string | null {
  const trimmed = value.trim().toUpperCase();
  if (!contextIsoDate || !isMatch(trimmed, "ddMMM")) {
    return null;
  }

  const contextDate = parse(contextIsoDate, "yyyy-MM-dd", new Date());
  if (!isValid(contextDate)) {
    return null;
  }

  const contextYear = Number(format(contextDate, "yyyy"));
  const candidateYears = [contextYear - 1, contextYear, contextYear + 1];

  let bestIsoDate: string | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const year of candidateYears) {
    const candidate = parse(`${trimmed}${year}`, "ddMMMyyyy", new Date());
    if (!isValid(candidate)) {
      continue;
    }

    const distance = Math.abs(differenceInCalendarDays(candidate, contextDate));
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIsoDate = toIsoDate(candidate);
    }
  }

  return bestIsoDate;
}

export function parseSixDigitTime(value: string): string | null {
  const trimmed = value.trim();
  if (!isMatch(trimmed, "HHmmss")) {
    return null;
  }

  const parsed = parse(trimmed, "HHmmss", new Date());
  return isValid(parsed) ? format(parsed, "HH:mm:ss") : null;
}

export function parseNumber(value: string): number | null {
  const compact = value.replace(/\s+/g, "").replace(/,/g, "");
  if (!compact || !/^[+-]?\d+(?:\.\d+)?$/.test(compact)) {
    return null;
  }

  const parsed = Number(compact);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseAmountCurrency(value: string): MonetaryValue | null {
  const compact = value.replace(/\s+/g, "");
  if (!compact) {
    return null;
  }

  const match = /^([+-]?\d+(?:\.\d+)?)([A-Z]{3})$/.exec(compact);
  if (!match) {
    const parsedAmount = parseNumber(compact);
    if (parsedAmount === null) {
      return null;
    }

    return {
      amount: parsedAmount,
      currency: null,
      raw: value.trim(),
    };
  }

  return {
    amount: Number(match[1]),
    currency: match[2] ?? null,
    raw: value.trim(),
  };
}

const SABRE_SIGN_MAP: Record<string, number> = {
  "{": 1,
  "}": -1,
  A: 1,
  B: 1,
  C: 1,
  D: 1,
  E: 1,
  F: 1,
  G: 1,
  H: 1,
  I: 1,
  J: -1,
  K: -1,
  L: -1,
  M: -1,
  N: -1,
  O: -1,
  P: -1,
  Q: -1,
  R: -1,
};

const SABRE_TRAILING_DIGIT_MAP: Record<string, string> = {
  "{": "0",
  "}": "0",
  A: "1",
  J: "1",
  B: "2",
  K: "2",
  C: "3",
  L: "3",
  D: "4",
  M: "4",
  E: "5",
  N: "5",
  F: "6",
  O: "6",
  G: "7",
  P: "7",
  H: "8",
  Q: "8",
  I: "9",
  R: "9",
};

export function parseSabreSignedAmount(value: string, impliedDecimals = 2): number | null {
  const trimmed = value.trim().toUpperCase();
  if (!trimmed) {
    return null;
  }

  const lastChar = trimmed.slice(-1);
  const sign = SABRE_SIGN_MAP[lastChar];
  const trailingDigit = SABRE_TRAILING_DIGIT_MAP[lastChar];

  if (sign === undefined || trailingDigit === undefined) {
    return parseNumber(trimmed);
  }

  const prefix = trimmed.slice(0, -1);
  if (!/^\d+$/.test(prefix)) {
    return null;
  }

  const unsignedDigits = `${prefix}${trailingDigit}`;
  const asInteger = Number(unsignedDigits);
  if (!Number.isFinite(asInteger)) {
    return null;
  }

  return sign * asInteger / 10 ** impliedDecimals;
}

export function parseSabreAmountCurrencyToken(
  amountToken: string,
  currencyToken: string,
  impliedDecimals = 2,
): MonetaryValue | null {
  const rawAmount = amountToken.trim();
  const rawCurrency = currencyToken.trim().toUpperCase();

  if (!rawAmount && !rawCurrency) {
    return null;
  }

  return {
    amount: rawAmount ? parseSabreSignedAmount(rawAmount, impliedDecimals) : null,
    currency: rawCurrency.length >= 3 ? rawCurrency.slice(0, 3) : rawCurrency || null,
    raw: `${rawAmount}${rawCurrency}`.trim(),
  };
}

export async function* createLineReader(filePath: string): AsyncGenerator<LineWithNumber> {
  const input = Readable.fromWeb(Bun.file(filePath).stream());
  const reader = readline.createInterface({
    input,
    crlfDelay: Infinity,
  });

  let lineNumber = 0;
  for await (const line of reader) {
    lineNumber += 1;
    yield { line: line.endsWith("\r") ? line.slice(0, -1) : line, lineNumber };
  }
}

export async function readFirstLine(filePath: string): Promise<string> {
  for await (const { line } of createLineReader(filePath)) {
    return line;
  }

  return "";
}

export class JsonArrayWriter<T> {
  private readonly stream: fs.WriteStream;
  private firstRecord = true;

  constructor(private readonly filePath: string) {
    this.stream = fs.createWriteStream(filePath, {
      encoding: "utf8",
      flags: "w",
    });
    this.stream.write("[");
  }

  async write(record: T): Promise<void> {
    const chunk = `${this.firstRecord ? "\n" : ",\n"}${JSON.stringify(record)}`;
    this.firstRecord = false;

    if (!this.stream.write(chunk)) {
      await once(this.stream, "drain");
    }
  }

  async close(): Promise<void> {
    const closingChunk = this.firstRecord ? "]\n" : "\n]\n";
    if (!this.stream.write(closingChunk)) {
      await once(this.stream, "drain");
    }

    this.stream.end();
    await once(this.stream, "finish");
  }
}

export class JsonLinesWriter<T> {
  private readonly stream: fs.WriteStream;

  constructor(private readonly filePath: string) {
    this.stream = fs.createWriteStream(filePath, {
      encoding: "utf8",
      flags: "w",
    });
  }

  async write(record: T): Promise<void> {
    const chunk = `${JSON.stringify(record)}\n`;
    if (!this.stream.write(chunk)) {
      await once(this.stream, "drain");
    }
  }

  async close(): Promise<void> {
    this.stream.end();
    await once(this.stream, "finish");
  }
}

export class EventLogger {
  private readonly writer: JsonLinesWriter<ProcessingEvent>;

  constructor(filePath: string) {
    this.writer = new JsonLinesWriter<ProcessingEvent>(filePath);
  }

  async info(
    code: string,
    message: string,
    details?: Record<string, string | number | boolean | null>,
  ): Promise<void> {
    await this.write("INFO", code, message, details);
  }

  async warn(
    code: string,
    message: string,
    details?: Record<string, string | number | boolean | null>,
  ): Promise<void> {
    await this.write("WARN", code, message, details);
  }

  async error(
    code: string,
    message: string,
    details?: Record<string, string | number | boolean | null>,
  ): Promise<void> {
    await this.write("ERROR", code, message, details);
  }

  async close(): Promise<void> {
    await this.writer.close();
  }

  private async write(
    level: ProcessingEvent["level"],
    code: string,
    message: string,
    details?: Record<string, string | number | boolean | null>,
  ): Promise<void> {
    await this.writer.write({
      timestamp: new Date().toISOString(),
      level,
      code,
      message,
      details,
    });
  }
}

export function buildErrorLogEntry(
  lineNumber: number,
  recordType: string,
  reason: string,
  content: string,
): ParseErrorLogEntry {
  return {
    lineNumber,
    recordType,
    reason,
    content: content.slice(0, 512),
  };
}
