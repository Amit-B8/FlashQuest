# Supabase setup and rollout

## Database upgrade (required before deploying this version)

For your existing project, run the entire file
[`supabase/migrations/20260917_account_sync.sql`](supabase/migrations/20260917_account_sync.sql)
in **Supabase Dashboard > SQL Editor**. It is safe to rerun.

For a brand-new project, run [`supabase/schema.sql`](supabase/schema.sql) first,
then the migration above. Do not rerun the original schema against an existing
project: it creates the original tables and trigger.

The migration adds `account_data`, `account_mutations`, and the authenticated
`load_account_data` / `save_account_data` functions. Existing cloud sets, coins,
pets, and profile stats are copied into the new account record the first time
that user loads the app. The original tables remain as a backup. New app writes
use `account_data`; reload older open tabs after deploying so they use this version.

Row-level security limits reads to the signed-in user. Only the authenticated
functions can write the new tables, and they always derive the user ID from the
session. Saving uses a revision check and a transaction. Mutation receipts make
retries safe when a response is lost. These are personal progress records; coin
rewards are still calculated by the game client, not a competitive anti-cheat service.

## Environment

Set these in `.env.local` and in your hosting provider's production environment:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

Use the public anon key, never a service-role key. Restart the app after changing
these values. Without them, local guest play works and account forms explain
that cloud accounts are unavailable.

## Email login and password reset

In **Authentication > URL Configuration**:

1. Set **Site URL** to your deployed HTTPS FlashQuest origin.
2. Add the following **Redirect URLs**, replacing the example origin:
   - `https://your-flashquest-domain.com/auth/callback`
   - `https://your-flashquest-domain.com/auth/callback?next=/reset-password`
   - `https://your-flashquest-domain.com/reset-password`
   - `http://localhost:3000/auth/callback`
   - `http://localhost:3000/auth/callback?next=/reset-password`
   - `http://localhost:3000/reset-password`
3. If testing on another local port, add the equivalent callback URLs for that port.

Keep email/password auth enabled. Email confirmation can stay enabled: sign-up
shows a confirmation message when a session is not issued immediately. The
confirmation template should retain Supabase's `{{ .ConfirmationURL }}`.
For the reset-password template, use the recovery template described below.
Configure your project's SMTP sender for delivery to real users and verify its
email/rate limits before launch.

Sign-up confirmation uses the Supabase PKCE flow. Open confirmation links in
the same browser that requested them. `/auth/callback` exchanges the code for
a session. Legacy default recovery emails also require the requesting browser.
The new recovery template below works across browsers: `/reset-password` waits
for a deliberate Continue click before verifying the token with Supabase.
Expired links, including errors redirected to the home page, offer a new reset
request. New passwords must be at least 8 characters (your Supabase policy may
require more).

### Fixing reset emails for this FlashQuest deployment

Deploy the updated app before changing the email template. In Supabase's
Authentication > URL Configuration, use this Site URL:

```text
https://flashquest-study.vercel.app
```

Add these exact Redirect URLs (keep the existing callback entries too):

```text
https://flashquest-study.vercel.app/reset-password
http://localhost:3000/reset-password
```

In Authentication > Email > Templates > Reset password, replace the email body
with the contents of [`supabase/templates/recovery.html`](supabase/templates/recovery.html)
and save. The reset link uses `{{ .RedirectTo }}#token_hash={{ .TokenHash }}`.
`RedirectTo` preserves the local or production origin where the request began.
The token stays in the URL fragment, is removed from the address bar on arrival,
and is verified only when the person presses Continue. Merely fetching the link
does not consume it, which addresses email scanners that prefetch links. If the
page is reloaded before Continue, reopen the email link; the token is not stored
persistently by the app. This cannot revive an already expired/used email link.

Request a NEW reset email from FlashQuest's Forgot password form after saving
the template. Do not use an old email or a dashboard-generated recovery request
to test this app-specific redirect. The default email service still has delivery
limits; changing a template does not change those limits.

Test locally using `npm run dev` and `http://localhost:3000`, or on the deployed
site. Request a reset, open the newest email, press Continue, enter matching
passwords, and save. Return home, log out, and log in with the new password.
Reopening that used email link and pressing Continue should offer a fresh reset
request. With the custom template, a link can also be opened in another browser.

Source: [Supabase email templates and prefetching](https://supabase.com/docs/guides/auth/auth-email-templates).

Reference: [Supabase password authentication](https://supabase.com/docs/guides/auth/passwords).

## What syncs

- Flashcard sets, cards, and card images
- Coins
- Pets/plants and their feeding/revival timers
- Owned and equipped avatars/backgrounds
- Game tickets/unlocks
- Display name (stored in auth user metadata; email remains the login identifier)

All components share one account state. Purchases and pet care update inventory
and coins in one save. Account changes remount game state to prevent account
mix-ups. Other devices refresh when the app regains focus or becomes visible,
and every 15 seconds while visible. Conflicting card edits are rejected rather
than overwriting the other device's card.

Existing guest progress on a browser is claimed by the first signed-in account
and imported once. Existing cloud sets/pets with matching IDs win over guest
copies; coins use the higher balance instead of adding balances. Cosmetic
ownership and tickets are combined. The original guest keys remain on the
browser as a backup; logging out returns to that separate guest progress.
Later guest play is local only and is not repeatedly imported. A different
account on the same browser cannot claim the previous account's guest data.

Pending account operations are stored locally under keys scoped to the account
ID. They retry after reconnecting or reloading while signed into that account.
An interrupted save shows a retry banner and pauses edits; logout is disabled
until pending work finishes. Do not clear browser storage while changes are
pending. This is not a fully offline app: initial account loading requires a
connection. An operation rejected because of a conflict is retained under
`flashquest-conflict:<user-id>:<operation-id>` for recovery.

## Verification

```bash
npm run typecheck
npm test
npm run build
```

Database tests use local PGlite/PostgreSQL, run the actual SQL migration twice,
and check legacy import, RLS, revision conflicts, invalid writes, and idempotent
retries. They do not touch your live project.

For browser checks, start the app on port 3100, then run:

```bash
node node_modules/next/dist/bin/next dev --port 3100
npm run test:browser
```

The browser suite intercepts Supabase requests; it does not send emails or
change real accounts. It uses installed Chrome/Edge on Windows. Elsewhere,
install Playwright Chromium with `npx playwright install chromium` or set
`TEST_BROWSER_PATH`. `TEST_BASE_URL` overrides the default localhost URL.

The read-only `node --env-file=.env.local scripts/check-supabase.mjs` checks
whether auth is reachable and the new table exists without printing keys.
A 401/403 for the table after migration can be expected because anonymous
users have no table access; a PGRST205/404 means the migration is missing.

Before launch, use a real test account to confirm email delivery and callback
URLs, reset its password, then sign in from two browsers/devices. Create a set,
earn coins, buy/equip an item, and care for a pet. Wait for “Progress saved to
your account,” then switch focus on the other device and confirm it matches.
Log out and sign into a second account to verify the data remains separate.
