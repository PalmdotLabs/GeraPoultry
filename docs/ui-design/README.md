# UI design

## Selected direction

Use **Fieldbook** as the visual direction for both products: a warm, calm, practical interface grounded in farm work. The design mockup is a reference, not a specification of workflow behavior.

- [Fieldbook design language](fieldbook-design-language.md): palette, typography, components and accessibility guidance.
- [Screen and interaction patterns](screen-patterns.md): admin and employee interaction guidance. See the [Android implementation plan](screen-patterns.md#android-implementation-plan) for the screen map, task flows, and build sequence.

## Product split

- Employee app: Expo + React Native, primarily used on Android phones during daily farm operations.
- Admin dashboard: separate Next.js web app for setup, configuration, oversight and reporting.
- Keep component implementation platform-appropriate. Share tokens and domain vocabulary where useful; do not force identical navigation or layouts across mobile and web.
- Use shadcn/ui for admin page redesigns, starting with Flocks and Register flock. The web primitives live in `apps/web/components/ui` and use the Fieldbook color tokens in both light and dark mode.

## Design boundaries

- UI structure must not invent or change a business rule. Refer to the [workflow decision register](../decisions/workflow-decision-register.md) and approved workflow specification.
- Clearly distinguish missing setup, empty records, loading and errors. Do not fill screens with fabricated business data.
- Keep authoritative validation, permissions and calculations server-side as required by [ADR-001](../architecture/decisions/ADR-001-mobile-first-architecture.md) and [ADR-002](../architecture/decisions/ADR-002-server-side-domain-package.md).
- The initial HTML concept is a visual aid; it is not production UI or a dependency. Recreate approved patterns with the project's React Native and Next.js stack.

## Admin web route inventory

The protected layout supplies the permission-filtered administration menu, account access, and navigation feedback. Each page uses the Fieldbook theme in light and dark mode.

| Area                  | Pages                                                                                                                                                                                                                            |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entry and account     | `/` (redirect), `/login`, `/forgot-password`, `/reset-password`, `/account`                                                                                                                                                      |
| Dashboard and reports | `/dashboard`, `/reports`, `/reports/lay`, `/reports/sales`, `/reports/trays`, `/reports/feed-stock`, `/corrections`, `/reports/egg-production`, `/reports/flock-mortality`, `/reports/spending`, `/reports/spending/[kind]/[id]` |
| Farm                  | `/sheds`, `/sheds/[id]`, `/sheds/operations`, `/flocks`, `/flocks/new`, `/flocks/[id]/mortality`, `/flocks/[id]/movements`, `/flocks/[id]/hen-day`, `/flocks/[id]/health`, `/flocks/shed-vaccinations`                           |
| Eggs                  | `/egg-collections`, `/egg-collections/new`, `/egg-stock`, `/egg-sales`, `/tray-ledger`                                                                                                                                           |
| Feed Mill             | `/feed-mill`, `/ingredient-stock`, `/feed-formulas`, `/feed-production`, `/feed-distribution`, `/feed-sales`                                                                                                                     |
| Purchases             | `/purchases`, `/ingredient-purchases`, `/medicine-purchases`, `/chick-purchases`, `/egg-purchases`, `/paper-tray-purchases`. The original `/other-purchases` URL is a purchase directory.                                        |
| Finance               | `/expenses`, `/receivables`                                                                                                                                                                                                      |
| Settings and access   | `/settings`, `/settings/[section]`, `/settings/vaccinations`, `/farm-setup`, `/farm-setup/[kind]`, `/users`, `/users/invite`, `/users/[id]`, `/roles`, `/roles/new`, `/roles/[id]/edit`, `/audit-events`                         |

The authentication callback and sign-out are route handlers. The admin permission checks and initial data reads run on the server. Web forms continue to submit changes through the shared API client.
