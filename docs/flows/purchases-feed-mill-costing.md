# Purchases, feed mill and costing

**25 December 2026 · Web, Android and iOS.** [Ingredient pricing and broker finance](broker-finance.md) adds dual price entry, brokerage in stock cost, broker statements and advances, payment remarks, PDF exports and reviewed corrections. It supersedes earlier coverage notes for these workflows.

**17 December 2026 · Android and iOS.** Mobile entry covers the purchase families, feed recipe checks, batch recording, transfers, returns and external sales. Estimates follow the existing RPC grants. Formula management remains on the website. See [mobile progress](../mobile-progress.md) for implementation and verification boundaries.

**16 December 2026 update.** See [web corrections and reversals](../audits/2026-12-16-web-workflows.md) for current coverage and constraints. It supersedes the earlier correction and reversal gaps below where implemented.

See [the workflow specification](../README.md#source-of-truth) §§2–3, 6–7 and C-02/C-05/C-06 in the [decision register](../decisions/workflow-decision-register.md).

| Workflow                          | Source-backed behavior                                                                                                                                                                                                                                                                              | Acceptance                                                                                                                          |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Ingredient and medicine purchases | Require item, supplier and purchase cost. Capture date and quantity as specified, with kg for feed ingredient stock. Ingredient receipt increases stock and preserves cost.                                                                                                                         | Check required fields, access, quantity and current/low stock. Reconcile received ingredients to available quantities.              |
| Chick and paper-tray purchases    | Record chick purchase or arrival details needed for a flock batch, and paper tray purchases and usage.                                                                                                                                                                                              | Preserve traceability to the flock or tray records. Paper trays have no return balance.                                             |
| Formula setup                     | Authorised user maintains a formula basis and ingredient proportions. Support entered batch quantities and historical versions or snapshots.                                                                                                                                                        | Equivalent formulas scale consistently across variable batch sizes. Historical production retains its original recipe.              |
| Production and costing            | Select formula/version and target quantity. Validate ingredients on the server, deduct them and increase finished stock atomically. Save costs used, estimated total and per-kg cost.                                                                                                               | Reject shortages, keep historical costs stable and reconcile stock and batch cost from recorded inputs. Costing covers ingredients. |
| Shed feed transfers and returns   | Record date, mill source, shed, feed type and quantity. Decrease mill stock and record the shed allocation. The sender completes the transfer. Transferred feed is treated as consumed by default unless unused feed is returned. A return records the movement and restores the appropriate stock. | Validate quantity and balance both sides. Verify sender completion, no mandatory return reason and one stock credit per return.     |
| External feed sales               | Record customer, feed type, quantity and date. Deduct dispatched feed and support partial payments and receivables under C-05.                                                                                                                                                                      | Reject insufficient stock. Reconcile dispatched quantity, payments and outstanding amount.                                          |

Confirm correction behavior before changing posted movements or sales.

[Existing Notion task for purchases, feed mill and costing](https://app.notion.com/p/4074da26a3cf8134ac47f8d1b50ef45c).

## Website estimate and history

The purchase register at `/purchases` searches the authorized spending entries over the selected date range, excluding expenses. The category forms remain available. New formula versions start from the selected recipe. Stock preview checks each required weight and shows shortages and the limiting batch weight rounded down to grams. Changing the version or batch weight requires another preview for users with stock access. Users who can record production without viewing ingredients retain server-side stock validation.

The [estimate migration](../../supabase/migrations/20261216133039_web_feed_cost_estimate.sql) adds a read-only RPC for website users with purchase read and production read/create permissions. It uses the posting calculation and returns no estimate for an infeasible batch. Preview does not lock or reserve inventory. Posting rechecks availability and fixes the cost snapshot. A missing estimate leaves stock validation in effect.

Feed transfer and sale history can be narrowed by date and formula, plus shed or customer. The latest 50 matching entries are shown. Current mill balance and cumulative net issues use all dates. A return represents unused feed.

## Web receipt and formula increment

In Fieldbook, **Ingredient purchases** supports admin supplier and ingredient setup, an optional kg threshold per ingredient, authorized purchase entry, and read-only stock and purchase history. The stock view subtracts posted ingredient consumption from received quantities. It marks quantities strictly below the configured threshold. The purchase keeps actual kg and total purchase cost as exact decimals.

**Feed formulas** supports authorized users saving successive versions of a named formula. Every ingredient weight must be positive, use a configured ingredient once, and sum exactly to the entered basis. The version preserves its ingredient identifiers, names and quantities. This versioning makes historical recipes available for production.

Disposable PostgreSQL verified required supplier/cost, create/read boundaries, exact decimals, retry and audit behavior, receipt-to-stock reconciliation, and formula validation and immutable version history. Hosted Chrome reconciled a 25.50 kg receipt and showed both 100 kg and 110 kg formula versions. Tagged QA records were removed and audit history was retained.

## Web production and weighted-average costing

In **Feed production**, users select a saved formula version, date and output weight. The server scales the recipe to the requested weight. Posting consumes the scaled ingredient quantities, adds available finished feed under the formula, and saves an audit entry in the same transaction. A shortage rolls back the full transaction. A matching submission retry returns the original batch.

The moving average uses remaining ingredient value divided by remaining kg at posting. The entered production date is kept for reporting. Batches retain the posted quantities and high-precision costs, with a two-decimal display for rupee amounts. Recipe scaling balances cumulative quantities back to the entered weight. A receipt recorded later affects future batches and leaves posted costs in place.

Feed production and distribution share the same finished-feed balance. See the December correction workflow above.

Choose **Start batch** from a saved version in **Feed formulas** to open **Record feed batch** with that version selected. Staff with ingredient stock read access can check required and available kg after entering the batch weight. The preview marks shortfalls using the current balances. Posting validates stock again in its transaction. **Batch history** supports inclusive production-date filters and 50 records per page. Finished-feed stock continues to show the current balance regardless of the history filter.

Hosted Chrome verified 40 kg of finished feed at ₹32/kg and ₹1,280 total from the 100 kg and 50 kg receipt example. It showed 110 kg of remaining maize, rejected an overdraw, and retained the original rate after a later receipt. Hosted rollback-only SQL verified recipe scaling, retry, permissions, and audit. In disposable PostgreSQL, two overlapping 70 kg batches against 100 kg of ingredients posted one batch and left 30 kg. Tagged hosted QA records were removed with their audit history retained.

## Web feed distribution and sales

In **Feed distribution**, staff post transfers from the mill by formula, shed, date, and weight. The sender completes the transfer immediately. An unused-feed return credits the mill and reduces the shed’s net transferred quantity. Posting checks the shed and formula together and caps a return at cumulative transfers less prior returns. The shed summary shows what was transferred, returned, and net transferred. It follows the default assumption that the shed consumes transferred feed unless unused feed comes back.

External sales post the customer, formula, weight, unit price, sale date, terms and due date. The sale amount rounds to two decimals. Each sale deducts from the same mill balance used for transfers and reuses the sale-linked payment ledger. Staff can record a partial payment in Feed distribution and review overall customer receivables from the same page.

Hosted Chrome verified production of 100 kg, a 30 kg transfer, a 5 kg unused return and a 20 kg external sale, leaving 55 kg at the mill. The ₹500 sale had ₹350 outstanding after a ₹150 payment. Hosted rollback-only SQL verified stock limits, unchanged retries, permissions and audit. Disposable concurrency checks preserved the mill and shed balances during competing postings.

The employee app exposes transfers and unused-feed returns from Today to employees with `feed.distribution.create`. It uses the same posting API as the web dashboard. The app can load saved formula and shed choices and the mill balance with that grant. Device acceptance is pending. See the [mobile runbook](../../apps/mobile/README.md#shed-feed-transfers-and-returns).

## Web medicine, vaccine and chick purchases

In **Medicine and chick purchases**, record a medicine or vaccine purchase against the configured item and supplier, with date, exact recorded cost and an optional positive quantity. Administrators can add medicines. Vaccine purchases reuse the configured vaccine name. Vaccination administration remains a separate flock record.

System admins can correct the cost on a posted medicine or vaccine purchase and provide a reason. Both purchase types share the same correction path. The original cost, item, supplier, date and quantity remain unchanged, while purchase history and spending reports use the effective corrected cost. Each correction is versioned and audited; stale edits and same-cost submissions are rejected, and an unchanged correction replay adds no further event. Employees cannot correct submitted purchases. Other-field corrections, deletion, chick/ingredient/egg/paper-tray purchases and stock or payment reversals are outside this increment.

On 10 December 2026, hosted-development Chrome verified a medicine cost correction from ₹200.48 to ₹200.98 and a vaccine correction from ₹66.49 to the allowed zero cost, including original-value display. Rollback-only PostgreSQL passed both purchase types, denied direct writes, same-cost rejection, unchanged and changed replay, stale versions, original-purchase replay, exact reports, create-only isolation and audit assertions. A forced two-session race left one committed correction, one rejection and one winning audit event. Both QA purchases were removed afterward; audit history and the shared setup records were retained.

For chicks, record supplier, purchase date and cost against an existing arrival, or include these details while registering a flock. The workflow keeps one purchase link per arrival. Bird counts and shed placements come from the flock record. When entered together, the arrival, placements and purchase post in one transaction. A failed purchase rolls back that registration, and an unchanged retry returns the existing flock and purchase.

Hosted Chrome verified medicine and vaccine costs and both chick purchase paths. Replaying the new 20-bird arrival kept one flock, one placement and one purchase. Hosted rollback-only SQL verified read/create boundaries and that an invalid purchase rolls back the combined entry. A disposable concurrency check also returned one flock, one placement and one purchase on overlapping submissions.
