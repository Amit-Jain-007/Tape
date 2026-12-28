# Tape — Bitunix + Hyperliquid trading journal

This is a much smaller setup than the Lovable version: one static HTML page
(`public/index.html`) and one serverless function (`api/trades.js`) that
holds your Bitunix API key and signs requests on your behalf. No framework,
no build step, no auth layer to fight with.

## How it works

- `public/index.html` — the whole app (UI, logic, localStorage). This is
  what you open in your browser.
- `api/trades.js` — runs on Vercel's servers, not in your browser. It reads
  `BITUNIX_API_KEY` / `BITUNIX_API_SECRET` from environment variables, signs
  a request to Bitunix's real API, and returns clean trade data as JSON.
  Your keys never appear in any file you commit, and never reach the browser.

## Deploy steps

1. Push this folder to a new GitHub repo (same flow as before):
   ```
   git init
   git add .
   git commit -m "initial commit"
   git remote add origin https://github.com/<you>/tape-server.git
   git push -u origin main
   ```
2. Go to https://vercel.com → **Add New → Project** → import that repo.
3. Vercel will auto-detect the `api/` folder — no framework preset needed,
   leave build settings as-is.
4. Before deploying, open **Environment Variables** and add `BITUNIX_API_KEY` and `BITUNIX_API_SECRET`
   (optionally `HYPERLIQUID_WALLET`)
      (values from your Bitunix account → API Management)
5. Click **Deploy**.

## Using it

Open your deployed URL, go to **Connections**, click **Sync now**. It calls
`/api/trades`, which fetches your real closed + open positions from Bitunix
and merges them into your local trade log.

## Files

- `public/mobile.js` (phone navigation + menu), `manifest.webmanifest`, `sw.js`, `icons/` (install to home screen)
- `public/cloud.js` (cloud sync), `supabase/setup.sql` (database script)
- `public/review.js`, `reviewmedia.js`, `habits.js` (trade review page, auto charts, screenshots, habit report)
- `public/index.html`, `app.js` (journal, sync, storage), `charts.js` (analytics + charts), `positions.js` (live open positions), `share.js` (monthly share card)
- `public/auth.js` (Google sign-in screen), `demo.js` (sample data), `privacy.js` (blur amounts), `fx.js` (themes, display options, animations), `drawer.js` (trade details)
- `public/tailwind.css` — prebuilt styles. After adding new Tailwind classes run `npm run build:css` and commit it.
- `api/trades.js` (Bitunix history), `api/hyperliquid.js`, `api/positions.js` (live open positions), `api/klines.js` (price candles for the review chart), `api/ping.js` (daily keep-alive), `api/config.js` + `api/me.js` (sign-in), `lib/` shared helpers.

## On your phone

Open the site and use *Add to Home Screen* (iPhone: Share menu, Android: the browser menu) to install Tape like an app. On small screens Tape shows a bottom bar (Journal, Calendar, +, Review, More), trades as cards, and a full-screen review page.

## Cloud storage (needs Google sign-in)

Your trades, reviews, settings and screenshots can live in your own free Supabase project, so they survive clearing the browser and show up on every device.

1. In Supabase open **SQL Editor -> New query**, paste all of `supabase/setup.sql` and press **Run** (once).
2. Redeploy and sign in. A **Set up cloud** badge appears in the header. Click it and press **Start**: Tape downloads a backup, uploads everything, and checks the counts. Nothing is deleted from your browser.
3. After that the badge shows **Synced / Syncing / Offline**. Tape keeps working offline and syncs when you are back.

Each person only ever sees their own rows (row level security). Screenshots go to a private bucket, one folder per user. `vercel.json` runs `/api/ping` once a day so the free Supabase project never pauses.

## Google sign-in (optional)

Leave the Supabase variables out and the site is open. To lock it to your Google account:

1. Create a free Supabase project, then Authentication -> Providers -> enable Google (needs a Google Cloud OAuth client).
2. In Supabase -> Authentication -> URL Configuration, set the Site URL to your Vercel address.
3. In Vercel add `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `ALLOWED_EMAILS` (your Google email), then redeploy.

Every `/api` call then requires a valid sign-in from an allowed email.

## Security notes

See `SECURITY.md` for what protects the app and a one-time checklist (run `supabase/security.sql`, switch off sign-ups, make the repo private, set `CRON_SECRET`).


- Give the Bitunix API key **read-only** permissions. This app never places trades.
- Never commit a real `.env` file. `.gitignore` already excludes it.
- Trades, notes and screenshots are stored in your browser (localStorage). Use the backup export regularly.
