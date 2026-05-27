# File Analysis Report

## Format

Fixed-width record format, 137 characters per line. Each line begins with a 3-character record type identifier (positions 0-2), followed by a 10-character sequence number (positions 3-12), a 2-character function code (positions 13-14), and then type-specific data fields (positions 15-136).

## Record Type Hierarchy

The data forms a hierarchical document structure:

```
File Header (BFH)
  └─ Control Header (BCH)
      └─ Office Header (BOH_03) — per office/currency
          └─ Ticket Group (repeated per ticket)
              ├─ Ticket Total (BKT)
              ├─ Sales Detail (BKS_24) — multiple rows
              ├─ Sales Detail Text (BKS_00) — 0+ rows
              ├─ Itinerary (BKI_24) — 1+ segments
              ├─ Accounting (BAR_24)
              ├─ Fare Calculation (BKF_24)
              ├─ Payment (BKP_24/BKP_00) — multiple rows
              ├─ Other Charge (BOT) — 0+ rows
              │   ├─ Misc Penalty (BMP_24)
              │   └─ Misc Detail (BMD_24)
              └─ Office Sub-header (BOH_33/32/44/22/28/99/66) — nested office
                  └─ (ticket group repeats within sub-office)
      └─ File Trailer (BFT)
```

## Record Type Catalog

### BFH (1 per file) — File Header

| Position | Length | Description | Example |
|---|---|---|---|
| 0-2 | 3 | Record type | `BFH` |
| 3-12 | 10 | Sequence number | `0000000101` |
| 13-14 | 2 | Function code | `AS` |
| 15-17 | 3 | ASR format version | `RT2` |
| 18-20 | 3 | Spaces | `   ` |
| 21-23 | 3 | 000 | `000` |
| 24-28 | 5 | Spaces | `     ` |
| 29-40 | 12 | File date + time | `2401022300` |
| 41-46 | 6 | Spaces | `      ` |
| 47-52 | 6 | 000000 | `000000` |
| 53-136 | 84 | Spaces (padding) | |

Function code: `AS` (ASR type)

### BCH (1 per file) — Control Header

| Position | Length | Description | Example |
|---|---|---|---|
| 0-2 | 3 | Record type | `BCH` |
| 3-12 | 10 | Sequence number | `0000000202` |
| 13-14 | 2 | Function code | `  ` (spaces) |
| 15-27 | 13 | Date (YYMMDD + suffix) | ` 0240102F` |
| 28-136 | 109 | Spaces (padding) | |

### BFT (1 per file) — File Trailer

| Position | Length | Description | Example |
|---|---|---|---|
| 0-2 | 3 | Record type | `BFT` |
| 3-12 | 10 | Sequence number | `0001308999` |
| 13-14 | 2 | Function code | `  ` (spaces) |
| 15+ | 122 | Accumulated totals in `{`-delimited fields | See below |

BFT contains 6 `{`-delimited monetary total fields (each zero-padded 18 digits), followed by trailing spaces.

### BOH (multi per file) — Office Header

| Position | Length | Description | Example |
|---|---|---|---|
| 0-2 | 3 | Record type | `BOH` |
| 3-12 | 10 | Sequence number | `0000000303` |
| 13-14 | 2 | Function code | `03`, `22`, `28`, `32`, `33`, `44`, `66`, `99` |
| 15-19 | 5 | Agent code | `20273` or spaces |
| 20-24 | 5 | IATA code | `22240` |
| 25-30 | 6 | Date (YYMMDD) | `240102` |
| 31-36 | 6 | Office ID | `JNBCT` |
| 37-50 | 14 | Spaces | |
| 51-55 | 5 | Currency code | `ZAR2` (ZAR + modifier) |
| 56-59 | 4 | Spaces | |
| 60-65 | 6 | Next date | `240103` |
| 66-74 | 9 | Source | `AUTO SYS3` |
| 75-136 | 62 | Spaces | |

Function codes represent office types:
- `03` — Standard office
- `22`, `28`, `32`, `33`, `44`, `66` — Sub-office groupings
- `99` — Unknown

### BKT (multi per ticket) — Ticket Total / Document

