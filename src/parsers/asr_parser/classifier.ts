import type { ClassifiedRecord, RecordType } from './types.ts';

const KNOWN_RECORD_TYPES: Set<string> = new Set([
  'BFH', 'BCH', 'BFT', 'BOH', 'BKT', 'BKS', 'BKI', 'BAR', 'BKF', 'BKP', 'BOT', 'BMP', 'BMD',
]);

const KNOWN_FUNCTION_CODES: Record<string, Set<string>> = {
  BFH: new Set(['AS']),
  BCH: new Set(['  ']),
  BFT: new Set(['  ']),
  BOH: new Set(['03', '22', '28', '32', '33', '44', '66', '99']),
  BKT: new Set(['TK', 'EM', 'EX', 'XX', 'CC']),
  BKS: new Set(['24', '00']),
  BKI: new Set(['24']),
  BAR: new Set(['24']),
  BKF: new Set(['24']),
  BKP: new Set(['24', '00']),
  BOT: new Set(['00', '03', '22', '28', '32', '33', '44', '66', '99']),
  BMP: new Set(['24']),
  BMD: new Set(['24']),
};

export function classifyRecord(line: string, lineNumber: number): ClassifiedRecord {
  if (line.length < 15) {
    return {
      type: line.slice(0, 3) as RecordType,
      functionCode: '',
      raw: line,
      lineNumber,
      isValid: false,
      quarantineReason: 'Line too short for classification',
    };
  }

  const type = line.slice(0, 3) as RecordType;
  const functionCode = line.slice(13, 15);

  if (!KNOWN_RECORD_TYPES.has(type)) {
    return {
      type,
      functionCode,
      raw: line,
      lineNumber,
      isValid: false,
      quarantineReason: `Unknown record type '${type}'`,
    };
  }

  const trimmedCode = functionCode.trim() || '  ';
  const validCodes = KNOWN_FUNCTION_CODES[type];

  if (validCodes && !validCodes.has(trimmedCode) && !validCodes.has(functionCode)) {
    return {
      type,
      functionCode,
      raw: line,
      lineNumber,
      isValid: true,
      quarantineReason: `Unknown function code '${functionCode}' for ${type}`,
    };
  }

  return {
    type,
    functionCode: trimmedCode,
    raw: line,
    lineNumber,
    isValid: true,
  };
}
