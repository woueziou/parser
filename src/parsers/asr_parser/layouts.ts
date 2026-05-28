import type { FieldLayout, RecordLayout } from './types.ts';

export function buildLayoutKey(type: string, functionCode: string, discriminator?: string): string {
  const base = `${type}_${functionCode}`;
  return discriminator !== undefined ? `${base}_${discriminator}` : base;
}

const BFH_AS: FieldLayout[] = [
  { name: 'recordType', offset: 0, length: 3 },
  { name: 'sequenceNumber', offset: 3, length: 10 },
  { name: 'functionCode', offset: 13, length: 2 },
  { name: 'formatVersion', offset: 15, length: 3 },
  { name: 'fileDate', offset: 28, length: 12 },
];

const BCH__: FieldLayout[] = [
  { name: 'recordType', offset: 0, length: 3 },
  { name: 'sequenceNumber', offset: 3, length: 10 },
  { name: 'functionCode', offset: 13, length: 2 },
  { name: 'controlDate', offset: 15, length: 13 },
];

const BFT__: FieldLayout[] = [
  { name: 'recordType', offset: 0, length: 3 },
  { name: 'sequenceNumber', offset: 3, length: 10 },
  { name: 'functionCode', offset: 13, length: 2 },
];

const BOH: FieldLayout[] = [
  { name: 'recordType', offset: 0, length: 3 },
  { name: 'sequenceNumber', offset: 3, length: 10 },
  { name: 'functionCode', offset: 13, length: 2 },
  { name: 'agentCode', offset: 15, length: 5 },
  { name: 'iataCode', offset: 20, length: 5 },
  { name: 'officeDate', offset: 21, length: 6 },
  { name: 'officeId', offset: 27, length: 6 },
  { name: 'currencyCode', offset: 50, length: 5 },
  { name: 'nextDate', offset: 57, length: 6 },
  { name: 'source', offset: 63, length: 9 },
];

const BKT: FieldLayout[] = [
  { name: 'recordType', offset: 0, length: 3 },
  { name: 'sequenceNumber', offset: 3, length: 10 },
  { name: 'functionCode', offset: 13, length: 2 },
  { name: 'documentType', offset: 15, length: 5 },
  { name: 'officeId', offset: 25, length: 6 },
  { name: 'documentDate', offset: 31, length: 10 },
  { name: 'reserved1', offset: 105, length: 9 },
  { name: 'reserved2', offset: 115, length: 8 },
  { name: 'reserved3', offset: 124, length: 8 },
];

const BKS_24: FieldLayout[] = [
  { name: 'recordType', offset: 0, length: 3 },
  { name: 'sequenceNumber', offset: 3, length: 10 },
  { name: 'functionCode', offset: 13, length: 2 },
  { name: 'referenceData', offset: 15, length: 18 },
  { name: 'discriminator', offset: 33, length: 1 },
];

const BKS_00: FieldLayout[] = [
  { name: 'recordType', offset: 0, length: 3 },
  { name: 'sequenceNumber', offset: 3, length: 10 },
  { name: 'functionCode', offset: 13, length: 2 },
  { name: 'remarkText', offset: 15, length: 122 },
];

const BKI_24: FieldLayout[] = [
  { name: 'recordType', offset: 0, length: 3 },
  { name: 'sequenceNumber', offset: 3, length: 10 },
  { name: 'functionCode', offset: 13, length: 2 },
  { name: 'segmentNumber', offset: 15, length: 2 },
  { name: 'origin', offset: 60, length: 4 },
  { name: 'destination', offset: 65, length: 4 },
  { name: 'airline', offset: 70, length: 5 },
  { name: 'flightNumber', offset: 75, length: 4 },
  { name: 'bookingClass', offset: 79, length: 1 },
  { name: 'flightDate', offset: 80, length: 6 },
  { name: 'departureTime', offset: 86, length: 4 },
  { name: 'fareBasis', offset: 91, length: 46 },
];

const BAR_24: FieldLayout[] = [
  { name: 'recordType', offset: 0, length: 3 },
  { name: 'sequenceNumber', offset: 3, length: 10 },
  { name: 'functionCode', offset: 13, length: 2 },
];

const BKF_24: FieldLayout[] = [
  { name: 'recordType', offset: 0, length: 3 },
  { name: 'sequenceNumber', offset: 3, length: 10 },
  { name: 'functionCode', offset: 13, length: 2 },
];

const BKP_00: FieldLayout[] = [
  { name: 'recordType', offset: 0, length: 3 },
  { name: 'sequenceNumber', offset: 3, length: 10 },
  { name: 'functionCode', offset: 13, length: 2 },
];

const BKP_24: FieldLayout[] = [
  { name: 'recordType', offset: 0, length: 3 },
  { name: 'sequenceNumber', offset: 3, length: 10 },
  { name: 'functionCode', offset: 13, length: 2 },
  { name: 'referenceData', offset: 15, length: 18 },
  { name: 'ticketNumber', offset: 34, length: 13 },
  { name: 'paymentType', offset: 48, length: 2 },
];

const BOT: FieldLayout[] = [
  { name: 'recordType', offset: 0, length: 3 },
  { name: 'sequenceNumber', offset: 3, length: 10 },
  { name: 'functionCode', offset: 13, length: 2 },
];

