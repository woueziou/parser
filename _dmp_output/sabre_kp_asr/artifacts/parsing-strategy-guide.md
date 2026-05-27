# Parsing Strategy Guide

## Architecture Overview

```
┌─────────────────────────────┐
│       LineReader            │
│  (read file, split by CRLF) │
└──────────┬──────────────────┘
           │ 137-char lines
           ▼
┌─────────────────────────────┐
│      RecordClassifier       │
│  (parse 3-char type +       │
│   2-char function code)     │
└──────────┬──────────────────┘
           │ typed records
           ▼
┌─────────────────────────────┐
│   PositionalFieldExtractor  │
│  (extract fields by offset  │
│   per record type + variant)│
└──────────┬──────────────────┘
           │ field-value maps
           ▼
┌─────────────────────────────┐
│    HierarchicalAssembler    │
│   (group into tree: file →  │
│    office → ticket → items) │
└──────────┬──────────────────┘
           │ entity tree
           ▼
┌─────────────────────────────┐
│    Normalizer / Validator   │
│  (apply canonical rules,    │
│   quarantine anomalies)     │
└──────────┬──────────────────┘
           │ clean output
           ▼
┌─────────────────────────────┐
│        OutputWriter         │
│  (JSON, NDJSON, or DB)      │
└─────────────────────────────┘
```

## Stage 1: File Reading

### Record Boundaries

- **Line length**: Exactly 137 characters (including CRLF = 139 bytes on disk).
- **Line terminator**: CRLF (`\r\n`). Use binary-safe line splitting.
- **Encoding**: ASCII. Read as `latin1` or `ascii` to preserve all bytes.
- **Empty lines**: None expected. If encountered, skip.

### Sample Limitations

- 327 files, ~4.13M lines total, ~570 MB.
- Files range from 2,492 to 21,956 lines.
- The sample covers an entire calendar year (2024) with 38 missing dates.
- Missing dates may indicate: weekends, holidays, system outages, or periods with no sales.

**What the sample proves**: Full-year seasonality, all major record types and function codes, multiple office/currency structures, hierarchical grouping patterns.

**What the sample cannot prove**: Whether new function codes appear in future files; whether field positions shift in newer ASR versions; edge cases with monetary overflow.

## Stage 2: Record Classification

### Classification Logic

```
1. Read first 3 chars → record type (BFH, BCH, BOH, BKT, BKS, BKI, BAR, BKF, BKP, BOT, BMP, BMD, BFT)
2. If record type is BKT:
   - Read chars 13-14 → function code (TK, EM, EX, XX, CC)
3. If record type is BOH:
   - Read chars 13-14 → office function code (03, 22, 28, 32, 33, 44, 66, 99)
4. If record type is BKS:
   - Read chars 13-14 → if "24", use BKS_24 layout; if "00", use BKS_00 layout
   - For BKS_24, read char 33 → discriminator (7, 3, 0)
5. If record type is BKP:
   - Read chars 13-14 → if "24", use BKP_24 layout; if "00", use BKP_00 layout
6. If record type is BOT:
   - Read chars 13-14 → if "00", use BOT_00 layout; otherwise use BOT_XX layout
7. If record type is BAR:
   - Read char 37+ content → heuristic: if contains "/" = passenger name line; else = accounting line
```

### Unrecognized Records

- Unknown record types (any 3-char code not in known set): **quarantine** with context (file name, line number, raw text).
- Unknown function codes: **quarantine**. Log a warning and treat as the base record type with unknown variant.

## Stage 3: Field Extraction

### Fixed-Width Strategy

For each record type + function code combination, define an **offset map**:

```typescript
type FieldMap = Array<{
  name: string;
  start: number;  // 0-indexed
  length: number;
  type: 'string' | 'monetary' | 'date' | 'code';
}>;
```

Each record type's field map is applied in order. After extracting a field, trim trailing spaces.

### Monetary Field Strategy

Monetary fields use `{` (0x7B) or `+` (0x2B) as terminators. Parsing approach:

