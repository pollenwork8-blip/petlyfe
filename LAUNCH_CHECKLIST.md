# PetLyfe launch-day checklist

Who does what: **[You - Supabase]**, **[You - Vercel]**, **[You - Ozow]**, **[Me - code]**, **[Check]**.

Status: Vercel, Resend and the Supabase SQL are done. Only Ozow is left.

## 1. Database - you, in Supabase

- [x] **[You - Supabase]** Open the Supabase project, then SQL Editor.
- [x] **[You - Supabase]** Paste the whole of `db/run-all.sql` and run it once. It runs all 13 SQL files in order.
- [x] **[You - Supabase]** Wait for "Success". If an error shows, stop and send me the message.
- [ ] **[Check]** The script creates the tables, policies, functions, storage buckets `pet-media` and `pet-docs`, and adds the owner account to `event_admins`.

This also applies `db/care.sql` (the Care gate), which was never run before.

## 2. Server settings - done, except Ozow

These are done in Vercel (Production):
- [x] **[You - Vercel]** Supabase: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`
- [x] **[You - Vercel]** Email (Resend): `RESEND_API_KEY`, `REMINDER_FROM`, `LAUNCH_FROM`
- [x] **[You - Vercel]** Links: `APP_URL` = `https://www.petlyfe.co.za`
- [x] **[You - Vercel]** Push: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
- [x] **[You - Vercel]** Admin and jobs: `ADMIN_KEY`, `CRON_SECRET`

## 3. Ozow - the last open item

Settings to add in Vercel (Production):
- [ ] **[You - Vercel]** `OZOW_SITE_CODE`, `OZOW_CLIENT_ID`, `OZOW_CLIENT_SECRET`, `OZOW_PRIVATE_KEY`
- [ ] **[You - Vercel]** `OZOW_PRICE_ZAR` (tracker price, in rand)
- [ ] **[You - Vercel]** `PLUS_PRICE_ZAR` (Care price per month, in rand; uses 49.99 when empty)
- [ ] **[You - Vercel]** `LISTING_PRICE_ZAR` (price of one listing month, in rand; has no fallback)
- [ ] **[You - Vercel]** `OZOW_ENV` = `staging` for tests. Set `production` for live, or leave it out (live is the default).
- [ ] **[You - Vercel]** Redeploy after the variables are saved.

Where the values come from:
- [ ] **[You - Ozow]** Get the Site Code, One API Client ID, One API Client Secret and Private Key from the Ozow dashboard (`dash.ozow.com`). One API has a test (staging) set and a live set. Use the test set first.
- The app sends the return link and the notify link with each payment. The notify link is `https://www.petlyfe.co.za/api/ozow-notify`. You do not need to paste it in the Ozow dashboard.

Checks:
- [ ] **[Check]** Open `https://www.petlyfe.co.za/api/ozow`, `/api/plus` and `/api/listing` in the browser. Each must show `ready: true`. If not, it lists the missing setting names.
- [ ] **[Check]** One test payment in staging. The plan or month must open after the payment.
- [ ] **[Check]** Switch to the live Ozow keys and `OZOW_ENV=production`, redeploy, and do one small live payment.

## 4. Open the listings switch - code, I can do it

- [ ] **[Me - code]** Set `LISTINGS_OPEN = true` in `src/lib/listing.ts`. This opens the business role, the listing form and the listing payment.
- [x] **[Check]** Step 1 is done (`db/listing.sql` creates `listing_subs` and `listing_grants`).
- [ ] **[Check]** Step 3 is done (`OZOW_*` settings and `LISTING_PRICE_ZAR` are set).
- [ ] **[Me - code]** Run `npm run build`, commit only the app files, and push to `main`. This makes the switch live.

## 5. Home page and waitlist - check before you announce

- [ ] **[Check]** Right now `/` redirects to `/launch` (the waitlist page), and the app opens at `/app`.
- [ ] **[Check]** If launch day opens the main site, the redirect in `vercel.json` and the one in `index.html` must be removed. This is a code change.
- [ ] **[You - Vercel]** Admin console: send the launch mail to the waitlist only when you are ready. It cannot be undone.

## 6. After the deploy - quick checks

- [ ] **[Check]** `npm run build` passes (type check, Vite build, deploy check).
- [ ] **[Check]** Live site: `/launch` loads, `/app` loads, `/manifest.webmanifest` returns 200.
- [ ] **[Check]** Sign up on an installed phone, add one pet, and check that the cloud save works.

## Things I cannot do for you

- Run SQL in Supabase.
- Set or view Vercel environment variables.
- Get keys from Ozow, make a test payment, or send the launch mail.
