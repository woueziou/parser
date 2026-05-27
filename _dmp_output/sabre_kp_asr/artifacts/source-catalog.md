# Source Catalog

## Source Overview

| Field | Value |
|---|---|
| Source name | Sabre KP ASR |
| Source type | Sabre Airline Sales Report |
| Airline | KP (Kenya Airways) |
| Format | Fixed-width, multi-record-type, ASCII text |
| Line terminator | CRLF |
| Line length | 137 characters (all record types) |
| Record layout | Line-type-prefixed, function-coded |

## File Inventory

| Attribute | Value |
|---|---|
| Total files | 327 |
| Date range | 2024-01-02 to 2024-12-31 |
| Expected days | 365 |
| Coverage gaps | 38 days |
| Total rows | 4,129,737 |
| Total bytes | ~570 MB |
| File size min | 336 KB |
| File size max | 2.96 MB |
| File size median | ~1.88 MB |
| File size avg | ~1.70 MB |

## Naming Convention

```
sabre_kp_asr_YYYYMMDD_HHMM.txt
```

- `sabre_kp_asr` — fixed prefix (Sabre KP Airline Sales Report)
- `YYYYMMDD` — date of sales
- `HHMM` — 24-hour generation timestamp (typically 2300, 2301, 2302, 2303; early files use 3333)

## Date Coverage Gaps (38 days)

| Gap Period | Days | Notes |
|---|---|---|
| 2024-01-03 to 2024-01-21 | 19 | Extended gap at start of year — possibly first file is 01-02 only |
| 2024-01-23 to 2024-01-24 | 2 | Isolated 2-day gap |
| 2024-07-20 | 1 | Single-day gap |
| 2024-07-22 to 2024-08-01 | 11 | Extended gap in July/August |
| 2024-08-03 | 1 | Single-day gap |
| 2024-08-05 | 1 | Single-day gap |
| 2024-12-23 to 2024-12-25 | 3 | Holiday gap (no sales on Christmas) |

Likely reasons: no sales activity on those dates (weekends, holidays, or system downtime).

## File Size Profile

| Percentile | Size (bytes) |
|---|---|
| Min | 336K |
| 10th | 634K |
| 25th | 1.29M |
| 50th (median) | 1.88M |
| 75th | 2.13M |
| 90th | 2.36M |
| Max | 2.96M |

## Encoding

- ASCII text
- CRLF line terminators
- No BOM
- Consistent 137-char lines with trailing spaces for padding
