const MONTH_MAP: Record<string, string> = {
  JAN: '01', FEB: '02', MAR: '03', APR: '04', MAY: '05', JUN: '06',
  JUL: '07', AUG: '08', SEP: '09', OCT: '10', NOV: '11', DEC: '12',
};

export function normalizeYYMMDD(value: string): string {
  const trimmed = value.trim();
  if (!/^\d{6}$/.test(trimmed)) return trimmed;
  return `20${trimmed.slice(0, 2)}-${trimmed.slice(2, 4)}-${trimmed.slice(4, 6)}`;
}

export function normalizeYYMMDDHHMM(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length < 10 || !/^\d{10,12}$/.test(trimmed)) return trimmed;
  const hh = trimmed.slice(6, 8);
  const mm = trimmed.slice(8, 10);
  return `20${trimmed.slice(0, 2)}-${trimmed.slice(2, 4)}-${trimmed.slice(4, 6)}T${hh}:${mm}:00Z`;
}

export function normalizeDDMMM(value: string, referenceYear: number): string {
  const trimmed = value.trim();
  const upper = trimmed.toUpperCase();
  const match = /^(\d{2})([A-Z]{3})$/.exec(upper);
  if (!match) return trimmed;
  const month = MONTH_MAP[match[2]!];
  if (!month) return trimmed;
  return `${referenceYear}-${month}-${match[1]}`;
}

export function normalizeBCHDate(value: string): string {
  const trimmed = value.trim();
  const cleaned = trimmed.replace(/^0/, '').replace(/F$/, '');
  if (cleaned.length === 6 && /^\d{6}$/.test(cleaned)) {
    return normalizeYYMMDD(cleaned);
  }
  if (cleaned.length > 6) {
    const inner = cleaned.slice(0, 6);
    if (/^\d{6}$/.test(inner)) {
      return normalizeYYMMDD(inner);
    }
    const rightmost6 = cleaned.slice(-6);
    if (/^\d{6}$/.test(rightmost6)) {
      return normalizeYYMMDD(rightmost6);
    }
  }
  return cleaned;
}

export function parseMonthAbbr(abbr: string): number {
  const month = MONTH_MAP[abbr.trim().toUpperCase().slice(0, 3)];
  return month ? Number(month) - 1 : -1;
}
