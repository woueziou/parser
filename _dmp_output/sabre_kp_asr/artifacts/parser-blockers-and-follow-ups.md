# Parser Blockers & Follow-ups

## Parser Blockers

These must be resolved before the parser can be considered production-ready:

| Blocker ID | Description | Severity | Owner | Resolution |
|---|---|---|---|---|
| B-001 | BAR name vs accounting detection heuristic needs validation across all 327 files | Medium | Development | Run detection across corpus; sample-check 100 ambiguous cases |
| B-002 | BKS_24 tax code breakdown positions need verification against Sabre ASR documentation | Medium | Development | Either find documentation or accept `{`-tokenization approach |
| B-003 | BKT_XX (canceled) layout may differ from TK — verify against 1,529 samples | Low | Development | Sample 10 BKT_XX records; compare field positions with TK |
| B-004 | No test data from other years — parser was designed for 2024 format only | Medium | Operations | Request sample files from 2023 and 2025 when available |
| B-005 | BOT total field semantics unknown — 6+ fields with unclear business meaning | Low | Business | Finance team to review BFT output and map to known totals |
| B-006 | Monetary suffix letters (F, B, H, C, E) undocumented — may affect financial accuracy | Low | Business | Confirm with Sabre documentation or Finance team |
| B-007 | Currency modifier digit (ZAR2) may cause downstream mapping failures | Medium | Business | Finance team to confirm whether to strip or keep modifier |

## Low-Confidence Classification Follow-ups

These items need human input to improve classification:

| Item | Current Classification | Question |
|---|---|---|
| BOH function codes | Unknown semantics | What do the office function codes (03, 22, 28, 32, 33, 44, 66, 99) represent in the Sabre ASR system? |
| Currency modifier digit | Unknown semantics | What does the trailing digit in currency codes (ZAR2, XOF0) indicate — decimal places, rounding, or something else? |
| Monetary suffix letters | Partially known | What do the suffix letters (F=foreign, B, H, C, E) mean for monetary values? Is F the only foreign flag? |
| BFT totals | Unknown semantics | What are the 6 accumulated total fields in the file trailer? |
| BKT reserved fields | Unknown purpose | What are the three zero-filled fields in the BKT record at positions 105-113, 115-122, 124-131? |
| Date gap reasons | Unknown cause | Why are 38 dates missing? Specifically the 19-day Jan gap and 11-day Jul gap — system migration, data retention, or no sales? |
| Timestamp variation | Unknown cause | Why does the 2024-01-02 file use "3333" as its timestamp? Is this a system initialization artifact? |

## Recommended Actions Before Implementation

### Short-term (before parser coding begins)

1. **Validate BAR heuristic**: Run a script across all 327 files to classify BAR records as accounting vs. name. Manually review 50 ambiguous cases.
2. **Confirm BKT_XX layout**: Extract 20 BKT_XX records and verify they have the same field positions as BKT_TK.
3. **Decide on modifier handling**: Ask Finance whether to strip currency modifier digits (ZAR2 → ZAR) or preserve them.

### Medium-term (during parser development)

4. **Cross-validate BKS_24 tokenization**: Build a prototype parser that tokenizes on `{` delimiters and compare results with position-based parsing for 10 files.
5. **Establish testing baseline**: Document the expected record counts, type distribution, and monetary totals for 5 reference files.
6. **Request Sabre documentation**: Obtain the official ASR format specification if available.

### Long-term (post-deployment)

7. **Multi-year validation**: Test parser against files from 2023 and 2025 when they become available.
8. **Business validation**: Finance team to reconcile parsed output against known monthly sales figures.
9. **Drift baseline**: Establish expected ratios and patterns as the baseline for automated drift detection.
