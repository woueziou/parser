# Context

- Workflow id: `sabre_kp_asr`
- Title: Sabre KP ASR parser
- Target path: ./files/sabre_asr
- Source type: Sabre ASR (Airline Sales Report) — fixed-width, multi-record-type
- Owner: Finance
- Sample path: ./files/sabre_asr/sabre_kp_asr_20240102_3333.txt
- Cadence: Daily
- Sensitivity: unclassified (internal financial data assumed)
- Preferred example language: TypeScript
- Preferred parser packages/libraries: unknown (ask at dmp-model)
- Downstream consumers: unknown (ask at dmp-discover/dmp-model)
- Current step: complete

## Schema preferences

- Field naming convention: Keep original format (preserve source field names as-is)
- Artifact naming convention: snake_case
- Entity naming style: singular
- Timestamp/date format: Keep original format (YYYYMMDD_HHMM in filenames, positional date fields in records)
- ID/key naming style: Keep original format
- Layer/grouping preferences: none specified

## Goal

Given undocumented sample data, produce a comprehensive, non-executable
analysis pack that enables a developer or another LLM to build a robust
parser with minimal guessing.

## Current understanding

- 327 daily `.txt` files in `./files/sabre_asr/`, spanning 2024-01-02 to 2024-12-31
- File naming: `sabre_kp_asr_YYYYMMDD_HHMM.txt` — date + timestamp suffix
- Format: Fixed-width, multi-record-type (line-type key in first 3 characters)
- Observed record types: BFH, BCH, BOH, BKT, BKS, BKI, BAR, BKF, BKP
- Each file contains multiple records grouped by ticket/document — hierarchical structure (header → detail → pricing → payment)
- Some files have gaps in dates (e.g. Dec 23–25 missing, Jul 20 missing)
- Sample file `sabre_kp_asr_20240102_3333.txt` has ~13,089 lines
- Sample file `sabre_kp_asr_20241103_2300.txt` has ~4,254 lines
- Data appears to be Sabre ASR format — airline sales reporting for Kenya Airways (KP)
- Parser decisions must be tied to the 327-file sample set
- All code examples must be illustrative and non-executable
- File size varies significantly by date — not all daily files are the same volume

## Open questions

- Are there preferred parser packages or libraries for TypeScript? (deferred to dmp-model)
- Who are the downstream consumers of the parsed data? (deferred to dmp-discover)
- What is the sensitivity level of this data? (assumed internal financial)
