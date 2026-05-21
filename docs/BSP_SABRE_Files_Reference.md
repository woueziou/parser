# BSP/SABRE File Reference

> Reference for BSP settlement files provided by SABRE.
> Confidence % reflects certainty based on domain knowledge.
> Sections marked ⚠️ need deep-dive validation.

---

## accb

- **Confidence:** 70%
- **Purpose:** Airline Credit Card Billing / Account Billing
- **Description:** Contains billing records between airlines and the BSP settlement system. Includes transaction-level data for amounts owed or credited during a settlement cycle. The `accb` prefix is associated with accounting/billing reconciliation feeds. Why it exists: to allow airlines or their accounting systems to reconcile what BSP has billed them for a given period.

---

## accb_nobill

- **Confidence:** 60%
- **Purpose:** Account Billing — Unbilled or Excluded Transactions
- **Description:** A variant of the `accb` file containing records excluded from the billing cycle (e.g., transactions flagged as not billable, on hold, or requiring manual review). Why it exists: to provide visibility into transactions that were processed but not included in the standard billing file, preventing silent data loss.

---

## airline_tcn

- **Confidence:** 75%
- **Purpose:** Airline Transaction Control Number
- **Description:** Contains Transaction Control Numbers (TCNs) assigned to airline settlement transactions. TCNs are unique identifiers used to track individual financial transactions through the BSP settlement chain. Why it exists: to provide a cross-reference between internal airline records and BSP settlement transactions, enabling traceability and dispute resolution.

---

## asr

- **Confidence:** 80%
- **Purpose:** Agent Sales Report
- **Description:** A standard BSP file containing sales data reported by travel agents for a given settlement period. Includes ticket sales, refunds, and miscellaneous charges issued through the GDS (e.g., SABRE). Why it exists: it is the core reporting mechanism by which agents declare their sales activity to the BSP, which then uses it to calculate net amounts owed to airlines.

---

## csa

- **Confidence:** 55%
- **Purpose:** Credit/Debit Memo Summary or Customer Sales Activity
- **Description:** ⚠️ Could represent a summary of credit or debit memos issued in a settlement period, or a customer-level sales activity report. The exact meaning of `csa` in this SABRE/BSP context is uncertain — it may be carrier-specific. Why it exists: likely to support reconciliation between agent-reported sales and carrier-validated transactions.

---

## daily_exchcnt

- **Confidence:** 80%
- **Purpose:** Daily Exchange Count
- **Description:** Contains a daily count of ticket exchange transactions processed through the BSP. Tracks how many exchanges (ticket reissues) occurred on a given day. Why it exists: exchanges are complex transactions (involving fare differences, penalties, and revalidations) and need to be counted and reconciled daily to ensure accuracy in settlement.

---

## emd_purge

- **Confidence:** 85%
- **Purpose:** Electronic Miscellaneous Document — Purge File
- **Description:** Contains EMDs (Electronic Miscellaneous Documents) that have been purged from the active system. EMDs cover ancillary services (baggage fees, seat upgrades, etc.). A purge file records documents removed from the live database after full settlement or past retention period. Why it exists: to maintain an audit trail of EMDs that no longer appear in active reports.

---

## emd_used

- **Confidence:** 85%
- **Purpose:** Electronic Miscellaneous Document — Used/Consumed Records
- **Description:** Contains EMDs that have been consumed/used by passengers (i.e., the ancillary service was delivered). Distinguishes from issued EMDs by marking them as redeemed. Why it exists: airlines need to track which ancillary EMDs have been used to trigger revenue recognition and settlement with the issuing agent.

---

## exb

- **Confidence:** 65%
- **Purpose:** Exchange Billing or Excess Baggage Billing
- **Description:** ⚠️ Ambiguous. Could represent exchange transaction billing data (reissue billing) or excess baggage charge records. Likely a billing summary for a specific transaction type processed through BSP. Why it exists: to separate a specific billing category from the main billing file for easier reconciliation.

---

## fee_coll

- **Confidence:** 75%
- **Purpose:** Fee Collection
- **Description:** Contains records of fees collected by agents on behalf of airlines or BSP. May include service fees, transaction fees, or carrier-imposed fees collected at point of sale. Why it exists: fee collection is tracked separately from base fare to allow proper distribution between agents, airlines, and BSP administration.

---

## fee_ovrd

- **Confidence:** 70%
- **Purpose:** Fee Override
- **Description:** Contains records where standard fee rules were overridden — either manually by an agent or via system-applied exception. Why it exists: fee overrides require audit trails to prevent revenue leakage and ensure exceptions are tracked and approved, particularly in corporate or negotiated-rate scenarios.

---

## flown_vcr

- **Confidence:** 80%
- **Purpose:** Flown Value Coupon Record
- **Description:** Contains records of ticket coupons that have been lifted (i.e., the passenger flew the corresponding segment). This is the core file for flown revenue matching — matching issued ticket coupons against actual flown segments reported by the operating carrier. Why it exists: airlines need to confirm revenue was earned (flight actually occurred) before settling with agents through BSP.

---

## flown_vcr_exception_file

- **Confidence:** 78%
- **Purpose:** Flown Value Coupon Record — Exceptions
- **Description:** Contains VCR records that could not be matched or processed during standard flown coupon reconciliation. Exceptions may arise from data mismatches, missing segment data, or system errors. Why it exists: separating exceptions allows the main flown file to represent clean matched data while flagging records needing manual review or reprocessing.

