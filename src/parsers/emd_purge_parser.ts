/*
 * EMD Purge Parser — Electronic Miscellaneous Document Purge File
 * ================================================================
 * File identification: first line starts with "1HKP"
 *
 * CSV-like format with comma-separated fields (some fields may contain spaces).
 *
 * Record types:
 *   Header: "1HKP <DD/MM/YY> <HH:MM:SS>"  — single header line
 *   Data:   lines starting with "KP   ,"   — one per purged EMD
 *   Trailer: "T  <count>"                  — record count
 *
 * Data row field layout (comma-separated):
 *   0:  Carrier code ("KP   ")
 *   1:  Office/BSP ID ("032")
 *   2:  EMD number (13 digits, e.g. "0324400008317")
 *   3:  Conjunction number (blank if not applicable)
 *   4:  Agent IATA or empty
 *   5:  Issue date YYYYMMDD
 *   6:  Passenger name (padded to ~50 chars)
 *   7:  PNR locator (6 chars)
 *   8:  Purge reason code (e.g. "AGE", "7DY")
 *   9:  Coupon count
 *   10: Coupon status indicator (C=confirmed, D=?, G=?)
 *   11: Refund indicator (N=no refund, Y=refunded, R=?)
 *   12+: Additional fields (TODO: validate remaining fields)
 *
 * TODO: Fields beyond index 11 need validation against SABRE EMD purge spec.
 *       The meaning of coupon status codes (C, D, G) is uncertain.
 */

import * as path from "node:path";
import type { EmdPurgeRecord, ParseSummary } from "../schemas/index.ts";
import {
  createLineReader,
  createErrorLogger,
  NdjsonWriter,
  parseIataDate,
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

  for await (const { line, lineNum } of createLineReader(inputPath)) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // Skip header and trailer
    if (trimmed.startsWith("1H") || trimmed.startsWith("T ")) continue;

    const fields = splitCsv(line);
    if (fields.length < 10) {
      if (trimmed) {
        errLogger.log(lineNum, line.slice(0, 80), `Insufficient fields: ${fields.length}`);
        errorCount++;
      }
      continue;
    }

    try {
      const carrier = (fields[0] ?? "").trim();
      const officeId = (fields[1] ?? "").trim();
      const emdNumber = (fields[2] ?? "").trim();
      const conjunctionNumber = (fields[3] ?? "").trim();
      const issueDate = parseIataDate((fields[5] ?? "").trim());
      const passengerName = (fields[6] ?? "").trim();
      const pnrLocator = (fields[7] ?? "").trim();
      const purgeReason = (fields[8] ?? "").trim();
      const couponCountRaw = (fields[9] ?? "").trim();
      const couponStatus = (fields[10] ?? "").trim();
      const refundIndicator = (fields[11] ?? "").trim();

      const couponCount = couponCountRaw ? parseInt(couponCountRaw, 10) : null;

      if (!emdNumber) {
        errLogger.log(lineNum, line.slice(0, 80), "Missing EMD number");
        errorCount++;
        continue;
      }

      const record: EmdPurgeRecord = {
        carrier,
        officeId,
        emdNumber,
        conjunctionNumber,
        issueDate,
        passengerName,
        pnrLocator,
        purgeReason,
        couponCount: isNaN(couponCount as number) ? null : couponCount,
        couponStatus,
        refundIndicator,
        rawLine: line.slice(0, 200),
      };

      writer.write(record);
      recordCount++;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errLogger.log(lineNum, line.slice(0, 80), `Parse error: ${msg}`);
      errorCount++;
    }
  }

  await writer.close();
  await errLogger.flush();

  return { inputFile: inputPath, recordCount, errorCount, outputFile, errorFile };
}