```
1. Find all `{` characters in the record (or `+` for BOT_00)
2. For each segment ending with `{`:
   a. Strip the `{`
   b. Strip trailing spaces
   c. Strip suffix letters (F, B, H, C, E, etc.)
   d. Parse remaining digits as integer
   e. Divide by 100 to get decimal value
   f. Record the currency (from context or adjacent field)
```

### Date Field Strategy

| Format | Parser |
|---|---|
| `YYMMDD` | Prefix `20`, parse as ISO date |
| `YYYY-MM-DD` | Direct ISO parse |
| `DDMMM` (e.g. `12JAN`) | Assume same year as file, parse month abbreviation |
| `YYMMDDHHMM` | Prefix `20`, parse as ISO datetime |

## Stage 4: Hierarchical Assembly

### State Machine Approach

Parse the file as a push-down automaton:

```
States:
  FILE_START → expect BFH
  HEADER_SEEN → expect BCH
  CONTROL_SEEN → expect BOH:03
  OFFICE_ACTIVE → group BKT and BOT records
  TICKET_ACTIVE → group BKS, BKI, BAR, BKF, BKP records
  SUB_OFFICE → nested BOH:XX → BOT:XX records

Transitions:
  BFH + BCH + BOH:03 → OFFICE_ACTIVE
  BOH:03 (while in OFFICE_ACTIVE) → close current office, start new office
  BKT (while in OFFICE_ACTIVE) → TICKET_ACTIVE
  BKT (while in TICKET_ACTIVE) → close current ticket, start new ticket
  BOH:XX (XX≠03) (while in OFFICE_ACTIVE) → SUB_OFFICE (enter)
  BOT:XX matches BOH:XX → close sub-office, return to OFFICE_ACTIVE
  BFT or EOF → close all, FILE_DONE
```

### Grouping Rules

1. A "ticket group" consists of exactly one BKT followed by 0+ BKS, BKI, BAR, BKF, BKP records.
2. BKS must follow BKT and precede the next BKT or BOH.
3. BAR appears once per ticket — the first BAR with accounting data and optionally a second with passenger name.
4. BKF appears once per ticket after BKS/BKI and before BKP.
5. BKP records appear after BKF and before the next BKT/BOH.
6. BOT records are associated with the preceding BOH (by matching function code), not with individual tickets.
7. BMP/BMD belong to the immediately preceding BOT record.

## Stage 5: Validation & Quarantine

### Validation Rules

| Rule | Action |
|---|---|
| Line length ≠ 137 | Quarantine line |
| Unknown 3-char type | Quarantine record |
| Sequence number decreases | Log warning, still parse |
| CRLF missing | Try to recover; quarantine if corrupt |
| BKS_24 with unknown discriminator | Parse as generic record |
| Monetary field with non-digit content | Log warning, store raw value |
| Mismatched BOT/BOH function code | Log warning, still group |

### Quarantine Format

Store quarantined records as:

```json
{
  "fileName": "sabre_kp_asr_20240102_3333.txt",
  "lineNumber": 1234,
  "rawLine": "...",
  "reason": "Unknown record type 'XYZ'",
  "recoverable": false
}
```

## Recommended Technology (TypeScript)

```typescript
// Recommended approach - no external parser library needed
interface RecordField {
  name: string;
  offset: number;
  length: number;
  transform?: (raw: string) => unknown;
}

type RecordLayout = RecordField[];

const LAYOUTS: Record<string, RecordLayout> = {
  BFH_AS: [
    { name: 'recordType', offset: 0, length: 3 },
    { name: 'sequenceNumber', offset: 3, length: 10 },
    { name: 'functionCode', offset: 13, length: 2 },
    { name: 'formatVersion', offset: 15, length: 3 },
    { name: 'fileDate', offset: 29, length: 12 },
  ],
  // ... additional layouts
};
```

## Implementation Assumptions

1. **All future files follow the same format** — same record types, same field positions, same line length.
2. **`{` and `+` are reliable delimiters** — no monetary field value contains these characters naturally.
3. **Sequence numbers are monotonic** — they increase within each file but reset across files.
4. **No mixed-record-type lines** — every line is exactly one record.
5. **BOH_XX and BOT_XX share the same function codes** — they always appear as pairs.
6. **File date and filename date match** — the sales date in the filename corresponds to the BFH date.
