/*
 * XO CSV Parser — Exchange Orders (CSV Format)
 * =============================================
 * File identification: header rows contain "TRANSACTION" and "TICKET" column labels
 *
 * CSV structure:
 *   Lines 1-3: Multi-line column header (3 rows that together form column names)
 *   Line 4:    File metadata row — detail code "H": KP,H,<date>,<time>,...
 *   Lines 5+:  Data rows — detail code "D": KP,D,<tcn>,<ticket>,<type>,...
 *
 * Column order (0-based field index after splitting by comma):
 *   0:  Host Carrier Code
 *   1:  Detail Code (H=header, D=data)
 *   2:  Transaction Control Number
 *   3:  Ticket/Document Number
 *   4:  Transaction Type (R=refund, X=exchange, V=void, etc.)
 *   5:  Exchange Document Type (FLIGHT, MCO, etc.)
 *   6:  Screen Code
 *   7:  Database or Non-Database indicator
 *   8:  Exchange Document Number (original ticket)
 *   9:  Coupons (coupon numbers string, e.g. "12" = coupons 1 and 2)
 *   10: Additional Documents Exist (Y/N)
 *   11: New Ticket Issue Date (DDMMMYY)
 *   12: New Fare Amount
 *   13: New Fare Currency
 *   14: New Equivalent Amount
 *   15: New Equivalent Currency
 *   16: New Tax Amount
 *   17: New Tax Currency
 *   18: New Total Amount
 *   19: New Total Currency
 *   20: Exchange Document Fare
 *   21: Exchange Fare Currency
 *   22: Exchange Equivalent Amount
 *   23: Exchange Equivalent Currency
 *   24: Exchange Total Tax
 *   25: Exchange Total Tax Currency
 *   26: Exchange Total
 *   27: Exchange Total Currency
 *   28: Fare Difference Amount
 *   29: Fare Difference Currency
 *   30: Tax Difference Amount
 *   31: Tax Difference Currency
 *   32: Total Difference Amount
 *   33: Total Difference Currency
 *   34: Change Fee Amount
 *   35: Change Fee Currency
 *   36: Other Fee Amount
 *   37: Other Fee Currency
 *   38: Grand Total Amount
 *   39: Grand Total Currency
 *   40: Employee Home City
 *   41: Employee Agent Sine
 *   42: Station Number
 *   43: Station Code
 *   44: PNR Locator
 *   45: Overage/Shortage Type
 *   46: Overage/Shortage Amount
 *   47: Overage/Shortage Currency
 *   (remaining fields: exchange/converted NRF amounts — TODO: validate exact mapping)
 *
 * TODO: Fields beyond index 47 (NRF amounts, converted amounts) need validation
 *       against the SABRE XO CSV spec. Field count exceeds 70 columns.
 */

import * as path from "node:path";
import type { XoCsvRecord, ParseSummary } from "../schemas/index.ts";
import {
  createLineReader,
  createErrorLogger,
  NdjsonWriter,
  parseIataDate,
  parseAmount,
  splitCsv,
} from "../utils/index.ts";

function field(fields: string[], idx: number): string {
  return (fields[idx] ?? "").trim();
}

function numField(fields: string[], idx: number): number | null {
  const v = field(fields, idx);
  return v ? parseAmount(v) : null;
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
  let lineNum = 0;

  for await (const { line, lineNum: ln } of createLineReader(inputPath)) {
    lineNum = ln;
    if (ln <= 3) continue; // skip 3-row column headers

    const fields = splitCsv(line);
    if (fields.length < 2) continue;

    const detailCode = field(fields, 1);
    if (detailCode === "H") continue; // file metadata header row

    if (detailCode !== "D") {
      if (line.trim()) {
        errLogger.log(ln, line.slice(0, 80), `Unknown detail code: "${detailCode}"`);
        errorCount++;
      }
      continue;
    }

    try {
      if (fields.length < 20) {
        errLogger.log(ln, line.slice(0, 80), `Insufficient fields: got ${fields.length}`);
        errorCount++;
        continue;
      }

      const record: XoCsvRecord = {
        hostCarrier: field(fields, 0),
        transactionControlNumber: field(fields, 2),
        ticketNumber: field(fields, 3),
        transactionType: field(fields, 4),
        exchangeDocumentType: field(fields, 5),
        screenCode: field(fields, 6),
        dbOrNonDb: field(fields, 7),
        exchangeDocumentNumber: field(fields, 8),
        coupons: field(fields, 9),
        additionalDocumentsExist: field(fields, 10).toUpperCase() === "Y",
        newTicketIssueDate: parseIataDate(field(fields, 11)),
        newFareAmount: numField(fields, 12),
        newFareCurrency: field(fields, 13),
        newEquivalentAmount: numField(fields, 14),
        newEquivalentCurrency: field(fields, 15),
        newTaxAmount: numField(fields, 16),
        newTaxCurrency: field(fields, 17),
        newTotalAmount: numField(fields, 18),
        newTotalCurrency: field(fields, 19),
        exchangeFare: numField(fields, 20),
        exchangeFareCurrency: field(fields, 21),
        exchangeEquivalentAmount: numField(fields, 22),
        exchangeEquivalentCurrency: field(fields, 23),
        exchangeTotalTax: numField(fields, 24),
        exchangeTotalTaxCurrency: field(fields, 25),
        exchangeTotal: numField(fields, 26),
        exchangeTotalCurrency: field(fields, 27),
        fareDifference: numField(fields, 28),
        fareDifferenceCurrency: field(fields, 29),
        taxDifference: numField(fields, 30),
        taxDifferenceCurrency: field(fields, 31),
        totalDifference: numField(fields, 32),
        totalDifferenceCurrency: field(fields, 33),
        changeFee: numField(fields, 34),
        changeFeeCurrency: field(fields, 35),
        otherFee: numField(fields, 36),
        otherFeeCurrency: field(fields, 37),
        grandTotal: numField(fields, 38),
        grandTotalCurrency: field(fields, 39),
        homeCity: field(fields, 40),
        employeeAgentSine: field(fields, 41),
        stationNumber: field(fields, 42),
        stationCode: field(fields, 43),
        pnrLocator: field(fields, 44),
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