| Position | Length | Description | Example |
|---|---|---|---|
| 0-2 | 3 | Record type | `BKT` |
| 3-12 | 10 | Sequence number | `0000000406` |
| 13-14 | 2 | Function code | `TK`, `EM`, `EX`, `XX`, `CC` |
| 15-19 | 5 | Document type | `TKTE` / `EMDE` / `EXB  ` / `XXX  ` |
| 20-25 | 6 | Spaces/zeroes | ` 000000` |
| 26-31 | 6 | Office ID | `JNBCT` |
| 32-45 | 14 | Document date | `2024-01-02` |
| 46-50 | 5 | Spaces | `     ` |
| 51-53 | 3 | 000 | `000` |
| 54-104 | 51 | Spaces | |
| 105-113 | 9 | Zeroes | `00000000` |
| 114-114 | 1 | Space | ` ` |
| 115-122 | 8 | Zeroes | `00000000` |
| 123-123 | 1 | Space | ` ` |
| 124-131 | 8 | Zeroes | `00000000` |
| 132-136 | 5 | Spaces | |

Function codes:
- `TK` — Ticket document
- `EM` — EMD (Electronic Miscellaneous Document)
- `EX` — Exchange document
- `XX` — Unknown/canceled
- `CC` — Credit card (rare, seen only in later files)

### BKS (multi per ticket) — Sales Detail

Two subtypes identified by function code:

#### BKS_24 (standard detail)

| Position | Length | Description | Example |
|---|---|---|---|
| 0-2 | 3 | Record type | `BKS` |
| 3-12 | 10 | Sequence number | `0000000524` |
| 13-14 | 2 | Function code | `24` |
| 15-32 | 18 | Date + reference | `01020000000322101172305` |
| 33-33 | 1 | Segment type code | `3` (numeric, single char) |
| 34-49 | 16 | Fare class / booking | `FVVV      TKTT ` |
| 50-65 | 16 | Transaction type | `EXCHJNB  FIH  ` |
| 66-81 | 16 | Passenger name / ref | `OQPBLP       JNB` |
| 82-87 | 6 | Tax code | `Z30   ` |
| 88-136 | 49 | Additional data | |

Sub-types within BKS_24 (identified by char 33):
- `0` through `9` — Different tax/fare breakdown sub-types
  - `0` — Basic info
  - `3` — Fare/tax groupings (3E, 3N, 3R = different tax levels in different currencies)
  - `4` — Fare construction with tax codes (4E, 4N = tax code breakdowns)
  - `6` — Free-form text rules
  - `9` — Trailer/summary

#### BKS_00 (text / remark)

| Position | Length | Description | Example |
|---|---|---|---|
| 0-2 | 3 | Record type | `BKS` |
| 3-12 | 10 | Sequence number | `0000002346` |
| 13-14 | 2 | Function code | `00` |
| 15-32 | 18 | Date + reference | `00000000000322101172305` |
| 33-33 | 1 | Type flag | `3` |
| 34-136 | 103 | Free text remark | `NONENDO/PENALTY/NO SHOW RULES APPLY` |

### BKI (multi per ticket) — Itinerary

| Position | Length | Description | Example |
|---|---|---|---|
| 0-2 | 3 | Record type | `BKI` |
| 3-12 | 10 | Sequence number | `0000002463` |
| 13-14 | 2 | Function code | `24` |
| 15-16 | 2 | Segment number | `31` |
| 17-35 | 19 | Office/itinerary data | |
| 36-37 | 2 | Passenger type | |
| 38-41 | 4 | From city | `JNB ` |
| 42-45 | 4 | To city | `FIH ` |
| 46-50 | 5 | Airline | `KP  ` |
| 51-54 | 4 | Flight number | ` 71` |
| 55-55 | 1 | Booking class | `D` |
| 56-61 | 6 | Flight date | `12JAN ` |
| 62-65 | 4 | Departure time | `0400` |
| 66-70 | 5 | Spaces | |
| 71-136 | 66 | Fare basis, status | `DXPX2M` |

### BAR (1 per ticket) — Accounting / Receivable

| Position | Length | Description | Example |
|---|---|---|---|
| 0-2 | 3 | Record type | `BAR` |
| 3-12 | 10 | Sequence number | `0000002564` |
| 13-14 | 2 | Function code | `24` |
| 15-16 | 2 | Record variant | `24` (tour code?), `65` (passenger name) |
| 17-136 | 120 | Multi-field accounting data | |

BAR has multiple variants:
- `BAR_24` with subtype `24` — Accounting totals (tour code, fare, tax, commission)
- `BAR_24` with subtype `65` — Passenger name (`OKOUNA NUNES BOIMBO/CHRISTIAN`)
- `BAR_24` with subtype `64` — Ticket info (date, currency, fare breakdown)

### BKF (1 per ticket) — Fare Calculation

| Position | Length | Description | Example |
|---|---|---|---|
| 0-2 | 3 | Record type | `BKF` |
| 3-12 | 10 | Sequence number | `0000002781` |
| 13-14 | 2 | Function code | `24` |
| 15-136 | 122 | Fare construction line | `1FIH KP JNB Q87.40 437.00KP FIH Q87.40 437.00NUC1048.80END ROE1.00` |

