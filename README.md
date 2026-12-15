# GNG Garage

Voice and photo first garage app for Indian mechanics. The mechanic speaks (Hindi, Hinglish, Marathi or English) or takes a photo; the app fills the job card, bill or stock, and the mechanic taps ✓ to save.

```
apps/
  mobile/    Expo (React Native) app: Android + iOS
  api/       Node + Fastify + PostgreSQL + Gemini; also serves the website
frontend/    Website: landing page, privacy, terms, delete account, contact (plain HTML/CSS/JS)
packages/
  shared/    Types and schemas used by both (job statuses, AI command format)
docs/        Voice test script for the week-2 spike
```

One server does both jobs: the website is at `/` and the app's API is under `/api`.

## What works today (milestone 1)

- Login with mobile number only (no OTP yet). New number → asks garage name and owner name.
- **Aaj** tab: today's collection, total udhaar, open job cards.
- **Gaadi** tab: search by number, name or phone; number-plate photo finds the vehicle; full service history.
- **Hisaab** tab: collected, billed, expenses, new udhaar; who owes what, with WhatsApp reminder and "payment received".
- **Stock** tab: parts with qty and price, low stock first; supplier bill photo adds stock.
- **Job card**: status strip, complaints, parts and labour (tap to edit), totals, send estimate on WhatsApp, make bill (cash / UPI / card / udhaar / part payment), send bill on WhatsApp, mark delivered.
- **Mic and camera on every screen.** Hold the mic and speak, or tap once to start and once to stop. The confirm card shows what was understood; unsure fields are amber.
- Hindi, Marathi and English screens. Every new garage starts with 24 common parts and the words mechanics use for them ("patti" = Brake Pad).

Voice commands it understands: new job, add complaint / km, add parts or labour, change status, send estimate, make bill (with payment and udhaar), payment received, add stock, expense, service reminder, find vehicle, "aaj kitna kamaya?".

## Run it on your Windows laptop

You need Node.js 20 or newer, PostgreSQL (your `pgportable` is fine) and the **Expo Go** app on your Android phone.

### 1. Install

```bat
cd "D:\1 Aug 2026\gnggarage"
npm install
```

### 2. Database (Neon)

This app uses Lakebase Postgres on Neon. From the repo root (after `neon login`):

```bat
neon init -y --org-id <org> --project-id <project> --branch production --services postgres
neon deploy
```

That writes pooled `DATABASE_URL` and direct `DATABASE_URL_UNPOOLED` into `.env.local` (gitignored). The API loads them automatically.

### 3. API settings

```bat
copy apps\api\.env.example apps\api\.env
```

Open `apps\api\.env` and set:

- `JWT_SECRET`: any long random text
- `GEMINI_API_KEY`: from https://aistudio.google.com/apikey (voice and photo need this; everything else works without it)
- `GEMINI_MODEL`: leave as is, or change to another Gemini Flash model
- `PORT`: `7413` by default

### 4. Create tables and demo data

```bat
npm run db:push
npm run db:seed
```

The seed creates a demo garage. Log in with **9876543210**.

### 5. Start the API (keep this window open)

```bat
npm run api
```

Open http://localhost:7413 for the website. Check http://localhost:7413/api/health shows `{"ok":true}`. If Windows Firewall asks, allow Node on private networks, so the phone can reach it.

Production: https://gnggarage.jasdigitaltechnologies.com (API under `/api`, PM2 process `gnggarage-api` on port `7413`).

### 6. Start the app (second window)

```bat
npm run mobile
```

Scan the QR code with Expo Go. **Phone and laptop must be on the same Wi-Fi.** The app finds the API automatically at `http://<your laptop IP>:7413`.
To point at production, create `apps/mobile/.env` with `EXPO_PUBLIC_API_URL=https://gnggarage.jasdigitaltechnologies.com` (the server address only; the app adds `/api` itself).

Press `w` in the Expo window to open the app in a browser (mic and camera need the phone).

### Android builds (EAS)

From the repo root (Expo account logged in):

```bat
cd apps\mobile
npx eas-cli@latest login
npx eas-cli@latest build:configure
```

Then:

| Command | Output | Use |
| --- | --- | --- |
| `npm run mobile:apk` | APK | Testing / internal install |
| `npm run mobile:aab` | AAB | Google Play Store upload |
| `npm run mobile:store-apk` | APK | Production-signed APK (if you need APK as well as AAB) |

Store builds use `EXPO_PUBLIC_API_URL=https://gnggarage.jasdigitaltechnologies.com`.

## Website (`frontend/`)

Plain HTML, CSS and JavaScript, no build step. The API serves it as static files, so it deploys with the API.

| Page | Path |
| --- | --- |
| Landing page with pilot sign-up | `/` |
| Privacy policy | `/privacy/` |
| Terms of service | `/terms/` |
| Delete your account (needed for Play Store) | `/delete-account/` |
| Contact | `/contact/` |
| Not found | `404.html` |

**Fill in your details before going live.** In `apps/api/.env` set `SITE_LEGAL_NAME`, `SITE_EMAIL`, `SITE_PHONE`, `SITE_ADDRESS`, `SITE_GRIEVANCE_OFFICER` and `SITE_JURISDICTION`. The pages read them from `/api/public/site`, so there is one place to change them. Until they are set, pages fall back to pointing people at the contact form. Have a lawyer review the privacy policy and terms before launch.

**Form submissions** (pilot sign-ups, contact messages, deletion requests) are saved in the `leads` table:

```sql
SELECT created_at, kind, name, phone, garage_name, city, message FROM leads WHERE handled = false ORDER BY created_at DESC;
```

The app's Settings screen links to the privacy policy, terms and delete-account pages. Fonts (Anek and Kalam, SIL Open Font License) are self-hosted in `frontend/assets/fonts`.

## Useful commands

| Command | What it does |
| --- | --- |
| `npm run api` | API with auto-reload |
| `npm run mobile` | Expo dev server |
| `npm run typecheck` | Type-check API and app |
| `npm run db:push` | Apply schema changes to the database |
| `npm run db:seed` | Create the demo garage (once) |

## How a voice command flows

1. Phone records (m4a) or takes a photo → `POST /api/ai/understand?kind=voice|photo&jobId=…`
2. API sends it to Gemini with context: the open job, the garage's parts list and aliases, recent customers. Gemini returns one structured command (`AiResult` in `packages/shared`).
3. App shows the confirm card. Nothing is saved yet.
4. Mechanic taps ✓ → `POST /api/ai/apply` saves everything in one database transaction.
5. Every command and the mechanic's corrections are kept in `ai_commands`, to measure and improve accuracy.

## Known limits (next milestones)

- **No OTP or PIN.** Anyone who knows a garage's number can log in. Add OTP or a 4-digit PIN before giving it to garages outside the pilot.
- Online only for now. Offline queue and on-device plate reading are planned for week 10.
- Bills go as WhatsApp text, not PDF yet.
- Reminders are saved but not sent automatically yet.
- Voice accuracy with real garage noise is untested: run the script in `docs/voice-test-script.md` (week-2 gate).
