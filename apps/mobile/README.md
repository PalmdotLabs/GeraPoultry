# Fieldbook employee mobile app

Expo + React Native Android employee app using hosted Supabase email/password Auth. The Next.js `/api/v1/session` response is authoritative for active profile state, display name, email, roles, and permissions. Mobile uses employee permissions and bearer-authenticated operational APIs. The server validates and posts operational records.

## Local configuration

Copy `.env.example` to `.env.local` and provide only public values:

- `EXPO_PUBLIC_SUPABASE_URL`: hosted Supabase project URL.
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: hosted publishable key, not a service-role or secret key.
- `EXPO_PUBLIC_API_URL`: Next.js API origin. When Next runs on this workstation, set this in `.env.local` to `http://127.0.0.1:3000` for the iOS simulator or `http://10.0.2.2:3000` for the standard Android emulator. Restart Metro after switching targets and reopen the app. A physical device needs a reachable development host, and production builds require an HTTPS API origin. If omitted, development defaults to `http://localhost:3000`.

Do not copy web server secrets, database URLs, administrator passwords, or service-role keys into mobile configuration. Do not commit `.env.local`.

## Session and verification behavior

Supabase owns all session persistence and refresh through its async storage adapter. It stores only Supabase session JSON in encrypted `expo-secure-store`, using two banks and versioned manifests. Chunk sizes are capped at 1,800 UTF-8 bytes, storage operations for a session key are serialized, and every deletion settles before the next queued operation. Missing/invalid manifests clear both banks, and orphaned chunks are scrubbed rather than trusted. Failed previous-bank cleanup writes a durable cleanup-pending marker that can be retried without erasing the newly committed bank. Independent of that marker, a separate `secure-cleanup-required` intent is persisted before logout. It survives process/provider restarts and prevents any restore or new credential write until protected-session cleanup and explicit marker finalization both succeed. Marker creation and marker-deletion failures fail closed in `cleanupFailed`, not as successful sign-out. Passwords, refresh tokens, and session JSON are not exposed to log output.

Sign-in and restore both require a successful live session API response. Returning to the foreground and Supabase token refresh trigger another live check only for an authenticated session; there is no polling timer or passwordless restoration from a failed cleanup. Only Supabase's own session JSON is persisted in SecureStore; roles and profile details shown to the employee are separately revalidated from the live API rather than trusted from a cache. Passwords are not persisted or logged, and token/provider error details are not exposed to users. Retryable Supabase refresh, network, and protected-storage failures preserve the session and show explicit warning/retry states rather than deleting recoverable sign-in data. Network, parsing, and response-contract failures are explicitly not offline authentication. Previously verified profile text may remain visible with an error after a later verification failure, but no offline operations are offered.

Sign-out uses `supabase.auth.signOut({ scope: 'local' })`. It targets this device only and does not claim to revoke other sessions. While this call runs under the owning cleanup operation, only reads made during the scoped Auth operation may load the saved session; ordinary reads and all writes remain blocked. The read authority dies on return without removing the durable cleanup marker. Even if writing that intent fails, the app still attempts the Auth-local cleanup paths; storage-clearing failure never becomes secure successful sign-out. Explicit user sign-out and rejected-profile cleanup are allowed only while the originating generation still owns the operation; pending Supabase `SIGNED_OUT` events do not expose login early or let an obsolete cleanup erase a newer account. If protected cleanup fails, the persisted cleanup-required intent leaves the app in `cleanupFailed`, blocks automatic foreground/token validation and fresh sign-in, and persists across provider/app restarts. Only a fully completed protected cleanup permits explicit logout-marker finalization and fresh authentication. It does not falsely report secure successful sign-out or revive the old identity automatically.

## Work and Overview

Work groups available actions under Eggs, Birds & health, and Feed mill. Overview shows today's recorded eggs in Asia/Kolkata and current live birds, within the account's read permissions. Accounts with shed lookup access can filter both figures to one shed. Open the breakdowns to trace the figures to collections or flock placements. Use **Refresh overview** to fetch the latest figures.

## Egg collection on Android

Open **Work → Eggs → Record egg collection** with `eggs.collection.create` and `farm.setup.read`. Employees with `flocks.read` can optionally select a flock placed in the selected shed. Recording a collection requires no collection history grant. Employees with `eggs.collection.read` can open **Overview → Browse all collection history** or follow the receipt link to review saved collections by date, shift, shed, grade, quality and reference. Shed and grade names require `farm.setup.read`. The list shows short references when names are unavailable.

Record one shed, shift and grade per submission. Enter the shift as a label. The date picker starts on the current farm date in Asia/Kolkata. Select another day when needed. Enter trays and loose eggs for good, cracked or broken, and dirty or stained eggs. The running total uses 30 eggs per tray. A confirmed receipt displays the posted reference and total.

