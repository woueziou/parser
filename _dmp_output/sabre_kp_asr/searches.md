# Searches

## Files inspected

- `./files/sabre_asr/sabre_kp_asr_20240102_3333.txt` (13,089 lines — early sample)
- `./files/sabre_asr/sabre_kp_asr_20241103_2300.txt` (4,254 lines — later sample)
- `ls ./files/sabre_asr/ | wc -l` → 327 files

## Findings

- **Format**: Fixed-width, multi-record-type. Each line begins with a 3-character record type.
- **Record types observed**:
  - `BFH` — File header (1 per file)
  - `BCH` — Control header (1 per file)
  - `BOH` — Office header (1 per file)
  - `BKT` — Ticket/total record (1+ per file)
  - `BKS` — Sales/detail record (many per ticket)
  - `BKI` — Itinerary segment (per ticket)
  - `BAR` — Accounting/receivable record (per ticket)
  - `BKF` — Fare calculation (per ticket)
  - `BKP` — Payment record (per ticket)
- **File naming pattern**: `sabre_kp_asr_YYYYMMDD_HHMM.txt` — date + 24hr timestamp
- **Date range**: 2024-01-02 through 2024-12-31
- **Gaps**: Dec 23–25 2024, Jul 20 2024, a few other dates missing (likely no sales data)
- **Row counts vary**: 13K lines in Jan down to 4K in Nov — seasonal or structural variation
- **Structure**: Hierarchical — file header → office header → ticket group (BKT+BKS+BKI+BAR+BKF+BKP)
- **Currencies**: ZAR, USD, GHS observed — multi-currency sales
- **Airline**: KP (Kenya Airways) — Sabre ASR standard format
- **Confidence**: High — the format is a known Sabre industry standard. No ambiguity about data nature.

## Evidence

- File listing: 327 entries, `sabre_kp_asr_YYYYMMDD_HHMM.txt` pattern
- Date range: 20240102–20241231, gaps on 38 days
- Total rows: 4,129,737; total bytes: ~570 MB
- File size min: 336 KB, max: 2.96 MB, median: ~1.88 MB
- Encoding: ASCII, CRLF line terminators, 137-char fixed width
- 13 record types identified: BFH, BCH, BFT, BOH, BKT, BKS, BKI, BAR, BKF, BKP, BOT, BMP, BMD
- Record types use 2-char function codes at position 13-14 (e.g. BKS_24, BKS_00, BKT_TK, BKT_EM)
- Line length: 137 chars for all record types
- `{` (0x7B) used as monetary field delimiter in detail records
- `+` (0x2B) used as monetary field delimiter in BOT_00 summary records
- Ticket hierarchy: BKT → BKS_24 + BKS_00 → BKI → BAR → BKF → BKP → (BOT → BMP/BMD)
- BOH/BOT pairs share function codes forming nested office groupings
- Detailed analysis in `artifacts/source-catalog.md` and `artifacts/file-analysis-report.md`