Contains the complete fare calculation string in standard airline fare construction format.

### BKP (multi per ticket) — Payment

Two subtypes:

#### BKP_00 (summary payment)

| Position | Length | Description | Example |
|---|---|---|---|
| 0-2 | 3 | Record type | `BKP` |
| 3-12 | 10 | Sequence number | `0000002884` |
| 13-14 | 2 | Function code | `00` |
| 15-136 | 122 | Payment info | `000000ZAR200ET        0000266554F032210115131602` |

#### BKP_24 (payment detail per tax/fee type)

| Position | Length | Description | Example |
|---|---|---|---|
| 0-2 | 3 | Record type | `BKP` |
| 3-12 | 10 | Sequence number | `0000002985` |
| 13-14 | 2 | Function code | `24` |
| 15-32 | 18 | Date + reference | `01020000000322101172305` |
| 33-33 | 1 | Tax level | `3` |
| 34-46 | 13 | Payment detail | `0322101151316` |
| 47-47 | 1 | Space | |
| 48-48 | 2 | Type | `02` |
| 49-136 | 88 | Tax/fee breakdowns | |

### BOT (multi per office) — Other Charges

Pairs with BOH entries (same function codes: 00, 03, 22, 28, 32, 33, 44, 66, 99).

Two sub-types:
- `BOT_00` — Summary totals (9 `+`-delimited fields)
- `BOT_03`/etc. — Detail breakdowns (`{`-delimited monetary fields with currency)

### BMP (multi per BOT) — Misc Penalty

Associated with BOT entries. Contains penalty descriptions and amounts.

| Position | Length | Description | Example |
|---|---|---|---|
| 0-2 | 3 | Record type | `BMP` |
| 3-12 | 10 | Sequence number | |
| 13-14 | 2 | Function code | `24` |
| 15-52 | 38 | Penalty description | `ITEM NOT AVAILABLE` / `UPTO50LB 23KG BAGGAGE` |
| 53-136 | 84 | Amount and currency | `01000000003128` |

### BMD (multi per BOT) — Misc Detail

Detail breakdown for each BMP penalty.

| Position | Length | Description | Example |
|---|---|---|---|
| 0-2 | 3 | Record type | `BMD` |
| 3-12 | 10 | Sequence number | |
| 13-14 | 2 | Function code | `24` |
| 15-136 | 122 | Detail monetary breakdown | Contains amounts, currencies, and reference numbers in `{`-delimited format |

## Global Distribution

| Record Type | Count (all files) | % of Total |
|---|---|---|
| BKS_24 | 2,132,646 | 51.6% |
| BKI_24 | 421,553 | 10.2% |
| BAR_24 | 398,796 | 9.7% |
| BKP_24 | 231,681 | 5.6% |
| BKP_00 | 223,306 | 5.4% |
| BKF_24 | 191,643 | 4.6% |
| BKT_TK | 165,413 | 4.0% |
| BKS_00 | 164,689 | 4.0% |
| BMP_24 | 44,370 | 1.1% |
| BMD_24 | 44,051 | 1.1% |
| BOT_00 | 25,541 | 0.6% |
| BKT_EM | 22,736 | 0.6% |
| BOT_03 | 13,450 | 0.3% |
| BOH_03 | 13,450 | 0.3% |
| BKT_EX | 9,086 | 0.2% |
| Others | 24,126 | 0.6% |

**Total: ~4.13M records across 327 files.**

## Anomalies

1. **Extended Jan gap**: No files for 2024-01-03 through 2024-01-21 (19 days) — likely a data retention or on-boarding artifact.
2. **July/August gap**: 11 consecutive days missing (2024-07-22 to 2024-08-01) — possibly a system outage or holiday period.
3. **Christmas gap**: 2024-12-23 to 2024-12-25 — expected holiday.
4. **Timestamp variation**: Most files use `23XX` timestamps, but the first file uses `3333` and early Jan files use varied timestamps — possibly different system configurations.
5. **File size variance**: Factor of ~9x between smallest (336K) and largest (2.96M) files — significant seasonal variation in sales volume.

## Classification Confidence

**High.** This is standard Sabre ASR (Airline Sales Report) format for Kenya Airways (KP). The format follows Sabre's documented record-type conventions (BFH/BCH/BOH/BKT/BKS/BKI/BAR/BKF/BKP/BOT/BMP/BMD/BFT). The multi-record-type hierarchical structure is characteristic of airline sales reporting systems.
