# Gera-G Eggs mobile release and handover

Use the [progress log](mobile-progress.md) for results and the [employee runbook](../apps/mobile/README.md) for detailed steps. **Release acceptance remains open.** The shared Expo app is version 0.1.0 with Android package and iOS bundle identifier `com.palmlabs.poultryfarm`. Confirm the owner's identifiers, version codes and build numbers before distributing.

## Before a candidate

The 17 December development deployment passed the [mobile read checks](mobile-progress.md#17-december--hosted-development-deployment-and-device-acceptance). From the workspace root, repeat them with `pnpm exec tsx scripts/verify-mobile-reads.ts`. The check is scoped to the existing development host or a local HTTP loopback server and requires the development test account. Use separate tagged fixtures for write acceptance.

Android 12 and iOS 26.5 passed keyboard sign-in, purchase draft recovery, access changes and sign-out with local fixtures. Repeat rapid typing, picker selection and return from deactivation on hardware. Verify that a single tap opens Buy ingredients and that Return to sign in responds on the first tap. Run TalkBack and VoiceOver separately from automated layout checks.

1. Record the revision and target environment. Use the matching HTTPS Auth and web origins and public publishable key in the ignored mobile environment and build environment. Never ship server credentials. Confirm the authorized API deployment includes the supplier, stage, egg stock, operation and feed preview reads. Check session access and permissions with a disposable employee first.
2. Run `pnpm test`, `pnpm typecheck`, `pnpm lint` and `pnpm mobile:check` from the root. Run the two-platform export in the runbook and retain the results. Run SQL regressions against a disposable database. Do not load fixtures into client records.
3. Check [app settings](../apps/mobile/app.json) and [EAS profiles](../apps/mobile/eas.json) from `apps/mobile`. Profiles use local app versioning. Confirm the intended account, signing custody, build cost and authorization before any remote build or distribution. Expo Go covers initial interaction checks. A production-mode Hermes export alone does not prove installation.

| Target                       | Profile               | Check                                                                              |
| ---------------------------- | --------------------- | ---------------------------------------------------------------------------------- |
| Android debugging            | development           | Debug APK via assembleDebug, verify Metro and Android Back                         |
| Private Android installation | preview or production | APK, verify installation, updates, cold start and release HTTPS                    |
| Android bundle               | store                 | AAB, validate device-specific packages through the authorized distribution process |
| iOS debugging                | development           | Debug simulator build, verify native modules and input                             |
| iOS simulator                | simulator             | Simulator build, test startup, restart and gestures                                |

Physical iOS installation requires an authorized device build and signing. Simulator binaries cannot be installed on a phone. No custom development client is configured. Keep prior compatible binaries and API routes available for rollback.

## Acceptance on each platform

Include the [broker, pricing, payment and PDF checks](flows/broker-finance.md#release-and-acceptance) on both platforms after the compatible database and API are in place.

The [17 December hosted run](mobile-progress.md#17-december--hosted-transaction-reconciliation) matched the iOS ingredient purchase and Android expense receipts against the dashboard and PostgreSQL. The remaining transaction evidence came from the shared API client and mobile recovery code. Retest the full native interface on both release candidates before sign-off.

Use a worker with just the action grant, one with reporting access and a denied account. Check hidden controls and direct API denials. Record device, OS, app revision, API revision, permission set, expected and actual balances, submission ID and receipt in a private QA log. Exclude tokens and credentials. Compare the app, web dashboard and authorized database reads independently.

- Split a 40-bird arrival across two sheds, link chicks once, change stage, move birds, record loss and complete one scheduled dose. Check the dated hen-day preview without altering the administrator's count.
- Collect 33 eggs and verify shed and flock attribution. Check zero versus missing, dirty stock settings, farm and facility totals, returns from a retired facility and two competing sends.
- Buy 25 kg at ₹750, test a known shortage and a valid recipe using seeded stock. Check ingredient consumption, batch cost snapshot, mill balance and net issued after a transfer and partial return. Confirm a feed sale and payment against the same receivable. Reconcile each purchase family separately.
- Sell one tray and two loose eggs at ₹5.25, verify ₹168 due in seven days, then pay ₹68 and check ₹100 outstanding. Reject excess payments and stale oversells. Reconcile paper use, plastic issues and good and damaged returns, a due reminder and an expense.
- Double tap, interrupt before dispatch and after commit, restart and switch employees. Confirm one receipt per original submission, no automatic send and no cross-user disclosure. Test background token expiry, revoked grants, deactivation, corrupt protected storage and logout.
- Check TalkBack and VoiceOver focus, largest text, small screens, keyboard dismissal, Android Back and iOS edge gestures. Measure cold start, picker latency and long-list scrolling on representative physical devices with realistic record counts. Repeat with slow and interrupted connectivity.

### Screen reader checks

The [native verification log](mobile-progress.md#17-december--native-workflow-and-accessibility-follow-up) records the TalkBack emulator checks and iOS accessibility audits. Repeat these steps with VoiceOver on an iPhone and current TalkBack on Android using an isolated worker. Capture the OS, reader version, app build, text size, expected and observed speech, and focus after each transition.

1. Navigate by swiping in both directions. Confirm the selected Work tab, Overview, Account and the name and email read with their labels. Check headings with the VoiceOver rotor or TalkBack reading controls.
2. Double-tap Buy medicines, then Supplier. Listen for the heading, Cancel and the choices. Select a supplier, reopen and confirm its selected state. Cancel and repeat with Android Back or the VoiceOver escape gesture. Check that focus returns to the field and the previous value remains.
3. Trigger validation before submitting. Listen for the alert and locate the invalid field. Correct the entry, review the amount and verify one receipt. Check the discard dialog separately on a fresh draft.
4. Repeat with maximum text size and reduced motion. Check that controls remain reachable above the keyboard, focus stays in each modal, and announcements are clear without looking at the screen.

## Operator handover and recovery

Use **Work** for entry, **Overview** for balances and recent records, and **Account** to verify access or sign out. Check the farm date, selected shed, units and customer before posting. On supported forms wait for **Draft** before leaving. Keep the receipt until reconciled.

For **Unconfirmed**, reconnect with the same account and environment. Open the review card and retry the original submission only. If the record stays locked, give the administrator the submission reference, task and time. Check the web register and audit history before any correction. Preserve the device data and avoid replacement entries. Privileged corrections and reversals stay on the website.

If a deployment fails, pause affected entries, preserve protected records, restore a compatible API or approved previous build and reconcile outstanding IDs before resuming. Clean up disposable data through approved fixture procedures and retain audit history. Obtain client acceptance and record the delivered build, training and support contact before closing handover.
