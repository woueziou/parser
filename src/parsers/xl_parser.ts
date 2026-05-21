/*
 * SABRE BSP XL Parser
 * ===================
 *
 * Source format
 * -------------
 * - File type: fixed-width text
 * - Record length: 4096 characters after line terminators are stripped by the
 *   streaming reader
 * - Record discriminator: positions 1-2 (1-based)
 *   - "A " = file header
 *   - "XL" = ticket detail record
 *   - "Z " = file trailer
 *
 * Confirmed XL detail positions below are derived from the reference note and
 * repeated inspection of real `files/xl` samples. Positions are 1-based.
 *
 * High-confidence fixed fields
 * ----------------------------
 * 1-2     Record type                      ("XL")
 * 24-28   Batch identifier                 (example: L413B)
 * 29-36   Batch processing date            (YYYYMMDD)
 * 37-38   Validating carrier               (example: ET, EK, HR)
 * 39-52   Document number                  (14 chars)
 * 53-54   Document qualifier               (example: IT, DT, " T")
 * 55-64   Source reference                 (10 chars)
 * 66-78   Ticket reference                 (13 chars)
 * 79-84   PNR locator                      (6 chars)
 * 85-124  Passenger name                   (40 chars)
 * 125-398 Fare construction / routing      (semi-structured text block)
 * 399-520 Financial summary block          (semi-structured fixed zone)
 * 701-900 Restriction / endorsement block  (semi-structured fixed zone)
 * 904-920 Agency name
 * 921-943 Agency city / station text
 * 944-945 Reporting carrier
 * 947-949 Reporting currency
 * 967-974 Reporting reference
 * 994-1002 Base fare amount+currency
 * 1016-1026 Equivalent fare amount+currency (sometimes blank)
 * 1040-1048 Tax amount
 * 1061-1069 Total amount
 * 3100-4067 Coupon detail area
 *
 * Coupon detail area
 * ------------------
 * - The tail of the line contains up to four coupon slots.
 * - The slot cadence is fixed enough to segment the tail, but the content
 *   inside each slot has optional prefixes.
 * - The parser therefore keeps fixed slot boundaries and then applies a
 *   strict anchored pattern inside each slot.
 *
 * Guardrails
 * ----------
 * - Fields that are not strongly supported by the samples are preserved as raw
 *   normalized blocks instead of being forced into speculative schema fields.
 * - Any malformed line is written to the per-file error log with its line
 *   number and reason.
 */

import * as path from "node:path";
import type {
  MonetaryValue,
  ParseSummary,
  ParserDirectories,
  XlCoupon,
  XlFileHeader,
  XlFileTrailer,
  XlRecord,
} from "../schemas/index.ts";
import type { ParserModule } from "./types.ts";
import {
  EventLogger,
  JsonArrayWriter,
  JsonLinesWriter,
  buildErrorLogEntry,
  createLineReader,
  ensureDirectory,
  extractField,
  normalizeWhitespace,
  parseAmountCurrency,
  parseIataDate,
  parseIataDayMonthWithContext,
  parseNumber,
  parseSixDigitTime,
  parseYYYYMMDD,
} from "../utils/index.ts";

const XL_RECORD_LENGTH = 4096;
const COUPON_AREA_START = 3099;
const COUPON_SLOT_LENGTH = 242;
const COUPON_SLOT_COUNT = 4;

interface CouponParseResult {
  coupons: XlCoupon[];
  warnings: string[];
}

function parseHeader(line: string): XlFileHeader {
  const match = /^A DATE=(\d{8})\s+TIME=(\d{6})/.exec(line);
  const generationDateToken = match?.[1] ?? null;
  const generationTimeToken = match?.[2] ?? null;

  return {
    raw: line,
    generationDate: generationDateToken ? parseYYYYMMDD(generationDateToken) : null,
    generationTime: generationTimeToken ? parseSixDigitTime(generationTimeToken) : null,
  };
}

function parseTrailer(line: string): XlFileTrailer {
  const match = /^Z XL RECORD COUNT=(\d+)\s+FILE RECORD COUNT=(\d+)/.exec(line.trimEnd());
  const xlRecordCountToken = match?.[1] ?? null;
  const fileRecordCountToken = match?.[2] ?? null;

  return {
    raw: line,
    xlRecordCount: xlRecordCountToken ? Number(xlRecordCountToken) : null,
    fileRecordCount: fileRecordCountToken ? Number(fileRecordCountToken) : null,
  };
}

