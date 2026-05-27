# Data Dictionary

## Legend

| Column | Meaning |
|---|---|
| Entity | Entity the field belongs to |
| Field | Field name (alias) |
| Source Pos | Position in source line (0-indexed) |
| Len | Length |
| Type | Inferred data type |
| Confidence | High / Medium / Low |
| Evidence | How we determined this |
| Notes | Caveats and open questions |

## File-Level Entities

### AsrFile (derived)

| Field | Type | Confidence | Evidence | Notes |
|---|---|---|---|---|
| fileName | string | High | Direct from filesystem | Full path or filename |
| salesDate | string (YYYY-MM-DD) | High | Filename pattern `_YYYYMMDD_` | Extract with regex |
| generationTimestamp | string (HHMM) | High | Filename pattern `_HHMM.` | |
| fileSize | integer | High | filesystem stat | |
| rowCount | integer | High | Line count | |
| md5Hash | string | Medium | Optional; for integrity | Recommend adding |

### AsrFileHeader (BFH)

| Field | Pos | Len | Type | Confidence | Evidence | Notes |
|---|---|---|---|---|---|---|
| functionCode | 13 | 2 | string | High | Always `AS` | ASR type marker |
| formatVersion | 15 | 3 | string | High | `RT2` in all samples | Unknown if other versions exist |
| fileDate | 29 | 12 | string (YYMMDDHHMM) | High | `2401022300` | Matches filename date |

### AsrControlHeader (BCH)

| Field | Pos | Len | Type | Confidence | Evidence | Notes |
|---|---|---|---|---|---|---|
| functionCode | 13 | 2 | string | High | Always spaces | |
| controlDate | 15 | 13 | string | High | ` 0240102F` | 1 space + YYMMDD + F |

### AsrFileTrailer (BFT)

| Field | Pos | Len | Type | Confidence | Evidence | Notes |
|---|---|---|---|---|---|---|
| functionCode | 13 | 2 | string | High | Always spaces | |
| total1 | 15+ | 18+ | string | Medium | `0000000000000000000{` | 6 `{`-delimited accumulated totals |

## Office Entities

### AsrOffice (BOH)

| Field | Pos | Len | Type | Confidence | Evidence | Notes |
|---|---|---|---|---|---|---|
| functionCode | 13 | 2 | string | High | `03`, `22`, `28`, `32`, `33`, `44`, `66`, `99` | Office type discriminator |
| agentCode | 15 | 5 | string | High | `20273` | Sometimes spaces |
| iataCode | 20 | 5 | string | High | `22240` | Sometimes spaces |
| officeDate | 25 | 6 | string (YYMMDD) | High | `240102` | |
| officeId | 31 | 6 | string | High | `JNBCT` | |
| currencyCode | 51 | 5 | string | High | `ZAR2`, `XOF0` | 3-letter + modifier digit. Strip modifier, preserve raw as `currencyRaw`. |
| nextDate | 60 | 6 | string (YYMMDD) | High | `240103` | |
| source | 66 | 9 | string | High | `AUTO SYS3` | Or spaces for manual |

## Ticket Entities

### AsrTicket (BKT)

| Field | Pos | Len | Type | Confidence | Evidence | Notes |
|---|---|---|---|---|---|---|
| functionCode | 13 | 2 | string | High | `TK`, `EM`, `EX`, `XX`, `CC` | Document type |
| documentType | 15 | 5 | string | High | `TKTE`, `EMDE`, `EXB` | Matches function code |
| officeId | 26 | 6 | string | High | `JNBCT` | Issuing office |
| documentDate | 32 | 14 | string (ISO) | High | `2024-01-02` | Already normalized |
| reservedField1 | 105 | 9 | string | Low | All zeros | Unknown purpose |
| reservedField2 | 115 | 8 | string | Low | All zeros | Unknown purpose |
| reservedField3 | 124 | 8 | string | Low | All zeros | Unknown purpose |

### AsrSalesDetail (BKS_24)

| Field | Pos | Len | Type | Confidence | Evidence | Notes |
|---|---|---|---|---|---|---|
| referenceData | 15 | 18 | string | Medium | `01020000000322101172305` | Contains date + sequential ref |
| discriminator | 33 | 1 | string | High | `7`, `3`, `0` | Determines sub-layout |
| subTypeCode | 34 | 1 | string | Medium | `0`-`9` | Tax/fee sub-type |
| taxLevel | 35 | 1 | string | Medium | `E`, `N`, `R`, `D` | Tax level marker |
| taxAmountA | 36+ | 11 | string | Medium | `0000000000{` | `{`-delimited monetary value |
| taxCodeA | 47+ | 6 | string | Medium | `YQF   ` | Tax code |
| taxAmountB | 53+ | 11 | string | Medium | `0000000760{` | Second `{`-delimited value |
| taxCodeB | 64+ | 6 | string | Medium | `YRF   ` | Second tax code |
| ... | | | | | | Pattern repeats for more tax codes |

**Low confidence** on exact field positions for tax breakdowns due to variable-length tax codes. Recommend a parser that tokenizes on `{` (0x7B) delimiters within the data segment.

### AsrSalesRemark (BKS_00)

