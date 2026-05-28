import { test, expect, describe } from "bun:test";
import { classifyRecord } from "./classifier.ts";
import { getLayout, extractFields, buildLayoutKey } from "./layouts.ts";
import { parseMonetary, parseMonetaryWithSuffix, normalizeCurrency, extractMonetarySegments } from "./monetary.ts";
import { normalizeYYMMDD, normalizeYYMMDDHHMM, normalizeDDMMM, normalizeBCHDate } from "./dates.ts";
import { validateLineLength } from "./line-reader.ts";
import { QuarantineLog } from "./quarantine.ts";
import { HierarchicalAssembler } from "./state-machine.ts";
import { createInitialState, loadState, saveState, computeFileHash } from "./state.ts";

function padLine(content: string): string {
  return content.padEnd(137, ' ');
}

describe('classifyRecord', () => {
  test('classifies BFH with AS function code', () => {
    const line = padLine('BFH0000000101AS');
    const result = classifyRecord(line, 1);
    expect(result.type).toBe('BFH');
    expect(result.functionCode).toBe('AS');
    expect(result.isValid).toBe(true);
  });

  test('classifies BCH with spaces function code', () => {
    const line = padLine('BCH0000000202  ');
    const result = classifyRecord(line, 2);
    expect(result.type).toBe('BCH');
    expect(result.isValid).toBe(true);
  });

  test('classifies BOH with function code 03', () => {
    const line = padLine('BOH000000030303');
    const result = classifyRecord(line, 3);
    expect(result.type).toBe('BOH');
    expect(result.functionCode).toBe('03');
    expect(result.isValid).toBe(true);
  });

  test('classifies BOH with function code 22', () => {
    const line = padLine('BOH000000030322');
    const result = classifyRecord(line, 4);
    expect(result.type).toBe('BOH');
    expect(result.functionCode).toBe('22');
    expect(result.isValid).toBe(true);
  });

  test('classifies BKT with TK function code', () => {
    const line = padLine('BKT0000000406TK');
    const result = classifyRecord(line, 5);
    expect(result.type).toBe('BKT');
    expect(result.functionCode).toBe('TK');
    expect(result.isValid).toBe(true);
  });

  test('classifies BKT with EM function code', () => {
    const line = padLine('BKT0000000406EM');
    const result = classifyRecord(line, 6);
    expect(result.type).toBe('BKT');
    expect(result.functionCode).toBe('EM');
    expect(result.isValid).toBe(true);
  });

  test('classifies BKS with 24 function code', () => {
    const line = padLine('BKS000000052424');
    const result = classifyRecord(line, 7);
    expect(result.type).toBe('BKS');
    expect(result.functionCode).toBe('24');
    expect(result.isValid).toBe(true);
  });

  test('classifies BKS with 00 function code (remark)', () => {
    const line = padLine('BKS000000234600');
    const result = classifyRecord(line, 8);
    expect(result.type).toBe('BKS');
    expect(result.functionCode).toBe('00');
    expect(result.isValid).toBe(true);
  });

  test('quarantines unknown record type', () => {
    const line = padLine('XXX0000000101AS');
    const result = classifyRecord(line, 9);
    expect(result.isValid).toBe(false);
    expect(result.quarantineReason).toContain('Unknown record type');
  });

  test('quarantines unknown function code for known type', () => {
    const line = padLine('BOH0000000303ZZ');
    const result = classifyRecord(line, 10);
    expect(result.isValid).toBe(true);
    expect(result.quarantineReason).toContain('Unknown function code');
  });

  test('returns invalid for too-short lines', () => {
    const result = classifyRecord('SHORT', 11);
    expect(result.isValid).toBe(false);
    expect(result.quarantineReason).toContain('too short');
  });
});

