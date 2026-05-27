import { normalizeYYMMDD, normalizeYYMMDDHHMM, normalizeDDMMM, normalizeBCHDate } from './dates.ts';
import { parseMonetary, normalizeCurrency } from './monetary.ts';
import type {
  AsrFileHeader, AsrControlHeader, AsrOffice, AsrTicket,
} from './types.ts';

export interface NormalizedFileHeader {
  recordType: 'BFH';
  sequenceNumber: string;
  functionCode: string;
  formatVersion: string;
  fileDate: string;
  fileDateIso: string;
}

export interface NormalizedOffice {
  recordType: 'BOH';
  sequenceNumber: string;
  functionCode: string;
  agentCode: string;
  iataCode: string;
  officeDate: string;
  officeDateIso: string;
  officeId: string;
  currencyCode: string;
  currencyRaw: string;
  nextDate: string;
  nextDateIso: string;
  source: string;
}

export function normalizeFileHeader(raw: AsrFileHeader): NormalizedFileHeader {
  return {
    ...raw,
    fileDateIso: normalizeYYMMDDHHMM(raw.fileDate),
  };
}

export function normalizeControlHeader(raw: AsrControlHeader): AsrControlHeader & { controlDateIso?: string } {
  return {
    ...raw,
    controlDateIso: normalizeBCHDate(raw.controlDate),
  };
}

export function normalizeOffice(raw: AsrOffice): NormalizedOffice {
  const { currency, currencyRaw } = normalizeCurrency(raw.currencyCode);
  return {
    ...raw,
    currencyCode: currency,
    currencyRaw,
    officeDateIso: normalizeYYMMDD(raw.officeDate),
    nextDateIso: normalizeYYMMDD(raw.nextDate),
  };
}

export function normalizeTicket(raw: AsrTicket): AsrTicket & { documentDateIso?: string } {
  return {
    ...raw,
    documentDateIso: raw.documentDate,
  };
}