| Field | Pos | Len | Type | Confidence | Evidence | Notes |
|---|---|---|---|---|---|---|
| remarkText | 15 | 122 | string | High | Free text | Contains fare rules, endorsements, penalties |

### AsrItinerarySegment (BKI)

| Field | Pos | Len | Type | Confidence | Evidence | Notes |
|---|---|---|---|---|---|---|
| segmentNumber | 15 | 2 | string | High | `31`, `01`, `41` | 2-digit segment index |
| passengerType | 36 | 2 | string | Medium | `31` | May include passenger code |
| origin | 38 | 4 | string | High | `JNB ` | Departure city |
| destination | 42 | 4 | string | High | `FIH ` | Arrival city |
| airline | 46 | 5 | string | High | `KP  ` | Operating carrier |
| flightNumber | 51 | 4 | string | High | ` 71` | Right-aligned |
| bookingClass | 55 | 1 | string | High | `D`, `Q`, `L`, `U`, `H` | Booking/reservation class |
| flightDate | 56 | 6 | string (DDMMM) | High | `12JAN` | |
| departureTime | 62 | 4 | string (HHMM) | High | `0400` | |
| fareBasis | 71 | 66 | string | Medium | `DXPX2M` | Fare basis + status codes |

### AsrAccounting (BAR)

| Field | Pos | Len | Type | Confidence | Evidence | Notes |
|---|---|---|---|---|---|---|
| referenceData | 15 | 22 | string | Medium | Contains office/currency/ticket info | Sub-field boundaries uncertain |
| accountingLine | 37+ | 60 | string | Medium | `{`-delimited fare/tax/commission | |
| commissionDate | 97+ | 5 | string (DDMMM) | Medium | `08DEC`, `02JAN` | |
| currencySuffix | 103+ | 6 | string | Medium | `USD2  ` | Currency with modifier |

The BAR record has a dual role: accounting totals and passenger name (detectable by content at position 37+).

### AsrFareCalculation (BKF)

| Field | Pos | Len | Type | Confidence | Evidence | Notes |
|---|---|---|---|---|---|---|
| fareConstruction | 15 | 122 | string | High | Free-form IATA fare construction | Complex free-form string |

### AsrPaymentSummary (BKP_00)

| Field | Pos | Len | Type | Confidence | Evidence | Notes |
|---|---|---|---|---|---|---|
| currencyCode | 19 | 5 | string | Medium | `ZAR2` | Position estimated |
| paymentForm | 24 | 2 | string | Medium | `CA`, `ET` | Cash/Electronic/etc |
| amount | 26+ | 20+ | string | Medium | `0000266554F` | With `{` or `F` suffix |
| reference | 49+ | 16 | string | Medium | `032210115131602` | |

### AsrPayment (BKP_24)

| Field | Pos | Len | Type | Confidence | Evidence | Notes |
|---|---|---|---|---|---|---|
| referenceData | 15 | 18 | string | Medium | Same pattern as BKS_24 | |
| ticketNumber | 34 | 13 | string | Medium | `72305  3032210` | |
| paymentType | 48 | 2 | string | Medium | `02`, ` 0` | |
| taxBreakdown | 49+ | 88 | string | Medium | `{`-delimited tax/fee values | Complex multi-field segment |

## Miscellaneous Entities

### AsrOtherCharge (BOT)

| Variant | Key Field | Pos | Len | Type | Confidence | Notes |
|---|---|---|---|---|---|---|
| BOT_00 | monetaryFields | 15+ | 122 | string(9×`+`-delimited) | High | 9 summary amounts |
| BOT_XX | monetaryFields | 15+ | 122 | string(`{`-delimited) | High | Detail breakdowns |

### AsrMiscPenalty (BMP)

| Field | Pos | Len | Type | Confidence | Evidence |
|---|---|---|---|---|---|
| description | 15 | 38 | string | High | `ITEM NOT AVAILABLE`, baggage rules |
| amount | 53+ | 84 | string | Medium | `{`-delimited amount with currency |

### AsrMiscDetail (BMD)

| Field | Pos | Len | Type | Confidence | Evidence |
|---|---|---|---|---|---|
| detailData | 15+ | 122 | string | Medium | Contains amounts, currencies, reference numbers |

## Open Questions

1. **BKS_24 field layout**: The exact field boundaries within the `{`-delimited tax/fee breakdown area are uncertain. Need more samples with varied tax counts.
2. **BKT reserved fields**: Three zero-filled areas (pos 105-113, 115-122, 124-131) — possibly legacy fields or optional extensions. Verify against more files.
3. **BAR passenger name detection**: The name line (variant `65`) vs accounting line (variant `64/24`) detection heuristic needs validation. Currently: if position 37+ starts with a name pattern, it's a name line.
4. **BOT/BOH function codes**: The specific meaning of each code (22, 28, 32, 33, 44, 66, 99) is unknown — they appear to represent different office/charge categorization types.
5. **Currency modifier digit**: The trailing digit in `ZAR2`, `XOF0`, `GMD0` — possibly decimal places, rounding rule, or obsolete.
6. **`{` and `+` as delimiters**: Are these always present as field terminators? Check files where monetary values may be zero/empty.