describe('getLayout', () => {
  test('returns BFH layout for BFH:AS', () => {
    const layout = getLayout('BFH', 'AS');
    expect(layout).toBeDefined();
    expect(layout!.recordType).toBe('BFH');
  });

  test('returns BOH layout for all BOH function codes', () => {
    for (const code of ['03', '22', '28', '32', '33', '44', '66', '99']) {
      const layout = getLayout('BOH', code);
      expect(layout).toBeDefined();
      expect(layout!.recordType).toBe('BOH');
    }
  });

  test('returns BKT layout for all BKT function codes', () => {
    for (const code of ['TK', 'EM', 'EX', 'XX', 'CC']) {
      const layout = getLayout('BKT', code);
      expect(layout).toBeDefined();
      expect(layout!.recordType).toBe('BKT');
    }
  });

  test('returns undefined for unknown type', () => {
    const layout = getLayout('XXX', '00');
    expect(layout).toBeUndefined();
  });

  test('returns undefined for unknown function code', () => {
    const layout = getLayout('BFH', '00');
    expect(layout).toBeUndefined();
  });
});

describe('extractFields', () => {
  test('extracts fields from BFH record', () => {
    const line = padLine('BFH0000000101ASRT2');
    const layout = getLayout('BFH', 'AS')!;
    const fields = extractFields(line, layout.fields);
    expect(fields.recordType).toBe('BFH');
    expect(fields.sequenceNumber).toBe('0000000101');
    expect(fields.functionCode).toBe('AS');
    expect(fields.formatVersion).toBe('RT2');
  });

  test('extracts fields from BOH record', () => {
    function buildBOH(): string {
      const buf = new Array<string>(136).fill(' ');
      'BOH'.split('').forEach((c, i) => buf[i] = c);
      '0000000303'.split('').forEach((c, i) => buf[3+i] = c);
      '03'.split('').forEach((c, i) => buf[13+i] = c);
      '20273'.split('').forEach((c, i) => buf[15+i] = c);
      '22401'.split('').forEach((c, i) => buf[20+i] = c);
      '240102'.split('').forEach((c, i) => buf[21+i] = c);
      'JNBCT '.split('').forEach((c, i) => buf[27+i] = c);
      'ZAR2 '.split('').forEach((c, i) => buf[50+i] = c);
      '240103'.split('').forEach((c, i) => buf[57+i] = c);
      'AUTO SYS3'.split('').forEach((c, i) => buf[63+i] = c);
      return buf.join('');
    }
    const line = buildBOH();
    const layout = getLayout('BOH', '03')!;
    const fields = extractFields(line, layout.fields);
    expect(fields.recordType).toBe('BOH');
    expect(fields.agentCode).toBe('20273');
    expect(fields.iataCode).toBe('22401');
    expect(fields.officeDate).toBe('240102');
    expect(fields.officeId).toBe('JNBCT');
    expect(fields.currencyCode).toBe('ZAR2');
    expect(fields.nextDate).toBe('240103');
    expect(fields.source).toBe('AUTO SYS3');
  });

  test('extracts fields from BKT record', () => {
    function buildBKT(): string {
      const buf = new Array<string>(136).fill(' ');
      'BKT'.split('').forEach((c, i) => buf[i] = c);
      '0000000406'.split('').forEach((c, i) => buf[3+i] = c);
      'TK'.split('').forEach((c, i) => buf[13+i] = c);
      'TE   '.split('').forEach((c, i) => buf[15+i] = c);
      '000000'.split('').forEach((c, i) => buf[19+i] = c);
      'JNBCT '.split('').forEach((c, i) => buf[25+i] = c);
      '2024-01-02'.split('').forEach((c, i) => buf[31+i] = c);
      return buf.join('');
    }
    const line = buildBKT();
    const layout = getLayout('BKT', 'TK')!;
    const fields = extractFields(line, layout.fields);
    expect(fields.recordType).toBe('BKT');
    expect(fields.documentType).toBe('TE  0');
    expect(fields.officeId).toBe('JNBCT');
    expect(fields.documentDate).toBe('2024-01-02');
  });

  test('extracts fields from BKI record', () => {
    function buildBKI(): string {
      const buf = new Array<string>(136).fill(' ');
      'BKI'.split('').forEach((c, i) => buf[i] = c);             // 0-2
      '0000002463'.split('').forEach((c, i) => buf[3+i] = c);    // 3-12
      '24'.split('').forEach((c, i) => buf[13+i] = c);           // 13-14
      '01'.split('').forEach((c, i) => buf[15+i] = c);           // 15-16
      'JNB '.split('').forEach((c, i) => buf[60+i] = c);         // 60-63 origin
      'FIH '.split('').forEach((c, i) => buf[65+i] = c);         // 65-68 destination
      'KP   '.split('').forEach((c, i) => buf[70+i] = c);        // 70-74 airline
      ' 71 '.split('').forEach((c, i) => buf[75+i] = c);         // 75-78 flightNumber
      buf[79] = 'D';                                              // 79 bookingClass
      '12JAN '.split('').forEach((c, i) => buf[80+i] = c);       // 80-85 flightDate
      '0400'.split('').forEach((c, i) => buf[86+i] = c);         // 86-89 departureTime
      return buf.join('');
    }
    const line = buildBKI();
    const layout = getLayout('BKI', '24')!;
    const fields = extractFields(line, layout.fields);
    expect(fields.recordType).toBe('BKI');
    expect(fields.segmentNumber).toBe('01');
    expect(fields.origin).toBe('JNB');
    expect(fields.destination).toBe('FIH');
    expect(fields.airline).toBe('KP');
    expect(fields.flightNumber).toBe(' 71');
    expect(fields.bookingClass).toBe('D');
    expect(fields.flightDate).toBe('12JAN');
    expect(fields.departureTime).toBe('0400');
  });

  test('extracts fields from BMP record', () => {
    const raw =
      'BMP' +          // 0-2: recordType
      '0000000010' +   // 3-12: sequenceNumber
      '24' +           // 13-14: functionCode
      'ITEM NOT AVAILABLE' + ''.padEnd(38 - 19, ' ') + // 15-52: description
      ''.padEnd(84, ' '); // 53-136: amount
    const line = raw.slice(0, 137);
    const layout = getLayout('BMP', '24')!;
    const fields = extractFields(line, layout.fields);
    expect(fields.recordType).toBe('BMP');
    expect((fields.description ?? '').trimEnd()).toBe('ITEM NOT AVAILABLE');
  });
});

