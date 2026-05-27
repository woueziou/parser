# Drift Detection & Schema Versioning Plan

## Drift Detection System

### Detection Layers

```
Layer 1: File-level (per file, before parsing)
  ├── Expected file size range (336 KB - 2.96 MB)
  ├── Expected line count range (2,492 - 21,956)
  ├── Filename pattern: sabre_kp_asr_YYYYMMDD_HHMM.txt
  └── Date gap detection vs expected daily cadence

Layer 2: Record-level (per line, during parsing)
  ├── Line length = 137 characters
  ├── Record type ∈ known 3-char codes
  ├── Function code ∈ known set per type
  ├── Sequence number monotonic increase
  └── CRLF line terminator present

Layer 3: Field-level (per field, after extraction)
  ├── Monetary fields contain expected delimiters ({ or +)
  ├── Date fields match expected format
  ├── Discriminator values for BKS_24 ∈ {7, 3, 0}
  └── Numeric fields contain only expected characters

Layer 4: Structural-level (per file, after assembly)
  ├── Exactly 1 BFH, 1 BCH, 1 BFT per file
  ├── At least 1 BOH:03 per file
  ├── BOH/BOT function code parity
  ├── Expected record type ratios (BKS ~50% of total)
  └── No orphaned record types
```

### Drift Rules

| Rule ID | Condition | Severity | Action |
|---|---|---|---|
| D001 | File size outside expected range | warning | Log, continue |
| D002 | Line length ≠ 137 | error | Quarantine line |
| D003 | Unknown 3-char record type | error | Quarantine record |
| D004 | Unknown function code | error | Quarantine record |
| D005 | Unknown BKS discriminator | warning | Attempt generic parse |
| D006 | No missing CRLF on last line | warning | Handle gracefully |
| D007 | Sequence number decrease | warning | Log, continue |
| D008 | Missing BFT record | error | Log, continue with partial data |
| D009 | No BOH:03 found | error | Log, continue (empty file) |
| D010 | BOH/BOT function code mismatch | warning | Group loosely, log |
| D011 | Monetary delimiter `{` missing where expected | warning | Attempt lenient parse |
| D012 | BKS discriminator count ratio shifts significantly | warning | Compare vs expected distribution |
| D013 | Unexpected file date gap (>3 consecutive missing) | info | Log for business awareness |
| D014 | File generation timestamp at unusual hour | info | Log if not 22-23 range |

### Drift Response Workflow

```
Drift detected
  ↓
Classify severity:
  error → quarantine record, continue processing
  warning → log anomaly, continue with best-effort parse
  info → log for monitoring, no action
  ↓
Accumulate in processing report
  ↓
After file complete:
  If errors > threshold (e.g., >1% of records) → flag file for review
  If warnings > threshold → log summary for operator
  ↓
Store drift log alongside output
```

## Schema Versioning Plan

### Version Strategy

Use semantic versioning for the schema:

```
MAJOR — Breaking field position changes (different record layout)
MINOR — New record types or optional fields added
PATCH — Field semantics clarified, no positional changes
```

### Version Sources

| Change | Version Bump | Example |
|---|---|---|
| New ASR format version (e.g., RT3) | MAJOR | Entire new layout set |
| Existing fields shift position | MAJOR | BKS ref field length changes |
| New function code for existing record type | MINOR | BKT:XX → confirmed layout |
| New record type discovered | MINOR | New 3-char prefix |
| Optional field clarification | PATCH | Reserved field identified |
| Monetary suffix letter meaning determined | PATCH | No positional change |

### Version Manifest

Store in a `schema-version.json` file alongside the parser:

```json
{
  "currentVersion": "1.0.0",
  "asrFormat": "RT2",
  "layouts": {
    "BFH_AS": "1.0.0",
    "BCH__": "1.0.0",
    "BOH_03": "1.0.0",
    "BKT_TK": "1.0.0",
    "BKS_24": "1.0.0",
    "BKI_24": "1.0.0",
    "BAR_24": "1.0.0",
    "BKF_24": "1.0.0",
    "BKP_00": "1.0.0",
    "BKP_24": "1.0.0",
    "BOT_00": "1.0.0",
    "BMP_24": "1.0.0",
    "BMD_24": "1.0.0",
    "BFT__": "1.0.0"
  },
  "recordTypes": {
    "known": ["BFH","BCH","BFT","BOH","BKT","BKS","BKI","BAR","BKF","BKP","BOT","BMP","BMD"],
    "unknownAction": "quarantine"
  },
  "functionCodes": {
    "BOH": ["03","22","28","32","33","44","66","99"],
    "BKT": ["TK","EM","EX","XX","CC"],
    "BKS": ["00","24"],
    "BKP": ["00","24"],
    "BOT": ["00","03","22","28","32","33","44","66","99"]
  },
  "bksDiscriminators": ["7","3","0"]
}
```

### Compatibility Rules

1. **Forward compatibility**: Always parse all 137 characters. Unknown fields at known positions are still extracted.
2. **Backward compatibility**: Old layout versions must remain available. When updating a layout, keep the old version indexed by `asrFormat` version.
3. **Graceful degradation**: If a new record type appears but has no layout definition, extract the common fields (type, sequence, function code) and store the remainder raw.

### Version Change Workflow

```
New format detected (drift rule triggered)
  ↓
Quarantine affected records
  ↓
Analyst reviews samples → determines if layout changed
  ↓
Update layout configuration → bump schema version
  ↓
Reprocess quarantined records with new layout
  ↓
Verify output consistency
  ↓
Deploy updated parser
```
