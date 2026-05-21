/*
 * Fee Collection Parser — Fee Collection CSV
 * ===========================================
 * File identification: first 4 lines are column headers containing "Host", "Carrier", "Code"
 *
 * CSV structure:
 *   Lines 1-4: Multi-row column header (4 rows forming column names)
 *   Line 5:    File metadata row (detail code blank/"H"): "KP,H,<date>,<time>,..."
 *   Lines 6+:  Data rows (detail code "D"): "KP,D,<station>,<sine>,<date>,<msrdoc>,..."
 *
 * Column order (0-based after CSV split):
 *   0:  Host Carrier Code ("KP")
 *   1:  Detail Code (H or D)
 *   2:  Station Numeric
 *   3:  Employee Agent Sine
 *   4:  Date Collected (YYYYMMDD or MMDDYYYY)
 *   5:  MSR Document Number (form + serial)
 *   6:  Fee Amount Collected (USD or local currency)
 *   7:  Accounting Code
 *   8:  Station Code
 *   9:  Transaction Collected Method
 *   10: Transaction Control Number
 *   11: Home City
 *   12+: Additional fields (TODO: validate remaining)
 *
 * TODO: The currency of fee amounts (field 6) may be implicit (USD) or local —
 *       needs validation. The MSR document number format may vary by carrier.
 */

import * as path from "node:path";
import type { FeeCollRecord, ParseSummary } from "../schemas/index.ts";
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
  let lineNum = 0;

  for await (const { line, lineNum: ln } of createLineReader(inputPath)) {
    lineNum = ln;
    if (ln <= 4) continue; // skip 4-row column header block

    const fields = splitCsv(line);
    if (fields.length < 2) continue;

    const detailCode = (fields[1] ?? "").trim();

    // Header row (H) or blank detail
    if (!detailCode || detailCode === "H") continue;

    if (detailCode !== "D") {
      if (line.trim()) {
        errLogger.log(ln, line.slice(0, 80), `Unknown detail code: "${detailCode}"`);
        errorCount++;
      }
      continue;
    }

    try {
      const dateRaw = (fields[4] ?? "").trim();
      const feeAmtRaw = (fields[6] ?? "").trim();

      const record: FeeCollRecord = {
        hostCarrier: (fields[0] ?? "").trim(),
        detailCode,
        stationNumeric: (fields[2] ?? "").trim(),
        employeeAgentSine: (fields[3] ?? "").trim(),
        dateCollected: parseIataDate(dateRaw),
        msrDocumentNumber: (fields[5] ?? "").trim(),
        feeAmountCollected: feeAmtRaw ? parseAmount(feeAmtRaw) : null,
        accountingCode: (fields[7] ?? "").trim(),
        stationCode: (fields[8] ?? "").trim(),
        transactionMethod: (fields[9] ?? "").trim(),
        transactionControlNumber: (fields[10] ?? "").trim(),
        homeCity: (fields[11] ?? "").trim(),
        rawLine: line.slice(0, 200),
      };

      writer.write(record);
      recordCount++;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errLogger.log(ln, line.slice(0, 80), `Parse error: ${msg}`);
      errorCount++;
    }
  }

  await writer.close();
  await errLogger.flush();

  return { inputFile: inputPath, recordCount, errorCount, outputFile, errorFile };
}
