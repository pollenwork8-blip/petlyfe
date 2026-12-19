# PetLyfe launch-day checklist

Who does what: **[You - Supabase]**, **[You - Vercel]**, **[You - Ozow]**, **[Me - code]**, **[Check]**.

Status (19 December 2026): the site and app are live at petlyfe.co.za. The database SQL, Vercel settings, email templates, Ozow live keys and the listings switch are done. What is left for you: send the launch mail from the admin console, then do one real payment and one check on a phone.

## 1. Database - you, in Supabase

- [x] **[You - Supabase]** Open the Supabase project, then SQL Editor.
- [x] **[You - Supabase]** Paste the whole of `db/run-all.sql` and run it once. It runs every SQL file in order.
- [x] **[You - Supabase]** Wait for "Success". If an error shows, stop and send me the message.
- [ ] **[Check]** The script creates the tables, policies, functions, storage buckets `pet-media` and `pet-docs`, and adds the owner account to `event_admins`. I cannot read Supabase from here. The first real sign-in on a phone checks the cloud save (step 6).

This also applies `db/care.sql` (the Care gate), which was never run before.

## 2. Server settings - done

These are set in Vercel (Production):
- [x] **[You - Vercel]** Supabase: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`
- [x] **[You - Vercel]** Email (Resend): `RESEND_API_KEY`, `REMINDER_FROM`, `LAUNCH_FROM`
- [x] **[You - Vercel]** Links: `APP_URL` = `https://www.petlyfe.co.za`
- [x] **[You - Vercel]** Push: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
- [x] **[You - Vercel]** Admin and jobs: `ADMIN_KEY`, `CRON_SECRET`

Live checks (19 December 2026):
- [x] `https://www.petlyfe.co.za/api/push-key` returns the public push key.
- [x] `https://www.petlyfe.co.za/api/tuya` shows `ready: true` and `device_set: true`.
- [x] `GET /api/admin` and `GET /api/enquiries` return `401` without the admin key.
- [ ] `CRON_SECRET` looks not set: a call with a wrong bearer token gets "not the scheduled time", not "unauthorized". The jobs still run at their scheduled times. Add `CRON_SECRET` in Vercel if you want to lock out manual calls at the scheduled hour.

## 3. Ozow - done

- [x] **[You - Vercel]** The Ozow settings and prices are set in Production. `OZOW_ENV` is live, not staging.
- [x] **[Check]** `https://www.petlyfe.co.za/api/ozow`, `/api/plus` and `/api/listing` all show `ready: true` with `test: false`. The prices they report are 1799 (tracker), 59 (Care) and 149 (one listing month).
- [ ] **[Check]** One small live payment. I cannot make payments. PetLyfe Care (R59) is the smallest check that opens a paid plan.

## 4. Open the listings switch - done

- [x] **[Me - code]** `LISTINGS_OPEN = true` in `src/lib/listing.ts` (commit `3e6f44d3`). This opens the business role, the listing form, the claim button and the listing charge.
- [x] **[Check]** Step 1 is done (`db/listing.sql` creates `listing_subs` and `listing_grants`).
- [x] **[Check]** Step 3 is done (`OZOW_*` settings and `LISTING_PRICE_ZAR` are set).
- [x] **[Me - code]** `npm run build` passed, then I committed and pushed to `main`. Live `/app` serves `app-CFetVUw-.js`, and the Market chunk `MarketScreen-DEjpoGgb.js` matches the local build.

## 5. Home page and waitlist - check before you announce

- [x] **[Check]** `/` serves the main site (no redirect to `/launch`) and `/app` serves the app. `/launch` still loads the waitlist page.
- [x] **[Check]** `/manifest.webmanifest` returns 200 and has the full app id `https://www.petlyfe.co.za/` (commit `3e6f44d3`). The app id was missing on the live manifest before this.
- [ ] **[You - Vercel]** Admin console: send the launch mail to the waitlist only when you are ready. It cannot be undone.

## 6. After the deploy - quick checks

- [x] **[Check]** `npm run build` passes (type check, Vite build, deploy check).
- [x] **[Check]** Live pages `/`, `/app`, `/launch`, `/blog`, `/about`, `/privacy`, `/terms`, `/cookies`, `/tools/lost-pet-poster` and `/admin` return 200. The 57 links, images and files on those pages return no 404.
- [x] **[Check]** `/api/seller-signup` and `/api/launch-waitlist` are live. A request with missing details returns the expected 400 message.
- [x] **[Check]** The email templates match the generator (`node scripts/build-emails.mjs` changes no files).
- [ ] **[Check]** Sign up on an installed phone, add one pet, and check that cloud save works.
- [ ] **[Check]** Do one real seller signup and check that both emails arrive and the row shows in the admin Enquiries list.
- [ ] **[Check]** Open a new account, pick the business role, and check the listing form and one live listing payment.

## Things I cannot do for you

- Run SQL in Supabase or read its tables.
- Set or view Vercel environment variables.
- Make a payment or send the launch mail.
- Test on a real phone.