Draft fields and interrupted submissions are held while the form is open. **Retry submission** sends the same payload and submission ID after an unconfirmed save. Android Back prompts before discarding an edited draft or leaving an unconfirmed submission. For an unconfirmed result after leaving the form or closing the app, reconcile the collection in the web dashboard before recording it again.

## Flock counts, mortality and shed movements on Android

Open **Overview → Open flock records** with `flocks.read`. Select a batch to see its current flock total and the original and live counts per shed. Shed names appear with `farm.setup.read` when the lookup is available.

Employees with `flocks.mortality.create` and `flocks.read` can open **Work → Record bird loss**, then choose a flock and shed and enter the date, bird count and optional remarks. The date picker defaults to the current farm day in Asia/Kolkata. A confirmed result displays the server reference and reloads the counts. The server checks the available balance and posts the deduction. If the save is unconfirmed, **Retry submission** reuses the original details and submission ID while the form is open.

Employees with `flocks.movement.create`, `flocks.read`, and `farm.setup.read` can open **Work → Move birds**, then choose a flock and source shed. The same action is available from the source shed in flock counts. Choose a different destination shed, then select the movement date and enter the bird count. After confirmation the app displays the movement reference and reloads both balances. **Retry submission** sends the same movement details and submission ID if the first result is unconfirmed.

## Flock arrival on Android

Open **Work → Register flock arrival** with `flocks.create` and `farm.setup.read`. Choose an arrival date and breed, then enter the batch code, age in days or weeks, and total birds housed. Split the birds across configured sheds and allocate the full total before submitting. The server saves the flock and placements together. A confirmed receipt shows the batch code, bird count and reference.

If the first save result is unconfirmed, **Retry submission** reuses the same payload and submission ID while the form is open. Mobile registration covers the arrival and placement entry. Chick purchase details can be recorded through the web workflow.

## Feed production on Android

Open **Work → Record feed batch** with `feed.production.create`. The same permission lets the app load saved formula names and versions. Choose a version and production date, then enter the output weight in kg. The date picker starts on the current farm date in Asia/Kolkata. Administrators save and manage formulas in the web dashboard.

The server scales the selected recipe, checks ingredient stock, and posts consumption, finished stock and batch costs together. A shortage displays the server's ingredient and quantity message so the employee can review the requested weight. A confirmed save shows the output weight and batch reference.

If the response is interrupted, leave the form open and tap **Retry submission** when connected. The app resends the original details and submission ID. Android Back prompts before discarding edits or leaving an unconfirmed save. If the form closes before confirmation, ask an administrator to reconcile the batch in the web dashboard before recording it again.

For device acceptance, verify that a create-only account can select an older formula version and submit a batch, and that a read-only or ungranted account has no feed production action. Check loading, lookup retry, and the setup message when no formula versions exist. Check invalid dates and weights, decimal entry, narrow screens, enlarged text, TalkBack, keyboard and Android Back. Confirm a shortage leaves both stock balances unchanged, then compare the successful batch reference, scaled consumption, finished stock and costs in the web dashboard. Interrupt a response after posting and retry in the open form. Verify that the retry returns the original reference and stock moves only once.

## Shed feed transfers and returns

Employees with `feed.distribution.create` can open **Work → Send feed to shed** or **Work → Return feed to mill**. Select a saved feed formula and a shed, then choose the movement date and enter the weight in kg. Transfers show the mill balance from when the form loaded. The return form shows the calculated returnable weight for the selected formula and shed. The server checks the current balances on submission, and the form refreshes the returnable weight after a conflict. It completes a transfer when the sender submits and credits an unused return back to the mill, up to the net quantity transferred to that shed for the selected formula.

A confirmed save shows the movement reference. After an interrupted save, **Retry submission** resends the original details and submission ID while the form is open. If you leave before confirmation, reconcile the movement in the web dashboard before recording it again.

For device acceptance, check both actions with an employee who has create access, and confirm they are absent for employees without it. Post a transfer and a smaller return, reconcile the references and balances in the web dashboard, and check that an overdraw is rejected and an interrupted replay posts only once.

## Vaccinations on Android

With `flocks.read`, open **Overview → Open flock records → [batch] → Vaccinations**. The schedule shows the server's due dates and marks reminders assigned to the signed-in employee. Employees with `flocks.vaccination.create` can record a scheduled dose by choosing the vaccination date and adding optional remarks. After a confirmed save, the app shows its reference and reloads the schedule and reminder status.

For a vaccination recorded against a shed, open **Work → Record shed vaccination** with `flocks.read`, `flocks.vaccination.create`, and `farm.setup.read`. Choose a configured shed and vaccine. This entry has no batch schedule link. Both forms retain the same request and submission ID for an unconfirmed retry while the screen stays open.