function parseCouponSlots(line: string, contextDate: string | null): CouponParseResult {
  const coupons: XlCoupon[] = [];
  const warnings: string[] = [];

  const couponPattern =
    /^\s*(\d)\s+(?:(\S{13})\s*)?([A-Z]{3})\s{2}([A-Z]{3})\s{2}([A-Z0-9]{2})\s([A-Z0-9 ]{4})\s([A-Z])\s(\d{2}[A-Z]{3})(\d{3,4}[AP ]?)\s*([0-9]{2}[A-Z0-9/]{5,15})/;

  for (let slotIndex = 0; slotIndex < COUPON_SLOT_COUNT; slotIndex += 1) {
    const start = COUPON_AREA_START + slotIndex * COUPON_SLOT_LENGTH;
    const slot = line.slice(start, start + COUPON_SLOT_LENGTH);
    if (!slot.trim()) {
      continue;
    }

    const match = couponPattern.exec(slot);
    if (!match) {
      warnings.push(`Coupon slot ${slotIndex + 1} could not be parsed`);
      continue;
    }

    const statusFlagMatch = /\s([A-Z])\s*$/.exec(slot.trimEnd());
    const couponNumberToken = match[1];
    const origin = match[3];
    const destination = match[4];
    const carrier = match[5];
    const flightNumber = match[6];
    const bookingClass = match[7];
    const departureDateToken = match[8];
    const departureTimeRaw = match[9];
    const fareBasis = match[10];
    const statusFlag = statusFlagMatch?.[1] ?? null;

    if (
      !couponNumberToken ||
      !origin ||
      !destination ||
      !carrier ||
      !flightNumber ||
      !bookingClass ||
      !departureDateToken ||
      !departureTimeRaw ||
      !fareBasis
    ) {
      warnings.push(`Coupon slot ${slotIndex + 1} matched partially`);
      continue;
    }

    coupons.push({
      couponNumber: Number(couponNumberToken),
      connectionReference: match[2] ? match[2].trim() : null,
      origin: origin.trim(),
      destination: destination.trim(),
      carrier: carrier.trim(),
      flightNumber: flightNumber.trim(),
      bookingClass: bookingClass.trim(),
      departureDate: parseIataDayMonthWithContext(departureDateToken, contextDate),
      departureTimeRaw: departureTimeRaw.trim(),
      fareBasis: fareBasis.trim(),
      statusFlag,
      rawBlock: slot.trimEnd(),
    });
  }

  return { coupons, warnings };
}

function parseStrictAmount(line: string, start: number, length: number): MonetaryValue | null {
  return parseAmountCurrency(line.slice(start, start + length));
}

function parseDetailRecord(
  line: string,
  lineNumber: number,
  sourceFile: string,
  header: XlFileHeader | null,
): { record: XlRecord; couponWarnings: string[] } {
  const batchId = extractField(line, 23, 5);
  const batchProcessingDate = parseYYYYMMDD(extractField(line, 28, 8));
  const validatingCarrier = extractField(line, 36, 2);
  const documentNumber = extractField(line, 38, 14);
  const documentQualifier = extractField(line, 52, 2);
  const sourceReference = extractField(line, 54, 10);
  const ticketReference = extractField(line, 65, 13);
  const pnrLocator = extractField(line, 78, 6);
  const passengerName = normalizeWhitespace(line.slice(84, 124));

  if (!batchId) {
    throw new Error("Missing batch identifier");
  }
  if (!documentNumber) {
    throw new Error("Missing document number");
  }
  if (!passengerName) {
    throw new Error("Missing passenger name");
  }

  const fareConstruction = normalizeWhitespace(line.slice(124, 398));
  const financialSummaryBlock = normalizeWhitespace(line.slice(398, 520));
  const restrictionBlock = normalizeWhitespace(line.slice(700, 900));
  const agencyAccountingBlock = normalizeWhitespace(line.slice(903, 1069));
  const agencyName = normalizeWhitespace(line.slice(903, 920));
  const agencyCityValue = normalizeWhitespace(line.slice(920, 943));
  const reportingCarrierValue = extractField(line, 943, 2);
  const reportingCurrencyValue = extractField(line, 946, 3);
  const reportingReferenceValue = extractField(line, 966, 8);
  const ticketIssueDate = parseIataDate(line.slice(449, 457));
  const couponDateContext = ticketIssueDate ?? batchProcessingDate;

  const { coupons, warnings } = parseCouponSlots(line, couponDateContext);

  return {
    record: {
      sourceFile,
      fileType: "xl",
      recordType: "XL",
      lineNumber,
      generationDate: header?.generationDate ?? null,
      generationTime: header?.generationTime ?? null,
      batchId,
      batchProcessingDate,
      validatingCarrier,
      documentNumber,
      documentQualifier,
      sourceReference,
      ticketReference,
      pnrLocator,
      passengerName,
      fareConstruction,
      financialSummaryBlock,
      restrictionBlock,
      agencyAccountingBlock,
      agencyName,
      agencyCity: agencyCityValue || null,
      reportingCarrier: reportingCarrierValue || null,
      reportingCurrency: reportingCurrencyValue || null,
      reportingReference: reportingReferenceValue || null,
      baseFare: parseStrictAmount(line, 993, 9),
      equivalentFare: parseStrictAmount(line, 1015, 11),
      taxAmount: parseNumber(line.slice(1039, 1048)),
      totalAmount: parseNumber(line.slice(1060, 1069)),
      ticketIssueDate,
      coupons,
      rawLine: line,
    },
    couponWarnings: warnings,
  };
}

