# Payments, receivables, expenses and reports

**25 December 2026 · Web, Android and iOS.** [Ingredient pricing and broker finance](broker-finance.md) adds dual price entry, brokerage in stock cost, broker statements and advances, payment remarks, PDF exports and reviewed corrections. It supersedes earlier coverage notes for these workflows.

**17 December 2026 · Android and iOS.** Mobile entry covers sale-linked payments, expenses and tray returns. Permitted staff can review ageing, due items and recent operational records. Administrative reporting and corrections remain on the website. See [mobile progress](../mobile-progress.md) for implementation and verification boundaries.

See [the workflow specification](../README.md#source-of-truth) §§2, 7, 9–11 and C-05 in the [decision register](../decisions/workflow-decision-register.md).

| Workflow                 | Source-backed behavior                                                                                                                                                                                                                                                                                                                                  | Acceptance                                                                                                                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Receivables and payments | Record payments against a customer/sale reference for eggs and feed. Partial payments reduce the outstanding balance. Show customer balances, due dates and overdue amounts. Apply explicit permission and audit history.                                                                                                                               | Verify partial balances, due dates and traceability. Reconcile transactions without double-counting replays.                                                                          |
| Expenses                 | Record configured category, amount, date, payment method and optional remarks with explicit create permission.                                                                                                                                                                                                                                          | Reconcile the expense listing and date/category totals to source records.                                                                                                             |
| Reports                  | Include daily egg production by shed and grade with quality breakdowns, flock counts and mortality/depletion, ingredient and finished-feed stock, feed production/transfers/returns/sales/costing, egg stock by grade/state/source, sales/payment/overdue balances, plastic tray balances, purchases/expenses, low-stock thresholds and lay percentage. | Trace each available report to its records using agreed test data. Reconcile grouped totals and filters. Resolve live hen denominator semantics before accepting the lay-rate report. |

See the [reviewed reversal workflow](../audits/2026-12-16-web-workflows.md) for the current correction rules.

## First web finance and report increments

**Expenses** lets system admins add categories and authorized users record an amount, date, payment method and optional remarks. For the chosen date, readers can compare category totals with individual entries. Amounts are preserved as exact decimals. Disposable PostgreSQL checked create-only access, unchanged retries, one audit event, and exact date-filtered totals. Hosted Chrome confirmed ₹0.10 and ₹0.20 reconciled to ₹0.30.

System admins can correct the amount on a posted expense and provide a reason. The original amount, category, date, payment method and remarks remain unchanged. The expense history, daily category totals and purchases-and-expenses report use the effective corrected amount. Each correction records the administrator, reason and before/after amounts in audit history. A corrected entry carries a version so stale edits are rejected, and an unchanged correction replay creates no additional audit event. Employees cannot correct submitted expenses. Other expense-field corrections, deletion and payment or stock-linked reversals are outside this increment.

On 10 December 2026, hosted-development Chrome rejected a same-amount correction and verified a ₹0.10 to ₹0.40 correction, its original-value display and the refreshed category total. Rollback-only PostgreSQL passed authorization, denied direct writes, unchanged and changed replay, stale versions, original-entry replay after correction, exact reports and audit assertions. A forced two-session race left one committed correction, one rejection and one winning audit event. The QA expense and category were removed afterward; audit history was retained.

**Egg collection → Daily production report** summarizes collections for a date by shed and grade, with all three quality counts and total production. It uses the Asia/Kolkata current date as the default and requires collection-read and farm-setup access. Disposable PostgreSQL checked dates, user access and quality totals across shifts independently of the stock setting. Hosted Chrome verified a 48-egg total against the three quality counts.

## Web customer payments and receivables

In **Egg sales** or **Feed distribution**, authorized users record a payment against one posted sale. Payments may be partial and are recorded to two decimal places. A payment date can be the sale date or later. The server rejects a payment above the outstanding balance. The receivables section shows outstanding amounts by customer, open sales with due dates and paid amounts, and recent payments. Open balances are overdue from the day after the recorded due date in the farm calendar.

The **Payment reminders** section on the dashboard and in Receivables shows open egg and feed sales due today or overdue in Asia/Kolkata. It requires `receivables.read`. Select a reminder to see the matching sales, then filter by sale type. The totals count sales and sum their remaining balances. **Show all due dates** brings future balances back into view. Only users with `payments.create` can record payments.

Reminders are calculated on page load and after payment submission. Partial payments reduce the balance. Settled and reversed sales disappear. Reversing a receipt restores any balance still due. The website sends no customer messages or Android push notifications. Cross-sale payment allocation and refunds remain open. See C-09 for erroneous postings.

Hosted Chrome verified that ₹50.00 and ₹25.75 in payments on a ₹183.75 sale left ₹108.00 outstanding. It also verified overdue display and excessive payment rejection. Competing payments in disposable PostgreSQL could not exceed the balance.

For feed, hosted Chrome verified that ₹150.00 on a ₹500.00 sale left ₹350.00 outstanding in both Feed distribution and the customer receivables view.

## Web reporting hub and spending report

The **Farm dashboard** shows today's posted egg-sale value and quantity to users with egg sales read access. It uses the Asia/Kolkata calendar date and sums the recorded sale value. Payment receipts appear in **Receivables**.

**Reports** links to the existing daily production, flock, feed, egg stock, sales, receivables and tray views according to the signed-in user’s read permissions.

**Purchases and expenses** defaults to the current month through today in the farm calendar. Staff can select an inclusive date range and a purchase or expense category. The server returns exact category totals and an overall total for all matching entries, along with one page of source records. The page links each row to its original record details and retains the filters on return.

The report includes feed ingredients, medicines, vaccines, chicks, eggs, paper trays and configured expense categories. Purchase and expense permission boundaries also apply to totals and direct source links. The total reflects recorded purchase and expense amounts. Customer receipts remain in receivables.

Hosted Chrome verified the hub, inclusive dates, category filters, exact totals, source entries, filter restoration and a narrow viewport. Hosted and disposable PostgreSQL verified seven source categories, 51 records across two pages, and purchase-only, expense-only and create-only permission cases.

### PDF downloads

Open a report from **Reports**, apply the desired filters and select **Download PDF**. Lay percentage requires a flock and shed. The flock list, individual flock counts and the single-day hen-day result each have their own download. The latter is a preview and does not save a count.

**Date range** beside **Download PDF** sets an inclusive From and Through period for the PDF only. Other filters stay applied. The quick choices use the farm date in India. The filename includes both dates. Print on A4 at actual size, with automatic orientation for wide tables. Each continuation page repeats the date range and table headings.

Ranges use activity dates. Flock lists use arrival dates, individual flock histories use mortality dates, and the hen-day range uses saved lay observations when permitted. The one-day preview remains separate. Ingredient stock includes purchases for the period, and egg stock filters cold storage movements. Receivables filters open sales by sale date and payments by receipt date. Current stock, bird counts and all-date customer balances remain current. A link to a specific feed record exports that record.

The web server checks the signed-in user's administrative and report permissions again, then reads all matching pages. A report includes its applied filters and available totals. Current balances retain their full-history meaning. Feed stock and costing includes every permitted activity section. Empty results remain downloadable. The PDF uses **Demo Poultry App** in the document, metadata and filename. Matching farm branding in displayed values is replaced only in the PDF. Source records and website branding are unchanged.

## Web egg production and flock mortality by period

**Egg production** accepts inclusive dates in the farm calendar. It defaults to today and preserves earlier single-date links. Period totals include good, cracked or broken, and dirty or stained eggs regardless of stock inclusion. Daily rows group by shed and grade. Each row opens the corresponding source collections, with the selected range and results page available on return. Reading the report requires egg collection read and farm setup read.

**Flock mortality** totals recorded losses over the selected dates and groups rows by recorded date, flock batch and shed. Batch links open current live counts. Reading the report requires flock read and farm setup read. The report uses posted mortality records and limits available fields to the date, batch, shed and count.

Disposable and hosted rollback-only PostgreSQL checks verified inclusive dates, source reconciliation, access isolation and totals independent of pagination. Signed-in Chrome verified both reports on the hosted development backend, including the zero totals and empty state for the periods checked. The period lay report now uses explicit observations under C-10.

## Feed stock and costing

Open **Reports → Feed stock and costing** for current ingredient balances, low-stock flags and finished feed at the mill. The period defaults to the last seven days in the farm calendar. The inclusive date filter applies to production, shed transfers, unused returns and external sales. Production records show the batch's posted ingredient cost and cost per kg. Select a period total to see the underlying list, then open a batch, movement or sale for its source record.

Each section requires its existing read permission. Ingredient stock uses purchase read access. Production, distribution and sales readers can see finished-feed stock and their respective activity. Period totals cover all matching records across pages.

## Reports and corrections · 16 December 2026

**Reports → Sales and payments** shows egg and feed sales by sale date and receipts by payment date. **Tray activity** breaks out reusable issues, good and damaged returns, adjustments and disposable dispatches. Filter either ledger by customer and inclusive dates. Current unpaid, overdue and plastic tray balances use the full history. The reference links open the admin review.

**Reports → Lay percentage** combines dated counts for a single flock and shed. A system administrator can add a count and give a reason to correct or clear it. The earlier single-day calculator is a preview. It does not save observations.

**Reports → Corrections and reversals** provides the [review, reversal, replacement and history workflow](../audits/2026-12-16-web-workflows.md). The earlier single-field expense, mortality and medicine corrections remain available.
