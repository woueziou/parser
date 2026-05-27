# Canonical Rules

## Naming Rules

- **Field names**: Preserve source naming convention — use descriptive lowercase_with_underscore aliases for documentation, but map 1:1 to source positions.
- **Entity names**: Singular (`AsrTicket`, not `AsrTickets`).
- **Artifact names**: `snake_case` for files; `PascalCase` for entities.
- **Record type constants**: UPPER_SNAKE_CASE (e.g. `RECORD_BFH`, `RECORD_BKT_TK`).

## Date/Time Normalization

| Source Format | Canonical Form | Notes |
|---|---|---|
| `2401022300` (BFH fileDate) | `2024-01-02T23:00:00Z` | ISO 8601; assume UTC |
| `2024-01-02` (BKT documentDate) | `2024-01-02` | Already ISO date |
| `240102` (BOH officeDate) | `2024-01-02` | Prefix `20` |
| `12JAN` (BKI flightDate) | `2024-01-12` | Assume same year as file date |
| `0240102F` (BCH controlDate) | `2024-01-02` | Strip leading space and trailing `F` |
| `0102` (embedded in ref fields) | string | Context-dependent — may be MMDD or part of a larger identifier |

**Default**: Keep original format strings in the parsed output. Offer normalized ISO variants as optional convenience fields.

## Boolean Normalization

The source uses `Y`/`N` in some fields, and presence/absence in others.

| Rule | Implementation |
|---|---|
| `Y` → true, `N` → false | Map single-char flags |
| Presence of a `{` terminator | Indicates a populated monetary field |
| Spaces → null/absent | All-space fields = no data |

Use string types in the output schema. Parser consumers can cast to boolean if needed.

## Null Handling

| Condition | Treatment |
|---|---|
| All-space field content | `null` / absent |
| Zero-padded fields that are all zeros | Keep as `0` or `"0"` — distinguish between missing and zero |
| `{` with leading zeros | Parse as monetary value |
| Missing record types | Graceful: a ticket may have no BKP or no BKS_00 |

**Rule**: Never drop a record because a field is empty. Record the field as null/empty and preserve the line.

## Numeric and Currency Rules

| Source Pattern | Interpretation |
|---|---|
| `0000010490{` | Integer `10490`, divide by 100 for decimal value (`104.90`). The `{` is a field terminator character. |
| `0000266554F` | Integer `266554`, `F` = foreign currency flag. Strip `F`, divide by 100. |
| `0000000760{` | Single monetary value before `{`. |
| `1149392+` | Integer `1149392`, `+` acts as terminator in BOT_00. Divide by 100. |

**Recommendation**: Parse monetary values as integers (smallest currency unit) with a separate `currency` field. The `{` and `+` characters serve as field delimiters and should be stripped.

## Enum Mapping

### Record Type Codes

| Code | Enum Name |
|---|---|
| `BFH` | FILE_HEADER |
| `BCH` | CONTROL_HEADER |
| `BFT` | FILE_TRAILER |
| `BOH` | OFFICE_HEADER |
| `BKT:TK` | TICKET |
| `BKT:EM` | EMD |
| `BKT:EX` | EXCHANGE |
| `BKT:XX` | CANCELED |
| `BKT:CC` | CREDIT_CARD |
| `BKS:24` | SALES_DETAIL |
| `BKS:00` | SALES_REMARK |
| `BKI:24` | ITINERARY |
| `BAR:24` | ACCOUNTING |
| `BKF:24` | FARE_CALCULATION |
| `BKP:00` | PAYMENT_SUMMARY |
| `BKP:24` | PAYMENT_DETAIL |
| `BOT:00` | OTHER_CHARGE_SUMMARY |
| `BOT:XX` | OTHER_CHARGE_DETAIL |
| `BMP:24` | MISC_PENALTY |
| `BMD:24` | MISC_DETAIL |

### Office Function Codes

| Code | Description |
|---|---|
| `03` | Standard sales office |
| `22` | Sub-office type 22 |
| `28` | Sub-office type 28 |
| `32` | Sub-office type 32 |
| `33` | Sub-office type 33 |
| `44` | Sub-office type 44 |
| `66` | Sub-office type 66 |
| `99` | Unknown/other |

### BKS_24 Discriminators

| Char33 Value | Description |
|---|---|
| `7` | Standard detail (most common) |
| `3` | Alternative fare breakdown |
| `0` | Group header / basic info |

### Currency Modifier Codes

Codes like `ZAR2`, `USD2`, `GHS2`, `XOF0`, `GMD0` — the trailing digit appears to be a decimal place modifier or rounding rule.

**Normalization rule**: Strip the trailing digit to produce ISO 4217 currency code (`ZAR2` → `ZAR`). Preserve the raw code as `currencyRaw` in the output for traceability. Both normalized and raw values are stored to prevent data regression.

## Identifier Rules

- **Ticket identifiers**: Embedded in reference fields (positions 15-32 of BKS, BKP records). The first segment `01020000000322101172305` likely contains: MMDD (0102) + sequential or reference number.
- **Office IDs**: 6-char alphanumeric (e.g. `JNBCT`, `BJLAP`).
- **Agent codes**: 5-char alphanumeric in BOH.
- **IATA codes**: 5-digit numeric in BOH.
- **Sequence numbers**: 10-digit zero-padded, monotonic per file. Not a stable cross-file key.

**Stable identifiers do not exist in the source**. The composite key for a ticket is: `(filename, sequence_offset)` where sequence_offset is the sequence number of the BKT record.

## Text Encoding Rules

- **Encoding**: ASCII (7-bit). No UTF-8 multibyte characters observed.
- **Line terminators**: CRLF (`\r\n`).
- **Padding**: All lines are 137 characters, right-padded with spaces.
- **Field padding**: Fields are space-padded or zero-padded depending on type.
- **Special characters**: `{` (0x7B) and `+` (0x2B) used as monetary field delimiters. `/` used in passenger names (`LAST/FIRST`).
- **Trailing spaces**: Trim from all fields. Preserve internal spaces in text fields.
- **Empty lines**: None observed. Every line is a valid record type.