export const xlParser: ParserModule = {
  parserId: "xl",

  matchesFileName(fileName: string): boolean {
    return fileName.toLowerCase().includes("_xl_");
  },

  matchesHeader(firstLine: string): boolean {
    return firstLine.startsWith("A DATE=");
  },

  async parse(inputPath: string, directories: ParserDirectories): Promise<ParseSummary> {
    await ensureDirectory(directories.outputDir);
    await ensureDirectory(directories.logsDir);

    const startedAt = new Date();
    const sourceFile = path.basename(inputPath);
    const outputPath = path.join(directories.outputDir, `${sourceFile}.json`);
    const errorLogPath = path.join(directories.logsDir, `${sourceFile}.errors.jsonl`);
    const eventLogPath = path.join(directories.logsDir, `${sourceFile}.events.jsonl`);

    const recordWriter = new JsonArrayWriter<XlRecord>(outputPath);
    const errorWriter = new JsonLinesWriter<ReturnType<typeof buildErrorLogEntry>>(errorLogPath);
    const eventLogger = new EventLogger(eventLogPath);

    let recordsProcessed = 0;
    let recordsWritten = 0;
    let errorsWritten = 0;
    let ignoredLines = 0;
    let header: XlFileHeader | null = null;
    let trailer: XlFileTrailer | null = null;

    await eventLogger.info("PARSER_START", "Started XL parsing", {
      inputPath,
      outputPath,
      errorLogPath,
      eventLogPath,
    });

    try {
      for await (const { line, lineNumber } of createLineReader(inputPath)) {
        if (!line) {
          continue;
        }

        const recordType = line.slice(0, 2);

        if (recordType === "A ") {
          header = parseHeader(line);
          await eventLogger.info("HEADER_DETECTED", "Parsed XL header", {
            lineNumber,
            generationDate: header.generationDate,
            generationTime: header.generationTime,
          });
          continue;
        }

        if (recordType === "Z ") {
          trailer = parseTrailer(line);
          await eventLogger.info("TRAILER_DETECTED", "Parsed XL trailer", {
            lineNumber,
            xlRecordCount: trailer.xlRecordCount,
            fileRecordCount: trailer.fileRecordCount,
          });
          continue;
        }

        if (recordType !== "XL") {
          ignoredLines += 1;
          errorsWritten += 1;
          await errorWriter.write(
            buildErrorLogEntry(lineNumber, recordType.trim() || "??", "Unsupported record type", line),
          );
          await eventLogger.warn("UNSUPPORTED_RECORD", "Ignored unsupported record", {
            lineNumber,
            recordType: recordType.trim() || "??",
          });
          continue;
        }

        recordsProcessed += 1;

        if (line.length !== XL_RECORD_LENGTH) {
          ignoredLines += 1;
          errorsWritten += 1;
          await errorWriter.write(
            buildErrorLogEntry(
              lineNumber,
              "XL",
              `Unexpected line length: ${line.length}, expected ${XL_RECORD_LENGTH}`,
              line,
            ),
          );
          continue;
        }

        try {
          const { record, couponWarnings } = parseDetailRecord(line, lineNumber, sourceFile, header);
          await recordWriter.write(record);
          recordsWritten += 1;

          for (const warning of couponWarnings) {
            await eventLogger.warn("COUPON_PARSE_WARNING", warning, {
              lineNumber,
              documentNumber: record.documentNumber,
            });
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          ignoredLines += 1;
          errorsWritten += 1;
          await errorWriter.write(buildErrorLogEntry(lineNumber, "XL", message, line));
        }
      }

      if (!header) {
        await eventLogger.warn("HEADER_MISSING", "XL header was not found before detail records");
      }

      if (trailer && trailer.xlRecordCount !== null && trailer.xlRecordCount !== recordsWritten) {
        await eventLogger.warn("TRAILER_RECORD_MISMATCH", "Trailer XL record count does not match parsed records", {
          trailerCount: trailer.xlRecordCount,
          parsedCount: recordsWritten,
        });
      }

      await eventLogger.info("PARSER_COMPLETE", "Completed XL parsing", {
        recordsProcessed,
        recordsWritten,
        errorsWritten,
        ignoredLines,
      });
    } finally {
      await recordWriter.close();
      await errorWriter.close();
      await eventLogger.close();
    }

    const finishedAt = new Date();

    return {
      parserId: "xl",
      inputPath,
      outputPath,
      errorLogPath,
      eventLogPath,
      recordsProcessed,
      recordsWritten,
      errorsWritten,
      ignoredLines,
      startedAt: startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
      durationMs: finishedAt.getTime() - startedAt.getTime(),
      header,
      trailer,
    };
  },
};
