# Implementation Roadmap

## Phase 1: Foundation (estimated 2-3 days)

### Step 1.1: Layout Definitions
- Create a TypeScript configuration file with all record type + function code layouts
- Define field offset, length, type, and optional transform for each layout
- Include all 13 record types and their variants

### Step 1.2: Core Parser Engine
- Implement `LineReader` — stream file, split by CRLF
- Implement `RecordClassifier` — extract type + function code, look up layout
- Implement `FieldExtractor` — slice line by layout offsets, trim spaces
- Implement `MonetaryParser` — strip `{`, `+`, suffix letters, convert to integer

### Step 1.3: Validation & Quarantine
- Line length check (≠137 → quarantine)
- Unknown record type/function code → quarantine
- Monetary field validation → log warning

**Deliverable**: Can read any single file, classify all records, extract fields, quarantine anomalies.

## Phase 2: Hierarchical Assembly (estimated 2-3 days)

### Step 2.1: State Machine
- Implement the push-down automaton for grouping
- File → Office → Ticket → Detail hierarchy
- Handle BOH/BOT pairing via function codes
- Handle BAR dual nature (accounting vs. name)

### Step 2.2: Entity Assembly
- Assemble parsed records into entity tree
- Handle missing optional entities (BMP, BMD, BOT, BKS_00)
- Validate cardinality (1 BKT per ticket, 1+ BKI per ticket, etc.)

### Step 2.3: Cross-File Aggregation
- Process all 327 files
- Build a manifest of processed files with hashes
- Detect date gaps and log as data quality issues

**Deliverable**: Can process all files and produce a per-ticket entity tree.

## Phase 3: Normalization & Validation (estimated 1-2 days)

### Step 3.1: Canonical Rules
- Date normalization (YYMMDD → ISO, DDMMM → ISO)
- Monetary normalization (integer cents → decimal)
- String trimming and null handling
- Apply canonical rules to entity tree

### Step 3.2: Business Validation
- Verify monetary totals reconcile (BOT_00 sums vs individual tickets)
- Detect anomalous amounts (outliers in ZAR, USD, GHS)
- Flag BOH/BOT function code mismatches

### Step 3.3: Output Generation
- NDJSON output (one JSON object per ticket)
- Summary per file (file header, office list, ticket count, totals)
- Quarantine log (NDJSON)
- Processing manifest

**Deliverable**: Clean, normalized output for all files with quarantine log.

## Phase 4: Testing & Hardening (estimated 2-3 days)

### Step 4.1: Unit Tests
- Record classification for all types and function codes
- Field extraction for each layout
- Monetary parsing with all delimiter variants
- Date normalization for all date formats
- State machine transitions

### Step 4.2: Integration Tests
- Process 5 representative files across the date range
- Verify output structure matches schema
- Verify quarantine log captures known anomalies
- Compare output size and record counts against known distributions

### Step 4.3: Edge Case Testing
- Empty files
- Files with only BKS_00 and no BKS_24
- Files with no BOT records
- Files with many nested sub-offices
- Files with unusual function codes

**Deliverable**: Tested parser with >90% coverage of record types and edge cases.

## Phase 5: Integration & Deployment (estimated 1-2 days)

### Step 5.1: Pipeline Integration
- Schedule daily processing (cron, scheduler)
- File discovery — detect new files by date pattern
- Idempotent re-processing (skip already-processed files by hash)

### Step 5.2: Monitoring
- Track quarantine counts per file
- Alert on new record types or function codes
- Track processing time and throughput
- Monitor for date gaps

### Step 5.3: Documentation
- README with setup, configuration, and usage instructions
- Sample output format documentation
- Known limitations and open questions

**Deliverable**: Production-ready parser pipeline.

## Total Estimate: 8-13 days

## Dependencies

| Item | Type | Notes |
|---|---|---|
| TypeScript runtime | Build | Bun or Node.js 18+ |
| No external parsing libraries | Design | Standard library only |
| Sabre ASR format specification | Reference | Helpful but not required — reverse-engineered from samples |
| Sample files (all 327) | Test | Available at `./files/sabre_asr/` |
