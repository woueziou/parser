# Provisional Schema

## Entity Model

The Sabre ASR file forms a tree of entities rooted at the file level:

```
AsrFile
  └─ AsrFileHeader (BFH) - 1:1
  └─ AsrControlHeader (BCH) - 1:1
  └─ AsrOffice (BOH) - 1:N
      └─ AsrTicket (BKT) - 1:N
          ├─ AsrSalesDetail (BKS_24) - 1:N (subtyped by recordType)
          ├─ AsrSalesRemark (BKS_00) - 0:N
          ├─ AsrItinerarySegment (BKI) - 1:N
          ├─ AsrAccounting (BAR) - 1:1 (multi-variant line)
          ├─ AsrFareCalculation (BKF) - 1:1
          ├─ AsrPayment (BKP) - 1:N (BKP_00 summary + BKP_24 details)
          └─ AsrOtherCharge (BOT) - 0:N
              ├─ AsrMiscPenalty (BMP) - 0:N
              └─ AsrMiscDetail (BMD) - 0:N
  └─ AsrFileTrailer (BFT) - 1:1
```

### Join Keys

| Parent | Child | Join Key |
|---|---|---|
| AsrFile | BFH | implicit (1 per file) |
| BFH | BCH | file-scoped (both exist once) |
| BCH | BOH | file-scoped (BCH control date → BOH date range) |
| BOH | BKT | sequence order (all BKT between BOH and next BOH/BFT) |
| BKT | BKS | sequence order + same ticket reference |
| BKT | BKI | sequence order + same ticket reference |
| BKT | BAR | sequence order + same ticket reference |
| BKT | BKF | sequence order + same ticket reference |
| BKT | BKP | sequence order + same ticket reference |
| BOH | BOT | function code match (BOH_XX → BOT_XX) |
| BOT | BMP | sequence order within BOT group |
| BMP | BMD | sequence order (BMD follows BMP) |

The key grouping mechanism is **sequence number proximity** combined with the **hierarchical position** in the file. Records belonging to the same ticket appear contiguously between BKT and the next BKT (or BOH/BFT).

## Entity Specifications

### AsrFile

| Field | Source | Type | Description |
|---|---|---|---|
| fileName | filename | string | Full filename including path |
| salesDate | filename | string (YYYY-MM-DD) | Extracted from YYYYMMDD in filename |
| generationTimestamp | filename | string (HHMM) | Extracted from HHMM in filename |
| fileSize | filesystem | integer | Size in bytes |
| rowCount | file | integer | Total lines in file |
| header | BFH | AsrFileHeader | File header record |
| control | BCH | AsrControlHeader | Control header record |
| offices | BOH | AsrOffice[] | Office groupings |
| trailer | BFT | AsrFileTrailer | File trailer record |

### AsrFileHeader (BFH)

| Field | Offset (0-idx) | Length | Type | Description |
|---|---|---|---|---|
| recordType | 0 | 3 | string | Always `BFH` |
| sequenceNumber | 3 | 10 | string | Padded sequence `0000000101` |
| functionCode | 13 | 2 | string | Always `AS` |
| formatVersion | 15 | 3 | string | ASR format version (e.g. `RT2`) |
| fileDate | 29 | 12 | string | YYMMDDHHMMSS (e.g. `2401022300`) |

Note: Keep field naming per original format. Use descriptive aliases in the parsed output.

### AsrControlHeader (BCH)

| Field | Offset (0-idx) | Length | Type | Description |
|---|---|---|---|---|
| recordType | 0 | 3 | string | Always `BCH` |
| sequenceNumber | 3 | 10 | string | Padded sequence |
| functionCode | 13 | 2 | string | Spaces |
| controlDate | 15 | 13 | string | Date in ` YYMMDDF` or `YYMMDDF` format |

### AsrOffice (BOH)

| Field | Offset (0-idx) | Length | Type | Description |
|---|---|---|---|---|
| recordType | 0 | 3 | string | Always `BOH` |
| sequenceNumber | 3 | 10 | string | Padded sequence |
| functionCode | 13 | 2 | string | Office type: `03`, `22`, `28`, `32`, `33`, `44`, `66`, `99` |
| agentCode | 15 | 5 | string | Agent/IATA code |
| iataCode | 20 | 5 | string | IATA numeric code |
| officeDate | 25 | 6 | string | YYMMDD |
| officeId | 31 | 6 | string | Office ID (e.g. `JNBCT`) |
| currencyCode | 51 | 5 | string | Currency (e.g. `ZAR2`) |
| nextDate | 60 | 6 | string | Next cycle date YYMMDD |
| source | 66 | 9 | string | Source system (e.g. `AUTO SYS3`) |

