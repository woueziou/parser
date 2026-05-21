/*
 * ASR Parser — Agent Sales Report (BSP Fixed-Width)
 * ==================================================
 * File identification: first record starts with "BFH"
 *
 * Record types (identified by chars 0-2):
 *   BFH — File Header
 *         pos  0- 2: "BFH"
 *         pos  3-10: sequence number (8 digits)
 *         pos 11-12: record sequence within batch
 *         pos 13-14: report type (e.g. "01")
 *         pos 15-17: "ASR"
 *         pos 20-22: file type code
 *         pos 29-38: settlement period YYMMDDHHMM
 *
 *   BCH — Batch/Currency Header
 *         pos  0- 2: "BCH"
 *         pos  3-10: sequence number
 *         pos 13-14: format version
 *         pos 15-22: settlement date YYYYMMDD
 *         pos 23:    indicator
 *
 *   BOH — Batch/Office Header
 *         pos  0- 2: "BOH"
 *         pos  3-10: sequence number
 *         pos 11-12: batch sub-type
 *         pos 13-14: sub-sequence
 *         pos 15-22: agent IATA number (8 digits)
 *         pos 23-30: settlement date YYYYMMDD
 *         pos 31-36: location code (city/airport)
 *         pos 37-48: spaces
 *         pos 49-51: currency code (e.g. "ZAR")
 *         pos 52-57: issue date
 *         pos 58-65: system indicator
 *
 *   BKT — Ticket/Document Header
 *         pos  0- 2: "BKT"
 *         pos  3-10: sequence number
 *         pos 11-12: record type indicator
 *         pos 13-16: document type (e.g. "TKTE")
 *         pos 17-22: sub-indicator
 *         pos 23-30: agent IATA number
 *         pos 31-43: location/station
 *         pos 44-53: issue date YYYY-MM-DD
 *
 *   BKS — Sale/Tax Record (multiple per ticket)
 *         pos  0- 2: "BKS"
 *         pos  3-10: sequence number
 *         pos 11-12: record sub-type (24=fare line, 30=tax line, 39=total line, 46=endorsement, etc.)
 *         pos 13-20: settlement date YYYYMMDD
 *         pos 21-28: agent IATA number
 *         pos 29-42: ticket number (13 digits + check digit)
 *         pos 43-44: coupon numbers (e.g. "07")
 *         pos 45+:   fare/tax/amount data (varies by sub-type)
 *           sub-type 24: passenger name (30) + sale type (4) + origin (3) + dest (3) + ...
 *           sub-type 30: tax fields: amount (10) + "{"/sign + tax code (3) + ...
 *           sub-type 39: totals
 *           sub-type 46: endorsement text
 *
 *   BKI — Coupon/Itinerary Record
 *         pos  0- 2: "BKI"
 *         pos  3-10: sequence number
 *         pos 11-12: sub-type (63=coupon)
 *         pos 13-20: settlement date
 *         pos 21-28: agent IATA
 *         pos 29-42: ticket number
 *         pos 43-44: coupon numbers
 *         pos 45-46: coupon sequence
 *         pos 47-55: spaces
 *         pos 56-58: origin IATA
 *         pos 60-62: destination IATA
 *         pos 64-65: carrier code
 *         pos 66-69: flight number
 *         pos 70-72: spaces
 *         pos 73-74: booking class + indicator
 *         pos 75-80: departure date (DDMMM)
 *         pos 81-85: departure time (HHMM)
 *         pos 86+:   fare basis code
 *
 *   BAR — Audit Record
 *         pos  0- 2: "BAR"
 *         pos  3-10: sequence number
 *         pos 11-12: record sub-type
 *         pos 13-20: issue date YYYYMMDD
 *         pos 21-28: agent IATA
 *         pos 29-42: ticket number
 *         pos 43-44: coupon numbers
 *         pos 45-54: base fare amount (10 digits, "{" suffix = negative)
 *         pos 54-63: equiv fare amount
 *         pos 64+:   currency and other audit fields
 *
 *   BM* — Miscellaneous records (BMA, BMR, etc.) — logged but not fully parsed
 *
 * TODO: BKS sub-type 30 tax field positions need deeper validation.
 *       The exact offset for "fare basis" in BKI sub-type 63 may shift by 1.
 */

import * as path from "node:path";
import type { ParseSummary } from "../schemas/index.ts";
import {
  createLineReader,
  createErrorLogger,
  NdjsonWriter,
  extractField,
  parseIataDate,
  parseAmount,
} from "../utils/index.ts";

interface AsrTicketAccumulator {
  ticketNumber: string;
  agentIata: string;
  issueDate: string | null;
  settlementDate: string | null;
  passengerName: string;
  origin: string;
  destination: string;
  saleType: string;
  fareBasis: string;
  currency: string;
  baseFareAmount: number | null;
  equivFareAmount: number | null;
  totalAmount: number | null;
  taxes: Array<{ code: string; amount: number | null; currency: string }>;
  coupons: Array<{
    couponNumber: number;
    origin: string;
    destination: string;
    carrier: string;
    flightNumber: string;
    bookingClass: string;
    departureDate: string | null;
    departureTime: string;
    fareBasis: string;
  }>;
  endorsements: string;
  batchLocation: string;
}

