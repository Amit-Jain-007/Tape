# Tape security notes

## What protects the app
- **Login:** every `/api` call needs a valid Google sign-in from an email in `ALLOWED_EMAILS`. The server only trusts a *verified Google identity*, so a password sign-up claiming your email does not work.
- **Fails closed:** if sign-in is not configured on the server, the API answers 503 instead of opening up (`TAPE_ALLOW_OPEN=true` exists only for local testing).
- **Database:** row level security means each person only sees their own rows; `supabase/security.sql` adds a database-level email allow-list on top.
- **Browser:** a strict Content-Security-Policy (set in `vercel.json`) allows scripts only from this site, no inline scripts, no framing. All text from exchanges, imports and the cloud is escaped before it is shown, and imported data is sanitized.
- **Limits:** request rate limits, GET-only API, short generic error messages, no secrets in the code, no third-party scripts (the sign-in library is served from `/vendor`).

## One-time checklist (things only you can do)
1. Run `supabase/security.sql` in the Supabase SQL editor.
2. Supabase -> Authentication -> Sign In / Providers: switch OFF "Allow new users to sign up" and switch OFF the Email provider (keep Google on).
3. Supabase -> Authentication -> URL Configuration: keep only your real site URL(s); remove any localhost entries.
4. Vercel -> Settings -> Environment Variables: tick **Sensitive** on `BITUNIX_API_SECRET`, `BITUNIX_API_KEY`; add `CRON_SECRET` (any long random text).
5. Bitunix: the API key must be **read-only** (no trading, no withdrawals). Add an IP restriction if Bitunix offers it.
6. GitHub: make the repository **Private** (Settings -> General -> Danger zone). Turn on two-factor login for GitHub, Vercel, Supabase and Google.
7. Keep `ALLOWED_EMAILS` to only the people who should get in.

## If you think something leaked
Rotate the Bitunix key, then Supabase keys (Project Settings -> API Keys), update Vercel variables, redeploy, and sign out everywhere (Supabase -> Authentication -> Users).
