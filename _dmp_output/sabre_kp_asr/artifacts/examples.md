# Examples (TypeScript — Illustrative Only)

> **IMPORTANT**: These examples are illustrative and non-production. They demonstrate the parsing strategy concepts. Do not use as-is in production without error handling, testing, and performance tuning.

## Example 1: Record Classification

```typescript
// Illustrative only — demonstrates record type + function code classification

type RecordType = 'BFH' | 'BCH' | 'BFT' | 'BOH' | 'BKT' | 'BKS' | 'BKI' | 'BAR' | 'BKF' | 'BKP' | 'BOT' | 'BMP' | 'BMD';

interface ClassifiedRecord {
  type: RecordType;
  functionCode: string;
  line: string;
}

function classifyRecord(line: string): ClassifiedRecord | null {
  if (line.length < 15) return null;

  const type = line.slice(0, 3) as RecordType;
  const functionCode = line.slice(13, 15);

  return { type, functionCode, line };
}

// Example: "BKS00000005242401020000000322101172305  3 ..."
//   type = "BKS", functionCode = "24"
```

## Example 2: Monetary Field Parsing

```typescript
// Illustrative only — monetary field extraction and normalization

function parseMonetary(raw: string): number | null {
  // Strip field terminators and suffix characters
  const cleaned = raw.replace(/[{+]$/, '')   // remove trailing delimiter
                     .replace(/[FBHCE]$/, '') // remove currency suffix flags
                     .trim();

  const digits = cleaned.replace(/^0+/, ''); // strip leading zeros
  if (digits === '' || digits === '0') return 0;

  const value = parseInt(digits, 10);
  if (isNaN(value)) return null;

  return value / 100; // convert from smallest currency unit
}

// Example: "0000010490{" → 10490 → 104.90
// Example: "0000266554F" → 266554 → 2665.54
```

## Example 3: Fixed-Width Field Extraction

```typescript
// Illustrative only — demonstrates layout-driven field extraction

interface FieldLayout {
  name: string;
  offset: number;
  length: number;
}

function extractFields(line: string, layout: FieldLayout[]): Record<string, string> {
  const result: Record<string, string> = {};

  for (const field of layout) {
    const raw = line.slice(field.offset, field.offset + field.length);
    result[field.name] = raw.trimEnd(); // trim trailing spaces only
  }

  return result;
}

const BOH_LAYOUT: FieldLayout[] = [
  { name: 'recordType', offset: 0, length: 3 },
  { name: 'sequenceNumber', offset: 3, length: 10 },
  { name: 'functionCode', offset: 13, length: 2 },
  { name: 'agentCode', offset: 15, length: 5 },
  { name: 'iataCode', offset: 20, length: 5 },
  { name: 'officeDate', offset: 25, length: 6 },
  { name: 'officeId', offset: 31, length: 6 },
  { name: 'currencyCode', offset: 51, length: 5 },
  { name: 'nextDate', offset: 60, length: 6 },
  { name: 'source', offset: 66, length: 9 },
];

// Usage:
// const fields = extractFields("BOH000000030303202732240102JNBCT...ZAR2...", BOH_LAYOUT);
```

## Example 4: Hierarchical State Machine

```typescript
// Illustrative only — demonstrates the push-down automaton for grouping

type ParserState = 'FILE_START' | 'READY' | 'OFFICE_ACTIVE' | 'TICKET_ACTIVE' | 'SUB_OFFICE';

interface ParseContext {
  currentState: ParserState;
  currentFile: string;
  currentOffice: number;
  currentTicket: string;
  tickets: Ticket[];
  anomalies: Anomaly[];
}

function processLine(ctx: ParseContext, line: string): void {
  const { type, functionCode } = classifyRecord(line);

  switch (ctx.currentState) {
    case 'FILE_START':
      if (type === 'BFH' && functionCode === 'AS') {
        ctx.currentState = 'READY';
      }
      break;

    case 'READY':
      if (type === 'BOH' && functionCode === '03') {
        ctx.currentState = 'OFFICE_ACTIVE';
        ctx.currentOffice++;
      }
      break;

    case 'OFFICE_ACTIVE':
      if (type === 'BOH' && functionCode === '03') {
        ctx.currentOffice++; // new office group
      } else if (type === 'BKT') {
        ctx.currentState = 'TICKET_ACTIVE';
        ctx.currentTicket = `${ctx.currentFile}:${line.slice(3, 13).trim()}`;
      } else if (type === 'BOH' && functionCode !== '03') {
        ctx.currentState = 'SUB_OFFICE';
      } else if (type === 'BFT') {
        ctx.currentState = 'READY'; // or FILE_DONE
      }
      break;

    case 'TICKET_ACTIVE':
      if (type === 'BKT') {
        // Finalize current ticket, start new ticket
        ctx.currentTicket = `${ctx.currentFile}:${line.slice(3, 13).trim()}`;
      } else if (type === 'BOH') {
        ctx.currentState = 'OFFICE_ACTIVE';
        // Finalize current ticket
      } else if (type === 'BFT') {
        ctx.currentState = 'READY';
        // Finalize current ticket
      }
      break;

    case 'SUB_OFFICE':
      if (type === 'BOT' && functionCode === ctx.currentSubOfficeCode) {
        ctx.currentState = 'OFFICE_ACTIVE';
      }
      break;
  }
}
```

## Example 5: Date Normalization

```typescript
// Illustrative only — date format conversion

function normalizeDate_YYMMDD(value: string): string {
  if (!/^\d{6}$/.test(value.trim())) return value.trim();
  return `20${value.slice(0, 2)}-${value.slice(2, 4)}-${value.slice(4, 6)}`;
}

function normalizeDate_DDMMM(value: string, referenceYear: number): string {
  const months: Record<string, string> = {
    JAN: '01', FEB: '02', MAR: '03', APR: '04', MAY: '05', JUN: '06',
    JUL: '07', AUG: '08', SEP: '09', OCT: '10', NOV: '11', DEC: '12',
  };
  const match = value.trim().match(/^(\d{2})([A-Z]{3})$/);
  if (!match) return value.trim();

  const month = months[match[2]];
  if (!month) return value.trim();

  return `${referenceYear}-${month}-${match[1]}`;
}

// Example:
// normalizeDate_YYMMDD("240102") → "2024-01-02"
// normalizeDate_DDMMM("12JAN", 2024) → "2024-01-12"
```

## Example 6: Currency Normalization

```typescript
// Illustrative only — strips trailing modifier digit, preserves raw

function normalizeCurrency(raw: string): { currency: string; currencyRaw: string } {
  const trimmed = raw.trim();
  // Strip trailing digit modifier (e.g. ZAR2 → ZAR, XOF0 → XOF)
  const normalized = trimmed.replace(/\d$/, '');
  return { currency: normalized, currencyRaw: trimmed };
}

// Example:
// normalizeCurrency("ZAR2") → { currency: "ZAR", currencyRaw: "ZAR2" }
// normalizeCurrency("XOF0") → { currency: "XOF", currencyRaw: "XOF0" }
```
