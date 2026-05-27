# Edge Cases & Risk Matrix

## Risk Matrix

| Risk | Probability | Impact | Mitigation |
|---|---|---|---|
| Unknown record type appears | Low | Medium | Quarantine record, log warning, continue |
| Line length ≠ 137 | Low | High | Quarantine line, check file encoding |
| Missing `{` delimiter in monetary field | Low | Medium | Attempt lenient parse, log anomaly |
| New BKS discriminator value | Low | Medium | Parse as generic BKS_24, log warning |
| Sequence number out of order | Low | Low | Log anomaly, continue parsing |
| Invalid date format in field | Low | Medium | Store raw value, log warning |
| File encoding is not ASCII | Low | High | Detect encoding, attempt conversion |
| BOH/BOT function code mismatch | Low | Medium | Log warning, group loosely |
| Empty file | Low | Medium | Log, skip, check delivery pipeline |
| File with only header/trailer (no data) | Low | Low | Parse headers, produce empty result |
| Different ASR format version | Low | Medium | Parse known fields, log unknown areas |
| CR missing, LF only | Medium | Low | Handle both line ending styles |

## Edge Cases

### 1. Extended Missing Date Ranges

**Files**: 19-day gap (Jan 3-21), 11-day gap (Jul 22-Aug 1), 3-day Christmas gap.

**Impact on parser**: None — the parser processes each file independently. Gaps affect business analysis (e.g. missing revenue for those dates) but not parsing logic.

**Recommendation**: The ingestion pipeline should detect date gaps and report them as data quality issues.

### 2. File Timestamp Variation

**Files**: Most use `2300`-`2303` timestamps. The first file (`20240102`) uses `3333`. Some files in July (`20240721`) use `0052`.

**Impact on parser**: None — the timestamp in the filename is metadata. The parser should handle any 4-digit timestamp.

### 3. Variable File Sizes

**Files**: Range from 336 KB (2,492 lines) to 2.96 MB (21,956 lines).

**Impact on parser**: Must handle both small and large files without assuming minimum row counts. A small file might have only 1-2 tickets.

### 4. Zero-Record Types

BMP/BMD/BOT are optional — many tickets won't have them. BKS_00 (remarks) is also optional.

**Impact on parser**: The hierarchical assembler must not require these record types. Gracefully handle missing optional types.

### 5. BAR Dual Nature

BAR records serve two purposes: accounting data (with `{`-delimited monetary fields) and passenger name (free text with `/` separator).

**Detection heuristic**: If the data at position 37+ contains text with a `/` character (like `OKOUNA NUNES BOIMBO/CHRISTIAN`), it's a name line. Otherwise, it's accounting data.

**Risk**: The heuristic could fail if a name doesn't contain `/` or if an accounting field happens to contain `/`. Monitor and log ambiguous cases.

### 6. BKS_24 Discriminator Values

Only values `7`, `3`, and `0` were observed. Future files may introduce new discriminators with different layouts.

**Impact**: Without a matching layout, the parser can still extract common header fields (recordType, sequenceNumber, functionCode, referenceData) but cannot parse the type-specific fields.

### 7. BKT Unknown Function Codes

`XX` appears 1,529 times across all files — possibly canceled/voided documents. Its layout may differ from `TK`.

**Recommendation**: Verify BKT_XX layout against known Sabre ASR specs. Currently assumed identical to TK with different status.

### 8. Embedded Delimiter Characters

Monetary values use `{` (0x7B) and `+` (0x2B) as terminators. If these characters appear naturally in text fields (unlikely but possible), they could be misinterpreted.

**Risk level**: Low — these are control characters in the ASR format and unlikely to appear in free text.

### 9. Currency Modifier Digits

Codes like `ZAR2`, `XOF0`, `GMD0` have a trailing digit whose meaning is unclear.

**Risk**: Low — it doesn't affect parsing, but downstream consumers might misinterpret the currency code. Document as-is.

### 10. BOH/BOT Paired Function Codes

BOH and BOT records share matching function codes (03, 22, etc.). If a BOT appears without a matching BOH (or vice versa), grouping becomes ambiguous.

**Mitigation**: Group by function code and sequence number proximity. Log unmatched pairs.

### 11. Monetary Value Overflow

Some monetary values use suffix letters: `F` (foreign), `B`, `H`, `C`, `E` (type indicators). These must be stripped before numeric parsing.

**Edge case**: A value like `0000000000{` (all zeros) — parse as 0. An empty `{` — parse as null/missing.
