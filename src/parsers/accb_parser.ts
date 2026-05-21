/*
 * ACCB Parser — Account Billing (Fixed-Width)
 * ============================================
 * File identification: first record starts with "SA" or "SM"
 *
 * Two record types identified by chars 0-1:
 *
 *   "SA" — Main billing record (one per ticket/transaction)
 *   "SM" — Summary record (end of file totals)
 *
 * SA Record field layout (0-based, verified from sample):
 *   0- 1   Record type "SA"
 *   2-17   Sequence number (16 chars)
 *   18-19  Spaces
 *   20-25  Settlement date YYMMDD (e.g. "240131")
 *   26-31  Time HHMMSS
 *   32-37  Agent/station code (6 chars)
 *   38-39  Spaces
 *   40-43  Ticket indicator / form of payment code (4 chars, e.g. "0101")
 *   44-55  Form of payment ref (e.g. "AX379007    ")
 *   56-59  FOP sub-code / bin range
 *   60-75  Spaces/reserved
 *   76-105 Passenger name (30 chars)
 *   106-121 Agent IATA number (padded, e.g. "22228888    ")
 *   122-137 Billing sequence / internal ref
 *   138-153 Country code / agent office (e.g. "SN          ")
 *   154-177 Airline name (24 chars, e.g. "KP ASKY AIRLINES")
 *   178-185 Plating carrier prefix (8 chars)
 *   186-199 Ticket number (14 digits, e.g. "13450783211953")
 *   200-201 Conjunction indicator
 *   202-203 Spaces
 *   204-224 Base fare amount (packed 15 digits + currency 3 chars, e.g. "0000000005335000XOF")
 *   224-243 Equivalent fare amount (same format)
 *   243-262 Total fare amount (same format)
 *   262-271 Misc code (e.g. "0000004005")
 *   272+    Continued: indicators, encrypted FOP hash, settlement date, coupon detail
 *
 * Coupon block (after position ~500):
 *   Appears as: FLOC + DDMMMHHMM SS (multiple repeated for each coupon)
 *   Each block: flight + origin + destination + flight indicator
 *   Followed by: origin/dest pairs, carrier codes, fare basis codes, booking classes,
 *                date blocks, and departure/arrival times
 *
 * UUID field: a standard UUID string (xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx) appears
 *             near position 900+.
 *
 * TODO: Precise offsets for coupon segment data (origin/dest/carrier/flight/class)
 *       within the SA record need SABRE spec validation. The coupon block structure
 *       repeats up to 4 times for 4-coupon tickets (positions vary by fare construction length).
 *
 * "SM" record: summary totals at end of file.
 *   0- 1: "SM"
 *   Fields contain aggregated counts and amounts — not parsed at ticket level.
 *
 * ACCB_NOBILL: if the entire file contains only "ALL TRANSACTIONS WERE BILLED TODAY.",
 *   the parser emits a single summary record with billable=false.
 */

import * as path from "node:path";
import type { AccbRecord, AccbCoupon, ParseSummary } from "../schemas/index.ts";
import {
  createLineReader,
  createErrorLogger,
  NdjsonWriter,
  extractField,
  parseIataDate,
  parseAmount,
} from "../utils/index.ts";

function parseAmountWithCurrency(
  line: string,
  amtStart: number,
  amtLen: number,
  curStart: number
): { amount: number | null; currency: string } {
  const amtStr = extractField(line, amtStart, amtLen);
  const currency = extractField(line, curStart, 3);
  return { amount: parseAmount(amtStr), currency };
}

