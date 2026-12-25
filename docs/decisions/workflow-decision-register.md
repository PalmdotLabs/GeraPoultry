# Workflow decision register

Owner answers recorded 24 November 2026 and reconciled on 26 November against [the archived workflow specification](../README.md#source-of-truth). Sections 5, 6.4, 6.5, 8.1, 10 and 12 record the earlier open questions. The later answers below govern the decisions they address.

| ID   | Decision                                                                                                                                                                                                                                                                                                                                        | Status                         |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| C-01 | Use daily hen-day production for lay percentage: eggs laid that day ÷ live laying hens in that flock that day × 100. Count eggs laid regardless of quality/stock classification. The specification leaves the formula and missing-count handling open. The owner’s formula is the provisional default. Timing and shed attribution remain open. | Provisional                    |
| C-02 | Shed feed transfers do not require acknowledgement from the receiving shed. Record a transfer as complete when the sender records it; there is no pending acknowledgement state.                                                                                                                                                                | Decided                        |
| C-03 | Vaccine reminder timing and recipients are configurable in admin settings. Do not hard-code a schedule; the administrator sets it.                                                                                                                                                                                                              | Decided                        |
| C-04 | Provide an admin setting that controls whether dirty/stained eggs count in stock. Default the setting to enabled (count them), as directed. Stock inclusion alone does not make an egg saleable; the detailed saleability rule must come from the approved workflow specification.                                                              | Decided; detail boundary noted |
| C-05 | External feed sales support partial payments and receivables, following the egg-sales payment pattern.                                                                                                                                                                                                                                          | Decided                        |

## Web stock and costing decisions · 27 November 2026

- **C-06 · Feed ingredient costing.** Use a moving weighted average based on the cost and quantity remaining in stock when a batch posts. Keep the ingredient quantities, unit costs and batch cost used at posting. Display rupee amounts to two decimal places.
- **C-07 · Egg stock by grade.** Staff work with combined available quantities by grade. Keep farm and purchased receipts identifiable for reports. Allocate outgoing quantities from the oldest eligible receipt within the grade when tracking the origin of remaining stock. Dirty/stained quantities have a separate count, with admin control over whether they also count in main stock under C-04. Their saleability is open.
- **C-08 · Third-party cold storage.** The farm sends eggs to external facilities. Administrators can configure multiple named locations. Staff select a destination when sending eggs and a source when recovering them. A deactivated facility can return eggs already held there. Recover eggs to the farm before sale. Existing cold storage movements require a verified facility assignment before cutover.

## Owner decisions · 16 December 2026

- **C-09 · Linked reversals.** A system administrator reviews the affected entries before reversing the selected record and its linked entries together. Keep the originals and audit the reason. A posting reversal does not send a refund. The [web verification notes](../audits/2026-12-16-web-workflows.md) explain how the implementation treats pooled stock and unallocated tray returns.
- **C-10 · Dated laying counts.** Use explicitly recorded observations per date, flock and shed. Flag missing dates without estimating from current live birds. Report shed-only collections separately. The hen-day definition below remains provisional for client review.

## Owner decision · 24 December 2026

- **C-11 · Egg collection attribution.** A flock must currently be in the Layers stage and have at least one live bird in the selected shed. Both checks use current records even for backdated collections. If no flock qualifies, warn staff and allow **Shed only**. The existing production totals, stock rules and dated laying counts under C-10 stay unchanged.

## Owner decision · 25 December 2026

- **C-12 · [Ingredient pricing, broker finance and payment remarks](../flows/broker-finance.md).** The owner approved the written extension on web, Android and iOS. Accept a material rate per kg or a total. Include one brokerage charge per brokered purchase in stock cost. Allow fixed, per kg, per quintal and percentage fees. Track payments against the overall broker balance. Warn before advances, carry excess forward after payments or corrections, and retain customer and broker payment notes in history, reports and PDFs.

## Lay percentage definition

The selected metric is **hen-day egg production**. For one flock on one date:

`lay percentage = eggs laid on that date / live laying hens in that flock on that date × 100`

This uses hens alive on the date, so mortality is reflected in the denominator. It differs from **hen-housed production**, which uses the number initially housed. For a date range, calculate from total eggs divided by total live hen-days, then multiply by 100; do not average daily percentages without weighting for flock size. The metric counts eggs produced, while the stock setting separately controls whether dirty/stained eggs count in stock.

References:

- [USDA/NASS, Layers '99: Part II — hen-day egg production](https://ageconsearch.umn.edu/record/32765/files/lay99de2.pdf)
- [North Carolina State University repository — hen-day egg production definition and formula](https://repository.lib.ncsu.edu/bitstreams/7e22e385-273d-48c7-ad1a-59634b4d54b4/download)

## Follow-through

- Implement the stock toggle and vaccine reminder settings through admin configuration, with permission and audit behavior defined from the approved access model.
- Use the provisional formula in the first demo where the flock, collection and live laying count are explicit for the same date. Review missing counts, daily count timing and shared-shed attribution with the client after the demo.
- Keep the related Notion task synchronized. Do not change payment status.