describe('validateLineLength', () => {
  test('accepts 137-char line', () => {
    const line = 'A'.repeat(137);
    expect(validateLineLength(line)).toBe(true);
  });

  test('rejects line shorter than 137', () => {
    expect(validateLineLength('short')).toBe(false);
  });

  test('rejects line longer than 137', () => {
    expect(validateLineLength('A'.repeat(200))).toBe(false);
  });
});

describe('parseMonetary', () => {
  test('parses value with { terminator', () => {
    expect(parseMonetary('0000010490{')).toBe(104.90);
  });

  test('parses value with + terminator', () => {
    expect(parseMonetary('1149392+')).toBe(11493.92);
  });

  test('strips suffix F letter', () => {
    expect(parseMonetary('0000266554F')).toBe(2665.54);
  });

  test('strips suffix B letter', () => {
    expect(parseMonetary('0000100000B')).toBe(1000.00);
  });

  test('strips suffix H letter', () => {
    expect(parseMonetary('0000500000H')).toBe(5000.00);
  });

  test('handles zero value', () => {
    expect(parseMonetary('0000000000{')).toBe(0);
  });

  test('returns null for empty string', () => {
    expect(parseMonetary('')).toBeNull();
  });

  test('returns null for non-numeric', () => {
    expect(parseMonetary('NOTANUMBER')).toBeNull();
  });
});

describe('parseMonetaryWithSuffix', () => {
  test('returns suffix F', () => {
    const result = parseMonetaryWithSuffix('0000266554F');
    expect(result.amount).toBe(2665.54);
    expect(result.suffix).toBe('F');
  });

  test('returns null suffix when no suffix', () => {
    const result = parseMonetaryWithSuffix('0000010490{');
    expect(result.amount).toBe(104.90);
    expect(result.suffix).toBeNull();
  });
});

