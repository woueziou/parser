/*
 * Fee Override Parser — Fee Override CSV
 * ========================================
 * File identification: first 4 lines are column headers containing "Host", "Carrier", "Code"
 * and include "Override" in the headers.
 *
 * CSV structure:
 *   Lines 1-4: Multi-row column header (4 rows forming column names)
 *   Line 5:    File metadata row: "KP,H,<date>,<time>,..."
 *   Lines 6+:  Data rows: "KP,D,<tcn>,<pnr>,<passenger>,<fqtv_carrier>,<fqtv_num>,..."
 *
 * Column order (0-based after CSV split):
 *   0:  Host Carrier Code ("KP")
 *   1:  Detail Code (H or D)
 *   2:  Transaction Control Number
 *   3:  PNR Locator
 *   4:  Passenger Name
 *   5:  FQTV Carrier
 *   6:  FQTV Number
 *   7:  FQTV Tier Type
 *   8:  Ticket Number
 *   9:  Override Code
 *   10: Override Reason Description
 *   11+: Additional fields (Override Type, etc. — TODO: validate)
 *
 * TODO: Fields 11+ need validation against SABRE fee override spec.
 *       The "Override Type" and additional columns may vary by override reason.
 */

import * as path from "node:path";
import type { FeeOvrdRecord, ParseSummary } from "../schemas/index.ts";
import {
  createLineReader,
  createErrorLogger,
  NdjsonWriter,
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
    if (lineNum <= 4) continue; // skip 4-row column header block

    const fields = splitCsv(line);
    if (fields.length < 2) continue;

    const detailCode = (fields[1] ?? "").trim();

    if (!detailCode || detailCode === "H") continue;

    if (detailCode !== "D") {
      if (line.trim()) {
        errLogger.log(lineNum, line.slice(0, 80), `Unknown detail code: "${detailCode}"`);
        errorCount++;
      }
      continue;
    }

    try {
      const record: FeeOvrdRecord = {
        hostCarrier: (fields[0] ?? "").trim(),
        detailCode,
        transactionControlNumber: (fields[2] ?? "").trim(),
        pnrLocator: (fields[3] ?? "").trim(),
        passengerName: (fields[4] ?? "").trim(),
        fqtvCarrier: (fields[5] ?? "").trim(),
        fqtvNumber: (fields[6] ?? "").trim(),
        fqtvTierType: (fields[7] ?? "").trim(),
        ticketNumber: (fields[8] ?? "").trim(),
        overrideCode: (fields[9] ?? "").trim(),
        overrideReasonDescription: (fields[10] ?? "").trim(),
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
