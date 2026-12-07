# GNG Garage

Voice and photo first garage app for Indian mechanics. The mechanic speaks (Hindi, Hinglish, Marathi or English) or takes a photo; the app fills the job card, bill or stock, and the mechanic taps ✓ to save.

```
apps/
  mobile/    Expo (React Native) app: Android + iOS
  api/       Node + Fastify + PostgreSQL + Gemini
packages/
  shared/    Types and schemas used by both (job statuses, AI command format)
docs/        Voice test script for the week-2 spike
```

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

### 2. Database

Start your portable Postgres, then create the database:

```bat
psql -U postgres -c "CREATE DATABASE gnggarage;"
```

### 3. API settings

```bat
copy apps\api\.env.example apps\api\.env
```

Open `apps\api\.env` and set:

- `DATABASE_URL`: your Postgres user and password, e.g. `postgres://postgres:YOURPASSWORD@localhost:5432/gnggarage`
- `JWT_SECRET`: any long random text
- `GEMINI_API_KEY`: from https://aistudio.google.com/apikey (voice and photo need this; everything else works without it)
- `GEMINI_MODEL`: leave as is, or change to another Gemini Flash model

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

Check http://localhost:4000/health shows `{"ok":true}`. If Windows Firewall asks, allow Node on private networks, so the phone can reach it.

### 6. Start the app (second window)

```bat
npm run mobile
```

Scan the QR code with Expo Go. **Phone and laptop must be on the same Wi-Fi.** The app finds the API automatically at `http://<your laptop IP>:4000`.
To point at a deployed server instead, create `apps/mobile/.env` with `EXPO_PUBLIC_API_URL=https://your-server`.

Press `w` in the Expo window to open the app in a browser (mic and camera need the phone).

## Useful commands

| Command | What it does |
| --- | --- |
| `npm run api` | API with auto-reload |
| `npm run mobile` | Expo dev server |
| `npm run typecheck` | Type-check API and app |
| `npm run db:push` | Apply schema changes to the database |
| `npm run db:seed` | Create the demo garage (once) |

## How a voice command flows

1. Phone records (m4a) or takes a photo → `POST /ai/understand?kind=voice|photo&jobId=…`
2. API sends it to Gemini with context: the open job, the garage's parts list and aliases, recent customers. Gemini returns one structured command (`AiResult` in `packages/shared`).
3. App shows the confirm card. Nothing is saved yet.
4. Mechanic taps ✓ → `POST /ai/apply` saves everything in one database transaction.
5. Every command and the mechanic's corrections are kept in `ai_commands`, to measure and improve accuracy.

## Known limits (next milestones)

- **No OTP or PIN.** Anyone who knows a garage's number can log in. Add OTP or a 4-digit PIN before giving it to garages outside the pilot.
- Online only for now. Offline queue and on-device plate reading are planned for week 10.
- Bills go as WhatsApp text, not PDF yet.
- Reminders are saved but not sent automatically yet.
- Voice accuracy with real garage noise is untested: run the script in `docs/voice-test-script.md` (week-2 gate).
