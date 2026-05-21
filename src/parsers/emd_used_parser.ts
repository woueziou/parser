/*
 * EMD Used Parser — Electronic Miscellaneous Document (Used/Consumed)
 * ====================================================================
 * File identification: first line matches /^AKP.*EMD_USED/
 *
 * Record types (identified by char 0, or chars 0-1):
 *
 *   "A" — File Header
 *         pos  0: "A"
 *         pos  1- 2: carrier code ("KP")
 *         pos  3- 4: spaces
 *         pos  5-12: report date MMDDYYYY (e.g. "01312024")
 *         pos 13+:  "EMD_USED"
 *
 *   "B" — Batch Header (B1 through B7 observed in sample)
 *         pos  0: "B"
 *         pos  1: batch sub-type digit (1-7)
 *         pos  2- 3: spaces
 *         pos  4-11: batch date MMDDYYYY
 *         pos 12-14: station code IATA
 *
 *   "C" — EMD Data Record
 *         pos  0: "C"
 *         pos  1-13: EMD number (13 digits)
 *         pos 14:    coupon number
 *         pos 15-16: EMD type indicator (e.g. "C0")
 *         pos 17:    coupon count
 *         pos 18-19: carrier code
 *         pos 20-22: origin IATA
 *         pos 23-25: destination IATA
 *         pos 26-27: spaces
 *         pos 28-30: currency code
 *         pos 31:    amount indicator
 *         pos 32:    space
 *         pos 33:    fare indicator
 *         pos 34-45: spaces
 *         pos 46-48: fare calculation origin
 *         pos 49-50: spaces/carrier
 *         pos 51+:   fare construction string (origin/dest chain + amounts)
 *         pos ends with: <amount><currency>END
 *
 * TODO: The fare construction string within the "C" record has variable length.
 *       The exact positions of amount and currency after the END marker need
 *       further validation. The "C0", "C3", "C6" sub-types may have different layouts.
 *
 *   "DB" — Batch Counts
 *         pos  0- 1: "DB"
 *         pos  2- 3: sub-type
 *         pos  4-11: batch date MMDDYYYY
 *         pos 12-14: station code
 */

import * as path from "node:path";
import type { EmdUsedRecord, ParseSummary } from "../schemas/index.ts";
import {
  createLineReader,
  createErrorLogger,
  NdjsonWriter,
  extractField,
  parseIataDate,
  parseAmount,
} from "../utils/index.ts";

function parseEmdFareConstruction(fareStr: string): { amount: number | null; currency: string } {
  // Fare construction ends with: <number><CURRENCY>END
  // e.g. "ABJ KP X/LFW KP BJL80500XOF80500END"
  const m = fareStr.match(/(\d+)([A-Z]{3})END\s*$/);
  if (!m) return { amount: null, currency: "" };
  return { amount: parseAmount(m[1]!), currency: m[2]! };
}

export async function parse(inputPath: string, outputDir: string): Promise<ParseSummary> {
  const baseName = path.basename(inputPath);
  const outputFile = path.join(outputDir, baseName + ".ndjson");
  const errorFile = path.join(outputDir, baseName + ".errors.jsonl");

  const writer = new NdjsonWriter(outputFile);
  await writer.init();
  const errLogger = createErrorLogger(errorFile);

  let recordCount = 0;
  let errorCount = 0;

  let currentBatchType = "";
  let currentBatchDate: string | null = null;
  let currentStation = "";

  for await (const { line, lineNum } of createLineReader(inputPath)) {
    if (!line.trim()) continue;
    const ch0 = line[0] ?? "";
    const prefix2 = line.slice(0, 2);

    try {
      if (ch0 === "A") {
        continue; // file header
      }

      if (ch0 === "B" && prefix2 !== "DB") {
        currentBatchType = line[1] ?? "";
        const dateRaw = extractField(line, 4, 8); // MMDDYYYY
        if (dateRaw.length === 8) {
          const mo = dateRaw.slice(0, 2);
          const dy = dateRaw.slice(2, 4);
          const yr = dateRaw.slice(4, 8);
          currentBatchDate = parseIataDate(`${yr}-${mo}-${dy}`);
        }
        currentStation = extractField(line, 12, 3);
        continue;
      }

      if (prefix2 === "DB") continue;

      if (ch0 === "C") {
        const emdNumber = extractField(line, 1, 13);
        const couponNumber = line[14] ?? "1";
        const emdType = extractField(line, 15, 2);
        const couponCount = line[17] ?? "1";
        const carrier = extractField(line, 18, 2);
        const origin = extractField(line, 20, 3);
        const destination = extractField(line, 23, 3);
        const currency = extractField(line, 28, 3);

        // Fare construction starts after position 33
        const fareConstruction = line.slice(33).trim();
        const { amount, currency: amtCurrency } = parseEmdFareConstruction(fareConstruction);

        if (!emdNumber.match(/^\d{13}$/)) {
          errLogger.log(lineNum, line.slice(0, 60), `Invalid EMD number: "${emdNumber}"`);
          errorCount++;
          continue;
        }

        const record: EmdUsedRecord = {
          emdNumber,
          couponNumber,
          emdType,
          couponCount,
          carrier,
          origin,
          destination,
          currency,
          fareConstruction: fareConstruction.slice(0, 100),
          amount,
          amountCurrency: amtCurrency || currency,
          batchNumber: currentBatchType,
          processingDate: currentBatchDate,
          station: currentStation,
        };

        writer.write(record);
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
