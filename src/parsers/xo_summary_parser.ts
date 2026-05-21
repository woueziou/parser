/*
 * XO Summary Parser — Exchange Order Summary (Free-Form Text)
 * ============================================================
 * File identification: first line starts with "TCN="
 *
 * Each transaction block is delimited by a line starting with "TCN=".
 * The block contains free-form text lines parsed by pattern matching.
 *
 * Block structure:
 *   Line 1: "TCN=<tcn>   TRANSACTION TYPE: <type>   REFUND REFERENCE: <ref>   STATION: <station>"
 *   Line 2: " XO INFORMATION ON SURRENDERED TICKETS/VOUCHERS/MCO/ETC."
 *   Line 3: "  ISK TYPE  SCRN DB OR TYPE  EXCH DOC  CPNS  NON-FLT AMT VAR AMT  ISSDATE"
 *   Lines:  "    N <type> / <scrn> <db>  <docnum>  <cpns>             <date>"
 *   Lines:  "    N BOXES- 1: <code> <amt> <cur> (PD) ..."
 *   Lines:  "       TAX-  N: <code> <amt> <cur> ..."
 *   Lines:  "    N FARE- <cur>/ <amt>  TAX- <cur>/ <amt>  TOTAL- <cur>/ <amt>"
 *   Lines:  "    N N CPN- <cpn>  <status>  <carrier>  <flt#>  <class>  <date>  <time>  <orig> <arr> <indicator> <dest> <farebasis>"
 *   Lines:  "TAX DIFF- NEW: <code> <amt> <cur>  EXCH: <amt> <cur>  DIFF: <amt> <cur> (USE)"
 *
 * TODO: Some line formats in xo_summary are highly variable. The exact spacing
 *       and column alignment shifts based on currency code width and amount magnitude.
 *       Pattern matching is used throughout; positional parsing is not reliable here.
 */

import * as path from "node:path";
import type { XoSummaryRecord, XoSurrenderedDoc, XoTaxDiff, XoSummaryCoupon, ParseSummary } from "../schemas/index.ts";
import {
  createLineReader,
  createErrorLogger,
  NdjsonWriter,
  parseIataDate,
  parseAmount,
} from "../utils/index.ts";

function parseTcnLine(line: string): Pick<XoSummaryRecord, "tcn" | "transactionType" | "refundReference" | "station"> | null {
  const tcnMatch = line.match(/TCN=(\S+)/);
  const typeMatch = line.match(/TRANSACTION TYPE:\s*(\S+)/);
  const refMatch = line.match(/REFUND REFERENCE:\s*(\S+\s+\S+)/);
  const stationMatch = line.match(/STATION:\s*(\S+)/);
  if (!tcnMatch) return null;
  return {
    tcn: tcnMatch[1]!.trim(),
    transactionType: typeMatch?.[1]?.trim() ?? "",
    refundReference: refMatch?.[1]?.trim() ?? "",
    station: stationMatch?.[1]?.trim() ?? "",
  };
}

function parseSurrenderedDocLine(line: string): XoSurrenderedDoc | null {
  // Pattern: "    N <type> / <scrn>  <db>  <docnum>  <cpns>  <issdate>"
  const m = line.match(/^\s+(\d+)\s+(\S+)\s*\/\s*(\d+)\s+(\S+)\s+(\S{10,})\s+(\S+)/);
  if (!m) return null;
  return {
    iskNumber: parseInt(m[1]!, 10),
    docType: m[2]!.trim(),
    screenCode: m[3]!.trim(),
    dbOrNonDb: m[4]!.trim(),
    exchangeDocNumber: m[5]!.trim(),
    coupons: m[6]!.trim(),
    issueDate: null,
    fare: null,
    fareCurrency: "",
    tax: null,
    taxCurrency: "",
    total: null,
    totalCurrency: "",
  };
}

function parseFareLine(
  line: string,
  doc: XoSurrenderedDoc
): void {
  // "    N FARE- XOF/ 109800 () (109800)  TAX- XOF/ 208600 () (208600)  TOTAL- XOF/ 0 () (NO ADC)"
  const fareM = line.match(/FARE-\s+(\w+)\s*\/\s*([\d.]+)/);
  const taxM = line.match(/TAX-\s+(\w+)\s*\/\s*([\d.]+)/);
  const totalM = line.match(/TOTAL-\s+(\w+)\s*\/\s*([\d.]+)/);
  if (fareM) { doc.fare = parseAmount(fareM[2]!); doc.fareCurrency = fareM[1]!; }
  if (taxM) { doc.tax = parseAmount(taxM[2]!); doc.taxCurrency = taxM[1]!; }
  if (totalM) { doc.total = parseAmount(totalM[2]!); doc.totalCurrency = totalM[1]!; }
}

