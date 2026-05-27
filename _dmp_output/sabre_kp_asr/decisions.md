# Decisions

## Decision log

- 2024-xx-xx: Preferred example language set to **TypeScript** (user chose over Python default)
- 2024-xx-xx: Schema naming — **keep original format** (source field names preserved as-is)
- 2024-xx-xx: Data owner — **Finance** team
- 2024-xx-xx: Cadence — **Daily** (one file per day, confirmed by file listing)
- 2024-xx-xx: Workflow ID — `sabre_kp_asr` (more specific than generic `sabre_asr`)
- 2024-xx-xx: Target path — `./files/sabre_asr` (relative to repo root)
- 2024-xx-xx: Format confirmed — Sabre ASR fixed-width, multi-record-type, line-type-prefixed

## Rejected options

- `sabre_asr` as workflow ID (too generic)
- Python as example language (user chose TypeScript)
- camelCase or snake_case field renaming (user chose keep original format)
