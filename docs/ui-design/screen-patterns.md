# Screen and interaction patterns

This guide translates the selected Fieldbook visual direction into layout guidance. It does not replace the approved workflow specification or define permissions and business rules.

## Employee app (mobile)

### Fieldbook reference for Android

Use the admin web redesign as a reference for color, typography, hierarchy, and workflow cues. The Android app uses native navigation and spacing for one-handed work.

| Admin web pattern                                  | Android pattern                                                                                                                                     |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Forest navigation and gold selected state          | Keep Today, Records, and Account in a labeled bottom bar. Use full-screen task views with an Android Back path.                                     |
| Dashboard photo and permission-aware quick actions | Use the compact farm banner on sign-in and Today. Show permitted work as task cards with a verb and one line of context.                            |
| Stock and report figures alongside their labels    | Put the quantity that drives the next decision beside its label and unit, such as eggs collected, birds remaining to place, or live birds by shed.  |
| Quality and workflow colors                        | Use sage, harvest gold, blue, and clay consistently. Pair every status color with a text label, such as **Overdue** or **Recorded**.                |
| Desktop tables and filter panels                   | On a phone, use a dated record card ordered by the attributes workers scan first. Group fields by task and pair short numeric inputs when they fit. |

Reuse the [Android tokens](../../apps/mobile/src/theme.ts) and the shared `FarmBanner`, `TaskCard`, `MetricTile`, `FormField`, `AppButton`, and `Message` components. Use photography at entry points and reserve operational screens for context, inputs, and results. For each new screen, choose the first value or action a worker needs, then account for loading, missing setup, empty data, retry, and confirmed outcomes. Check narrow phones, enlarged text, TalkBack, and the open keyboard.

### Today / home

- Start with a brief greeting or workspace label and a clear “Today” section.
- Surface the next useful task or an honest empty state, such as “No collection recorded”.
- Use a small grid or list of frequent actions only when those actions are approved for the signed-in role.
- Show vaccination reminders only when configured and relevant. If none are configured, say so plainly and direct the employee to an administrator when appropriate.
- Keep primary destinations reachable with a bottom navigation bar; use a “More” destination for less frequent areas.

### Work entry

- Keep forms focused on one task, with labels, units and validation messages close to the relevant fields.
- Make save status clear, including when a record is a local draft or is waiting to sync.
- Support local drafts and controlled syncing where needed. Do not imply full offline operation.
- Provide a visible next step after a successful save; do not imply success before the server accepts authoritative changes.

## Admin web dashboard

- Use a persistent left navigation rail for major work areas and settings, with clear selected state and text labels.
- Keep page title, context and main action together at the top of the content area.
- Use summary cards for a small number of useful measures. Empty or unconfigured data should be explicit rather than replaced by sample metrics.
- Use tables/lists for operational records with readable columns, filters and clear empty/loading/error states.
- Put workspace configuration in Settings and label setting scope and effect plainly.
- At smaller widths, preserve content hierarchy and access to navigation; allow tables to scroll or adapt without hiding essential actions.

### Web flow placement

- Purchases has one history and entry flow per purchase type. Feed Mill links Ingredient stock to its purchase entry. Chick purchases link to an existing flock or open registration with the purchase fields required.
- Finance is the home for Expenses and Receivables. Egg sales and Feed sales link to the relevant receivables filter. The open-sale row opens payment entry with that sale selected.
- The tray ledger holds plastic balances and returns and paper dispatches. Paper-tray purchase entry is under Purchases. Stock movements start from the available or cold grade balance or the main Move eggs action.
- Reference lists are in Settings. A blocked form links to the specific list where the signed-in administrator can resolve missing setup. Create-only permissions lead directly to entry and keep history unavailable.

## Configuration patterns

- Vaccine reminder settings should support administrator-defined timing and recipients. The creation/edit workflow and available recipient roles must come from approved requirements.
- The dirty/stained egg stock option should state that enabling it counts those eggs in stock. Keep the separate saleability rule visible where egg sale flows require it.
- Settings should explain consequential changes and show save/error confirmation. Authorization and audit requirements remain server-owned and must follow the approved access model.

## Shared interaction rules

- Prefer one clearly emphasized primary action per view; secondary actions should not compete visually.
- Use explicit labels and confirmation for destructive or irreversible actions.
- Preserve keyboard access and visible focus on web; support screen readers, scalable text and touch-sized controls on mobile.
- Keep messages short, specific and actionable. Never rely on color alone for status or validation.
- Treat all UI values as display/input only until validated by the server-side business logic.

## Android implementation plan

### Screen map

Use a bottom bar with **Today**, **Records**, and **Account**. Today is the entry point for daily work. Records gives employees a way back to the submissions and supported histories they can read. Account holds identity, sign-out and session recovery. A task opens a full-screen form from Today or a relevant record. Android Back returns to that task's entry point. Show a draft or discard choice if the employee has entered data and the workflow supports local drafts.

| Screen                      | Layout and actions                                                                                                                                                                                                                                            | Data needed before use                                                                  |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Sign in and access recovery | One sign-in form, with clear keyboard and autofill behavior. Show retry for network or account verification failures and a workspace-admin handoff for inactive accounts.                                                                                     | Verified session, current profile, role grants, safe authentication error.              |
| Today                       | Show the farm date, then the permitted actions in plain language. Show vaccination reminders only when configured for the employee. Surface interrupted submissions that the employee can resume.                                                             | Current grants, configured reminder results if available, local submission status.      |
| Records                     | Show permitted record types. Within a type, use a compact dated list with the farm context and outcome. Open the record when its detail is allowed. For staff with create-only access, show the result of their current task without exposing a history list. | Authorized lists, bounded date filters and page cursors where supported, display names. |
| Account                     | Show name and account, retry verification when needed, and sign out on this device.                                                                                                                                                                           | Last verified profile and current verification state.                                   |