function parseIssueDateLine(line: string, doc: XoSurrenderedDoc): void {
  // Issue date appears in the isk line after the coupons field
  const dateM = line.match(/(\d{2}[A-Z]{3}\d{2,4})\s*$/);
  if (dateM) doc.issueDate = parseIataDate(dateM[1]!);
}

function parseTaxDiffLine(line: string): XoTaxDiff | null {
  // "TAX DIFF- NEW: YQF 0 XOF ()  EXCH: 2600 XOF ()  DIFF: -2600 XOF (USE)"
  const codeM = line.match(/NEW:\s+(\w+)\s+([\d.]+)\s+(\w+)/);
  const exchM = line.match(/EXCH:\s+([\d.]+)\s+(\w+)/);
  const diffM = line.match(/DIFF:\s+(-?[\d.]+)\s+(\w+)/);
  const useM = line.match(/\((\w+)\)/g);
  if (!codeM) return null;
  return {
    taxCode: codeM[1]!,
    newAmount: parseAmount(codeM[2]!),
    newCurrency: codeM[3]!,
    exchangeAmount: exchM ? parseAmount(exchM[1]!) : null,
    exchangeCurrency: exchM?.[2] ?? "",
    diffAmount: diffM ? parseAmount(diffM[1]!) : null,
    diffCurrency: diffM?.[2] ?? "",
    useOrAdd: useM?.[useM.length - 1]?.replace(/[()]/g, "") ?? "",
  };
}

function parseCouponLine(line: string): XoSummaryCoupon | null {
  // "    1 1 CPN- 1  UNFLOWN KP  46 KP  46  Q 28FEB23  430P OUA  635P OK NIM QXPX3M"
  const m = line.match(/^\s+(\d+)\s+(\d+)\s+CPN-\s+(\d+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\d{2}[A-Z]{3}\d{2})\s+(\S+)\s+([A-Z]{3})\s+(\S+)\s+(\S+)\s+([A-Z]{3})\s+(\S+)/);
  if (!m) return null;
  return {
    iskNumber: parseInt(m[1]!, 10),
    cpnNumber: parseInt(m[3]!, 10),
    status: m[4]!,
    carrier: m[5]!,
    flightNumber: m[6]!,
    bookingClass: m[8]!,
    departureDate: parseIataDate(m[9]!),
    departureTime: m[10]!,
    origin: m[11]!,
    arrivalTime: m[12]!,
    indicator: m[13]!,
    destination: m[14]!,
    fareBasis: m[15]!,
  };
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

  let current: XoSummaryRecord | null = null;
  let currentDoc: XoSurrenderedDoc | null = null;

  function flushRecord(): void {
    if (current) {
      if (currentDoc) {
        current.surrenderedDocuments.push(currentDoc);
        currentDoc = null;
      }
      writer.write(current);
      recordCount++;
      current = null;
    }
  }

  for await (const { line, lineNum } of createLineReader(inputPath)) {
    try {
      if (line.startsWith("TCN=")) {
        flushRecord();
        const header = parseTcnLine(line);
        if (!header) {
          errLogger.log(lineNum, line.slice(0, 80), "Could not parse TCN header");
          errorCount++;
          continue;
        }
        current = { ...header, surrenderedDocuments: [], taxDifferences: [], coupons: [] };
        continue;
      }

      if (!current) continue;

      // Surrendered doc lines: start with spaces + digit + space + TYPE
      if (/^\s{2,4}\d\s+[A-Z]/.test(line) && !line.includes("CPN-")) {
        const doc = parseSurrenderedDocLine(line);
        if (doc) {
          if (currentDoc) current.surrenderedDocuments.push(currentDoc);
          currentDoc = doc;
          parseIssueDateLine(line, doc);
        } else if (line.includes("FARE-")) {
          if (currentDoc) parseFareLine(line, currentDoc);
        }
        continue;
      }

      if (line.includes("FARE-") && line.includes("TAX-") && line.includes("TOTAL-")) {
        if (currentDoc) parseFareLine(line, currentDoc);
        continue;
      }

      if (line.startsWith("TAX DIFF-")) {
        const diff = parseTaxDiffLine(line);
        if (diff) current.taxDifferences.push(diff);
        continue;
      }

      if (line.includes("CPN-")) {
        const cpn = parseCouponLine(line);
        if (cpn) current.coupons.push(cpn);
        continue;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errLogger.log(lineNum, line.slice(0, 80), `Parse error: ${msg}`);
      errorCount++;
    }
  }

  flushRecord();

  await writer.close();
  await errLogger.flush();

  return { inputFile: inputPath, recordCount, errorCount, outputFile, errorFile };
}
