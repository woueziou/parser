/*
 * Flown VCR Parser — Flown Value Coupon Record (Fixed-Width)
 * ===========================================================
 * Handles both "FLOWN VCR" and "FLOWN VCR EXCEPTION" files.
 * File identification: first line matches /^AKP.*FLOWN VCR/
 *
 * Record types (identified by char 0):
 *
 *   "A" — File Header
 *         pos  0: "A"
 *         pos  1- 2: carrier code (e.g. "KP")
 *         pos  3- 4: spaces
 *         pos  5-12: report date DDMMYYYY (e.g. "02012024")
 *         pos 13+:  report type title ("FLOWN VCR" or "FLOWN VCR EXCEPTION")
 *
 *   "B" — Batch Header
 *         pos  0: "B"
 *         pos  1- 3: batch number (3 digits, e.g. "001")
 *         pos  4- 5: batch sub-sequence
 *         pos  6-13: processing date DDMMYYYY
 *         pos 14-16: processing station IATA
 *
 *   "C" — Coupon Data Record
 *         pos  0: "C"
 *         pos  1-13: ticket number (13 digits)
 *         pos 14:    coupon number (single digit)
 *         pos 15-17: batch number (3 digits, repeat)
 *         pos 18-25: processing date DDMMYYYY
 *         pos 26-28: processing station
 *         pos 29-31: spaces
 *         pos 32-34: destination station IATA
 *         pos 35-37: spaces
 *         pos 38-39: booking class indicator (e.g. "YH", "YL", "NN")
 *         pos 40: space
 *         pos 41-50: fare basis code (10 chars, e.g. "HXPX3M    ")
 *         pos 51-60: spaces/reserved
 *         pos 61-90: fare calculation route (origin/X/stop/destination chain)
 *         pos 91-95: spaces
 *         pos 96-97: carrier code (e.g. "KP")
 *         pos 98-99: spaces
 *         pos 100-107: agent code (e.g. "00101410")
 *         pos 108: space
 *         pos 109+: passenger name (30 chars)
 *         pos 139+: spaces + carrier code (repeat)
 *
 *   "DB" — Batch Counts/Totals (2 chars)
 *         pos  0- 1: "DB"
 *         pos  2- 6: batch number + type indicator
 *         pos  7-13: processed coupon count
 *
 * TODO: Positions 61-90 (fare calc route) need exact validation —
 *       the format encodes origin/stopover/destination IATA codes
 *       with "X/" prefix for stopovers and connection points.
 *       Exact width of each sub-field is uncertain.
 */

import * as path from "node:path";
import type { FlownVcrCoupon, ParseSummary } from "../schemas/index.ts";
import {
  createLineReader,
  createErrorLogger,
  NdjsonWriter,
  extractField,
  parseIataDate,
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
  let isException = false;
  let currentBatchNumber = "";
  let currentProcessingDate: string | null = null;
  let currentStation = "";

  for await (const { line, lineNum } of createLineReader(inputPath)) {
    if (!line.trim()) continue;
    const ch0 = line[0] ?? "";
    const prefix2 = line.slice(0, 2);

    try {
      if (ch0 === "A") {
        isException = line.includes("EXCEPTION");
        continue;
      }

      if (ch0 === "B" && prefix2 !== "DB") {
        currentBatchNumber = extractField(line, 1, 3);
        const dateRaw = extractField(line, 6, 8); // DDMMYYYY
        // Convert DDMMYYYY -> parse as DD + MM + YYYY
        if (dateRaw.length === 8) {
          const day = dateRaw.slice(0, 2);
          const mon = dateRaw.slice(2, 4);
          const yr = dateRaw.slice(4, 8);
          currentProcessingDate = parseIataDate(`${yr}-${mon}-${day}`) ?? null;
        }
        currentStation = extractField(line, 14, 3);
        continue;
      }

      if (prefix2 === "DB") continue; // batch counts

      if (ch0 === "C") {
        const ticketNumber = extractField(line, 1, 13);
        const couponNumber = parseInt(line[14] ?? "0", 10);
        const batchRef = extractField(line, 15, 3);
        const batchDateRaw = extractField(line, 18, 8);
        let batchDate: string | null = null;
        if (batchDateRaw.length === 8) {
          const d = batchDateRaw.slice(0, 2);
          const m = batchDateRaw.slice(2, 4);
          const y = batchDateRaw.slice(4, 8);
          batchDate = parseIataDate(`${y}-${m}-${d}`);
        }
        const station = extractField(line, 26, 3) || currentStation;
        const destination = extractField(line, 32, 3);
        const bookingClass = extractField(line, 38, 2);
        const fareBasis = extractField(line, 41, 10);
        const fareCalcRoute = extractField(line, 61, 30);
        const carrier = extractField(line, 96, 2);
        const agentCode = extractField(line, 100, 8);
        const passengerName = extractField(line, 109, 30);

        if (!ticketNumber.match(/^\d{13}$/)) {
          errLogger.log(lineNum, line.slice(0, 60), `Invalid ticket number: "${ticketNumber}"`);
          errorCount++;
          continue;
        }

        const coupon: FlownVcrCoupon = {
          ticketNumber,
          couponNumber: isNaN(couponNumber) ? 1 : couponNumber,
          batchNumber: batchRef || currentBatchNumber,
          processingDate: batchDate ?? currentProcessingDate,
          station,
          destination,
          bookingClass,
          fareBasis,
          fareCalcRoute,
          carrier,
          agentCode,
          passengerName,
          isException,
        };

        writer.write(coupon);
        recordCount++;
      }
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
