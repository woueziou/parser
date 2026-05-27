# Entity List & Join Map

## Entity Index

| # | Entity | Record Type | Occurrence per File | Description |
|---|---|---|---|---|
| 1 | AsrFile | (derived) | 1 | Logical file container |
| 2 | AsrFileHeader | BFH | 1 | File header metadata |
| 3 | AsrControlHeader | BCH | 1 | Control/cycle header |
| 4 | AsrOffice | BOH | 10-100+ | Office/currency grouping |
| 5 | AsrTicket | BKT | 100-800+ | Ticket/document master |
| 6 | AsrSalesDetail | BKS_24 | 400-8,000+ | Sales detail lines |
| 7 | AsrSalesRemark | BKS_00 | 50-600+ | Sales remarks and rules |
| 8 | AsrItinerarySegment | BKI | 100-1,300+ | Flight segments |
| 9 | AsrAccounting | BAR | 100-1,200+ | Accounting totals and passenger names |
| 10 | AsrFareCalculation | BKF | 100-600+ | Fare construction |
| 11 | AsrPayment | BKP_24 | 100-1,300+ | Payment details |
| 12 | AsrPaymentSummary | BKP_00 | 100-700+ | Payment summary |
| 13 | AsrOtherCharge | BOT | 0-100+ | Other charges summary/detail |
| 14 | AsrMiscPenalty | BMP | 0-120+ | Penalty/item descriptions |
| 15 | AsrMiscDetail | BMD | 0-120+ | Penalty breakdown |
| 16 | AsrFileTrailer | BFT | 1 | File trailer with totals |

## Entity Relationships

```
AsrFile (1)
  │
  ├── AsrFileHeader (1) ─── BFH:AS
  ├── AsrControlHeader (1) ─ BCH:__
  │
  ├── AsrOffice (N) ──────── BOH:03/22/28/32/33/44/66/99
  │   │
  │   ├── AsrTicket (N) ──── BKT:TK/EM/EX/XX/CC
  │   │   │
  │   │   ├── AsrSalesDetail (N) ────── BKS:24
  │   │   ├── AsrSalesRemark (0-N) ──── BKS:00
  │   │   ├── AsrItinerarySegment (N) ─ BKI:24
  │   │   ├── AsrAccounting (1) ─────── BAR:24
  │   │   ├── AsrFareCalculation (1) ── BKF:24
  │   │   ├── AsrPaymentSummary (1) ─── BKP:00
  │   │   └── AsrPayment (N) ────────── BKP:24
  │   │
  │   ├── AsrOtherCharge (N) ────── BOT:00/03/22/28/32/33/44/66/99
  │   │   │
  │   │   ├── AsrMiscPenalty (N) ── BMP:24
  │   │   │   └── AsrMiscDetail (N) ─ BMD:24
  │   │   └── ...
  │   │
  │   └── (nested AsrOffice) ── BOH:XX pairs with BOT:XX
  │
  └── AsrFileTrailer (1) ─ BFT:__
```

## Record Boundary Rules

The hierarchical structure is inferred from **sequential position** in the file. There are no explicit foreign keys. The parsing strategy:

1. **File boundaries**: One file = one AsrFile. Files are independent.
2. **Office boundaries**: A BOH:03 record starts a new office group. Subsequent records belong to that office until the next BOH:03, BFT, or end of file.
3. **Sub-office boundaries**: BOH:XX (XX ≠ 03) starts a sub-office group. All BOT:XX records with matching function code belong to it. Sequence numbers tie BOH:XX to BOT:XX pairs.
4. **Ticket boundaries**: A BKT:TK/EM/EX/XX/CC record starts a new ticket. All BKS, BKI, BAR, BKF, BKP records belong to that ticket until the next BKT or BOH.
5. **Charge boundaries**: BOT:00 is a summary line. BOT:XX (non-00) is a detail line paired with the preceding BOH:XX. BMP records belong to the preceding BOT. BMD records belong to the preceding BMP.

## Sequence Number Pattern

The sequence number (positions 3-12, 0-indexed) increases monotonically within each file. It is a 10-digit zero-padded integer. The sequence can be used to:
- Verify record ordering (should always increase)
- Identify gaps (missing records between expected types)
- Correlate BOH/BOT pairs (sequence numbers interleave)

## Cardinality Estimates (per average file)

| Relationship | Min | Avg | Max |
|---|---|---|---|
| Offices per file | 10 | 40 | 107 |
| Tickets per office | 5 | 15 | 40 |
| Tickets per file | 100 | 600 | 1,000+ |
| BKS per ticket | 2 | 10 | 30 |
| BKI per ticket | 1 | 2 | 6 |
| BKP per ticket | 1 | 3 | 8 |
