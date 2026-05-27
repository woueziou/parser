# Confidence & Ambiguity Log

## Confidence Summary

| Domain | Confidence | Evidence |
|---|---|---|
| File format (fixed-width, 137 chars, CRLF) | High | Verified across 327 files |
| Record types (all 13 types) | High | All present in every file |
| Function code classification | High | Consistent distribution across files |
| BOH field positions | High | Office ID, dates, currency all consistent |
| BKT field positions | High | Document type, office, date stable |
| BKI field positions | High | Origin, destination, flight fields consistent |
| BKF field structure | High | Free-form fare construction — content parsing is medium |
| BKS_00 field structure | High | Free-text remark field |
| BKS_24 field positions (header) | High | Reference data, discriminator |
| BKS_24 field positions (detail) | Medium | `{`-delimited tax/fee breakdown — exact fields uncertain |
| BKP field positions | Medium | Header fields known; detail breakdown uncertain |
| BAR field positions | Medium | Accounting totals known; exact sub-field boundaries uncertain |
| BAR passenger name detection | Medium | Heuristic-based (`/` detection) |
| BOT_00 field structure | High | 9 `+`-delimited total fields |
| BOT_XX detail field positions | Medium | `{`-delimited, exact layout uncertain |
| BMP/BMD field positions | Medium | Description known; monetary detail layout uncertain |
| BFT field positions | Medium | 6 `{`-delimited totals — field semantics uncertain |
| Monetary delimiter semantics (`{`, `+`) | High | Reliable as field terminators |
| Monetary suffix letters (F, B, H, C, E) | Medium | Stripping works; exact meaning per letter is inferred |
| Currency modifier digits (ZAR2, XOF0) | Low | Meaning unknown — preserved as-is |
| BOH function code meanings (03, 22, 28, 32, etc.) | Low | Role of each sub-office type not understood |
| Date gaps | High | 38 missing dates confirmed — likely non-operational days |
| BKT_XX (canceled) | Medium | Assumed same layout as TK; not verified |

## Ambiguity Log

### A-001: BKS_24 Tax/Fee Breakdown Layout

**Description**: The BKS_24 detail segment (after discriminator at char33) contains variable-length tax/fee breakdowns using `{`-delimited fields. The exact number and position of tax codes varies by record subtype.

**Impact on parser**: Detail parsing must be data-driven (tokenize on `{`) rather than position-based.

**Resolution**: Accept the variable-length approach. Use `{` as the primary structural delimiter. Document that position-based parsing would fail for records with different tax counts.

### A-002: BAR Dual Record Nature

**Description**: The BAR record type serves two purposes — accounting totals and passenger name — with different field layouts for each.

**Impact on parser**: Parser must detect which variant a BAR record is and apply different extraction logic.

**Resolution**: Use position 37+ content as a heuristic: if it contains `/`, treat as name line; otherwise, treat as accounting. Accept the heuristic may have false positives/negatives.

### A-003: Monetary Suffix Letter Meanings

**Description**: Monetary values are sometimes followed by single suffix letters: `F` (foreign), `B`, `H`, `C`, `E`. The precise meaning of each suffix is inferred from context but not verified against Sabre documentation.

**Impact on parser**: Parsing is unaffected (suffixes are stripped for numeric conversion), but downstream classification may be wrong.

**Resolution**: Log the suffix letter in a separate `amountSuffix` field so consumers can interpret if needed.

### A-004: Currency Code Modifier Digit

**Description**: Currency codes have a trailing digit (e.g., `ZAR2`, `XOF0`, `GMD0`). The digit's meaning is unknown — could indicate decimal places, rounding rule, or a legacy artifact.

**Impact on parser**: Stripped for normalized output but preserved as raw.

**Resolution**: Output `currency: "ZAR"` (normalized) and `currencyRaw: "ZAR2"` (raw). Document as resolved — user confirmed strip behavior with raw preservation.

### A-005: BOH Function Code Semantics

**Description**: The function codes on BOH and BOT records (03, 22, 28, 32, 33, 44, 66, 99) clearly categorize offices/charges, but their specific meaning is unknown.

**Impact on parser**: Grouping is handled correctly (matching codes pair BOH with BOT). Business meaning depends on domain knowledge.

**Resolution**: Use numeric enum values. Map to descriptive labels when meaning is confirmed. No parsing impact.

### A-006: BKT Reserved Zero Fields

**Description**: Three areas in BKT (positions 105-113, 115-122, 124-131) are zero-filled in all observed samples. Their purpose is unknown.

**Impact on parser**: Include in output as raw strings. If they are always zero, they may be safely ignored.

**Resolution**: Preserve as `reserved` fields. Monitor for non-zero values in future files.

### A-007: BFT Total Field Semantics

**Description**: The file trailer BFT contains 6 `{`-delimited numeric fields. Their specific meanings (total monetary, total count, etc.) are unknown.

**Impact on parser**: Parsed as `total1` through `total6`. Business meaning requires domain knowledge.

**Resolution**: Name generically (total1-total6). Document as unclassified.

### A-008: File Date Gaps — Nature Unknown

**Description**: 38 dates with no files. The Jan 19-day gap and Jul 11-day gap are too large for normal non-operational days. These may indicate:
- System migration or outage periods
- Data retention/deletion policies
- Different reporting schedules for those periods

**Impact on parser**: None. The ingestion pipeline should log at info level only; no alerting.

**Resolution**: Log gaps as info-level entries. Do not treat as anomalies. User confirmed these are expected missing data.

### A-009: Timestamp Anomalies

**Description**: Most daily files use `23XX` timestamps (late-night generation). But `20240102` uses `3333` and `20240721` uses `0052`. The `3333` timestamp is unusual — possibly a test or system initialization artifact.

**Impact on parser**: None. Timestamps are metadata.

**Resolution**: Detect and log unusual timestamps as informational warnings.

### A-010: BKS_24 Discriminator Coverage

**Description**: Only three discriminator values observed (7, 3, 0) across all 327 files. There may be additional discriminators in future files that change the record layout.

**Impact on parser**: If new discriminators appear, the parser must fall back to a generic layout.

**Resolution**: Implement a fallback layout for unknown discriminators. Log and quarantine if critical fields cannot be extracted.
