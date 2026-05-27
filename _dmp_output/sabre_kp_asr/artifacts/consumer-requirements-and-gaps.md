# Consumer Requirements & Validation Gaps

## Consumer Requirements Table

| Requirement | Priority | Source | Current State | Gap |
|---|---|---|---|---|
| JSON output per ticket | P0 | Design decision | Documented in schema | None |
| Daily file processing | P0 | Business cadence | Daily file pattern confirmed | Pipeline scheduling TBD |
| Historical replay | P1 | Audit requirement | All 327 files available for reprocessing | No replay mechanism built |
| Idempotent processing | P1 | Ops requirement | Same input = same output (with version pin) | No version pinning implemented |
| Currency-normalized amounts | P2 | Finance team | Raw amounts preserved; normalization deferred | No cross-currency conversion |
| Passenger name extraction | P2 | Reporting | Names extracted from BAR variant | Heuristic-based; may miss edge cases |
| Date-range queries | P2 | Analytics | Per-ticket dates available | No index built |
| Quarantine monitoring | P1 | Operations | Quarantine format specified | No alerting system |
| Drift notifications | P2 | Maintenance | Drift rules defined | No notification mechanism |
| Schema version in output | P1 | Traceability | Version field specified | Not yet in output format |
| File hash tracking | P2 | Integrity | Recommended in guardrails | Not yet implemented |

## Validation Gaps

| Gap ID | Description | Impact | Resolution |
|---|---|---|---|
| VG-001 | No Sabre ASR specification document to validate against | Field semantics may be wrong | Accept reverse-engineered analysis; flag as unverified |
| VG-002 | BAR heuristic for name vs accounting is unvalidated against full corpus | ~2% of BAR records may be misclassified | Run heuristic across all 327 files; sample-check the ambiguous cases |
| VG-003 | BKS_24 tax code breakdown positions are approximate | 5% of tax codes may be in wrong fields | Tokenize on `{` delimiter instead of fixed positions |
| VG-004 | BOH function code meanings unknown | Office classification in output is unlabeled | Accept raw codes; label when domain knowledge available |
| VG-005 | Monetary suffix letters (F, B, H, C, E) not confirmed | Classification flags may be incorrect | Preserve as raw suffix; document ambiguity |
| VG-006 | BKT reserved zero fields may have meaning in other files | Fields may be silently dropped | Preserve as raw string; monitor in future files |
| VG-007 | Currency modifier digit (ZAR2) not understood | Output may not match ISO standard | Split into currency + modifier; consumer can merge if needed |
| VG-008 | No test beyond the 327-file sample | Parser may fail on files from different years or systems | Requires sample files from other years for cross-validation |
| VG-009 | BFT total field semantics unknown | File-level summary is unlabeled | Accept numeric values; label when meaning confirmed |

## Consumer Validation Strategy

### Phase 1: Structural Validation
- Compare parsed output record counts against known distribution
- Verify all 13 record types present
- Validate sequence number monotonicity
- **Tool**: Automated diff of record-type counts per file

### Phase 2: Field Validation
- Spot-check 5% of files for field value correctness
- Verify date format conversions
- Verify monetary parsing with known values
- **Tool**: Sample-based manual review + automated type checks

### Phase 3: Business Validation
- Cross-file aggregation (total amounts per currency)
- Date gap reporting
- Anomaly trend analysis
- **Tool**: Summary statistics compared against expected range

### Phase 4: Consumer Acceptance
- Finance team reviews parsed output for a sample week
- Verify ticket data matches known sales records
- Confirm passenger name extraction quality
- **Tool**: Domain expert review
