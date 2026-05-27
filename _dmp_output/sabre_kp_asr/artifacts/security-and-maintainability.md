# Security & Robustness Guardrails

## Security Guardrails

### Data Sensitivity
- **Assumed classification**: Internal financial data (unconfirmed)
- **Handling requirements**:
  - Parsed output must not be stored in publicly accessible locations
  - File hashes stored alongside output — verify before trusting
  - No credentials, tokens, or secrets in source data (confirm with Finance)
  - Quarantine logs may contain raw financial data — treat with same sensitivity

### Input Validation
- **Filename injection**: Validate filename pattern `sabre_kp_asr_\d{8}_\d{4}\.txt` before processing. Do not trust arbitrary file paths.
- **Encoding**: Verify ASCII detection. Reject files with binary content or unexpected control characters (except CR, LF, `{`, `+`).
- **File size limits**: Reject files >10 MB (current max is 2.96 MB; 10 MB gives headroom). Prevents resource exhaustion.
- **Line length limits**: Reject individual lines >200 characters (137 is standard; 200 prevents memory issues with corrupt files).

### Output Security
- **Output directory permissions**: Restrict to parser process user only
- **No embedded commands**: Raw values from source must never be interpolated into shell commands, SQL, or URLs
- **Quarantine log sizing**: Implement rotation (max 100 MB per file, max 10 rotated files)
- **Processing rate limiting**: Max 10 concurrent file parses to prevent resource exhaustion

## Robustness Guardrails

### Error Recovery

| Scenario | Recovery Strategy |
|---|---|
| Partial file read | Truncated file detection; process what's available |
| Memory pressure | Stream-based processing; configurable buffer size |
| Disk full for output | Fail fast; preserve partially processed state |
| Concurrent write conflict | Lock file per output; retry with backoff |
| Invalid Unicode sequence | Replace with U+FFFD replacement character |

### State Management

Maintain a processing state file:

```json
{
  "lastProcessedDate": "2024-12-31",
  "processedFiles": 327,
  "totalTickets": 165413,
  "quarantineCount": 0,
  "schemaVersion": "1.0.0",
  "lastRunDuration": "00:32:15",
  "errors": [],
  "warnings": ["Date gap detected: 2024-07-22 to 2024-08-01"]
}
```

### Health Checks

| Check | Frequency | Action |
|---|---|---|
| Source directory accessible | Per run | Halt if missing |
| Output directory writable | Per run | Halt if full |
| Layout configuration valid | Per run | Halt if invalid |
| Quarantine log path writable | Per run | Halt if missing |
| Available disk space > 1 GB | Per run | Warn if low |
| Memory usage < 500 MB | Continuous | Slow concurrency if high |

## Maintainability Notes

### Logging Strategy

| Log Level | Use Case | Output |
|---|---|---|
| ERROR | Fatal processing failures | Stderr, monitoring system |
| WARN | Anomalies, drift, quarantine events | Processing report |
| INFO | File start/complete, counts, timing | Processing report |
| DEBUG | Per-record details, field values | Debug log (opt-in) |

### Configuration Surface

All tunable parameters should be in a single configuration file:

```typescript
interface ParserConfig {
  // File handling
  sourcePattern: string;        // glob for input files
  outputDir: string;            // parsed output location
  quarantineDir: string;        // quarantine log location
  stateFile: string;            // processing state file
  
  // Processing
  maxConcurrency: number;       // max parallel file parsers
  streamBufferSize: number;     // bytes per read chunk
  retryAttempts: number;        // transient error retries
  retryBackoffMs: number;       // delay between retries
  
  // Validation
  strictMode: boolean;          // halt on errors vs continue
  maxQuarantineRatio: number;   // % threshold for file flagging
  maxFileSizeBytes: number;     // reject files above this
  
  // Schema
  schemaVersion: string;        // current layout version
  layoutPath: string;           // path to layout definitions
  
  // Monitoring
  alertWebhook?: string;        // URL for drift alerts
  logLevel: string;             // debug|info|warn|error
}
```

### Test Strategy

| Test Type | Coverage | Automation |
|---|---|---|
| Unit tests | Individual field extractors, classifiers, validators | CI (every commit) |
| Integration tests | Full file parse against 5 representative files | CI (daily) |
| Regression tests | Full 327-file corpus parse | Weekly |
| Drift simulation | New record types, changed layouts | Manual (quarterly) |
| Performance | Throughput, memory, concurrency | CI (weekly) |

### Deployment Checklist

- [ ] Layout configuration validated against schema
- [ ] All 327 files parse without errors
- [ ] Quarantine log is empty (or known anomalies documented)
- [ ] Output schema version matches code version
- [ ] Processing state file initialized
- [ ] Output directory permissions set
- [ ] Monitoring alerts configured
- [ ] Date gap report reviewed
- [ ] Fallback layout registered for unknown record types
