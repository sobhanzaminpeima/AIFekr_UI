# Accounting gap analysis by business type (2026-12-04)

Method: I compared the backend's accounting API (`src/app/api/accounting/**`), the Prisma models
and the classic accounting pages against the accounting in the new UI. Items marked **verified**
were checked in the code. Items marked **needs checking** come only from a keyword search.

## 1. Features that were in the classic version and missing from the new UI

| Feature | Before | Now |
|---|---|---|
| Profit & loss report for any date range (`reports/profit-loss`) | no UI, API only | **added** to Overview |
| Custom report by account codes (`reports/custom`) | no UI, API only | **added** to Overview |
| Owner-statement assistant (`ai/owner-statement-assist`) | classic only | **added**: free fill from bookings and expenses; with notes, AI with its cost on the button |
| Print / PDF of an owner statement | classic only | **added** (print from the statement-lines window) |
| Edit the owner's email and create/assign an owner from the statement page | classic only | **still missing**: done from CRM → Owners for now |
| Copy the owner portal link | classic only | **still missing** |
| Choose the email language when sending to an owner | classic only | **still missing**: the page language is used |

## 2. Real estate and short-term rental management (Airbnb style, several agents, owner-owned homes)

What exists (**verified**): properties with an owner, bookings (`PropertyBooking`), a management-fee
percentage per property, a monthly owner statement with approval, posting and email, deal
commissions split between agents, an owner portal (`/owner`), and bank-statement import with
reconciliation.

Gaps, in priority order:

1. **A booking has no amount.** `PropertyBooking` has no price, platform fee, cleaning fee,
   tax or deposit field. Owner-statement income is estimated from the property's nightly price ×
   nights. For Airbnb, Booking.com and similar platforms the real payout is different. Fields
   needed: `grossAmount`, `platformFee`, `cleaningFee`, `taxes`, `payout`, `currency`.
2. **Automatic import from Airbnb and Booking.com.** The `source` field is reserved for
   `airbnb_ical` / `booking_ical`, but per the code comment only `manual` is wired up. iCal
   imports dates only; amounts need the platform's payout CSV.
3. **Profit and loss per unit**, plus occupancy, average nightly rate (ADR) and RevPAR per unit and
   per owner. There is only one workspace-wide P&L.
4. **Owner payout in one batch.** One action to pay all approved statements of a month, with a
   payment record. Today each statement is handled separately.
5. **Splitting a shared cost across units**, for example cleaning-crew wages or software, by
   nights or by share.
6. **Guest security deposits as a liability**, with the record of returning them.
   (`deposit`: 5 hits, **needs checking**.)
7. **Tourist or municipal tax per booking**, with a periodic report.
8. **Agent commission per booking** (not only per sales/rental deal), with a monthly agent
   report.
9. **Recurring expenses**: internet, building fees, cleaning. (`recurring`: 7 hits, **needs
   checking**.)
10. **Receipt photo → expense with AI (OCR).** The student section already has OCR; it can be
    reused.

## 3. Other business types

- **General business, shop, agency:** a balance sheet report is missing (**verified**: there is
  only a trial balance and P&L), as is a cash-flow statement. Receivables aging needs checking
  (28 `aging` hits, possibly in the CRM). Invoices live in CRM, and accounting only links to them.
- **Service businesses (clinics, consultants):** per-service and per-staff revenue; staff
  commissions.
- **Content creators:** separating income per platform (YouTube, Instagram, sponsors) and
  currency conversion. `exchangeRate` has hits (**needs checking**), but the P&L has no conversion.
- **Freelancers and students:** probably simple monthly income/expense tracking is enough. The
  student and fitness workspaces have no accounting on purpose.

## 4. AI in accounting (current state after this change)

- Ready-made questions on every accounting page → finance assistant (cost shown, runs only on the
  user's confirmation).
- The copilot's "Summarize my data" now takes the question to the finance assistant.
- Already present: anomaly detection, audit copilot, categorisation proposals with approval,
  AI cash-flow summary, Ask your ledger.
- Suggested next step: "AI booking/receipt import", where a PDF or CSV from Airbnb or a receipt
  photo becomes draft entries for approval. It depends on items 1 and 10 of section 2.
