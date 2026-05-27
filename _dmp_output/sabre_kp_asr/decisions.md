# Decisions

## Decision log

- 2024-xx-xx: Preferred example language set to **TypeScript** (user chose over Python default)
- 2024-xx-xx: Schema naming — **keep original format** (source field names preserved as-is)
- 2024-xx-xx: Data owner — **Finance** team
- 2024-xx-xx: Cadence — **Daily** (one file per day, confirmed by file listing)
- 2024-xx-xx: Workflow ID — `sabre_kp_asr` (more specific than generic `sabre_asr`)
- 2024-xx-xx: Target path — `./files/sabre_asr` (relative to repo root)
- 2024-xx-xx: Format confirmed — Sabre ASR fixed-width, multi-record-type, line-type-prefixed
- 2026-05-27: BOH function codes — **generic labels** (03=primary office, others=sub-office); no public Sabre documentation found
- 2026-05-27: Currency modifier digit — **strip trailing digit** in normalized output; preserve raw as `currencyRaw` to prevent data regression
- 2026-05-27: Monetary suffix letters — **strip for numeric parsing**, preserve raw value alongside parsed amount
- 2026-05-27: BKT reserved fields (pos 105-131) — **map as reserved fields**, ignore; drift detector will flag non-zero values
- 2026-05-27: BFT trailer totals — **all-zero in all 327 files**, label generically as `total1`–`total6`; drift-monitored
- 2026-05-27: Date gaps (38 missing days) — **expected**, log at info level only; no alerting
- 2026-05-27: Timestamp anomalies (3333, 0052) — **benign**, log at info level only

## Rejected options

- `sabre_asr` as workflow ID (too generic)
- Python as example language (user chose TypeScript)
- camelCase or snake_case field renaming (user chose keep original format)
