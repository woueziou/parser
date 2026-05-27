const SUFFIX_LETTERS = new Set(['F', 'B', 'H', 'C', 'E']);

export function parseMonetary(raw: string): number | null {
  let cleaned = raw.trim();

  if (!cleaned) return null;

  if (cleaned.endsWith('{') || cleaned.endsWith('+')) {
    cleaned = cleaned.slice(0, -1);
  }

  const lastChar = cleaned.slice(-1);
  if (SUFFIX_LETTERS.has(lastChar)) {
    cleaned = cleaned.slice(0, -1);
  }

  cleaned = cleaned.trim();
  const digits = cleaned.replace(/^0+/, '') || '0';

  const value = parseInt(digits, 10);
  if (isNaN(value)) return null;

  return value / 100;
}

export function parseMonetaryWithSuffix(raw: string): { amount: number | null; suffix: string | null } {
  let cleaned = raw.trim();
  let suffix: string | null = null;

  if (!cleaned) return { amount: null, suffix: null };

  if (cleaned.endsWith('{') || cleaned.endsWith('+')) {
    cleaned = cleaned.slice(0, -1);
  }

  const lastChar = cleaned.slice(-1);
  if (SUFFIX_LETTERS.has(lastChar)) {
    suffix = lastChar;
    cleaned = cleaned.slice(0, -1);
  }

  cleaned = cleaned.trim();
  const digits = cleaned.replace(/^0+/, '') || '0';

  const value = parseInt(digits, 10);
  if (isNaN(value)) return { amount: null, suffix };

  return { amount: value / 100, suffix };
}

export function normalizeCurrency(raw: string): { currency: string; currencyRaw: string } {
  const trimmed = raw.trim();
  const normalized = trimmed.replace(/\d$/, '');
  return { currency: normalized, currencyRaw: trimmed };
}

export function extractMonetarySegments(data: string, delimiter: '{' | '+' = '{'): string[] {
  const segments: string[] = [];
  let start = 0;

  while (start < data.length) {
    const end = data.indexOf(delimiter, start);
    if (end === -1) break;
    segments.push(data.slice(start, end + 1));
    start = end + 1;
  }

  return segments;
}
