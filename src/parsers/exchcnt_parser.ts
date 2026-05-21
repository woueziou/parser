/*
 * Exchange Count Parser — Daily and Monthly Exchange/Refund Counts
 * ================================================================
 * Handles both daily_exchcnt and mthly_exchcnt files.
 *
 * DAILY_EXCHCNT:
 *   File identification: first line matches " ,H,<YYYYMMDD>,<HHMMSS>,"
 *   CSV structure:
 *     Line 1: " ,H,<date>,<time>,"  — file header
 *     Lines:  " ,D,<count>,<tag>,<refline>,<description>" — data rows
 *
 *   Column order (0-based):
 *     0: blank (carrier placeholder)
 *     1: Detail code (H or D)
 *     2: Transaction count (zero-padded integer, e.g. "000000014")
 *     3: Tag/category code (e.g. "TOTRF", "PARRF", "FULRF", "COLRF")
 *     4: Reference line number (integer, e.g. "15")
 *     5: Description (e.g. "TOTAL REFUNDS")
 *
 * MTHLY_EXCHCNT:
 *   File identification: first 3 lines are title lines (,,,,,...),
 *   line 4 is "Carrier,Type of Data,Transaction Count,Billing Tag,Reference Line,Type of Transaction"
 *   Line 5: "KP,H,<date>,<time>,"
 *   Lines:  "KP,D,<count>,<tag>,<refline>,<description>"
 *
 *   Column order (same as daily after header):
 *     0: Carrier code ("KP")
 *     1: Detail code (H or D)
 *     2: Transaction count
 *     3: Billing tag
 *     4: Reference line number
 *     5: Type of transaction / description
 *
 * Known tag codes (partial list from sample):
 *   TOTRF = Total Refunds
 *   PARRF = Partial Refunds
 *   FULRF = Full Refunds
 *   COLRF = Refunds where change fee was collected
 *   (exchange-related tags not yet observed in sample — TODO)
 */

import * as path from "node:path";
import type { ExchangeCountRecord, ExchangeCountEntry, ParseSummary } from "../schemas/index.ts";
import {
  createLineReader,
  createErrorLogger,
  NdjsonWriter,
  parseIataDate,
  parseAmount,
  splitCsv,
} from "../utils/index.ts";

export async function parse(inputPath: string, outputDir: string): Promise<ParseSummary> {
  const baseName = path.basename(inputPath);
  const outputFile = path.join(outputDir, baseName + ".ndjson");
  const errorFile = path.join(outputDir, baseName + ".errors.jsonl");

  const writer = new NdjsonWriter(outputFile);
  await writer.init();
  const errLogger = createErrorLogger(errorFile);

  let recordCount = 0;
  let errorCount = 0;

  // Detect monthly vs daily by filename
  const isMonthly = baseName.includes("mthly");
  const reportType: "DAILY" | "MONTHLY" = isMonthly ? "MONTHLY" : "DAILY";

  // Skip title rows for monthly files (first 4 lines are titles/header)
  const skipLines = isMonthly ? 4 : 0;

  let carrier = "";
  let reportPeriod: string | null = null;
  const entries: ExchangeCountEntry[] = [];
  let headerFound = false;

  for await (const { line, lineNum } of createLineReader(inputPath)) {
    if (lineNum <= skipLines) continue;

    const fields = splitCsv(line);
    if (fields.length < 2) continue;

    const detailCode = (fields[1] ?? "").trim();

    if (detailCode === "H") {
      carrier = (fields[0] ?? "").trim();
      const dateRaw = (fields[2] ?? "").trim();
      reportPeriod = parseIataDate(dateRaw);
      headerFound = true;
      continue;
    }

    if (!headerFound) continue;

    if (detailCode !== "D") {
      if (line.trim()) {
        errLogger.log(lineNum, line.slice(0, 80), `Unknown detail code: "${detailCode}"`);
        errorCount++;
      }
      continue;
    }

    try {
      const countRaw = (fields[2] ?? "").trim();
      const tag = (fields[3] ?? "").trim();
      const refLineRaw = (fields[4] ?? "").trim();
      const description = (fields[5] ?? "").trim();

      const count = countRaw ? parseAmount(countRaw) : null;
      const refLine = refLineRaw ? parseInt(refLineRaw, 10) : null;

      entries.push({
        count,
        tag,
        referenceLineNumber: isNaN(refLine as number) ? null : refLine,
        description,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errLogger.log(lineNum, line.slice(0, 80), `Parse error: ${msg}`);
      errorCount++;
    }
  }

  if (headerFound && entries.length > 0) {
    const record: ExchangeCountRecord = {
      carrier,
      reportPeriod,
      reportType,
      counts: entries,
    };
    writer.write(record);
    recordCount = 1;
  }

  await writer.close();
  await errLogger.flush();

  return { inputFile: inputPath, recordCount, errorCount, outputFile, errorFile };
}