describe('normalizeCurrency', () => {
  test('strips trailing digit from ZAR2', () => {
    const result = normalizeCurrency('ZAR2');
    expect(result.currency).toBe('ZAR');
    expect(result.currencyRaw).toBe('ZAR2');
  });

  test('strips trailing digit from XOF0', () => {
    const result = normalizeCurrency('XOF0');
    expect(result.currency).toBe('XOF');
    expect(result.currencyRaw).toBe('XOF0');
  });

  test('strips trailing digit from GMD0', () => {
    const result = normalizeCurrency('GMD0');
    expect(result.currency).toBe('GMD');
    expect(result.currencyRaw).toBe('GMD0');
  });

  test('handles USD with no trailing digit', () => {
    const result = normalizeCurrency('USD');
    expect(result.currency).toBe('USD');
    expect(result.currencyRaw).toBe('USD');
  });

  test('handles empty string', () => {
    const result = normalizeCurrency('');
    expect(result.currency).toBe('');
    expect(result.currencyRaw).toBe('');
  });
});

describe('extractMonetarySegments', () => {
  test('splits on { delimiter', () => {
    const result = extractMonetarySegments('0000010490{0000000760{', '{');
    expect(result).toHaveLength(2);
    expect(result[0]).toBe('0000010490{');
    expect(result[1]).toBe('0000000760{');
  });

  test('splits on + delimiter', () => {
    const result = extractMonetarySegments('1000+2000+3000+', '+');
    expect(result).toHaveLength(3);
  });

  test('returns empty array for no delimiters', () => {
    const result = extractMonetarySegments('plaintext', '{');
    expect(result).toHaveLength(0);
  });
});

describe('normalizeYYMMDD', () => {
  test('converts 240102 to 2024-01-02', () => {
    expect(normalizeYYMMDD('240102')).toBe('2024-01-02');
  });

  test('converts 241231 to 2024-12-31', () => {
    expect(normalizeYYMMDD('241231')).toBe('2024-12-31');
  });

  test('returns original for non-matching input', () => {
    expect(normalizeYYMMDD('abc')).toBe('abc');
  });
});

describe('normalizeYYMMDDHHMM', () => {
  test('converts 2401022300 to ISO with time', () => {
    expect(normalizeYYMMDDHHMM('2401022300')).toBe('2024-01-02T23:00:00Z');
  });
});

describe('normalizeDDMMM', () => {
  test('converts 12JAN to 2024-01-12', () => {
    expect(normalizeDDMMM('12JAN', 2024)).toBe('2024-01-12');
  });

  test('converts 25DEC to 2024-12-25', () => {
    expect(normalizeDDMMM('25DEC', 2024)).toBe('2024-12-25');
  });

  test('returns original for invalid input', () => {
    expect(normalizeDDMMM('bad', 2024)).toBe('bad');
  });
});

describe('normalizeBCHDate', () => {
  test('strips leading space and trailing F', () => {
    expect(normalizeBCHDate(' 0240102F')).toBe('2024-01-02');
  });

  test('handles date without leading space', () => {
    expect(normalizeBCHDate('240102F')).toBe('2024-01-02');
  });
});

describe('QuarantineLog', () => {
  test('stores entries with metadata', () => {
    const log = new QuarantineLog('test.txt', '1.0.0');
    log.add({
      lineNumber: 1,
      rawLine: 'BAD LINE',
      reason: 'Test quarantine',
      ruleId: 'D002',
      severity: 'error',
    });

    expect(log.count).toBe(1);
    const entries = log.getAll();
    expect(entries[0]!.fileName).toBe('test.txt');
    expect(entries[0]!.schemaVersion).toBe('1.0.0');
    expect(entries[0]!.reason).toBe('Test quarantine');
    expect(entries[0]!.timestamp).toBeTruthy();
  });
});

