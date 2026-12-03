# Egg stock, cold storage, sales and trays

See [the workflow specification](../README.md#source-of-truth) §§2–3 and 7–9, and C-04/C-07 in the [decision register](../decisions/workflow-decision-register.md).

| Workflow             | Source-backed behavior                                                                                                                                  | Acceptance                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Farm collection      | Use the [first flock workflow](flock-shed-vaccination.md). Record good, cracked and dirty/stained quantities by configured grade.                       | Preserve the production breakdown and distinguish saleable stock. Verify the default dirty/stained stock setting. |
| Egg purchases        | Record supplier or source, date, grade, quantity and purchase cost. Add to available stock and preserve purchase identity.                              | Purchased eggs follow the same cold-storage path as farm eggs and remain distinguishable in reports.              |
| Storage and recovery | Transfer quantities between available and cold storage by grade. Recover cold stock to available before any sale.                                       | Both sides reconcile, insufficient-stock moves are rejected, and sales use available sellable stock.              |
| Sales                | Record customer, grade, quantity, tray type, date, customer-specific per-egg price, terms and due date. Deduct sellable stock and calculate sale value. | Validate stock and reconcile quantity, price and sale value.                                                      |
| Plastic trays        | Track issues, good returns, damaged returns and authorised adjustments separately from money. Subtract both return classes and adjustments from issues. | Damaged returns reduce outstanding trays and remain separately reportable.                                        |
| Paper trays          | Record purchase and usage or dispatch.                                                                                                                  | Paper trays have no return balance.                                                                               |

Use combined quantities by grade in the operator workflow and retain each receipt source. Allocate from the oldest eligible receipt within the grade when tracing balances across uses. Confirm dirty/stained saleability and reversal behavior for linked stock, tray and payment records.

## Collection entry

Fieldbook uses **Farm setup → Egg grades** for administrator setup and **Egg collection** for recording and reviewing production. Collection entry requires `eggs.collection.create` and `farm.setup.read` in the web dashboard. Viewing saved entries requires `eggs.collection.read`. A user with flock read access may link a collection to a flock assigned to the selected shed. Leaving that choice blank records the collection against the shed alone.

The form accepts trays and loose eggs for good, cracked or broken, and dirty or stained eggs. The server converts one tray to 30 eggs, stores each category as a whole-egg count, and records the combined production total. Repeating a submission returns the same collection ID and preserves one audit entry. A shift is entered as a label for this increment. The hen-day view is available under the flock, and the stock setting is described below.

The migration and permission checks passed on disposable PostgreSQL, including two overlapping submissions that saved 70 eggs with one collection ID and one audit entry. A browser run against an isolated Auth and Data API fixture covered grade setup, tray conversion, optional flock attribution, shed-only entry, retry, production totals, permissions and a narrow viewport. The egg collection migration has been applied in hosted development.

## Web egg stock baseline

**Egg stock** combines recorded farm collections and external egg receipts by grade. It shows good, dirty/stained and purchased quantities. Cracked eggs are excluded from the stock total. The system admin setting includes dirty/stained eggs by default. Changing the setting recalculates the totals from the existing records while their production quality counts remain intact.

Authorized users can record the supplier or source, date, grade, whole-egg quantity and total purchase cost. Purchase history retains source and cost, and repeating an unchanged submission returns the original purchase. Disposable PostgreSQL confirmed source totals, settings permissions, production independence and purchase retries. Chrome exercised the toggle in isolation and verified stock and purchase history against hosted development.

## Web cold storage and recovery

In Fieldbook, open **Egg stock**. The page lists available and cold balances by grade, with the farm good, dirty/stained, and purchased quantities shown for each. To record a movement, choose the direction, grade, movement date, and number of eggs. Posting draws from the oldest eligible receipts in the selected source location and leaves the original farm collection or purchase linked to each allocation. Same-date receipts are ordered by receipt ID.

The main stock movement follows the dirty/stained inclusion setting. When dirty/stained eggs are counted separately, the form offers a separate stock category for moving or recovering them. Each physical location keeps its dirty/stained quantity through setting changes. Cracked eggs are outside stock movements.

The server rejects quantities beyond the source balance, records a movement and its audit entry together, and returns the original movement for an unchanged retry. Dirty/stained saleability remains open.

Hosted Chrome verified a transfer of 30 and recovery of 10 from 100 Grade A eggs, leaving 80 available and 20 cold. The cold balance retained 10 farm eggs and 10 purchased eggs. Hosted rollback-only SQL checked original receipt links, separate dirty/stained recovery, access, retry and audit. A disposable concurrency check posted one of two competing 70-egg moves against 100 eggs and left 30 available.

## Web egg sales and trays

In **Egg sales**, administrators can add customers. The sale form shows the sellable quantity for each grade and records the customer, date, egg quantity, agreed per-egg price, separate plastic and paper tray counts, terms, and due date. The server allocates by oldest eligible receipt in available stock and keeps the sale linked to the original receipts. Good farm eggs and purchased eggs are eligible. Cold eggs become eligible after recovery. Dirty/stained and cracked eggs remain outside the sellable balance. The sale rounds the final amount to two decimals and retains the entered unit price.

Plastic issues come from sales. Good returns, damaged returns and administrator reductions each reduce outstanding trays and appear separately in the ledger. Paper purchases use the supplier setup and keep the reported cost. Paper dispatch counts come from sales. A single sale can dispatch both types. Staff enter the actual count for each type and leave unused types at zero. Sales history shows the count for each type dispatched.

The same transaction posts the sale, its stock allocation, tray dispatch and audit event. Insufficient stock leaves all records untouched. Corrections and linked reversals remain open.

Hosted Chrome verified a 30-egg sale at ₹6.125 per egg for ₹183.75. It also verified plastic returns and an administrator reduction, plus paper purchases and dispatches. Disposable and hosted PostgreSQL checked original receipt allocation, the available/cold boundary, rollbacks, retries, permissions and audit. A disposable concurrency check verified that a sale and a cold transfer cannot spend the same available stock.
