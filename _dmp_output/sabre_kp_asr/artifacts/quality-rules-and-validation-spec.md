# Quality Rules & Validation Spec

## Data Quality Rules

### Rule Q001: Record Completeness
- Every file must contain exactly 1 BFH, 1 BCH, 1 BFT
- Every file must contain at least 1 BOH:03
- Violation → warning, file flagged for review

### Rule Q002: Sequence Integrity  
- Sequence numbers must monotonically increase within each file
- Gaps in sequence numbers → warning (may indicate missing records)
- Sequence number reset → error (indicates corrupt or hand-edited file)

### Rule Q003: Monetary Balance
- BOT_00 totals should approximately match sum of individual ticket amounts for that office
- Large discrepancies (>5% deviation) → warning, file flagged for review
- Note: Cross-office currency differences make exact balance impossible

### Rule Q004: Date Consistency
- File date (from BFH) must match filename date
- BOH office dates must be within the file date range
- BKT document dates must be on or before the file date
- Violation → warning, record flagged

### Rule Q005: Record Type Distribution
- Expected ratio ranges (based on 327-file sample):
  - BKS: 48-55% of total records
  - BKI: 8-12%
  - BAR: 7-11%
  - BKP: 8-12%
  - BKF: 3-6%
  - BKT: 3-5%
  - Others: <5%
- Significant deviation (>2x expected ratio) → info, log for monitoring

### Rule Q006: Currency Consistency
- All monetary fields within a ticket should use the same currency
- Cross-currency tickets → warning, log for review (may indicate multi-currency transactions)
- Currency should match the BOH office currency for that group

### Rule Q007: Passenger Name Format
- BAR name lines should match `LAST/FIRST [MIDDLE] [TITLE]` pattern
- Names with unusual characters or length > 60 chars → info, log

## Validation Function Spec

### Function Signatures

```typescript
// Illustrative TypeScript signatures for validation functions

interface ValidationResult {
  ruleId: string;
  severity: 'error' | 'warning' | 'info';
  file: string;
  lineNumber?: number;
  recordType?: string;
  field?: string;
  message: string;
  rawValue?: string;
  expected?: string;
}

type FileValidator = (file: ParsedFile) => ValidationResult[];
type RecordValidator = (record: ParsedRecord, context: ParseContext) => ValidationResult[];
type FieldValidator = (fieldName: string, raw: string, parsed: unknown, context: ParseContext) => ValidationResult | null;

// File-level validators
function validateFileCompleteness(file: ParsedFile): ValidationResult[];

// Record-level validators
function validateLineLength(line: string): ValidationResult | null;
function validateSequenceNumber(record: ParsedRecord, prevSeq: number): ValidationResult | null;
function validateRecordType(type: string): ValidationResult | null;
function validateFunctionCode(type: string, code: string): ValidationResult | null;

// Field-level validators
function validateDateField(name: string, raw: string, expectedFormat: RegExp): ValidationResult | null;
function validateMonetaryField(name: string, raw: string): ValidationResult | null;
function validateBksDiscriminator(value: string): ValidationResult | null;
```

### Validation Pipeline Order

```
1. File-level checks (completeness, structure)
2. Line-level checks (length, line ending)
3. Record-level checks (type, function code, sequence)
4. Field-level checks (format, delimiter presence)
5. Structural checks (hierarchy, cardinality)
6. Business checks (monetary balance, date consistency)
```

### Validation Run Modes

| Mode | Behavior |
|---|---|
| strict | All errors halt processing; warnings are logged |
| lenient (default) | Errors quarantine only the affected record; continue |
| audit-only | Log all issues; process everything |

## Quarantine & Retry Guide

### Quarantine Store

Each quarantined record stored as:

```json
{
  "id": "<file>:<lineNumber>:<timestamp>",
  "file": "sabre_kp_asr_20240102_3333.txt",
  "lineNumber": 1234,
  "rawLine": "BKS00000005242401020000000322101172305...",
  "reason": "Unknown function code '99' for BKS",
  "ruleId": "D004",
  "severity": "error",
  "timestamp": "2026-05-27T15:55:50Z",
  "schemaVersion": "1.0.0"
}
```

### Retry Strategy

| Scenario | Retry | Action |
|---|---|---|
| Line length ≠ 137 | No | File encoding issue; requires human review |
| Unknown record type | After schema update | Reprocess file with updated layouts |
| Transient IO error | Yes (3 attempts, 1s backoff) | Read operation failure |
| Monetary parse failure | No | Raw value preserved; human review needed |
| Unknown discriminator | After schema update | Add discriminator layout, reprocess |

### Quarantine Thresholds

| Metric | Threshold | Action |
|---|---|---|
| Quarantine rate | >1% of file lines | Flag file for review |
| Unknown record types | >2 distinct types | Suspect format change |
| Consecutive errors | >10 records | Pause processing, alert |
| New function codes | >3 new in one file | Potential format version change |
