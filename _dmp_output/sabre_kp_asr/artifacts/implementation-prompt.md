# Implementation Prompt

You are tasked with building a Sabre ASR (Airline Sales Report) parser for Kenya Airways (KP) daily sales files. This parser will run in a daily data pipeline — it must handle both historical backfill (the existing 327 files) and ongoing daily ingestion as new files arrive.

## Source of Truth

Read ALL files in `_dmp_output/sabre_kp_asr/artifacts/` as the authoritative specification. Do not guess or invent field positions — they are documented there.

## Key Requirements

### Pipeline Context
- **Two modes**: Batch backfill (process all 327 historical files) and incremental (process one new file per day)
- **State tracking**: Maintain a processing state file to track which files have been processed, their hashes, and schema version used
- **Configurable paths**: Source directory, output directory, quarantine directory must be configurable (environment variables or config file)
- **Idempotent**: Re-processing the same file with the same schema version must produce identical output
- **Graceful recovery**: If the pipeline crashes mid-file, the next run should pick up from the last complete file, not re-process everything

### Input
- Historical: 327 daily `.txt` files in `./files/sabre_asr/`
- Incremental: New files appear daily in the same directory with pattern `sabre_kp_asr_YYYYMMDD_HHMM.txt`
- Format: Fixed-width, 137 characters per line, CRLF terminated, ASCII
- Multi-record-type with function code variants

### Output
- NDJSON (one JSON object per ticket), written to a configurable output directory
- Summary JSON per file (file metadata, office list, ticket count, totals)
- Quarantine log for anomalous records
- Processing state file (JSON) tracking which files have been processed

### Constraints
1. **Language**: TypeScript
2. **No external parser libraries** — use standard library only
3. **Streaming** — read files line by line, do not load entire files into memory
4. **Layout-driven** — all field positions must be defined as configuration data, not hard-coded
5. **Never modify source files**
6. **Pipeline-ready** — must support both batch (all 327 files) and incremental (single daily file) modes
7. **Configurable** — input dir, output dir, quarantine dir, and log level must be configurable via environment or config file
8. **No long-running server** — this is a batch/incremental process, not a web service**

### Record Types to Handle

| Type | Function Codes | Description |
|---|---|---|
| BFH | AS | File header |
| BCH | (spaces) | Control header |
| BFT | (spaces) | File trailer |
| BOH | 03,22,28,32,33,44,66,99 | Office header |
| BKT | TK,EM,EX,XX,CC | Ticket/document |
| BKS | 24 (discriminators: 7,3,0) and 00 | Sales detail / remark |
| BKI | 24 | Itinerary |
| BAR | 24 (dual: accounting + name) | Accounting |
| BKF | 24 | Fare calculation |
| BKP | 24 and 00 | Payment |
| BOT | 00 (summary) and XX (detail) | Other charges |
| BMP | 24 | Misc penalty |
| BMD | 24 | Misc detail |

### Entity Hierarchy

```
File → Office(s) → Ticket(s) → Detail(s)
                              → Itinerary(s)
                              → Accounting
                              → Fare
                              → Payment(s)
       Office → OtherCharge(s) → Penalty(s) → Detail(s)
```

### Critical Implementation Details

1. **Monetary parsing**: Strip `{` and `+` terminators, strip suffix letters (F, B, H, C, E), parse as integer, divide by 100.
2. **BAR dual nature**: If position 37+ contains `/`, it's a passenger name line. Otherwise, it's accounting.
3. **Hierarchical assembly**: Use a push-down automaton (state machine). BOH:03 starts a new office. BKT starts a new ticket. Track state transitions.
4. **Quarantine**: Any line with length ≠ 137, unknown record type, or unknown function code should be quarantined (not skipped silently).
5. **Date handling**: Support YYMMDD, YYYY-MM-DD, DDMMM, and YYMMDDHHMM formats.

## Artifacts to Read

```
artifacts/source-catalog.md              — File inventory and naming
artifacts/file-analysis-report.md        — Format details, all record types
artifacts/data-schema.md                 — Provisional schema and field maps
artifacts/entity-list.md                 — Entity relationships and join keys
artifacts/canonical-rules.md             — Normalization and encoding rules
artifacts/data-dictionary.md             — Field-level definitions and confidence
artifacts/parsing-strategy-guide.md      — Architecture and stage descriptions
artifacts/best-practices-and-guardrails.md — Quality rules and drift detection
artifacts/confidence-and-ambiguity-log.md — Known uncertainties and resolutions
artifacts/drift-detection-and-schema-versioning.md — Drift rules and versioning
artifacts/quality-rules-and-validation-spec.md — Validation functions and quarantine
artifacts/consumer-requirements-and-gaps.md — Consumer needs and gaps
artifacts/security-and-maintainability.md — Security, recovery, config, health
artifacts/parser-blockers-and-follow-ups.md — Remaining open items
artifacts/examples.md                    — TypeScript illustrative examples
artifacts/dos-and-donts.md               — Implementation guidance
artifacts/edge-cases-and-risk-matrix.md  — Known risks and edge cases
artifacts/implementation-roadmap.md      — Build phases and estimates
artifacts/implementation-handoff.md      — Final handoff assembly and checklist
```

## Resolved Decisions (from discussion with data owner)

- **Currency modifier**: Strip trailing digit (ZAR2 → ZAR), preserve raw as `currencyRaw`
- **Monetary suffix letters**: Strip for parsing, preserve raw alongside parsed amount
- **BKT reserved fields**: Map as `reserved1`–`reserved3`, drift-monitored
- **BFT trailer totals**: Label as `total1`–`total6`, drift-monitored; all currently zero
- **Date gaps**: Log at info level only; expected missing data
- **BAR heuristic**: `/` delimiter at pos37+ confirmed reliable across all 398,796 records
- **BOH function codes**: Generic labels (03=primary, others=sub-office)

## Rules for Implementation

1. **Artifacts are the source of truth** — do not guess field positions
2. **Stop on conflicts** — flag contradictions between source and artifacts
3. **Report unresolved gaps** — document assumptions during implementation
4. **Implement documented tests** — every validation rule must have a test
5. **Layout-driven** — field positions must be configuration, not procedural code
6. **Streaming required** — never load entire files into memory
7. **Pipeline-oriented design** — the parser is a module/function called by a pipeline scheduler, not a standalone CLI. Expose a `processFile(filePath, options?)` function and a `processAll(sourceDir)` function.
8. **State over re-scanning** — use the processing state file to determine what needs processing, not directory listing heuristics

## Success Criteria

1. All 327 historical files parse without fatal errors
2. All 13 record types and their function code variants are identified
3. Ticket hierarchy is correctly assembled (offices → tickets → details)
4. Monetary values are correctly parsed (including `{`, `+`, and suffix handling)
5. Quarantine log captures all truly anomalous records
6. Output is valid NDJSON with consistent schema
7. Processing is stream-based and handles the largest files without memory issues
8. Processing state file correctly tracks which files have been processed and their hashes
9. Incremental mode: processing a single new file produces correct output without re-processing historical files
10. Idempotent: re-running on already-processed files produces identical output (or skips them)
11. Configurable paths: changing output directory via config redirects all output correctly