function emptyTicket(): AsrTicketAccumulator {
  return {
    ticketNumber: "",
    agentIata: "",
    issueDate: null,
    settlementDate: null,
    passengerName: "",
    origin: "",
    destination: "",
    saleType: "",
    fareBasis: "",
    currency: "",
    baseFareAmount: null,
    equivFareAmount: null,
    totalAmount: null,
    taxes: [],
    coupons: [],
    endorsements: "",
    batchLocation: "",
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

  let currentBatchAgent = "";
  let currentBatchLocation = "";
  let currentBatchCurrency = "";
  let currentBatchDate: string | null = null;
  let currentTicket: AsrTicketAccumulator | null = null;

  function flushTicket(): void {
    if (currentTicket && currentTicket.ticketNumber) {
      writer.write({ ...currentTicket, recordType: "ASR_TICKET" });
      recordCount++;
    }
    currentTicket = null;
  }

  for await (const { line, lineNum } of createLineReader(inputPath)) {
    if (line.length < 3) continue;
    const recType = line.slice(0, 3);
    const subType = line.length >= 13 ? line.slice(11, 13).trim() : "";

    try {
      switch (recType) {
        case "BFH":
        case "BCH":
          // File / currency headers — skip
          break;

        case "BOH":
          flushTicket();
          currentBatchAgent = extractField(line, 15, 8);
          currentBatchDate = parseIataDate(extractField(line, 23, 8));
          currentBatchLocation = extractField(line, 31, 6);
          currentBatchCurrency = extractField(line, 49, 3);
          break;

        case "BKT":
          flushTicket();
          // New ticket document header
          currentTicket = emptyTicket();
          currentTicket.agentIata = extractField(line, 23, 8) || currentBatchAgent;
          currentTicket.issueDate = parseIataDate(extractField(line, 44, 10));
          currentTicket.settlementDate = currentBatchDate;
          currentTicket.batchLocation = currentBatchLocation;
          currentTicket.currency = currentBatchCurrency;
          break;

        case "BKS": {
          if (!currentTicket) {
            currentTicket = emptyTicket();
            currentTicket.agentIata = currentBatchAgent;
            currentTicket.currency = currentBatchCurrency;
          }
          currentTicket.agentIata = extractField(line, 21, 8) || currentTicket.agentIata;
          currentTicket.ticketNumber = extractField(line, 29, 13);

          if (subType === "24") {
            // Passenger/sale header
            currentTicket.issueDate = parseIataDate(extractField(line, 13, 8));
            currentTicket.passengerName = extractField(line, 45, 30).trim();
            currentTicket.saleType = extractField(line, 75, 4);
            currentTicket.origin = extractField(line, 79, 3);
            currentTicket.destination = extractField(line, 82, 3);
            currentTicket.fareBasis = extractField(line, 86, 10);
          } else if (subType === "30") {
            // Tax or fare amount line
            // Fields: amount(10) + sign("{") + code(3) + equiv_amount(10) + sign + code(3) ...
            const amtStr1 = extractField(line, 45, 11);
            const code1 = extractField(line, 56, 3);
            const amtStr2 = extractField(line, 59, 11);
            const code2 = extractField(line, 70, 3);
            const currency = extractField(line, 103, 3) || currentBatchCurrency;

            if (code1 === "   " || code1 === "") {
              // Base fare line
              currentTicket.baseFareAmount = parseAmount(amtStr1);
              currentTicket.equivFareAmount = parseAmount(amtStr2);
              currentTicket.currency = currency;
            } else {
              // Tax line
              currentTicket.taxes.push({
                code: code1,
                amount: parseAmount(amtStr1),
                currency: currentBatchCurrency,
              });
              if (code2 && code2.trim()) {
                currentTicket.taxes.push({
                  code: code2,
                  amount: parseAmount(amtStr2),
                  currency: currentBatchCurrency,
                });
              }
            }
          } else if (subType === "39") {
            // Total line
            currentTicket.totalAmount = parseAmount(extractField(line, 45, 11));
          } else if (subType === "46") {
            // Endorsement text
            currentTicket.endorsements = extractField(line, 45, 70);
          }
          break;
        }

        case "BKI": {
          if (!currentTicket) currentTicket = emptyTicket();
          if (subType === "63") {
            // Coupon itinerary line
            const couponNum = parseInt(extractField(line, 43, 1), 10) || 1;
            currentTicket.coupons.push({
              couponNumber: couponNum,
              origin: extractField(line, 56, 3),
              destination: extractField(line, 60, 3),
              carrier: extractField(line, 64, 2),
              flightNumber: extractField(line, 66, 4),
              bookingClass: extractField(line, 72, 1),
              departureDate: parseIataDate(extractField(line, 75, 5)),
              departureTime: extractField(line, 81, 4),
              fareBasis: extractField(line, 86, 10),
            });
          }
          break;
        }

        case "BAR": {
          if (!currentTicket) currentTicket = emptyTicket();
          if (!currentTicket.ticketNumber) {
            currentTicket.ticketNumber = extractField(line, 29, 13);
          }
          const total = parseAmount(extractField(line, 45, 11));
          if (total !== null) currentTicket.totalAmount = total;
          break;
        }

        default:
          if (recType.startsWith("BM") || recType.startsWith("BA")) {
            // Misc/audit records — skip but don't error
          } else if (recType.trim()) {
            errLogger.log(lineNum, line.slice(0, 60), `Unknown record type: "${recType}"`);
            errorCount++;
          }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errLogger.log(lineNum, line.slice(0, 80), `Parse error: ${msg}`);
      errorCount++;
    }
  }

  flushTicket();

  await writer.close();
  await errLogger.flush();

  return { inputFile: inputPath, recordCount, errorCount, outputFile, errorFile };
}
