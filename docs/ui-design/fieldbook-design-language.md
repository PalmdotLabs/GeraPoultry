# Fieldbook design language

Status: **Selected visual direction**  
Decision owner: project owner  
Reference: Fieldbook concept reviewed on 2026-11-24 and the web and Android redesigns on 2026-12-03

## Intent

Make daily farm work feel clear, steady and approachable. Use a restrained forest-green identity, warm paper-like backgrounds, soft sage groupings and a small clay accent. Favor readable labels and obvious actions over decorative dashboard chrome.

## Visual tokens

The shared light palette uses these values. Reuse the semantic tokens in [Android’s theme](../../apps/mobile/src/theme.ts) and the [web stylesheet](../../apps/web/app/shadcn.css).

| Token                        | Value                           | Intended use                           |
| ---------------------------- | ------------------------------- | -------------------------------------- |
| Forest                       | `#315C45`                       | Primary actions and key icons          |
| Strong forest                | `#274C39`                       | Pressed actions and emphasis           |
| Ink                          | `#25332B`                       | Headings and body text                 |
| Muted ink                    | `#546356`                       | Secondary labels and supporting text   |
| Warm paper                   | `#F5F2E8`                       | App canvas                             |
| Soft white                   | `#FFFDF8`                       | Cards and raised surfaces              |
| Sage wash                    | `#E7EDE1`                       | Grouped content and quiet callouts     |
| Fine line                    | `#E2E0D4`                       | Borders and separators                 |
| Harvest gold                 | `#F1DEAF`                       | Selected Android navigation            |
| Gold, blue, and clay accents | `#795012`, `#305B6C`, `#934929` | Task markers and labeled workflow cues |

The web dashboard follows the system setting for light and dark appearance. The employee app currently uses light appearance. Check text and control contrast using each platform’s actual tokens.

## Type and hierarchy

- Use serif display titles with system sans-serif for fields, controls, navigation and body text.
- Screen titles are concise and prominent; section headings are clearly smaller; labels and helper text remain readable at device scale.
- Use sentence case for navigation and actions. Reserve uppercase letter-spaced text for small metadata such as date or section eyebrow labels.
- Avoid dense all-caps labels, tiny captions, and color-only distinctions.

## Shape, spacing and iconography

- Use comfortable spacing and softly rounded cards and controls. Keep spacing consistent within a screen and provide a compact option only where record-heavy admin content needs it.
- Use simple, familiar line icons paired with text for important actions. Icons supplement labels rather than replace them.
- Use thin, low-contrast dividers; reserve stronger borders for fields, focus states and important grouping.
- Motion should be brief and functional. Respect reduced-motion preferences and avoid motion as the sole feedback for a saved change.

## States and content

- Show meaningful empty/setup states (for example, no flock set up or no collection recorded) without inventing counts, names, dates or activity.
- Distinguish unavailable, not configured, zero and loading states; they do not mean the same thing.
- Pair status color with text or an icon and keep errors visibly distinct from neutral information.
- Confirm destructive or consequential actions and make successful save/sync feedback explicit.
- Do not expose implementation terms or internal package names in the product UI.

## Confirmed UI-relevant decisions

- Vaccine reminder timing and recipients are configured in admin settings; do not show a hard-coded schedule. An unconfigured state should prompt an administrator to configure one.
- The dirty/stained egg stock setting is enabled by default to count these eggs in stock. Stock inclusion does not itself imply saleability; follow the approved workflow rule.
- Lay percentage uses the provisional hen-day formula recorded in the [decision register](../decisions/workflow-decision-register.md); avoid hard-coded sample values and retain the provisional qualifier until validated against the approved detailed specification.
- Shed feed transfers do not wait for receiving acknowledgement.
- External feed sales support partial payments and receivables, following the egg-sales payment pattern.

## Implementation references

Use the current web dashboard and Android sign-in and Today screens as layout references. The [screen patterns](screen-patterns.md#fieldbook-reference-for-android) describe which components to reuse, where to use farm photography, and how to display operational quantities and status.