## Native runtime verification boundary

Hosted transport and storage behavior is verified: all seven workspace typechecks, web production build, and mobile authentication/storage tests pass. A real hosted employee with an active profile was authenticated through Supabase and the Next.js session API, returning zero roles and zero permissions. The fixture was deleted afterward with audit history preserved, and its local test-credentials file was removed.

Device acceptance is pending. In the earlier emulator attempt, Android emulator preflight required approximately 7.4 GB of userdata space and the usable host disk was smaller. The owner explicitly deferred Android simulator verification and suggested trying the existing iPhone 17 Simulator. That existing simulator was available, but native CocoaPods setup failed with `ENOSPC` during dependency copying/downloading. Build staging, the fresh Android AVD/data partition, and temporary installer data from this session were removed; no existing simulator application or client records were modified. No EAS/cloud build, production signing, or native screenshot was produced.

When next performing Android runtime acceptance, allow enough disk for a fresh system image and debug artifacts. The original preflight required approximately 7.4 GB before userdata creation, and the available 4.8 GB was insufficient. A new image will need to be installed when that space is available. Configure only public Auth values with `npx --yes pnpm@11.25.0 mobile:env`, run Next locally on port 3000, and use the local build command in the package manifest if desired; no cloud service is required.

For an iOS simulator run against Next.js on this workstation, set `EXPO_PUBLIC_API_URL` to the reachable loopback origin. On 4 December 2026, the iPhone 17 simulator on iOS 26.5 opened Fieldbook in Expo Go 58.0.7. With a disposable Auth fixture and the real Next.js routes and PostgreSQL workflow, the app showed required-field errors, signed in as a scoped employee, restored the verified session after restart, and signed out locally. One egg submission posted 32 good eggs and one cracked egg. The fixture dropped the first response after commit. Retrying returned the same reference and left one collection row. Mobile Records and the rendered admin collection page reconciled to that result. Hosted development Auth was checked separately through the session API.

On 8 December 2026, the redesigned employee app ran on the iPhone 17 simulator with an isolated Auth fixture, Next.js routes and disposable PostgreSQL. The first collection saved 33 eggs. The fixture dropped the response after commit, and **Retry submission** returned the original reference with one stored row. **Record another collection** saved seven eggs under a second reference. The shed filter in **Overview** showed 40 eggs from two collections. The first record detail showed 32 good eggs and one cracked egg. Both references matched the rendered admin collection page.

On 8 December 2026, the redesigned feed movement screens ran on the iPhone 17 simulator against a disposable database with 100 kg at the mill. A dropped response after a 20 kg transfer replayed under the original reference. A 5 kg return saved, and a 16 kg return was rejected with a 15 kg limit. The admin feed-distribution page showed both successful receipts, 85 kg at the mill, and 15 kg net transferred to the shed.

On 8 December 2026, the iPhone 17 simulator also verified a 12-bird move between two disposable sheds. The first save response was dropped after commit. Retry returned the same reference with one stored movement. The source had 88 live birds and the destination had 12, matching the admin counts and keeping the flock total at 100. A move of 89 from the source was rejected with a live-count explanation and both balances stayed unchanged. A walkthrough using the same fixture also saved a 31-egg collection and returned 3 kg of feed.

Full device acceptance remains open for Android, and the iOS run did not cover background token refresh, permission changes mid-session, or the feed movement UI. The earlier CocoaPods attempt remains separate from the successful Expo Go run.

Expected device checks when runtime is possible: failed/successful sign-in, accurate identity and roles, secure restoration and token refresh, foreground role changes, inactive/missing profiles, no-role employees, explicit refresh, local sign-out, and complete cleanup after corrupt SecureStore chunks or expired/revoked credentials.

For egg collection device acceptance, check lookup permissions, missing setup, shed-only and flock-linked entry, TalkBack, keyboard and Back behavior, interrupted submission replay, and reconciliation of the posted reference in the web dashboard.

For flock counts and mortality device acceptance, check read-only access, switching between batches, a confirmed deduction, a loss above the current balance, and an interrupted submission that replays without a second deduction.

For shed movement device acceptance, move birds to a shed that already holds part of the flock and to one that receives this flock for the first time. Check that the flock total stays the same, both shed balances update, and an identical retry posts once.

For flock arrival device acceptance, register one batch split across two sheds and reconcile the placement counts and receipt in the web dashboard. Check missing setup, duplicate sheds, incorrect totals and interrupted submission replay.

For vaccination device acceptance, check read-only schedule access, assigned reminders before and after recording a matching dose, and that a shed-only entry leaves the batch schedule intact. Check interrupted replay and reconcile references in the web dashboard.
