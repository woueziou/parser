# Best Practices & Guardrails

## Safety Rules

### Data Integrity

1. **Never modify source files**. Write all parsed output to a separate directory. The source files are the single source of truth.
2. **Checksum input files**. Compute MD5/SHA256 of each source file before parsing to detect drift.
3. **Track file processing**. Maintain a manifest of which files have been parsed, including timestamps and hashes.
4. **Paranoid parsing**. Expect unexpected record types, line lengths, and encoding issues. Fail gracefully.

### Validation Chain

```
Raw file → Line validation → Record classification
  → Field extraction → Hierarchical assembly
  → Normalization → Schema validation
  → Output → Post-process checksum
```

Each stage should log warnings but continue processing unless a fatal error (corrupt file, wrong encoding) prevents continuation.

## Maintainability Rules

1. **Layouts as data, not code**. Define record layouts as configuration (JSON, YAML, or TS const objects), not hard-coded parse logic. This makes format changes a config update, not a code change.
2. **One layout per record type + function code**. Keep them separate and explicitly named. No fall-through logic.
3. **Monetary parsing in one place**. A single `parseMonetary(value: string): number` function handles all `{`/`+` stripping and decimal conversion.
4. **Quarantine is not failure**. A quarantine log lets developers inspect anomalous records without halting the pipeline.

## Performance

- **Streaming**: Read files line-by-line. The full corpus is 570 MB — do not load entire files into memory.
- **Parallelism**: Files are independent — parse multiple files in parallel.
- **Indexing**: Output in NDJSON (one JSON object per ticket or per file) for easy streaming and indexing.

## Schema Versioning

1. **Version the output schema**. Include a `schemaVersion` field in every output record.
2. **Version the layout definitions**. When field positions change in a new ASR version, update the layout map and bump the schema version.
3. **Backward compatibility**. Old files should still parse with old layouts. Keep a history of layout versions.

## Drift Detection

| What to Monitor | How | Action |
|---|---|---|
| New record types | Alert on unknown 3-char prefix | Quarantine, notify human |
| Unknown function codes | Alert on unknown code in known type | Log, attempt generic parse |
| Line length ≠ 137 | Count char length | Quarantine, check if format changed |
| `{` or `+` missing in monetary fields | Expected delimiter not found | Log warning, attempt lenient parse |
| Sequence gaps | Missing sequence numbers between expected records | Log anomaly |
| New BKS discriminators | Char33 value not in {7,3,0} | Log, attempt generic parse |

## Consumer Requirements

| Requirement | Recommendation |
|---|---|
| Output format | NDJSON (one JSON object per ticket + one summary per file) |
| Data freshness | Process daily files as they arrive (cadence = daily) |
| Error notification | Quarantine log should be monitorable (file system watch, webhook) |
| Historical replay | Support reprocessing any date range |
| Idempotency | Same input file + same layout version = same output |