---

## FQTV

- **Confidence:** 85%
- **Purpose:** Frequent Traveler / Frequent Flyer Data
- **Description:** Contains frequent flyer program data — typically passenger membership numbers, tier levels, and mileage accrual information associated with ticketed journeys. The `D` prefix in the original filename likely denotes a daily extract. Why it exists: airlines need to accrue miles/points for passengers and share that data across partners; this file feeds the FFP (Frequent Flyer Program) system.

---

## local

- **Confidence:** 40%
- **Purpose:** Local Transactions or Local Market Data
- **Description:** ⚠️ Very uncertain. "Local" in BSP context may refer to locally-issued tickets (vs. interline), or a local market-specific data extract. Could also be a catch-all for transactions processed outside of standard BSP flows (e.g., walk-in sales, local GDS transactions). Why it exists: unclear without further inspection of the file structure.

---

## mthly_exchcnt

- **Confidence:** 80%
- **Purpose:** Monthly Exchange Count
- **Description:** Monthly aggregation of ticket exchange transactions — same concept as `daily_exchcnt` but rolled up to the month level. Why it exists: monthly counts feed into settlement summaries, carrier reporting, and trend analysis for exchange volumes, complementing the daily granularity file.

---

## purge_vcr

- **Confidence:** 82%
- **Purpose:** Purged Value Coupon Records
- **Description:** Contains VCR (Value Coupon Records) removed from the active database after meeting retention or settlement criteria. Similar to `emd_purge` but for ticket coupons rather than EMDs. Why it exists: to maintain a complete audit trail of all coupons ever issued, even after removal from the operational system.

---

## scnact

- **Confidence:** 55%
- **Purpose:** Scenario/Scan — Action-level Data
- **Description:** ⚠️ Likely contains action-level data for a scan or settlement scenario run. "scn" may stand for "scenario" or "scan." May record individual system actions taken on transactions during settlement processing. Why it exists: to log actions taken during a processing run for audit and reprocessing purposes.

---

## scnagt

- **Confidence:** 55%
- **Purpose:** Scenario/Scan — Agent Data
- **Description:** ⚠️ Agent-level data within a scan or scenario run. Likely lists agents whose transactions were included in a given processing batch. Why it exists: to identify which agents are part of a given processing batch, enabling agent-specific reconciliation.

---

## scnagtact

- **Confidence:** 52%
- **Purpose:** Scenario/Scan — Agent Activity
- **Description:** ⚠️ Combination of agent and action data within a scan/scenario run. May be a join of `scnagt` and `scnact` — showing what actions were taken per agent during settlement processing. Why it exists: for detailed audit trails linking agents to specific system actions in a settlement cycle.

---

## ssim

- **Confidence:** 90%
- **Purpose:** Standard Schedules Information Manual
- **Description:** The SSIM file is an industry-standard format (defined by IATA) for exchanging airline schedule information. Contains flight schedules including departure/arrival times, equipment type, frequency, and operational periods. Why it exists: it is the canonical format used by airlines to publish schedules to GDS systems, codeshare partners, and slot coordinators. SABRE consumes SSIM to maintain up-to-date schedule data.

---

## xl

- **Confidence:** 95%
- **Purpose:** Full Ticket Transaction Listing (BSP Sales Data — Fixed-Width Format)
- **Description:** Contains one record per issued ticket processed through BSP for a given settlement period. This is SABRE's proprietary fixed-width format equivalent of the Agent Sales Report. Each `XL` record includes: agent IATA number, BSP billing period identifier, validating carrier (e.g., `ET` = Ethiopian Airlines), ticket/document number, PNR locator, passenger name, fare construction string (routing + NUC amounts + ROE), base fare + taxes + total in both local and billing currency, issue date, form of payment, issuing agent name/IATA/location, endorsement and restriction text, and full coupon-level segment detail (flight number, booking class, date, origin/destination, status). The file starts with a header line (`A DATE=... TIME=...`) recording the batch generation timestamp. Why it exists: to provide airlines and BSP with a complete auditable record of every ticket sold by agents in a period, used for settlement calculation, revenue accounting, and dispute resolution.

---

## xo_csv

- **Confidence:** 65%
- **Purpose:** Exchange Order — CSV Format
- **Description:** Contains exchange order (ticket reissue) transaction data in CSV format. Exchange orders are generated when a ticket is reissued — capturing the original ticket, new ticket, fare difference, and penalties. Why it exists: the CSV format makes this suitable for import into airline revenue accounting or agency back-office systems requiring flat-file input.

---

## xo_summary

- **Confidence:** 65%
- **Purpose:** Exchange Order — Summary
- **Description:** An aggregated summary of exchange order transactions for a settlement period, as opposed to the line-level detail in `xo_csv`. Likely contains totals by agent, carrier, or transaction type. Why it exists: summary files reduce processing overhead for systems that only need aggregate figures for reconciliation or reporting rather than full transaction detail.

---

## Notes

- Files without extensions (e.g., `accb`, `local`, `FQTV`) are likely fixed-width or proprietary text formats requiring a format specification document to parse correctly.
- All filenames follow the pattern `<type>_<YYYYMMDD>_<HHMM>`, confirming these are scheduled batch extracts from SABRE's BSP settlement pipeline.
- Files marked ⚠️ require direct inspection or vendor documentation to confirm their structure and content.