function parseCouponsFromSaLine(line: string): AccbCoupon[] {
  // Coupon data at end of SA record: pairs of origin/destination airports + carrier codes
  // Pattern extracted after UUID: 4-char coupon numbers + IATA airport codes
  // e.g.: "1234DSSLFWLOSLFWDSSKP KP KP KP UXPX3M/ UXPX3M/ ..."
  // Coupon layout in suffix:
  //   chars: N N N N [ORI][ORI][DST][DST] repeated (origin/dest pairs per coupon)
  //   Then: carrier codes, fare bases, booking classes, dates, times

  const coupons: AccbCoupon[] = [];

  // Find coupon count indicators (single digit before airport codes)
  // Look for UUID first to locate the coupon block
  const uuidMatch = line.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  if (!uuidMatch || uuidMatch.index === undefined) return coupons;

  const suffix = line.slice(uuidMatch.index + 36).trim();
  if (!suffix) return coupons;

  // Extract coupon count (first 1-4 digit chars)
  const cpnCountMatch = suffix.match(/^(\d{1,4})/);
  if (!cpnCountMatch) return coupons;

  const cpnCount = parseInt(cpnCountMatch[1]!, 10);
  if (isNaN(cpnCount) || cpnCount === 0 || cpnCount > 4) return coupons;

  // After coupon count: origin/dest pairs follow (IATA 3-letter codes)
  // Pattern: ORI + DST repeated, then carrier codes, fare bases, dates, times
  const airportPattern = /([A-Z]{3})/g;
  const airports: string[] = [];
  let m: RegExpExecArray | null;
  const airBlock = suffix.slice(cpnCountMatch[1]!.length, cpnCountMatch[1]!.length + cpnCount * 6);
  while ((m = airportPattern.exec(airBlock)) !== null) {
    airports.push(m[1]!);
  }

  // Extract carriers (2-letter codes), fare bases, dates, times from suffix
  const carrierPattern = /\b([A-Z]{2})\s+/g;
  const carriers: string[] = [];
  const carrierBlock = suffix.slice(cpnCountMatch[1]!.length + cpnCount * 6, cpnCountMatch[1]!.length + cpnCount * 20);
  while ((m = carrierPattern.exec(carrierBlock)) !== null && carriers.length < cpnCount) {
    if (m[1]!.length === 2) carriers.push(m[1]!);
  }

  // Extract dates (format YYMMDD 6 digits grouped)
  const datePattern = /(\d{6})/g;
  const dates: string[] = [];
  const dateBlock = suffix.slice(suffix.length - cpnCount * 30);
  while ((m = datePattern.exec(dateBlock)) !== null && dates.length < cpnCount * 2) {
    dates.push(m[1]!);
  }

  // Extract times (format HHMM 4 digits)
  const timePattern = /\b(\d{4})\b/g;
  const times: string[] = [];
  while ((m = timePattern.exec(dateBlock)) !== null && times.length < cpnCount * 2) {
    times.push(m[1]!);
  }

  for (let i = 0; i < cpnCount; i++) {
    const origin = airports[i * 2] ?? "";
    const destination = airports[i * 2 + 1] ?? "";
    const carrier = carriers[i] ?? "";
    const depDateRaw = dates[i * 2] ?? "";
    const arrDateRaw = dates[i * 2 + 1] ?? "";
    const depTime = times[i * 2] ?? "";
    const arrTime = times[i * 2 + 1] ?? "";

    coupons.push({
      couponNumber: i + 1,
      origin,
      destination,
      carrier,
      fareBasis: "",
      bookingClass: "",
      departureDate: depDateRaw ? parseIataDate("20" + depDateRaw.slice(0, 2) + "-" + depDateRaw.slice(2, 4) + "-" + depDateRaw.slice(4, 6)) : null,
      arrivalDate: arrDateRaw ? parseIataDate("20" + arrDateRaw.slice(0, 2) + "-" + arrDateRaw.slice(2, 4) + "-" + arrDateRaw.slice(4, 6)) : null,
      departureTime: depTime,
      arrivalTime: arrTime,
    });
  }

  return coupons;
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

  for await (const { line, lineNum } of createLineReader(inputPath)) {
    if (line.length < 2) continue;

    const prefix = line.slice(0, 2);

    // ACCB_NOBILL case
    if (line.trim() === "ALL TRANSACTIONS WERE BILLED TODAY.") {
      writer.write({ recordType: "ACCB_NOBILL", message: line.trim(), inputFile: inputPath });
      recordCount++;
      continue;
    }

    if (prefix === "SM") {
      // Summary record — emit as-is for completeness
      writer.write({ recordType: "SM", rawLine: line.slice(0, 200) });
      recordCount++;
      continue;
    }

    if (prefix !== "SA") {
      if (line.trim()) {
        errLogger.log(lineNum, line.slice(0, 80), `Unknown record prefix: "${prefix}"`);
        errorCount++;
      }
      continue;
    }

    try {
      const sequenceNumber = extractField(line, 2, 16);
      const settlementDateRaw = extractField(line, 20, 6);
      // agentStation at pos 32 reserved for future use
      extractField(line, 32, 6);
      const fopCode = extractField(line, 40, 4);
      const fopRef = extractField(line, 44, 12);
      const passengerName = extractField(line, 76, 30);
      const agentIata = extractField(line, 106, 16).trim();
      const countryCode = extractField(line, 138, 16).trim();
      // airlineName at pos 154 reserved for audit
      extractField(line, 154, 24);
      const platingPrefix = extractField(line, 178, 8).trim();
      const ticketNumber = extractField(line, 186, 14);

      // Amount fields: 15-digit amount + 3-char currency
      const { amount: billedAmount, currency: billedCurrency } = parseAmountWithCurrency(line, 204, 15, 219);
      const { amount: equivAmount, currency: equivCurrency } = parseAmountWithCurrency(line, 224, 15, 239);
      const { amount: totalAmount, currency: totalCurrency } = parseAmountWithCurrency(line, 243, 15, 258);

      // Settlement code
      const settlementCode = extractField(line, 262, 10);

      // PNR locator — appears as a short alphanumeric after misc fields
      const pnrMatch = line.slice(300, 600).match(/\b([A-Z0-9]{6})\b/);
      const pnrLocator = pnrMatch ? pnrMatch[1]! : "";

      // UUID
      const uuidMatch = line.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
      const uuid = uuidMatch ? uuidMatch[0] : "";

      // Issue date appears near ticket number or UUID block
      const issueDateMatch = line.slice(186, 500).match(/(\d{6})/);
      const issueDate = issueDateMatch
        ? parseIataDate("20" + issueDateMatch[1]!.slice(0, 2) + "-" + issueDateMatch[1]!.slice(2, 4) + "-" + issueDateMatch[1]!.slice(4, 6))
        : parseIataDate(settlementDateRaw);

      const coupons = parseCouponsFromSaLine(line);

      const record: AccbRecord = {
        recordType: "SA",
        sequenceNumber,
        billingDate: parseIataDate(settlementDateRaw),
        agentIata,
        ticketNumber,
        passengerName,
        validatingCarrier: platingPrefix.slice(0, 2) || countryCode.slice(0, 2),
        billedAmount,
        billedCurrency,
        equivalentAmount: equivAmount,
        equivalentCurrency: equivCurrency,
        totalAmount,
        totalCurrency,
        formOfPayment: fopCode + " " + fopRef,
        pnrLocator,
        issueDate,
        settlementCode,
        uuid,
        coupons,
        rawLine: line.slice(0, 300),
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