describe('HierarchicalAssembler', () => {
  test('transitions through states correctly', () => {
    const assembler = new HierarchicalAssembler('test.txt', '1.0.0', '');

    expect(assembler.getCurrentState()).toBe('FILE_START');

    assembler.setFileHeader({
      recordType: 'BFH',
      sequenceNumber: '0000000101',
      functionCode: 'AS',
      formatVersion: 'RT2',
      fileDate: '2401022300',
    });
    expect(assembler.getCurrentState()).toBe('HEADER_SEEN');

    assembler.setControlHeader({
      recordType: 'BCH',
      sequenceNumber: '0000000202',
      functionCode: '  ',
      controlDate: ' 0240102F',
    });
    expect(assembler.getCurrentState()).toBe('CONTROL_SEEN');
  });

  test('assembles ticket hierarchy', () => {
    const assembler = new HierarchicalAssembler('test.txt', '1.0.0', '');
    const tickets: any[] = [];
    assembler.onTicket((t) => tickets.push(t));

    assembler.setFileHeader({
      recordType: 'BFH', sequenceNumber: '1', functionCode: 'AS',
      formatVersion: 'RT2', fileDate: '2401022300',
    });
    assembler.setControlHeader({
      recordType: 'BCH', sequenceNumber: '2', functionCode: '  ',
      controlDate: ' 0240102F',
    });
    assembler.startOffice({
      recordType: 'BOH', sequenceNumber: '3', functionCode: '03',
      agentCode: '20273', iataCode: '22240', officeDate: '240102',
      officeId: 'JNBCT', currencyCode: 'ZAR', currencyRaw: 'ZAR2',
      nextDate: '240103', source: 'AUTO SYS3',
    });
    assembler.startTicket({
      recordType: 'BKT', sequenceNumber: '4', functionCode: 'TK',
      documentType: 'TKTE', officeId: 'JNBCT', documentDate: '2024-01-02',
      reserved1: '', reserved2: '', reserved3: '',
    });
    assembler.addItinerarySegment({
      recordType: 'BKI', sequenceNumber: '5', functionCode: '24',
      segmentNumber: '01', passengerType: '', origin: 'JNB ',
      destination: 'FIH ', airline: 'KP  ', flightNumber: ' 71',
      bookingClass: 'D', flightDate: '12JAN ', departureTime: '0400',
      fareBasis: 'DXPX2M',
    });

    const result = assembler.finalize();
    expect(result.fileHeader).toBeTruthy();
    expect(result.controlHeader).toBeTruthy();
  });

  test('BAR dual nature: accounting vs name', () => {
    const assembler = new HierarchicalAssembler('test.txt', '1.0.0', '');
    const tickets: any[] = [];
    assembler.onTicket((t) => tickets.push(t));

    assembler.setFileHeader({
      recordType: 'BFH', sequenceNumber: '1', functionCode: 'AS',
      formatVersion: 'RT2', fileDate: '2401022300',
    });
    assembler.setControlHeader({
      recordType: 'BCH', sequenceNumber: '2', functionCode: '  ',
      controlDate: ' 0240102F',
    });
    assembler.startOffice({
      recordType: 'BOH', sequenceNumber: '3', functionCode: '03',
      agentCode: '', iataCode: '', officeDate: '240102',
      officeId: 'JNBCT', currencyCode: 'ZAR', currencyRaw: 'ZAR2',
      nextDate: '240103', source: '',
    });
    assembler.startTicket({
      recordType: 'BKT', sequenceNumber: '4', functionCode: 'TK',
      documentType: 'TKTE', officeId: 'JNBCT', documentDate: '2024-01-02',
      reserved1: '', reserved2: '', reserved3: '',
    });

    assembler.setAccounting({
      recordType: 'BAR', sequenceNumber: '5', functionCode: '24',
      variant: 'name', passengerName: 'OKOUNA NUNES BOIMBO/CHRISTIAN',
    });

    assembler.setAccounting({
      recordType: 'BAR', sequenceNumber: '6', functionCode: '24',
      variant: 'accounting', referenceData: 'refdata',
      receiptData: '0000010490{0000000760{',
    });

    const result = assembler.finalize();
    expect(result.fileHeader).toBeTruthy();
  });
});

describe('computeFileHash', () => {
  test('produces consistent hash for same input', () => {
    const hash1 = computeFileHash('hello world');
    const hash2 = computeFileHash('hello world');
    expect(hash1).toBe(hash2);
  });

  test('produces different hash for different input', () => {
    const hash1 = computeFileHash('hello world');
    const hash2 = computeFileHash('hello world!');
    expect(hash1).not.toBe(hash2);
  });
});

describe('createInitialState', () => {
  test('returns empty state', () => {
    const state = createInitialState();
    expect(state.processedFiles).toBe(0);
    expect(state.processedFileHashes).toEqual({});
    expect(state.schemaVersion).toBe('1.0.0');
  });
});