### AsrTicket (BKT)

| Field | Offset (0-idx) | Length | Type | Description |
|---|---|---|---|---|
| recordType | 0 | 3 | string | Always `BKT` |
| sequenceNumber | 3 | 10 | string | Padded sequence |
| functionCode | 13 | 2 | string | `TK` (ticket), `EM` (EMD), `EX` (exchange), `XX` (cancel), `CC` (credit) |
| documentType | 15 | 5 | string | `TKTE`, `EMDE`, `EXB  `, `XXX  ` — matches function code pattern |
| officeId | 26 | 6 | string | Issuing office ID |
| documentDate | 32 | 14 | string | ISO date `2024-01-02` |

### AsrSalesDetail (BKS_24)

The BKS_24 record has a **type discriminator** at offset 33 (0-indexed) that determines the record layout:

| Discriminator | Count | Description |
|---|---|---|
| `7` | 6,500 | Standard fare/tax breakdown — most common |
| `3` | 179 | Fare/tax in alternative grouping |
| `0` | 171 | Basic info / header row |

#### Layout when discriminator = `7` (common)

| Field | Offset (0-idx) | Length | Type | Description |
|---|---|---|---|---|
| recordType | 0 | 3 | string | `BKS` |
| sequenceNumber | 3 | 10 | string | Padded sequence |
| functionCode | 13 | 2 | string | `24` |
| referenceData | 15 | 18 | string | Date + reference identifier |
| discriminator | 33 | 1 | string | Type code (`7` or `3` or `0`) |
| subType | 34 | 1 | string | Sub-type within group (`0`-`9`) |
| currencyGroup | 35 | 34 | string | Tax level indicator (`E`, `N`, `R`, `D`) |
| taxCodeBlock | 69+ | varies | string | Tax code + amount pairs in `{`-delimited fields |

### AsrSalesRemark (BKS_00)

| Field | Offset (0-idx) | Length | Type | Description |
|---|---|---|---|---|
| recordType | 0 | 3 | string | `BKS` |
| sequenceNumber | 3 | 10 | string | Padded sequence |
| functionCode | 13 | 2 | string | `00` |
| remarkText | 15 | 122 | string | Free-text remark or rule |

### AsrItinerarySegment (BKI)

| Field | Offset (0-idx) | Length | Type | Description |
|---|---|---|---|---|
| recordType | 0 | 3 | string | `BKI` |
| sequenceNumber | 3 | 10 | string | Padded sequence |
| functionCode | 13 | 2 | string | `24` |
| segmentNumber | 15 | 2 | string | Segment index within itinerary |
| passengerType | 36 | 2 | string | Adult/child/infant code |
| origin | 38 | 4 | string | Departure city code |
| destination | 42 | 4 | string | Arrival city code |
| airline | 46 | 5 | string | Operating carrier |
| flightNumber | 51 | 4 | string | Flight number |
| bookingClass | 55 | 1 | string | Booking class code |
| flightDate | 56 | 6 | string | Departure date (DDMMM, e.g. `12JAN`) |
| departureTime | 62 | 4 | string | Departure time (HHMM) |
| fareBasis | 71 | 66 | string | Fare basis code and status |

### AsrAccounting (BAR)

The BAR record has multiple sub-variants identified by position 37 (0-indexed):

| Variant | Description |
|---|---|
| Accounting line (pos37 = `0`-`5`) | Tour code, fare, tax, commission breakdown |
| Name line (pos37 = name char) | Passenger name in `LAST/FIRST` format |

#### Accounting variant

Positions 15-136 contain multi-field monetary data using `{` (0x7B) as field delimiter.

| Field | Offset (0-idx) | Length | Type | Description |
|---|---|---|---|---|
| recordType | 0 | 3 | string | `BAR` |
| referenceData | 15-36 | 22 | string | Ticket reference, office, currency |
| receiptData | 37-96 | 60 | string | Fare/tax/commission `{`-delimited values |
| commissionDate | 97-101 | 5 | string | Commission date (DDMMM) |
| currencyMod | 103-108 | 6 | string | Currency modifier |

