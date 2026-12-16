# Build plan after the progress audit

Baseline: 2026-11-26. Scope comes from the [archived v1.0 baselines](README.md#source-of-truth), existing Notion tasks and five recorded client answers. The old target date remains a planning estimate.

## Website checkpoint · 16 December 2026

The [web workflow verification](audits/2026-12-16-web-workflows.md) covers B-09 through B-14, including the new ledgers, dated hen-day reporting and reviewed reversals. Read it before the earlier checkpoints. Both migrations are applied on hosted development. Real mailbox verification, final client review and delivery remain separate. Android work stays deferred.

## Web-first sequencing (27 November 2026)

The owner wants to finish the website first, with this week as the working target, and resume employee mobile work afterward. B-04 and the Android portion of B-08 remain pending. They do not gate the admin web portions of B-09 through B-14. The target guides prioritization. Track scope and readiness by tested workflow before confirming a release date or calling the web MVP complete.

Finish the flock web workflows first. Then prioritize the approved demos for feed purchases and costing and egg stock through sale, followed by the shared finance and reporting work. Keep production deployment and client acceptance separate from local and hosted-development verification.

### Web checkpoint · 27 November 2026

- Hosted Chrome verified bird movement, manual stages, vaccination and configured in-app reminder completion, ingredient receipts, formula versions, egg stock and purchases, expenses, and daily egg production. Tagged QA fixtures were removed and their audit history was retained.
- All 17 migration versions and generated public types match hosted development. The optimized web build, lint, format, workspace TypeScript checks, 82 deterministic tests and six hosted rollback-only workflow checks passed. The full Docker and pgTAP foundation suites remain open. See the workflow pages for limitations.
- The full weekly web target still needs finished-feed production and costing, cold storage through sale, tray and payment ledgers, broader reports, corrections and cross-workflow acceptance. Cost selection and rounding, mixed egg source allocation and dirty-egg saleability, finance reversals and reminder delivery require decisions before those behaviors can be accepted.

### Feed production checkpoint · 27 November 2026

- Feed production and moving weighted-average costing passed hosted Chrome and PostgreSQL verification. The hosted schema matches the repository through 18 migrations. The feed task remains open for purchase coverage, corrections, and the remaining distribution and sales workflows.
- Grade-based egg stock with oldest-eligible-receipt allocation is recorded in the decision register. Cold storage, recovery and sales are still pending. Confirm dirty/stained saleability before accepting egg sales.

### Egg cold-storage checkpoint · 27 November 2026

- Hosted Chrome verified grade-based movement into and out of cold storage, source breakdown and rejection of a move beyond stock. The migration and generated types match hosted development through 19 migrations.
- Egg sales, dirty/stained saleability, tray ledgers, payments and linked reversals remain open.

### Egg sales, payments and trays checkpoint · 27 November 2026

- Hosted Chrome verified a sale from eligible available stock, partial payments and overdue balances, plastic issues and returns, and paper purchases and dispatches. All 20 migration versions and public schema types match hosted development.
- Sale-linked payments and receivable reads are shared for future feed sales. Feed distribution and sales, dirty/stained saleability, payment reminders, reversals and broader reports remain open.

### Finished-feed distribution checkpoint · 27 November 2026

- Hosted Chrome verified sender-posted transfers, unused returns, external sales and shared partial payments. The demo left 55 kg at the mill and ₹350 outstanding. All 21 migrations and generated schema types match hosted development.
- Medicine and chick purchases, approved corrections, reminder delivery, broader reporting and web acceptance remain open.

### Medicine and chick purchase checkpoint · 27 November 2026

- Hosted Chrome verified medicine and vaccine purchase history and chick purchases for both new and existing arrivals. The combined path retained one flock, placement and purchase after replay. All 22 migrations and generated public types match hosted development.
- Purchase category coverage is available in the web flows. Cross-workflow reports, authorized corrections, reminder delivery and broader web acceptance remain open.

### Web reporting checkpoint · 29 November 2026

- The Reports hub links operational views by read permission. The purchases and expenses report reconciles exact amounts by date and category, with a link to each source record. Hosted Chrome and PostgreSQL verified the report. All 23 migration versions and generated public types match hosted development.
- The hosted web rehearsal passed the report, flock arrival through mortality and provisional hen-day, egg sales with cold-stock checks, tray activity and payment, feed distribution and payment, and medicine/vaccine/chick purchases. The hosted session API, 82 automated tests, optimized build and 17 disposable workflow SQL checks passed. Tagged fixtures were removed and audit history retained.
- Final acceptance still needs broader range reporting, dirty/stained saleability, linked corrections, reminder delivery and client sign-off.

### B-14 range reporting checkpoint · 2 December 2026

- The egg production report totals an inclusive period, breaks down each date by shed and grade, and links to its source collections. The flock mortality report totals recorded losses by date, batch and shed and links to current flock counts.
- Both range migrations are applied on hosted development. Disposable and hosted rollback-only PostgreSQL checks passed for source reconciliation, inclusive dates, permission boundaries and totals across page offsets. Signed-in Chrome loaded both reports against hosted development and verified the empty state for the selected periods.
- The existing provisional hen-day screen accepts a date-specific laying-hen count as an input. Historical weighted reporting still requires a reliable dated denominator and the outstanding timing and attribution decisions.

## Android implementation checkpoint · 2 December 2026

- Started the Android portion of B-08 with egg collection from Today. The form uses the existing employee permissions, farm lookups, and collection API. It shows a running total and the confirmed record reference. In-form retries reuse the original submission ID after an unconfirmed result.
- B-04 device acceptance and B-08 end-to-end Android acceptance are open. ADB had no connected device and the emulator listed no configured virtual device. See the [employee app runbook](../apps/mobile/README.md#egg-collection-on-android) for the current draft behavior and device checks.

## Mobile verification checkpoint · 4 December 2026

- The owner directed simulator verification on iOS while an Android phone is unavailable. The iPhone 17 simulator verified scoped employee sign-in, restart restoration, local sign-out, and egg collection through a simulated lost response after commit. The retry returned the original reference. Mobile Records, the rendered admin page and disposable PostgreSQL showed one 33-egg collection. B-04 and the Android portion of B-08 remain open.
- Today now exposes shed feed transfers and unused-feed returns to employees with `feed.distribution.create`. Hosted development verified the lookup with an authorized account and rejected anonymous access. The disposable fixture denied access to an employee without the create grant, and the existing feed distribution SQL suite passed. The feed movement UI still needs device verification.

### Repository baseline checkpoint · 10 December 2026

- B-05 cleanup is complete: generated `supabase/.branches/` and `supabase/.temp/` paths are ignored, and the two previously tracked CLI state files were removed from tracking.

### Finance correction checkpoint · 10 December 2026

- Admin-only expense amount correction is implemented and verified through the browser, PostgreSQL and a forced two-session race. Corrected values now reconcile to expense history and spending reports; see [Finance and reports](flows/finance-and-reports.md) for the scoped behavior and evidence. Other finance and stock-linked corrections remain open.
- Medicine and vaccine purchase-cost correction is also implemented and verified through shared browser, PostgreSQL and concurrency checks. Zero-cost corrections are supported. See [Purchases, feed mill and costing](flows/purchases-feed-mill-costing.md); unrelated purchase and stock corrections remain open.

## First work to finish

| ID   | Deliverable                                 | Dependencies                                                 | Acceptance criteria                                                                                                                                                                                                                                                                                                   |
| ---- | ------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B-01 | Archive approved scope and map requirements | Archived v1.0 documents and recorded decisions               | Store versioned approved copies/links; map each requirement to workflow, actor, fields, permissions, rules, exceptions and acceptance; isolate unresolved details. Formalities do not need reconfirming for sequencing.                                                                                               |
| B-02 | Finish foundation acceptance                | Existing code; development backend; adequate local resources | Current lint, typecheck, tests and web build pass; record live cookie/bearer and permission matrix; run database/RLS/last-admin/concurrency suites against disposable local development; verify generated types match migrations; complete email and Android checks below. No destructive resets against hosted data. |
| B-03 | Complete authentication email acceptance    | B-02; development Auth settings and test inbox               | Follow `auth-email-setup.md`; verify actual invitation/recovery links, replay rejection, password replacement and no automatic privilege assignment.                                                                                                                                                                  |
| B-04 | Accept employee foundation on Android       | B-02; sufficient disk or physical device                     | Verify login, restart restoration, background/foreground refresh, inactive/revoked access, network loss/retry, sign-out and failed-cleanup recovery; record device/build evidence and readable keyboard/text layouts.                                                                                                 |
| B-05 | Establish local versioned baseline          | Secret review and passing checks                             | Source, migrations, tests and docs intentionally tracked in local Git; credentials and generated runtime artifacts excluded. Do not create or push a remote.                                                                                                                                                          |

### Foundation acceptance checkpoint (26 November 2026)

- **B-01 and B-06:** Both owner-supplied v1.0 sources are archived. The [scope map](flows/README.md) ties proposal deliverables and specification sections to build increments. The [first workflow map](flows/flock-shed-vaccination.md) records the first-demo rules and access matrix. The owner deferred additional workflow questions to client review after the first demo.
- **B-02:** All 75 deterministic tests, workspace type checks, ESLint, Prettier and the optimized Next.js build passed. Hosted development public signup was disabled. The isolated production-mode server used an explicit loopback `APP_ORIGIN`. Administrator cookie and bearer sessions returned matching data from the session, users, roles and audit endpoints. Each endpoint rejected anonymous requests and invalid bearer credentials even with a valid cookie. The cookie-authenticated invitation request without `Origin` returned 403. The dashboard redirected anonymous requests and loaded with the administrator cookie. Role-less, inactive and revoked account cases remain open.
- **B-02 database evidence:** All ten migration versions and the generated public TypeScript schema match hosted development after applying the farm setup, flock arrival, mortality, egg collection and hen-day migrations. See the [farm workflow verification](flows/flock-shed-vaccination.md#hosted-development-verification). The full disposable Supabase RLS, last-admin and concurrency suites still require a Docker-compatible stack.
- **B-03 and B-04:** Delivered invitation and recovery links require configured development templates and a designated test inbox. ADB reported no connected Android device, and no emulator image was installed.
- **B-05:** Local commit `bc0f712` tracks the foundation. Local environment files and build outputs are ignored. A targeted scan found only example values and test fixtures matching secret patterns. The tracked CLI artifacts `supabase/.branches/_current_branch` and `supabase/.temp/cli-latest` still need to be excluded.

## First operational workflow

Select **shed setup → flock registration/placement → mortality/bird count → daily egg collection → hen-day display** as the proposed first operational slice. It gives the mobile and admin products a shared, testable path. The [first workflow map](flows/flock-shed-vaccination.md) captures the source-backed transitions, access matrix and first-demo boundary. Shed movements, manual flock stages, and vaccination with in-app reminders are available in hosted development.

| ID   | Deliverable                                              | Dependencies                    | Acceptance criteria                                                                                                                                                                                                                       |
| ---- | -------------------------------------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B-06 | Specify the first slice and its access matrix            | B-01                            | Document actors, fields, permissions, placement and mortality rules, collection and a source-backed hen-day example. Record ambiguous count, attribution and correction cases for future client review.                                   |
| B-07 | Implement schema, API and validation for the first slice | B-06; B-02                      | Review migration and indexes; RLS/permission and audit tests; transactional count/stock effects; prevent duplicate submissions and concurrent oversubscription; shared request/response contracts; stable error handling.                 |
| B-08 | Build Fieldbook mobile entry and admin oversight         | B-07; B-04                      | Real end-to-end records; correct loading/empty/error states; accessible fields/units; status and retry behavior; configured draft/sync semantics; device acceptance and admin permission checks. No sample operational totals.            |
| B-09 | Add flock movements/splits, stages and vaccination       | B-08 web; specification details | Reconcile bird conservation and mortality; configure reminder timing/recipients in admin; test corrections, reminder creation and delivery using approved channels. Channel/subscription decisions need confirmation before provisioning. |

## Remaining MVP increments

| ID   | Deliverable / existing tracker area                             | Dependencies                                         | Acceptance criteria                                                                                                                                                                                                                                                                                         |
| ---- | --------------------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B-10 | Purchases, ingredients, medicines, chicks and feed mill/costing | B-01; shared inventory model; supplier/payment rules | Required supplier/cost; variable-size formulas and versions; atomic ingredient consumption/output; approved precision and cost/kg; insufficient-stock, correction and concurrency tests.                                                                                                                    |
| B-11 | Shed feed transfers and external feed sales                     | B-10; flock/shed identities; receivable contracts    | Sender-recorded transfers complete without acknowledgement; reconcile stock; external feed sales handle partial payments and outstanding balances; prevent duplicated movements/payments.                                                                                                                   |
| B-12 | Egg stock, purchases, cold storage, sales and trays             | B-08; B-01; inventory/finance contracts              | Grade/source/location/cost transitions; cracked egg deductions; configurable dirty/stained stock inclusion enabled by default; separate approved saleability; transfers/recovery; partial payment and tray returns; no duplicate ledgers.                                                                   |
| B-13 | Payments, receivables and expenses                              | B-10–B-12 contracts, can be designed jointly         | Shared ledger/payment rules, balances, corrections, money precision and permissions; reconcile purchases/sales and reports using representative fixtures.                                                                                                                                                   |
| B-14 | Operational dashboard and reports                               | Relevant workflows and reconciled ledgers            | Trace figures to source records; hen-day range totals use weighted live hen-days; date/time boundaries and filters; tests for empty and corrected periods; reports specified in approved scope.                                                                                                             |
| B-15 | MVP QA, deployment, APK and handover                            | Accepted increments; client-owned accounts           | Cross-workflow UAT including permission denial, duplicates, concurrency and corrections; restore rehearsal; environment/security checks; Android APK installation; documented access, operating guide, limitations and six-month support boundary. Paid services/EAS require account and billing clearance. |

## Builder handoff rules

Take one independently verifiable increment at a time. Read `docs/README.md`, the relevant ADR, workflow/decision record and design guidance first. Report files changed, acceptance evidence, failed or unrun checks and remaining questions. Update the existing Notion task rather than creating duplicate module tasks. Do not count a screen shell, helper function or passing unit suite as a completed workflow. Record material scope changes before implementation.

## Review gates

Before operational development, verify B-01/B-06 against the documented first-demo boundary, fix foundation acceptance failures and record remaining environment limitations. Post-demo client questions are outside this gate. Before client acceptance: complete actual device, email, database and cross-workflow checks. Keep progress as capability/evidence states rather than an unsupported percentage.
