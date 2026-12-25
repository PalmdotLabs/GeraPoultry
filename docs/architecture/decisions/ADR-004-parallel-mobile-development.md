# ADR-004 · Develop Android and iOS together

Accepted by owner direction on 16 December 2026. Supersedes the sequencing in items 1 and 5 of [ADR-001](ADR-001-mobile-first-architecture.md).

Maintain one Expo and React Native TypeScript employee app for both platforms. Check both bundles and exercise each workflow on both operating systems as runtime access permits. Preserve the existing package and bundle identifier `com.palmlabs.poultryfarm`. Share the same development API and public Supabase project. Respect native keyboards, navigation, pickers and accessibility.

Keep privileged work on the existing Next.js API and database. This decision changes development order only. The [proposal](../../README.md#source-of-truth) retains its private Android APK deliverable. No change to price, contracted distribution, payment status or production commitments follows from simulator development. Signing, paid services, store releases and any material delivery change need separate authorization.
