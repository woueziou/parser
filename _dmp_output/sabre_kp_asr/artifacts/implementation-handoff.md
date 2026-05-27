# Implementation Handoff

## Workflow Summary

| Field | Value |
|---|---|
| Workflow ID | `sabre_kp_asr` |
| Title | Sabre KP ASR parser |
| Status | Complete — ready for implementation |
| Language | TypeScript |
| Schema naming | Keep original format |
| Data owner | Finance |
| Cadence | Daily |
| Total files | 327 (2024-01-02 to 2024-12-31) |
| Total records | ~4.13M |
| Total volume | ~570 MB |

## Artifact Priority Order

Read in this order for implementation:

| Order | Artifact | Purpose |
|---|---|---|
| 1 | `source-catalog.md` | File inventory, naming, coverage |
| 2 | `file-analysis-report.md` | Record types, hierarchy, field layouts |
| 3 | `data-schema.md` | Entity model, field offsets, type mappings |
| 4 | `entity-list.md` | Join keys, cardinality, boundary rules |
| 5 | `canonical-rules.md` | Normalization, enum mapping, encoding |
| 6 | `data-dictionary.md` | Field-level semantics, confidence, evidence |
| 7 | `parsing-strategy-guide.md` | Architecture, state machine, stages |
| 8 | `best-practices-and-guardrails.md` | Safety, drift detection, consumer reqs |
| 9 | `confidence-and-ambiguity-log.md` | Known uncertainties and resolutions |
| 10 | `drift-detection-and-schema-versioning.md` | Drift rules, versioning plan |
| 11 | `quality-rules-and-validation-spec.md` | Validation functions, quarantine, retry |
| 12 | `consumer-requirements-and-gaps.md` | Consumer needs, validation gaps |
| 13 | `security-and-maintainability.md` | Security, error recovery, config, health |
| 14 | `parser-blockers-and-follow-ups.md` | Remaining open items |
| 15 | `examples.md` | TypeScript illustrative snippets |
| 16 | `dos-and-donts.md` | Implementation guidance |
| 17 | `edge-cases-and-risk-matrix.md` | Risks, edge cases, mitigations |
| 18 | `implementation-roadmap.md` | Build phases and estimates |

## Resolved Decisions

All ambiguities from the analysis phase have been resolved with the data owner:

| Topic | Decision |
|---|---|
| BOH function codes (03,22,28,32,33,44,66,99) | Label generically: `03`=primary office, others=sub-office. No public Sabre documentation exists. |
| Currency modifier digit (ZAR2, XOF0) | Strip trailing digit for normalized `currency` field; preserve raw as `currencyRaw`. |
| Monetary suffix letters (F, B, H, C, E) | Strip for numeric parsing; preserve raw value alongside parsed amount. |
| BKT reserved fields (pos 105-131) | Map as `reserved1`/`reserved2`/`reserved3`; drift detector flags non-zero values. |
| BFT trailer totals | All-zero in all 327 files. Label as `total1`–`total6`; drift-monitored. |
| Date gaps (38 missing days) | Expected missing data. Log at info level only; no alerting. |
| Timestamp anomalies (3333, 0052) | Benign. Log at info level only. |
| BAR name detection heuristic | `/` delimiter confirmed reliable across all 398,796 BAR records. No false positives or negatives detected. |
| Preferred parser libraries | None specified. Use standard TypeScript library only. |

## Remaining Open Items (Non-Blocking)

These are safe to defer but should be revisited:

| Item | When | Action |
|---|---|---|
| BKT_XX layout verification | Phase 1 (pre-delivery) | Sample-check 10 `XX` records against `TK` layout |
| BKS_24 tokenization validation | Phase 2 | Compare `{`-tokenization vs position-based parsing on 10 files |
| Multi-year validation | Post-deployment | Test against 2023/2025 files when available |
| Finance output reconciliation | Post-deployment | Finance team reviews parsed totals vs known monthly figures |
| Sabre documentation request | Ongoing | Official ASR spec would confirm field semantics |

## Implementation Rules

1. **Artifacts are the source of truth.** All field positions, record types, and parsing rules are documented in `artifacts/`. Do not guess.
2. **Stop on conflicts.** If the source data contradicts an artifact, stop and flag it rather than guessing.
3. **Report unresolved gaps.** Log any assumptions made during implementation as inline comments and in the implementation report.
4. **Implement documented tests.** Every validation rule in `quality-rules-and-validation-spec.md` must have a test.
5. **All code examples are illustrative.** Do not copy examples from `examples.md` into production. They demonstrate concepts only.
6. **Never generate runnable parser code as part of this handoff.** The implementation phase is a separate effort.
7. **Must be layout-driven.** Field positions must be configuration data, not procedural code.
8. **Streaming required.** Never load entire files into memory.

## Rollout Checklist

### Pre-Implementation
- [ ] TypeScript runtime available (Bun or Node.js 18+)
- [ ] All 327 source files accessible at `./files/sabre_asr/`
- [ ] Output directory created with correct permissions
- [ ] Quarantine log directory created
- [ ] Processing state file initialized

### Phase 1 — Foundation
- [ ] Layout configuration files created for all 13 record types and variants
- [ ] `LineReader` — streams file, splits by CRLF, validates line length
- [ ] `RecordClassifier` — extracts type + function code, maps to layout
- [ ] `FieldExtractor` — slices lines by layout offsets
- [ ] `MonetaryParser` — handles `{`, `+`, suffix letters
- [ ] Quarantine mechanism implemented
- [ ] Output: can parse a single file end-to-end

### Phase 2 — Hierarchical Assembly
- [ ] State machine implemented (FILE_START → OFFICE → TICKET → SUB_OFFICE)
- [ ] BAR dual-nature detection (accounting vs name) integrated
- [ ] Entity tree assembly (File → Office → Ticket → Details)
- [ ] Cross-file processing with manifest
- [ ] Date gap detection (info-level logging)
- [ ] Output: all 327 files processed, per-ticket NDJSON produced

### Phase 3 — Normalization & Validation
- [ ] Date normalization (YYMMDD, DDMMM, YYYY-MM-DD, YYMMDDHHMM)
- [ ] Monetary normalization (cents → decimal, suffix stripping)
- [ ] Currency modifier stripping, raw preservation
- [ ] String trimming and null handling
- [ ] Business validation rules (Q001–Q007)
- [ ] Output: clean, normalized data with quarantine logs

### Phase 4 — Testing
- [ ] Unit tests for all record type classifications
- [ ] Unit tests for all field extractors
- [ ] Unit tests for monetary parsing variants
- [ ] Integration tests on 5 representative files
- [ ] Edge case tests (empty, sparse, anomalous files)
- [ ] Drift simulation tests (unknown types, changed layouts)
- [ ] Quarantine log verified against known anomalies

### Phase 5 — Deployment
- [ ] Pipeline scheduling configured (daily cron)
- [ ] File discovery by date pattern
- [ ] Idempotent re-processing (hash-based skip)
- [ ] Monitoring alerts for quarantine thresholds, drift events
- [ ] Date gap reporting
- [ ] Documentation completed (README, output format, known limits)
- [ ] Finance team signs off on output for 1 sample week

## Final Note

This handoff contains everything needed to build a Sabre KP ASR parser in TypeScript. The 17 artifacts in `artifacts/` cover the format spec, schema, parsing strategy, validation, security, drift detection, and rollout plan. The implementation phase should follow the 5-phase roadmap (estimated 8-13 days) and respect all documented constraints.