### AsrFareCalculation (BKF)

| Field | Value |
|---|---|
| recordType | `BKF` |
| functionCode | `24` |
| fareConstruction | Free-form fare calculation string in standard airline format |

The fare construction string at positions 15-136 follows the IATA fare construction format with `/` and space separators.

### AsrPayment (BKP)

Two variants:

#### BKP_00 — Summary payment

| Field | Offset (0-idx) | Length | Type | Description |
|---|---|---|---|---|
| currencyCode | 19 | 5 | string | Currency code with modifier (e.g. `ZAR2`) |
| paymentForm | 24 | 2 | string | Payment form code (e.g. `CA`, `ET`) |
| amountPaid | 26-48 | 23 | string | Total amount with `{` delimiter |
| referenceNumber | 49-64 | 16 | string | Authorization/reference number |

#### BKP_24 — Detail payment

| Field | Offset (0-idx) | Length | Type | Description |
|---|---|---|---|---|
| referenceData | 15 | 18 | string | Date + reference |
| taxLevel | 33 | 1 | string | Tax level indicator |
| ticketNumber | 34 | 13 | string | Ticket/document number |
| paymentType | 48 | 2 | string | Payment type code |
| taxBreakdown | 49+ | varies | string | Tax/fee breakdowns in `{`-delimited format |

### AsrOtherCharge (BOT)

Two subtypes:

#### BOT_00 — Summary totals

9 `+`-delimited monetary fields at positions 15-136.

| Field | Description |
|---|---|
| totalCol1 | Total amount + |
| totalCol2 | Total amount + |
| ... | 7 more total columns |

#### BOT_XX (XX = 03, 22, 28, 32, 33, 44, 66, 99) — Detail

Pairs with matching BOH_XX. Contains `{`-delimited breakdown fields.

### AsrMiscPenalty (BMP)

| Field | Offset (0-idx) | Length | Type | Description |
|---|---|---|---|---|
| recordType | 0 | 3 | string | `BMP` |
| sequenceNumber | 3 | 10 | string | Padded sequence |
| functionCode | 13 | 2 | string | `24` |
| penaltyDescription | 15 | 38 | string | Short description (e.g. `ITEM NOT AVAILABLE`, `UPTO50LB 23KG BAGGAGE`) |
| penaltyAmount | 53 | 20+ | string | Amount with `{` delimiter and currency |

### AsrMiscDetail (BMD)

| Field | Offset (0-idx) | Length | Type | Description |
|---|---|---|---|---|
| recordType | 0 | 3 | string | `BMD` |
| sequenceNumber | 3 | 10 | string | Padded sequence |
| functionCode | 13 | 2 | string | `24` |
| detailData | 15+ | 122 | string | Monetary breakdown with amounts, currencies, reference numbers |

### AsrFileTrailer (BFT)

| Field | Offset (0-idx) | Length | Type | Description |
|---|---|---|---|---|
| recordType | 0 | 3 | string | `BFT` |
| sequenceNumber | 3 | 10 | string | Final sequence number |
| functionCode | 13 | 2 | string | Spaces |
| totalFields | 15+ | 6×18 | string | 6 `{`-delimited accumulated monetary totals |

## Type Mapping

| Source Format | Target Type | Notes |
|---|---|---|
| `YYYYMMDD` | string | Keep original; convert to ISO on consumer request |
| `YYMMDD` | string | Keep original; prefix `20` for ISO conversion |
| `YYYY-MM-DD` | string | Already ISO; pass through |
| `DDMMM` (e.g. `12JAN`) | string | Keep original |
| `HHMM` (time) | string | Keep original |
| `0000010490{` (monetary) | string | `{` is a field terminator; strip it, parse as integer/100 |
| `0000266554F` (monetary with suffix) | string | Suffix `F` = foreign currency flag; strip after parse |
| `0000266554` | string | Zero-padded integer |
| `ZAR2` / `XOF0` (currency) | string | Strip trailing modifier digit → `ZAR` / `XOF`; preserve raw as `currencyRaw` |
| Boolean-like (`Y`/`N`) | string | Keep as-is |
| Free text (remarks, names) | string | Trim trailing spaces |
