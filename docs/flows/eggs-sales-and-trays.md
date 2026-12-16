# Egg stock, cold storage, sales and trays

**16 December 2026 update.** See [web corrections and reversals](../audits/2026-12-16-web-workflows.md) for current coverage and constraints. It supersedes the earlier correction and reversal gaps below where implemented.

**Website entry and recovery.** The dashboard and stock views separate physical, counted and sellable quantities. The dispatch preview uses good farm eggs plus purchased eggs at the farm. A tray is 30 eggs. Plastic and paper dispatch quantities are entered separately. The customer and grade may have a price suggestion from the most recent 50 visible sales. The operator must choose or enter the agreed rate. Changing customer or grade clears it. Same-day, next-day and credit-day terms calculate a due date. Custom terms require a date. Payments remain separate receipts.

Egg collection allows one browser-local draft per user and entry context (general or a particular shed). Restore the draft on the same browser, review the details and submit it explicitly. An unconfirmed request retains its submission ID. Retry unchanged or check history before discarding it. Local storage can be cleared or unavailable. On a shared device, finish or discard the draft before handing over the browser. Changing another stock or money form does not schedule an automatic upload.

See [the workflow specification](../README.md#source-of-truth) §§2–3 and 7–9, and C-04/C-07 in the [decision register](../decisions/workflow-decision-register.md).

| Workflow             | Source-backed behavior                                                                                                                                  | Acceptance                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Farm collection      | Use the [first flock workflow](flock-shed-vaccination.md). Record good, cracked and dirty/stained quantities by configured grade.                       | Preserve the production breakdown and distinguish saleable stock. Verify the default dirty/stained stock setting. |
| Egg purchases        | Record supplier or source, date, grade, quantity and purchase cost. Add to available stock and preserve purchase identity.                              | Purchased eggs follow the same cold-storage path as farm eggs and remain distinguishable in reports.              |
| Storage and recovery | Send eggs by grade to a named third-party facility and select the source facility for each recovery. Recover eggs to the farm before sale.              | Farm and facility balances reconcile. A recovery uses stock at the selected facility.                             |
| Sales                | Record customer, grade, quantity, tray type, date, customer-specific per-egg price, terms and due date. Deduct sellable stock and calculate sale value. | Validate stock and reconcile quantity, price and sale value.                                                      |
| Plastic trays        | Track issues, good returns, damaged returns and authorised adjustments separately from money. Subtract both return classes and adjustments from issues. | Damaged returns reduce outstanding trays and remain separately reportable.                                        |
| Paper trays          | Record purchase and usage or dispatch.                                                                                                                  | Paper trays have no return balance.                                                                               |

Use combined quantities by grade in the operator workflow and retain each receipt source. Allocate from the oldest eligible receipt within the grade when tracing balances across uses. Dirty/stained saleability remains unconfirmed.

## Collection entry

Fieldbook uses **Farm setup → Egg grades** for administrator setup and **Egg collection** for recording and reviewing production. Collection entry requires `eggs.collection.create` and `farm.setup.read` in the web dashboard. Viewing saved entries requires `eggs.collection.read`. A user with flock read access may link a collection to a flock assigned to the selected shed. Leaving that choice blank records the collection against the shed alone.

The form accepts trays and loose eggs for good, cracked or broken, and dirty or stained eggs. The server converts one tray to 30 eggs, stores each category as a whole-egg count, and records the combined production total. Repeating a submission returns the same collection ID and preserves one audit entry. A shift is entered as a label for this increment. The hen-day view is available under the flock, and the stock setting is described below.

The migration and permission checks passed on disposable PostgreSQL, including two overlapping submissions that saved 70 eggs with one collection ID and one audit entry. A browser run against an isolated Auth and Data API fixture covered grade setup, tray conversion, optional flock attribution, shed-only entry, retry, production totals, permissions and a narrow viewport. The egg collection migration has been applied in hosted development.

## Web egg stock baseline

**Egg stock** combines recorded farm collections and external egg receipts by grade. It shows good, dirty/stained and purchased quantities. Cracked eggs are excluded from the stock total. The system admin setting includes dirty/stained eggs by default. Changing the setting recalculates the totals from the existing records while their production quality counts remain intact.

Authorized users can record the supplier or source, date, grade, whole-egg quantity and total purchase cost. Purchase history retains source and cost, and repeating an unchanged submission returns the original purchase. Disposable PostgreSQL confirmed source totals, settings permissions, production independence and purchase retries. Chrome exercised the toggle in isolation and verified stock and purchase history against hosted development.

## Web cold storage and recovery

Administrators manage facilities in **Farm setup → Cold storage locations**. Facility names are unique regardless of case. Deactivating a facility blocks new sends and allows recovery of eggs already held there. Its name remains visible in movement history.

In **Egg stock**, review farm stock and the third-party cold total with the breakdown by facility and grade. To record a movement, choose the direction, facility, grade, date, and number of eggs. Posting draws from the oldest eligible receipts at the source and retains the original farm collection or purchase for every allocation. Same-date receipts are ordered by receipt ID. A movement-only user can select a facility and record a movement. Viewing quantities and history requires stock-read access.

The main stock movement follows the dirty/stained inclusion setting. When dirty/stained eggs are counted separately, the form offers a separate stock category for moving or recovering them. Each physical location keeps its dirty/stained quantity through setting changes. Cracked eggs are outside stock movements.

The server rejects quantities beyond the source balance, records a movement and its audit entry together, and returns the original movement for an unchanged retry. Dirty/stained saleability remains open.

### Existing movement history

Run the location registry migration on its own first. Keep the existing dashboard deployed during this stage. If there are existing movements, confirm that their entire history belongs to one real facility. If the history spans several facilities, reconcile individual movements and allocations before cutover.

Pause egg movement submissions before taking the pre-cutover snapshot. Record the per-grade values from `get_egg_storage_stock` as a user with stock-read permission and record the movement count. In the target database, use an operator connection to register the verified facility and record its ID for cutover. Use the actual facility name and UUID for that environment.

```sql
begin;
insert into public.cold_storage_locations (name)
values (:'verified_name')
on conflict (lower(name)) do nothing;

insert into farm_private.egg_storage_legacy_assignment (location_id)
select id from public.cold_storage_locations where lower(name) = lower(:'verified_name')
on conflict (singleton) do update set location_id = excluded.location_id
returning location_id;
commit;
```

The SQL uses a `psql` variable named `verified_name`. Verify the returned ID in the location registry. Apply the cutover migration with the repository’s migration tooling, then deploy the dashboard that sends a location ID with each movement. Check the pre-cutover balances and movement count, and verify that the cold quantities and history appear under the selected facility. Resume movements after those checks. With an empty movement ledger, both migrations can run together and administrators can configure locations afterward.

## Web egg sales and trays

In **Egg sales**, administrators can add customers. The sale form shows the sellable quantity for each grade and records the customer, date, egg quantity, agreed per-egg price, separate plastic and paper tray counts, terms, and due date. The server allocates by oldest eligible receipt in available stock and keeps the sale linked to the original receipts. Good farm eggs and purchased eggs are eligible. Cold eggs become eligible after recovery. Dirty/stained and cracked eggs remain outside the sellable balance. The sale rounds the final amount to two decimals and retains the entered unit price.

Plastic issues come from sales. Good returns, damaged returns and administrator reductions each reduce outstanding trays and appear separately in the ledger. Paper purchases use the supplier setup and keep the reported cost. Paper dispatch counts come from sales. A single sale can dispatch both types. Staff enter the actual count for each type and leave unused types at zero. Sales history shows the count for each type dispatched.

The same transaction posts the sale, its stock allocation, tray dispatch and audit event. Insufficient stock leaves all records untouched. See the December correction workflow above.

Hosted Chrome verified a 30-egg sale at ₹6.125 per egg for ₹183.75. It also verified plastic returns and an administrator reduction, plus paper purchases and dispatches. Disposable and hosted PostgreSQL checked original receipt allocation, the available/cold boundary, rollbacks, retries, permissions and audit. A disposable concurrency check verified that a sale and a cold transfer cannot spend the same available stock.
