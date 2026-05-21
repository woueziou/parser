/*
 * Purge VCR Parser — Purged Value Coupon Records
 * ================================================
 * File identification: first line starts with "H KP"
 *
 * CSV-like format, similar in structure to EMD Purge.
 *
 * Record types:
 *   Header:  "H KP  <DD/MM/YY> <HH:MM:SS>"  — single header line
 *   Data:    lines starting with "KP   ,"    — one per purged VCR
 *   Trailer: "T  <count>"                    — record count
 *
 * Data row field layout (comma-separated):
 *   0:  Carrier code ("KP   ")
 *   1:  Office/BSP ID ("032")
 *   2:  Ticket number (11 digits, e.g. "01112540547")
 *   3:  Conjunction number indicator
 *   4:  Agent IATA number (padded)
 *   5:  Issue date (DDMMMYY format, e.g. "19DEC22")
 *   6:  Passenger name (padded ~30 chars)
 *   7:  PNR locator (6 chars)
 *   8:  Coupon mask / fare type code (e.g. "80", "20", spaces)
 *   9:  Reserved / blank
 *   10: Coupon count (e.g. "04", "02")
 *   11: Coupon indicator (e.g. "01")
 *   12: Validating carrier (2-char, e.g. "KP")
 *   13: Fare basis code (padded, e.g. "0073", "55  ")
 *   14: Additional fields / booking class indicators
 *   15+: Further fields (TODO: validate remaining fields)
 *
 * NOTE: The ticket number here is 11 digits (without airline check digit),
 *       i.e. it's the form-serial only portion.
 *
 * TODO: Fields beyond index 14 are uncertain. The "coupon mask" at field 8
 *       may encode which coupons are affected. The exact meaning of the
 *       numeric codes at fields 10-11 needs SABRE spec validation.
 */

import * as path from "node:path";
import type { PurgeVcrRecord, ParseSummary } from "../schemas/index.ts";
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
    if (trimmed.startsWith("H ") || trimmed.startsWith("T ")) continue;

    const fields = splitCsv(line);
    if (fields.length < 8) {
      if (trimmed) {
        errLogger.log(lineNum, line.slice(0, 80), `Insufficient fields: ${fields.length}`);
        errorCount++;
      }
      continue;
    }

    try {
      const carrier = (fields[0] ?? "").trim();
      const officeId = (fields[1] ?? "").trim();
      const ticketNumber = (fields[2] ?? "").trim();
      const conjunctionNumber = (fields[3] ?? "").trim();
      const agentIata = (fields[4] ?? "").trim();
      const issueDateRaw = (fields[5] ?? "").trim();
      const passengerName = (fields[6] ?? "").trim();
      const pnrLocator = (fields[7] ?? "").trim();
      const couponMask = (fields[8] ?? "").trim();
      const fareType = (fields[9] ?? "").trim();
      const couponCountRaw = (fields[10] ?? "").trim();
      const couponStatusRaw = (fields[11] ?? "").trim();
      const validatingCarrier = (fields[12] ?? "").trim();
      const fareBasis = (fields[13] ?? "").trim();

      if (!ticketNumber) {
        errLogger.log(lineNum, line.slice(0, 80), "Missing ticket number");
        errorCount++;
        continue;
      }

      const couponCount = couponCountRaw ? parseInt(couponCountRaw, 10) : null;

      const record: PurgeVcrRecord = {
        carrier,
        officeId,
        ticketNumber,
        conjunctionNumber,
        agentIata,
        issueDate: parseIataDate(issueDateRaw),
        passengerName,
        pnrLocator,
        couponMask,
        fareType,
        couponCount: isNaN(couponCount as number) ? null : couponCount,
        couponStatus: couponStatusRaw,
        validatingCarrier,
        fareBasis,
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
