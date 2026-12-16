# Authentication email setup and acceptance

The server callback supports PKCE `code` exchanges and `token_hash` verification for `invite` and `recovery` only. Invitation emails sent by the server administration client do not establish a browser PKCE verifier. Configure email templates explicitly; a default link that returns tokens in the URL fragment cannot be consumed by a server route.

## Hosted configuration required

Set the Vercel production `APP_ORIGIN` and the hosted Supabase Auth Site URL to `https://gera-poultry.vercel.app`. Add `https://gera-poultry.vercel.app/auth/callback` to the Supabase redirect allow-list. Keep public signup disabled.

When sending invitations from the local admin app connected to the same hosted Supabase project, set `AUTH_INVITE_ORIGIN=https://gera-poultry.vercel.app` in `apps/web/.env.local`. The invitation request uses the hosted callback and the local browser keeps its existing `APP_ORIGIN` for admin requests. The Docker launcher uses the local origin for invitations.

Use the following link destinations in the **Invite user** and **Reset password** templates respectively. These use the configured Site URL, so update it for each environment:

```text
{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=invite&next=/reset-password
{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password
```

These settings apply to new emails. An invitation already delivered with a localhost link still needs a fresh link. Record template configuration evidence without recording a token, password or full recovery URL.

## Acceptance checklist

- [ ] Check Site URL, redirect allow-list, signup setting, email delivery provider and both templates in the development project.
- [ ] Invite a designated test account, open the delivered link in a fresh browser, set a password and sign in. Verify the profile has no roles until assigned.
- [ ] Request recovery, open the link, set a password, and verify the old password fails and the new one works.
- [ ] Verify expired/replayed links show a useful error and do not establish a new session.
- [ ] Verify an external `next` URL cannot redirect away from the app.
- [ ] Repeat relevant permission and deactivation cases after access changes.

Code regression tests cover verification dispatch, malformed/ambiguous parameters and rejected verification. They do not prove hosted template settings or email delivery.

Reference: [Supabase authentication email templates](https://supabase.com/docs/guides/auth/auth-email-templates).
