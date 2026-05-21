import * as readline from "node:readline";
import * as fs from "node:fs";
import type { ParseError } from "../schemas/index.ts";

// ── Fixed-width field extraction ─────────────────────────────

/** Extract a fixed-width field from a line (0-based positions), trimmed. */
export function extractField(line: string, start: number, length: number): string {
  return line.slice(start, start + length).trim();
}

// ── Date parsing ──────────────────────────────────────────────

const MONTH_MAP: Record<string, string> = {
  JAN: "01", FEB: "02", MAR: "03", APR: "04", MAY: "05", JUN: "06",
  JUL: "07", AUG: "08", SEP: "09", OCT: "10", NOV: "11", DEC: "12",
};

/**
 * Parse various BSP date formats to ISO 8601 (YYYY-MM-DD).
 * Handles: "31JAN24", "31JAN2024", "20240131", "2024-01-31", "02/01/24"
 */
export function parseIataDate(s: string): string | null {
  const t = s.trim().toUpperCase();
  if (!t) return null;

  // DDMMMYY or DDMMMYYYY
  const m1 = t.match(/^(\d{1,2})([A-Z]{3})(\d{2}|\d{4})$/);
  if (m1) {
    const day = m1[1]!.padStart(2, "0");
    const mon = MONTH_MAP[m1[2]!];
    if (!mon) return null;
    const yr = m1[3]!.length === 2 ? "20" + m1[3] : m1[3]!;
    return `${yr}-${mon}-${day}`;
  }

  // YYYYMMDD
  const m2 = t.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m2) return `${m2[1]}-${m2[2]}-${m2[3]}`;

  // YYYY-MM-DD
  const m3 = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m3) return t;

  // DD/MM/YY or DD/MM/YYYY
  const m4 = t.match(/^(\d{2})\/(\d{2})\/(\d{2}|\d{4})$/);
  if (m4) {
    const yr = m4[3]!.length === 2 ? "20" + m4[3] : m4[3]!;
    return `${yr}-${m4[2]}-${m4[1]}`;
  }

  return null;
}

// ── Amount parsing ────────────────────────────────────────────

/**
 * Parse a BSP-encoded amount string.
 * EBCDIC zone-decimal: trailing '{' means the number is negative (credit).
 * Also handles plain integers and decimals.
 */
export function parseAmount(s: string): number | null {
  const t = s.trim();
  if (!t || t === "0" || t.replace(/0/g, "") === "") {
    const n = parseInt(t.replace(/[^0-9]/g, ""), 10);
    return isNaN(n) ? null : n;
  }

  let negative = false;
  let clean = t;

  if (clean.endsWith("{")) {
    negative = true;
    clean = clean.slice(0, -1);
  } else if (clean.startsWith("-")) {
    negative = true;
    clean = clean.slice(1);
  }

  // Remove leading dashes/spaces sometimes prepended
  clean = clean.replace(/^[\s-]+/, "").trim();

  const n = parseFloat(clean.replace(/[^0-9.]/g, ""));
  if (isNaN(n)) return null;
  return negative ? -n : n;
}

// ── Ticket number validation ──────────────────────────────────

/** Validate an IATA ticket number (3-digit airline code + 10-digit serial). */
export function validateTicketNumber(s: string): boolean {
  const t = s.replace(/[\s-]/g, "");
  return /^\d{13}$/.test(t);
}

// ── Streaming line reader ─────────────────────────────────────

export interface LineWithNum {
  line: string;
  lineNum: number;
}

/** Async generator that yields each line with its 1-based line number. */
export async function* createLineReader(filePath: string): AsyncGenerator<LineWithNum> {
  const stream = fs.createReadStream(filePath, { encoding: "utf8" });
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  let lineNum = 0;
  for await (const line of rl) {
    lineNum++;
    yield { line, lineNum };
  }
}

// ── Error logger ──────────────────────────────────────────────

export interface ErrorLogger {
  log(lineNum: number, content: string, reason: string): void;
  flush(): Promise<void>;
}

/** Creates a buffered error logger that writes to a JSONL file. */
export function createErrorLogger(outputPath: string): ErrorLogger {
  const errors: ParseError[] = [];
  let written = 0;

  return {
    log(lineNum: number, content: string, reason: string): void {
      errors.push({ lineNum, content: content.slice(0, 200), reason });
    },
    async flush(): Promise<void> {
      if (errors.length === written) return;
      const newEntries = errors.slice(written);
      const text = newEntries.map((e) => JSON.stringify(e)).join("\n") + "\n";
      if (written === 0) {
        await Bun.write(outputPath, text);
      } else {
        const existing = await Bun.file(outputPath).text();
        await Bun.write(outputPath, existing + text);
      }
      written = errors.length;
    },
  };
}

// ── Output writer ─────────────────────────────────────────────

/** Buffered NDJSON writer — flushes every N records to avoid memory buildup. */
export class NdjsonWriter {
  private buffer: string[] = [];
  private written = 0;
  private readonly flushEvery = 500;

  constructor(private readonly outputPath: string) {}

  write(record: unknown): void {
    this.buffer.push(JSON.stringify(record));
    if (this.buffer.length >= this.flushEvery) {
      // Fire-and-forget: Bun write is sync-capable via appendFileSync
      this._syncFlush();
    }
  }

  private _syncFlush(): void {
    if (this.buffer.length === 0) return;
    const text = this.buffer.join("\n") + "\n";
    // Use node:fs appendFileSync for sync streaming writes
    fs.appendFileSync(this.outputPath, text, "utf8");
    this.written += this.buffer.length;
    this.buffer = [];
  }

  async close(): Promise<number> {
    this._syncFlush();
    return this.written;
  }

  /** Ensure output file exists (empty) before writing. */
  async init(): Promise<void> {
    await Bun.write(this.outputPath, "");
  }
}

// ── CSV helpers ───────────────────────────────────────────────

/** Split a CSV line respecting quoted fields. */
export function splitCsv(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (const ch of line) {
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/** Detect file type from first line header. */
export function detectFileType(firstLine: string): string | null {
  const l = firstLine.trim();
  if (l.startsWith("A DATE=")) return "xl";
  if (l.startsWith("BFH")) return "asr";
  if (l.startsWith("SA") || l.startsWith("SM")) return "accb";
  if (l === "ALL TRANSACTIONS WERE BILLED TODAY.") return "accb_nobill";
  if (l.match(/^AKP.*FLOWN VCR EXCEPTION/)) return "flown_vcr_exception";
  if (l.match(/^AKP.*FLOWN VCR/)) return "flown_vcr";
  if (l.match(/^AKP.*EMD_USED/)) return "emd_used";
  if (l.match(/^1HKP/)) return "emd_purge";
  if (l.match(/^H KP/)) return "purge_vcr";
  if (l.match(/^TCN=/)) return "xo_summary";
  if (l.match(/^HOST\s*,/) || l.match(/^\s*,H,.*MONTHLY/i)) return "mthly_exchcnt";
  if (l.match(/^\s*,H,\d{8}/)) return "daily_exchcnt";
  // CSV files: fee_coll, fee_ovrd, xo_csv, xo_summary — detected by header content
  return null;
}
