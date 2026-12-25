# Demo Farm employee app

Shared Expo + React Native app for Android and iOS using hosted Supabase email/password Auth. The Next.js `/api/v1/session` response is authoritative for active profile state, display name, email, roles, and permissions. Mobile uses employee permissions and bearer-authenticated operational APIs. The server validates and posts operational records.

## Development on Android and iOS

See [mobile progress](../../docs/mobile-progress.md) for the current implementation, open work and QA evidence. The workflow instructions below apply to both platforms. Old Android headings remain for existing links.

From the repository root, use Node 22.13+ and pnpm 11.25.0. Install from the lockfile with `pnpm install --frozen-lockfile` on a fresh checkout. For first setup, `pnpm mobile:env` creates the ignored mobile environment from matching hosted web public values and refuses to replace an existing file. Alternatively copy `.env.example` to `.env.local` in this directory and supply only these public settings.

- `EXPO_PUBLIC_SUPABASE_URL` must identify the Auth project used by the API.
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` must use the current `sb_publishable_` format. Legacy JWTs, secret keys and service credentials are rejected.
- `EXPO_PUBLIC_API_URL` is the Next.js origin, without a path, query, credentials or fragment. Use `https://gera-poultry.vercel.app` for shared hosted development.

Never copy administrator credentials, database URLs or other server secrets. Do not commit environment files. Use HTTPS for hosted services and physical devices. Local HTTP is limited to development loopback or the Android emulator alias. For local Next.js on port 3000 use `http://127.0.0.1:3000` on iOS Simulator or `http://10.0.2.2:3000` on Android Emulator. Restart Metro when changing environments.

1. Run `pnpm mobile:check` with networking enabled to check native dependencies and public config. Run `pnpm test`, `pnpm lint` and `pnpm typecheck` before device acceptance.
2. Run `pnpm dev:mobile:hosted` on this Mac to override just the API origin for this process. Use Expo Go compatible with SDK 58. Press **i** for the existing iOS Simulator or **a** for a running Android emulator. A phone on the same network can scan the Expo QR. Use `pnpm dev:mobile` for local overrides.
3. Check `df -h .`, `adb devices`, available AVDs and `xcrun simctl list devices available` before native work. For local development with native tooling already installed use `pnpm dev:android` or `pnpm dev:ios` targeting a simulator. These can generate native projects, so allow disk space and keep them out of Git. Do not sign for distribution without authorization.
4. For an unsigned bundle check only, run `EXPO_PUBLIC_API_URL=https://gera-poultry.vercel.app pnpm --filter @poultry/mobile exec expo export --platform android --platform ios --output-dir dist`. This verifies Metro bundling. Test installation separately.