### Employee task flows

Each candidate below appears only where the accepted workflow and current grant allow it. A release can start with a subset. Current screens include sign-in, Today, Account, egg collection and its history, flock arrivals and counts, bird movements and losses, and shed and flock vaccination. Tasks and records follow the employee’s granted permissions. See the [employee app runbook](../../apps/mobile/README.md#egg-collection-on-android) for current behavior.

| Task                                                      | Proposed screen flow                                                                                                                                                                                                                    | Dependency or outcome                                                                                                                                                                                                     |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Egg collection                                            | Date and shed → optional eligible flock → select one grade → enter trays and loose eggs for good, cracked and dirty/stained → submit. Show the total beside the quantities at all times.                                                | Sheds, egg grades and eligible flock lookup. Confirm the server's saved production total and whether the record is shed- or flock-linked.                                                                                 |
| Flock arrival                                             | Batch details → initial placement rows → optional authorized chick purchase → submit. Keep unallocated bird count visible while editing placements.                                                                                     | Breeds, sheds and supplier list if recording a purchase. Return the batch reference.                                                                                                                                      |
| Flock counts, mortality and movements                     | Pick flock and shed context → pick task → enter date and count or source/destination → review affected quantities → submit. Offer hen-day inputs only where permitted and contextualize missing same-date inputs.                       | Flock placement, live count, eligible sheds and accepted flock rules. Display the server result using the original flock and date.                                                                                        |
| Vaccination and flock stages                              | Entry begins from a flock, shed, or configured reminder. Choose vaccine or stage, enter date and approved notes, then submit. Keep shed-only and flock-linked entries distinct.                                                         | Authorized flocks and sheds, vaccine catalog and schedules when relevant. Schedule and recipient configuration live in web Settings.                                                                                      |
| Ingredient, medicine, chick, egg and paper-tray purchases | Offer separate tasks by purchase type. Select the relevant item or eligible flock, supplier or approved source, then enter the date, required quantity and cost.                                                                        | The specific purchase schema and lookups for each type. Show the linked flock for chicks and the posted receipt or purchase result for the other types.                                                                   |
| Feed production and movements                             | Production entry selects formula version and target kg. Shed work offers transfer and return as clearly labeled actions. Show affected mill and shed context beside quantities.                                                         | Formula versions, required inputs, finished stock and shed lookups. The server checks shortages and posts movements. A shed transfer completes on sender submission. Formula management and costing review belong in web. |
| Egg stock and cold storage                                | Start with a grade and current location. Choose **Move to cold storage** or **Recover eggs**, show the source balance and enter the quantity.                                                                                           | Permission-scoped grade and stock data. Show the server-confirmed movement, respecting configured dirty/stained handling.                                                                                                 |
| Egg and external feed sales                               | Keep separate entry forms. Select customer and stock, enter quantity, price and terms, and review the total. Egg sales include tray type and actual tray quantity.                                                                      | Current eligible stock, customers and the approved sale schemas. Display the posted sale reference and total.                                                                                                             |
| Payments, trays and expenses                              | Payment starts from an eligible sale and shows remaining due. Plastic returns select customer, condition and quantity. Expense entry puts category, amount, date and payment method up front. Paper dispatch is recorded with the sale. | Authorized open sales, customer or tray context and expense categories. Show the confirmed remaining due, posted tray activity or expense reference as applicable.                                                        |

### Reusable Android interactions

- Use a compact app bar, one primary action, labels that stay visible during entry, numeric keyboards with the appropriate decimal or integer mode, and touch targets at least 48 dp. Verify TalkBack, larger font sizes and keyboard avoidance in each form.
- Use picker screens when lookup lists are long. Keep selected names visible while a dependent lookup runs. If a required setup list is empty, show exactly what an administrator needs to add. Distinguish an empty list from a network error and provide retry for the latter.
- Keep form data in screen state through an ordinary retry. For approved local drafts, store the minimum required data, associate it with the signed-in user and workspace, and restore it only after verifying the current account. Refresh permissions and relevant lookup data before submission. Follow the agreed device-storage and sign-out behavior.
- Use **Draft**, **Submitting**, **Submitted**, and **Needs retry** as distinct states. Reuse the submission ID for an identical retry after an uncertain result where the API supports it. The success screen follows only a server-accepted post. Show a returned record reference and a contextual next action, such as **Record another collection**.

### Build and acceptance sequence

1. Add the permission-aware shell and shared form, picker, feedback and draft-state components. Design the sign-in and Today screens at phone size with long labels and larger text.
2. Implement Egg collection as the first vertical slice. Reuse the shared API client and validation schemas. Verify normal entry, missing setup, create-only access, repeated submission and network interruption on an Android device.
3. Build flock and feed workflows in permission-scoped slices, then purchases, stock, sales, and finance tasks. Confirm lookup, write, and history contracts for each before exposing it. Keep configuration, approvals and cross-workflow reporting in web.
4. Test on a small Android phone with realistic rows and long names. Verify back behavior, interrupted drafts, expired sessions, permission revocation, TalkBack, and reconciliation against the corresponding web record. Follow the Android-first build and handover decisions in [ADR-001](../architecture/decisions/ADR-001-mobile-first-architecture.md).

See the [workflow inventory](../flows/README.md) and [decision register](../decisions/workflow-decision-register.md) for authoritative behavior. The plan leaves unconfirmed lay-rate inputs, dirty/stained saleability, reversal rules, and delivery behavior at their documented review points.