const BMP_24: FieldLayout[] = [
  { name: 'recordType', offset: 0, length: 3 },
  { name: 'sequenceNumber', offset: 3, length: 10 },
  { name: 'functionCode', offset: 13, length: 2 },
  { name: 'description', offset: 15, length: 38 },
  { name: 'amount', offset: 53, length: 84 },
];

const BMD_24: FieldLayout[] = [
  { name: 'recordType', offset: 0, length: 3 },
  { name: 'sequenceNumber', offset: 3, length: 10 },
  { name: 'functionCode', offset: 13, length: 2 },
];

const RECORD_LAYOUTS: Record<string, RecordLayout> = {
  [buildLayoutKey('BFH', 'AS')]: { recordType: 'BFH', functionCode: 'AS', fields: BFH_AS },
  [buildLayoutKey('BCH', '  ')]: { recordType: 'BCH', functionCode: '  ', fields: BCH__ },
  [buildLayoutKey('BFT', '  ')]: { recordType: 'BFT', functionCode: '  ', fields: BFT__ },
  [buildLayoutKey('BOH', '03')]: { recordType: 'BOH', functionCode: '03', fields: BOH },
  [buildLayoutKey('BOH', '22')]: { recordType: 'BOH', functionCode: '22', fields: BOH },
  [buildLayoutKey('BOH', '28')]: { recordType: 'BOH', functionCode: '28', fields: BOH },
  [buildLayoutKey('BOH', '32')]: { recordType: 'BOH', functionCode: '32', fields: BOH },
  [buildLayoutKey('BOH', '33')]: { recordType: 'BOH', functionCode: '33', fields: BOH },
  [buildLayoutKey('BOH', '44')]: { recordType: 'BOH', functionCode: '44', fields: BOH },
  [buildLayoutKey('BOH', '66')]: { recordType: 'BOH', functionCode: '66', fields: BOH },
  [buildLayoutKey('BOH', '99')]: { recordType: 'BOH', functionCode: '99', fields: BOH },
  [buildLayoutKey('BKT', 'TK')]: { recordType: 'BKT', functionCode: 'TK', fields: BKT },
  [buildLayoutKey('BKT', 'EM')]: { recordType: 'BKT', functionCode: 'EM', fields: BKT },
  [buildLayoutKey('BKT', 'EX')]: { recordType: 'BKT', functionCode: 'EX', fields: BKT },
  [buildLayoutKey('BKT', 'XX')]: { recordType: 'BKT', functionCode: 'XX', fields: BKT },
  [buildLayoutKey('BKT', 'CC')]: { recordType: 'BKT', functionCode: 'CC', fields: BKT },
  [buildLayoutKey('BKS', '24')]: { recordType: 'BKS', functionCode: '24', fields: BKS_24 },
  [buildLayoutKey('BKS', '00')]: { recordType: 'BKS', functionCode: '00', fields: BKS_00 },
  [buildLayoutKey('BKI', '24')]: { recordType: 'BKI', functionCode: '24', fields: BKI_24 },
  [buildLayoutKey('BAR', '24')]: { recordType: 'BAR', functionCode: '24', fields: BAR_24 },
  [buildLayoutKey('BKF', '24')]: { recordType: 'BKF', functionCode: '24', fields: BKF_24 },
  [buildLayoutKey('BKP', '00')]: { recordType: 'BKP', functionCode: '00', fields: BKP_00 },
  [buildLayoutKey('BKP', '24')]: { recordType: 'BKP', functionCode: '24', fields: BKP_24 },
  [buildLayoutKey('BOT', '00')]: { recordType: 'BOT', functionCode: '00', fields: BOT },
  [buildLayoutKey('BOT', '03')]: { recordType: 'BOT', functionCode: '03', fields: BOT },
  [buildLayoutKey('BOT', '22')]: { recordType: 'BOT', functionCode: '22', fields: BOT },
  [buildLayoutKey('BOT', '28')]: { recordType: 'BOT', functionCode: '28', fields: BOT },
  [buildLayoutKey('BOT', '32')]: { recordType: 'BOT', functionCode: '32', fields: BOT },
  [buildLayoutKey('BOT', '33')]: { recordType: 'BOT', functionCode: '33', fields: BOT },
  [buildLayoutKey('BOT', '44')]: { recordType: 'BOT', functionCode: '44', fields: BOT },
  [buildLayoutKey('BOT', '66')]: { recordType: 'BOT', functionCode: '66', fields: BOT },
  [buildLayoutKey('BOT', '99')]: { recordType: 'BOT', functionCode: '99', fields: BOT },
  [buildLayoutKey('BMP', '24')]: { recordType: 'BMP', functionCode: '24', fields: BMP_24 },
  [buildLayoutKey('BMD', '24')]: { recordType: 'BMD', functionCode: '24', fields: BMD_24 },
};

export function getLayout(type: string, functionCode: string): RecordLayout | undefined {
  const trimmedCode = functionCode.trim() || '  ';
  return RECORD_LAYOUTS[buildLayoutKey(type, trimmedCode)];
}

export function extractFields(line: string, layout: FieldLayout[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const field of layout) {
    const raw = line.slice(field.offset, field.offset + field.length);
    result[field.name] = raw.trimEnd();
  }
  return result;
}