[EAS profiles](eas.json) live beside app.json per [Expo's monorepo guidance](https://docs.expo.dev/build-reference/build-with-monorepos/). Use this directory for any separately authorized EAS work. Development targets a debug APK or debug iOS simulator. The simulator profile targets an iOS simulator bundle. Preview supports internal distribution. Production retains the private Android APK, while store selects an Android app bundle. Supply matching public settings in the build environment. Expo Go is the current development path. No custom dev client, cloud build, signing credentials or store submission was configured or tested.

## Session and verification behavior

Supabase owns all session persistence and refresh through its async storage adapter. It stores only Supabase session JSON in encrypted `expo-secure-store`, using two banks and versioned manifests. Chunk sizes are capped at 1,800 UTF-8 bytes, storage operations for a session key are serialized, and every deletion settles before the next queued operation. Missing/invalid manifests clear both banks, and orphaned chunks are scrubbed rather than trusted. Failed previous-bank cleanup writes a durable cleanup-pending marker that can be retried without erasing the newly committed bank. Independent of that marker, a separate `secure-cleanup-required` intent is persisted before logout. It survives process/provider restarts and prevents any restore or new credential write until protected-session cleanup and explicit marker finalization both succeed. Marker creation and marker-deletion failures fail closed in `cleanupFailed`, not as successful sign-out. Passwords, refresh tokens, and session JSON are not exposed to log output.

Sign-in and restore both require a successful live session API response. Returning to the foreground and Supabase token refresh trigger another live check only for an authenticated session; there is no polling timer or passwordless restoration from a failed cleanup. The Auth adapter stores only Supabase session JSON. Egg recovery uses a separate key. Roles and profile details shown to the employee are separately revalidated from the live API rather than trusted from a cache. Passwords are not persisted or logged, and token/provider error details are not exposed to users. Retryable Supabase refresh, network, and protected-storage failures preserve the session and show explicit warning/retry states rather than deleting recoverable sign-in data. Network, parsing, and response-contract failures are explicitly not offline authentication. Previously verified profile text may remain visible with an error after a later verification failure, but no offline operations are offered.

Sign-out uses `supabase.auth.signOut({ scope: 'local' })`. It targets this device only and does not claim to revoke other sessions. While this call runs under the owning cleanup operation, only reads made during the scoped Auth operation may load the saved session; ordinary reads and all writes remain blocked. The read authority dies on return without removing the durable cleanup marker. Even if writing that intent fails, the app still attempts the Auth-local cleanup paths; storage-clearing failure never becomes secure successful sign-out. Explicit user sign-out and rejected-profile cleanup are allowed only while the originating generation still owns the operation; pending Supabase `SIGNED_OUT` events do not expose login early or let an obsolete cleanup erase a newer account. If protected cleanup fails, the persisted cleanup-required intent leaves the app in `cleanupFailed`, blocks automatic foreground/token validation and fresh sign-in, and persists across provider/app restarts. Only a fully completed protected cleanup permits explicit logout-marker finalization and fresh authentication. It does not falsely report secure successful sign-out or revive the old identity automatically.

## Work and Overview

Work groups assigned actions under Eggs, Birds & health, Feed mill, Purchases, Finance and reports, and Sales and payments. Staff with only Overview tasks start in Overview. Work and Overview show today's recorded eggs in Asia/Kolkata and live birds when permitted. Select the summary to open Overview, or use **Refresh** to fetch the latest figures. Missing collections are distinct from recorded zeroes.

With shed lookup access, tap **Change** to choose a shed or **Show all** to clear the selection. It stays selected across tabs and task returns for the current session. New collections, feed movements and shed vaccinations use it as a starting point. Bird entry lists matching live sources first. Review a pending collection against its own saved shed. Assigned vaccination reminders open the whole flock schedule with the chosen dose first. A shed vaccination is a separate entry.

For acceptance, switch between a collector, reader, mill operator and account with no grants. Check visible actions, hidden data, empty states and the Account summary. Background the app before changing grants. Verify on return that revoked work disappears. Exercise the picker with Android Back, iOS swipe dismissal and Cancel, then repeat with large text and a screen reader. Confirm that a stock or count rejection leaves the server balance unchanged.

## Saving and recovering work on both platforms

- For collections and the forms under Purchases and Sales and payments, wait for **Draft** before leaving. An editable draft is private to the employee and selected environment on this device. Use **Discard draft** to remove it. If saving fails, keep the screen open and retry.
- For flock registration, batch production, feed transfer and return, use Back and **Save draft and close**. Reopen the review card on the home screen. Check dates, placements, version, quantities and balances again. Other earlier farm forms keep unfinished edits only while open.
- For **Unconfirmed**, reconnect using the same account. Use the original review card and **Retry submission**. Do not enter it as a new transaction. The app protects the original request before sending. It never replays a pending request automatically. For an unreadable or disputed record, keep the submission reference and contact the administrator.
- If access or connectivity changes, use **Account → Refresh account**. Offline entry cannot update authoritative stock or financial balances.

## Purchasing, sales and reports on both platforms

1. Under **Purchases**, choose ingredients, medicines, vaccines, paper trays or eggs. Use the supplier list where offered and verify units and total cost before confirming. Register chicks with a flock or link them to the original batch in Overview.
2. Under **Sales and payments**, choose **Sell eggs** or **Sell feed**. Check customer, grade or formula and available quantity. Enter full trays plus loose eggs, or feed weight in kg. A previous egg rate is optional. Verify the agreed rate, total, terms and due date. Record plastic and paper dispatch on egg sales.
3. Open **Record payment** and select the correct outstanding sale by customer, date and reference. Verify the amount left after partial payment. Use **Return plastic trays** for good or damaged returns. Record expenses by category and payment method.
4. Open **Overview** for permitted stock, recent registers, customer dues, and plastic tray balances. Review low ingredients and due payments from the alert cards. Refresh after another operator changes a balance. For customer payments, include optional remarks and check them in **Work → Finance and reports → Sales and payment history**.
5. Use **Finance and reports → Brokers and payments** for broker setup, statements and payments. In **Buy ingredients**, choose total cost or rate per kg, then select a broker and method if needed. Check the material, brokerage and stock amounts before saving. See [broker finance](../../docs/flows/broker-finance.md) for advances, drafts, permissions, PDF sharing and reviewed corrections.

The development API includes the supplier, stock, stage, operation and feed preview routes. See [release and handover](../../docs/mobile-release.md) before device acceptance.

## Navigation and form checks on both platforms

Use the labeled Back control, Android Back or an iOS swipe starting at the left edge. A picker returns to its form first. **Done** dismisses an open keyboard. On short screens or with large text, scroll for the header, summary and save action. Account returns to the previous view. The screen's exit rules apply to every Back method. Retain unconfirmed work until it is reconciled.

With a disposable QA employee and records, repeat the following on Android and iOS.

1. Pick a shed on Work. Enter feed production and try to save without a formula. Check the error summary, choose a version, cancel the date picker and enter a weight. Dismiss the keyboard. Use Back and **Keep working**. Verify that the value survives.
2. Delay the response in an isolated test fixture. Try Back while saving. Confirm one request, a receipt and no discard warning during the save. Verify return to the correct tab and shed. Open feed transfer, then its formula picker. Back must return to the transfer before it can leave the task.
3. Cancel the shed sheet. Open egg collection, check the shed, choose a grade and enter a shift. Leave all counts blank. Cancel the zero prompt and verify no POST. Only confirm zero against a disposable fixture. Check the server receipt before repeating.
4. Repeat with large text, a screen reader, and the software keyboard. Check heading focus, selected choices, validation announcements, readable totals and reachable buttons. Interrupt a setup read, retry it and check that typing and task navigation still work.

## Egg collection on Android

Open **Work → Eggs → Record egg collection** with `eggs.collection.create` and `farm.setup.read`. Employees with `flocks.read` can choose a flock currently in **Layers** with at least one live bird in this shed, or select **Shed only**. The app uses current records even when entering an earlier date. If no flock qualifies, a warning appears and staff can still record against the shed. Shed-only eggs count in production and stay out of individual flock lay rates.

If a restored draft names a flock that no longer qualifies, choose another flock or **Shed only**. The egg counts stay in the form.

Recording a collection requires no collection history grant. Employees with `eggs.collection.read` can open **Overview → Browse all collection history** or follow the receipt link to review saved collections by date, shift, shed, grade, quality and reference. Shed and grade names require `farm.setup.read`. The list shows short references when names are unavailable.

Record one shed, shift and grade per submission. Enter the shift as a label. The date picker starts on the current farm date in Asia/Kolkata. Select another day when needed. Enter trays and loose eggs for good, cracked or broken, and dirty or stained eggs. The running total uses 30 eggs per tray. A confirmed receipt displays the posted reference and total.

Confirm zero explicitly when no eggs were collected. **Record another grade** keeps the original date, shift, shed and flock choice and starts with blank counts. **Record another collection** starts on the current farm date and retains the shift only for that day.

One unfinished egg entry per employee and environment is kept in SecureStore. Wait for **Draft** before leaving. **Discard draft** removes only an editable local entry. **Work → Eggs** shows the time and status of a protected entry. Reopen it after verified sign-in to review. A failed submission can be edited if the server rejected the first attempt. An unconfirmed request is locked and survives restart. **Retry submission** resends the stored payload and original submission ID. Reconcile persistent errors with an administrator. Never clear app data to bypass a pending request.

## Flock counts, mortality and shed movements on Android

Open **Overview → Open flock records** with `flocks.read`. Select a batch to see its current flock total and the original and live counts per shed. Shed names appear with `farm.setup.read` when the lookup is available.

Employees with `flocks.mortality.create` and `flocks.read` can open **Work → Record bird loss**, then choose a flock and shed and enter the date, bird count and optional remarks. The date picker defaults to the current farm day in Asia/Kolkata. A confirmed result displays the server reference and reloads the counts. The server checks the available balance and posts the deduction. If the save is unconfirmed, **Retry submission** reuses the original details and submission ID even after reopening from the home screen.

Employees with `flocks.movement.create`, `flocks.read`, and `farm.setup.read` can open **Work → Move birds**, then choose a flock and source shed. The same action is available from the source shed in flock counts. Choose a different destination shed, then select the movement date and enter the bird count. After confirmation the app displays the movement reference and reloads both balances. **Retry submission** sends the same movement details and submission ID if the first result is unconfirmed.

## Flock arrival on Android and iOS

Open **Work → Register flock arrival** with `flocks.create` and `farm.setup.read`. Choose an arrival date and breed, then enter the batch code, age in days or weeks, and total birds housed. A selected Work shed starts the first placement. Split the birds across distinct sheds and use **Place remaining** on an empty allocation to finish the split. Allocate the full total before submitting.

With `flocks.stage.create`, optionally set a flock-wide initial stage. With `purchases.create`, optionally include the chick supplier, purchase date and cost. This requires a web API deployment containing `GET /api/v1/other-purchases/suppliers`. If the lookup fails, retry it or remove the purchase to proceed with registration alone.

The server saves registration, placements and any selected stage and purchase together. Check the receipt against the chosen sheds and amounts. If the first save result is unconfirmed, **Retry submission** reuses the same payload and submission ID even after reopening from the home screen.

## Flock records and storage on Android and iOS

Open **Overview → Open flock records** with `flocks.read`. Choose the batch, then **Flock stages** for recent stages. A change requires `flocks.stage.create` and applies to the whole batch. **Link chick purchase** requires `purchases.create` and is for a purchase omitted at arrival. Check the original arrival before linking a purchase. The server rejects a second link.

Choose **Hen-day production** on a placement with `eggs.collection.read`. Pick the day, then enter the observed laying-hen count to preview a rate. Check a missing collection, a recorded zero and a positive collection separately. The preview does not save a count.

Open **Overview → Egg inventory** with `eggs.stock.read`. Select Farm or a named facility. Check physical stock, counted stock, farm sellable quantities and the breakdown by grade and source. **Recent movements** spans all facilities. The inventory is independent of the Work shed.

Open **Work → Cold storage** with `eggs.stock.move`. A movement-only account sees setup without balances or history. Choose send or recover, a named facility, grade, date, category where available and a whole number of eggs. Only active facilities accept sends. Recoveries can draw from a retired facility. Use **Review entry** to check the direction, quantity, grade and date. Confirm the entry and compare both locations after returning to inventory. Dirty eggs are never included in the sellable figure.

For an unconfirmed stage, purchase or movement, **Retry submission** sends the same request and ID. After a restart, reopen the protected entry from the home screen and reconcile the receipt with the web records. These workflows require the new stock, stage and supplier reads on the selected API deployment.

## Feed production on Android

Open **Work → Record feed batch** with `feed.production.create`. The same permission lets the app load saved formula names and versions. Choose a version and production date, then enter the output weight in kg. The date picker starts on the current farm date in Asia/Kolkata. Administrators save and manage formulas in the web dashboard.

Use **Preview recipe** for scaled ingredient quantities. With purchase read access use **Check ingredient stock** before recording to review maximum output and shortages. Authorized administrators may also see estimated cost and cost per kg. Changing output or version requires a fresh check. The server scales the selected recipe, checks ingredient stock, and posts consumption, finished stock and batch costs together. A shortage displays the server's ingredient and quantity message so the employee can review the requested weight. A confirmed save shows the output weight and batch reference.

If the response is interrupted, tap **Retry submission** when connected. The app resends the original details and submission ID. After a restart, open **Review · Feed batch**. If a retry stays unresolved, reconcile the batch with an administrator before recording it again.

For device acceptance, verify that a create-only account can select an older formula version and submit a batch, and that a read-only or ungranted account has no feed production action. Check loading, lookup retry, and the setup message when no formula versions exist. Check invalid dates and weights, decimal entry, narrow screens, enlarged text, TalkBack, keyboard and Android Back. Confirm a shortage leaves both stock balances unchanged, then compare the successful batch reference, scaled consumption, finished stock and costs in the web dashboard. Interrupt a response after posting and retry in the open form. Verify that the retry returns the original reference and stock moves only once.

## Shed feed transfers and returns

Employees with `feed.distribution.create` can open **Work → Send feed to shed** or **Work → Return feed to mill**. Select a saved feed formula and a shed, then choose the movement date and enter the weight in kg. Check mill and net-issued previews for the selected formula and shed. The return form shows the calculated returnable weight for the selected formula and shed. The server checks the current balances on submission, and the form refreshes the returnable weight after a conflict. It completes a transfer when the sender submits and credits an unused return back to the mill, up to the net quantity transferred to that shed for the selected formula.

A confirmed save shows the movement reference. After an interrupted save, **Retry submission** resends the original details and submission ID even after reopening from the home screen. If you leave before confirmation, reconcile the movement in the web dashboard before recording it again.

For device acceptance, check both actions with an employee who has create access, and confirm they are absent for employees without it. Post a transfer and a smaller return, reconcile the references and balances in the web dashboard, and check that an overdraw is rejected and an interrupted replay posts only once.

## Vaccinations on Android

With `flocks.read`, open **Overview → Open flock records → [batch] → Vaccinations**. The schedule shows the server's due dates and marks reminders assigned to the signed-in employee. Employees with `flocks.vaccination.create` can record a scheduled dose by choosing the vaccination date and adding optional remarks. After a confirmed save, the app shows its reference and reloads the schedule and reminder status.

For a vaccination recorded against a shed, open **Work → Record shed vaccination** with `flocks.read`, `flocks.vaccination.create`, and `farm.setup.read`. Choose a configured shed and vaccine. This entry has no batch schedule link. Both forms retain the same request and submission ID for an unconfirmed retry across restarts.

## Native runtime verification boundary

The [17 December hosted run](../../docs/mobile-progress.md#17-december--hosted-transaction-reconciliation) used the iPhone simulator to post a 25 kg purchase for ₹750 and the Android emulator to post a ₹175 expense. Both receipts matched PostgreSQL and the website. The shared API client exercised the broader hosted transactions, including stock contention and partial payments. Earlier simulator runs used local HTTP fixtures. See [release and handover](../../docs/mobile-release.md) for outstanding acceptance checks.

Hosted transport and storage behavior is verified: all seven workspace typechecks, web production build, and mobile authentication/storage tests pass. A real hosted employee with an active profile was authenticated through Supabase and the Next.js session API, returning zero roles and zero permissions. The fixture was deleted afterward with audit history preserved, and its local test-credentials file was removed.

Full acceptance remains open. See the [latest testing matrix](../../docs/mobile-progress.md#test-matrix-and-restart-point). In the earlier emulator attempt, Android emulator preflight required approximately 7.4 GB of userdata space and the usable host disk was smaller. The owner explicitly deferred Android simulator verification and suggested trying the existing iPhone 17 Simulator. That existing simulator was available, but native CocoaPods setup failed with `ENOSPC` during dependency copying/downloading. Build staging, the fresh Android AVD/data partition, and temporary installer data from this session were removed; no existing simulator application or client records were modified. No EAS/cloud build, production signing, or native screenshot was produced.

When next performing Android runtime acceptance, allow enough disk for a fresh system image and debug artifacts. The original preflight required approximately 7.4 GB before userdata creation, and the available 4.8 GB was insufficient. A new image will need to be installed when that space is available. Use the shared hosted development command above or configure an explicit local API origin.

For an iOS simulator run against Next.js on this workstation, set `EXPO_PUBLIC_API_URL` to the reachable loopback origin. On 4 December 2026, the iPhone 17 simulator on iOS 26.5 opened Fieldbook in Expo Go 58.0.7. With a disposable Auth fixture and the real Next.js routes and PostgreSQL workflow, the app showed required-field errors, signed in as a scoped employee, restored the verified session after restart, and signed out locally. One egg submission posted 32 good eggs and one cracked egg. The fixture dropped the first response after commit. Retrying returned the same reference and left one collection row. Mobile Records and the rendered admin collection page reconciled to that result. Hosted development Auth was checked separately through the session API.

On 8 December 2026, the redesigned employee app ran on the iPhone 17 simulator with an isolated Auth fixture, Next.js routes and disposable PostgreSQL. The first collection saved 33 eggs. The fixture dropped the response after commit, and **Retry submission** returned the original reference with one stored row. **Record another collection** saved seven eggs under a second reference. The shed filter in **Overview** showed 40 eggs from two collections. The first record detail showed 32 good eggs and one cracked egg. Both references matched the rendered admin collection page.

On 8 December 2026, the redesigned feed movement screens ran on the iPhone 17 simulator against a disposable database with 100 kg at the mill. A dropped response after a 20 kg transfer replayed under the original reference. A 5 kg return saved, and a 16 kg return was rejected with a 15 kg limit. The admin feed-distribution page showed both successful receipts, 85 kg at the mill, and 15 kg net transferred to the shed.

On 8 December 2026, the iPhone 17 simulator also verified a 12-bird move between two disposable sheds. The first save response was dropped after commit. Retry returned the same reference with one stored movement. The source had 88 live birds and the destination had 12, matching the admin counts and keeping the flock total at 100. A move of 89 from the source was rejected with a live-count explanation and both balances stayed unchanged. A walkthrough using the same fixture also saved a 31-egg collection and returned 3 kg of feed.

On 17 December, the iPhone 17 simulator on iOS 26.5 ran Expo 58.1.4. XCUITest verified password submission with Return, expense entry and history, restoration of a 55 kg ingredient draft, permission loss on foreground, recovery after a failed account check, deactivation and signed-out restart. The iOS and Android runs shared isolated Auth and HTTP fixtures. Background token expiry and physical-device acceptance remain open.

### Android 12 emulator verification

On 17 December, an isolated Pixel 4 ARM64 emulator ran Expo Go 58.0.7 with the current SDK 58.1.4 app at 115% font scale. ADB and UIAutomator verified sign-in, keyboard navigation, modal Back, a split arrival with chick purchase, lost-response recovery after restart, an expense and its history, a 32-egg sale, permission changes on foreground, temporary verification failure, deactivation and sign-out. These tests used disposable fixtures. For the hosted read checks run `pnpm exec tsx scripts/verify-mobile-reads.ts` from the repository root with the development configuration.

### Android verification on Appetize

Run the Android acceptance checks below in Appetize using a locally built, test-signed APK with the JavaScript bundle included. Generate the Android project with Expo prebuild and assemble the release variant locally with Gradle. Set `EXPO_PUBLIC_API_URL` to an HTTPS development API that Appetize can reach and use the matching public Auth configuration before building. Use disposable test accounts and records for the reconciliation checks. [Appetize Android upload documentation](https://docs.appetize.io/platform/app-management/uploading-apps/android)

Record the APK revision, Android version, employee permission set, and observed results in the acceptance notes for B-04 and B-08. Record the physical Android APK installation check separately under B-15.

On 8 December 2026, a locally built QA APK from `62da952` ran on an Appetize Pixel 9 Pro with Android 16. A direct ADB install in Device Sandbox succeeded after the browser upload failed. The emulator used the x86-64 package against disposable Auth and PostgreSQL fixtures. Appetize's free plan ended each device session after three minutes.

- **Employee session:** Missing email and password showed field validation. A scoped employee signed in and saw the assigned role and successful live account verification. Local sign-out returned to the sign-in screen.
- **Egg collection:** The app showed an unconfirmed save for 33 eggs after the server committed the write. Retry returned reference `ca7a4393-8dd6-4201-8d2c-18346bbafe25`. Disposable PostgreSQL contained exactly one collection with that reference and 33 eggs.
- **Mortality:** Android's date picker opened on 8 December. A three-bird loss reduced the North Shed from 100 to 97 live birds. A subsequent attempt to record 98 birds was rejected. PostgreSQL showed one loss under reference `ad0a64cf-204f-4204-b72e-4d324994b8aa` and 97 live birds.
- **Flock arrival:** The app loaded the breed and arrival form and showed 40 birds remaining to allocate. The session ended before split placement and registration. The disposable HTTPS API rehearsal had already verified a 30/10 placement, mortality retry, and a single 33-egg receipt.

The later Android 12 run above covers split registration, restart and access changes with synthetic responses. Reconcile writes against the web and database using isolated records before closing acceptance. Repeat on a physical Android device with TalkBack.

Expected device checks when runtime is possible: failed/successful sign-in, accurate identity and roles, secure restoration and token refresh, foreground role changes, inactive/missing profiles, no-role employees, explicit refresh, local sign-out, and complete cleanup after corrupt SecureStore chunks or expired/revoked credentials.

For egg collection device acceptance, check lookup permissions, missing setup, shed-only and flock-linked entry, TalkBack, keyboard and Back behavior, interrupted submission replay, and reconciliation of the posted reference in the web dashboard.

For flock counts and mortality device acceptance, check read-only access, switching between batches, a confirmed deduction, a loss above the current balance, and an interrupted submission that replays without a second deduction.

For shed movement device acceptance, move birds to a shed that already holds part of the flock and to one that receives this flock for the first time. Check that the flock total stays the same, both shed balances update, and an identical retry posts once.

For flock arrival device acceptance, register one batch split across two sheds and reconcile the placement counts and receipt in the web dashboard. Check missing setup, duplicate sheds, incorrect totals and interrupted submission replay.

For vaccination device acceptance, check read-only schedule access, assigned reminders before and after recording a matching dose, and that a shed-only entry leaves the batch schedule intact. Check interrupted replay and reconcile references in the web dashboard.
