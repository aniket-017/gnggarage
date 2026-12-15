# GNG Garage: Google Play publishing kit

Everything needed to publish GNG Garage on Google Play from a **personal developer account**, as a **free app**, through a **closed test** first. Follow the steps in order. Every Play Console field is listed with the value to enter or the box to tick.

| Item | Value |
| --- | --- |
| App name on Play | GNG Garage: Job Card & Billing |
| Package name | `com.jasdigital.gnggarage` (permanent, cannot be changed later) |
| Developer | Aniket Khillare (personal account) |
| Contact email | aniketkhillare17@gmail.com |
| Website | https://gnggarage.jasdigitaltechnologies.com |
| Privacy policy | https://gnggarage.jasdigitaltechnologies.com/privacy/ |
| Delete account page | https://gnggarage.jasdigitaltechnologies.com/delete-account/ |
| Terms | https://gnggarage.jasdigitaltechnologies.com/terms/ |
| Price | Free |
| Countries | India |
| First track | Closed testing, at least 12 testers for 14 days in a row, then apply for production |

## What's in this folder

| Path | What it is | Where it goes |
| --- | --- | --- |
| `graphics/app-icon-512.png` | 512 × 512 Play icon, 32-bit PNG | Main store listing › App icon |
| `graphics/feature-graphic-1024x500-en.png` | Feature graphic, English | Main store listing › Feature graphic |
| `graphics/feature-graphic-1024x500-hi.png` | Feature graphic, Hindi | Hindi and Marathi translations |
| `screenshots-en/01…08.png` | 8 phone screenshots, 1080 × 1920 | Main store listing › Phone screenshots |
| `screenshots-hi/01…08.png` | Same 8 in Hindi | Hindi and Marathi translations |
| `listing/en-IN/` | Title, short description, full description | Main store listing (copy and paste) |
| `listing/hi-IN/`, `listing/mr-IN/` | The same in Hindi and Marathi | Translations |
| `release-notes/1.0.0.txt` | Release notes in all three languages | Closed testing release |
| `app-icon-files/` | Copies of the app's launcher icon and splash files | Already in `apps/mobile/assets/` |
| `brand/` | The logo: original JPG and a transparent cut-out PNG | Use for anything new (posters, social, invoices) |
| `data-safety.md` | Every answer for the Data safety form | App content › Data safety |
| `closed-testing.md` | Tester plan, invite message, production-access answers | Testing › Closed testing |
| `testers.csv` | Tester list template | Closed testing › Testers |

---

## Step 1. Fix the app before building

These changes avoid two rejections and give the app its real icon.

### 1a. Remove permissions the app doesn't use

`apps/mobile/app.json` currently asks for `FOREGROUND_SERVICE` and `FOREGROUND_SERVICE_MEDIA_PLAYBACK`. Those are for playing audio in the background, which GNG doesn't do. If they stay, Play Console makes you fill a **Foreground service** declaration and upload a video showing background playback, and you can't truthfully show that. The same applies to photo-library permissions: the app only uses the camera.

In `apps/mobile/app.json`, inside `"android"`, replace the `"permissions"` list and add `"blockedPermissions"`:

```json
"permissions": [
  "android.permission.RECORD_AUDIO",
  "android.permission.CAMERA",
  "android.permission.MODIFY_AUDIO_SETTINGS"
],
"blockedPermissions": [
  "android.permission.FOREGROUND_SERVICE",
  "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
  "android.permission.READ_MEDIA_IMAGES",
  "android.permission.READ_MEDIA_VIDEO",
  "android.permission.READ_MEDIA_AUDIO",
  "android.permission.READ_EXTERNAL_STORAGE",
  "android.permission.WRITE_EXTERNAL_STORAGE"
],
```

After building, test the mic and the camera on a real phone once, to confirm nothing needed was blocked.

### 1b. App icon and splash (done)

The GNG Garage logo is already set as the app icon, the Android adaptive icon (white background), the splash screen and the login screen logo, in `apps/mobile/assets/` and `app.json`. `app-icon-files/` holds copies. The Play Store icon in `graphics/app-icon-512.png` uses the same logo, as Google requires the listing icon to match the app.

Run `npm install` once after pulling these changes: the splash screen needs the `expo-splash-screen` package. The splash only shows in a real build (APK/AAB); Expo Go shows the app icon instead.

### 1c. Fill in the website's owner details on the server

The live privacy policy currently shows no owner name or email, and Google checks this. On the server, edit `/home/admin/gnggarage/apps/api/.env` and set:

```
SITE_NAME=GNG Garage
SITE_LEGAL_NAME=Aniket Khillare
SITE_EMAIL=aniketkhillare17@gmail.com
SITE_PHONE=+91 87678 85748
SITE_GRIEVANCE_OFFICER=Aniket Khillare
SITE_ADDRESS=
SITE_JURISDICTION=
```

Restart the API with `pm2 restart gnggarage-api --update-env`, then open the privacy page and check your name and email appear. Leave `SITE_PHONE` empty if you don't want your number on the website. If you add a city to `SITE_JURISDICTION`, the terms will name its courts.

### 1d. Create the reviewer login on the server

Google's reviewers need to get past the login screen. On the server, run once:

```
cd /home/admin/gnggarage && npm run db:seed -w api
```

This creates a demo garage with sample jobs. Anyone can log in to it with **9876543210**. It holds no real customer data.

### 1e. Build the release file

From the project folder on your laptop:

```
npm run mobile:aab
```

This builds an Android App Bundle (`.aab`) on EAS with the production server address. Download the `.aab` from the link EAS prints. EAS keeps the upload key and raises the version code automatically.

Expo SDK 58 targets Android 16 (API 36), which is what Play requires for new apps from 31 August 2026, so no change is needed there.

---

## Step 2. Create the app (your screenshot)

**Home › Create app**

| Field | Enter / choose |
| --- | --- |
| App name | `GNG Garage: Job Card & Billing` (30/30 characters) |
| Package name | `com.jasdigital.gnggarage`, then tap **Check availability** |
| Default language | **English (India) – en-IN** (scroll the list; not United States) |
| App or game | **App** |
| Free or paid | **Free**. This can never be changed to paid later. |
| Declarations | ✓ Developer Program Policies ✓ US export laws (tick every declaration shown) |

Tap **Create app**. Creating the app registers the package name to your developer account. If Play says the name is taken, stop and decide on a new one: it must then also change in `app.json`.

If you prefer the shorter name, `GNG Garage` is fine too. The name can be changed later; the package name cannot.

---

## Step 3. App content (Policy › App content)

Play Console's dashboard shows these as **Set up your app** tasks. Do each one and press **Save**.

### Privacy policy
- Privacy policy URL: `https://gnggarage.jasdigitaltechnologies.com/privacy/`

### App access
- Choose **All or some functionality in my app is restricted**
- **Add instructions**:
  - Name: `Demo garage login`
  - Username: `9876543210`
  - Password: leave empty. If the form needs something, enter `Not required`.
  - Any other information required to access your app:
    ```
    Login uses a mobile number only, with no password or OTP in this test version.
    1. Open the app, choose a language and enter 9876543210, then tap Continue.
    2. You are now in a demo garage with sample job cards.
    3. To test voice: hold the orange mic button and speak, e.g. "MH12 AB 1234 Activa, brake noise, oil change". Release to send, check the card and tap Save. Voice works in English, Hindi and Marathi.
    4. To test without voice: tap "New job (type)" on the Today screen.
    No paid features. No ads.
    ```
- ✓ Tick **Allow Android to use the credentials you provide for performance and app compatibility testing** if shown.

### Ads
- **No, my app does not contain ads**

### Content rating
Start the questionnaire:
- Email address: `aniketkhillare17@gmail.com`
- Category: **All other app types** (not a game, not social, not a reference/news app)
- Answer **No** to every content question: violence, blood, fear, sexual content, nudity, profanity or crude humour, drugs, alcohol, tobacco, gambling or simulated gambling, and hate.
- Does the app let users interact with or share content with other users? **No**. Bills go out through the garage's own WhatsApp; there is no chat or public content inside GNG.
- Does the app share the user's current physical location with other users? **No**
- Does the app let users buy digital goods? **No**
- Is the app a web browser or search engine? **No**
- Save and **Submit**. Expected result: rated for everyone (IARC 3+ / PEGI 3).

### Target audience and content
- Target age groups: tick **18 and over** only
- Could your store listing unintentionally appeal to children? **No**
- Save. With adults only, no Families policy questions follow.

### News apps
- Is your app a news app? **No**

### COVID-19 contact tracing and status apps (if shown)
- **My app is not a publicly available COVID-19 contact tracing or status app**

### Data safety
Fill this in exactly as written in **`data-safety.md`**. It covers every screen of the form, including the delete account URL.

### Government apps
- Is your app developed by or on behalf of a government? **No**

### Financial features
- Tick **My app doesn't provide any financial features**. GNG records the garage's own bills and payments; it doesn't hold money, lend, move money or provide banking.

### Health apps
- Tick **My app does not have any health features**

### Advertising ID
- Does your app use an advertising ID? **No**. GNG has no ads or ad SDKs. If Play later warns that the build contains the AD_ID permission, add `"com.google.android.gms.permission.AD_ID"` to `blockedPermissions` and rebuild.

### Declarations you should NOT see
If **Foreground service permissions** or **Photo and video permissions** appear, the old build still has the permissions from step 1a. Fix `app.json`, rebuild, upload the new `.aab` and remove the old one from the release. Don't fill those forms.

---

## Step 4. Store settings (Grow users › Store presence › Store settings)

| Field | Value |
| --- | --- |
| App or game | App |
| Category | **Business** |
| Tags | Pick up to 5 that match from Google's list, closest to: Business management, Invoicing/Billing, Inventory, Productivity, Small business |
| Email address | `aniketkhillare17@gmail.com` (shown publicly on Play) |
| Phone number | Optional and shown publicly. Leave empty, or add `+91 87678 85748` if you're happy for it to be public. |
| Website | `https://gnggarage.jasdigitaltechnologies.com` |
| External marketing | Leave ticked |

---

## Step 5. Main store listing (Grow users › Store presence › Main store listing)

Default language: English (India).

| Field | Value | Limit |
| --- | --- | --- |
| App name | copy `listing/en-IN/title.txt` | 30 / 30 |
| Short description | copy `listing/en-IN/short-description.txt` | 74 / 80 |
| Full description | copy `listing/en-IN/full-description.txt` | about 2,200 / 4,000 |
| App icon | upload `graphics/app-icon-512.png` | 512 × 512 PNG, under 1 MB |
| Feature graphic | upload `graphics/feature-graphic-1024x500-en.png` | 1024 × 500 PNG |
| Video | leave empty (optional) | |
| Phone screenshots | upload all 8 from `screenshots-en/` in order 01 to 08 | 1080 × 1920; 2 to 8 allowed |
| 7-inch / 10-inch tablet screenshots | leave empty; the app is designed for phones | |
| Chromebook | leave empty | |

Order of screenshots: 01 confirm card, 02 today, 03 job card, 04 bill, 05 udhaar, 06 stock, 07 vehicle history, 08 login.

Press **Save**.

### Translations (same page › Manage translations › Add your own translations)

Add **Hindi – hi-IN** and **Marathi – mr-IN**. For each:

| Field | Hindi (hi-IN) | Marathi (mr-IN) |
| --- | --- | --- |
| App name | `listing/hi-IN/title.txt` | `listing/mr-IN/title.txt` |
| Short description | `listing/hi-IN/short-description.txt` | `listing/mr-IN/short-description.txt` |
| Full description | `listing/hi-IN/full-description.txt` | `listing/mr-IN/full-description.txt` |
| Feature graphic | `feature-graphic-1024x500-hi.png` | `feature-graphic-1024x500-hi.png` |
| Phone screenshots | `screenshots-hi/` 01 to 08 | `screenshots-hi/` 01 to 08 |
| App icon | leave as default | leave as default |

Phones set to Hindi or Marathi then see the listing in their language.

---

## Step 6. Countries and pricing

- **Testing › Closed testing › your track › Countries/regions**: add **India**.
- **Production › Countries/regions** (once production is unlocked): add **India**.
- Pricing (Monetize › Products › App pricing): **Free**.

---

## Step 7. Closed test, 14 days

Follow **`closed-testing.md`**. In short:

1. **Testing › Closed testing › Closed testing - Alpha › Manage track**.
2. **Testers** tab: create an email list `GNG pilot testers` and add at least 12 Gmail addresses (aim for 15 to 20; some always drop out). Feedback URL or email: `aniketkhillare17@gmail.com`. Save.
3. **Releases** tab › **Create new release**:
   - App signing: accept **Google Play App Signing** if asked.
   - App bundles: upload the `.aab` from step 1e.
   - Release name: `1.0.0 (1)` (or whatever Play fills in from the bundle)
   - Release notes: paste the whole of `release-notes/1.0.0.txt`
   - **Next** › fix any errors › **Save** › **Send for review** (or **Start rollout to Closed testing**).
4. Wait for Google's review (often 1 to 3 days, sometimes longer).
5. Once approved, copy the **Join on Android** link from the Testers tab and send it with the message in `closed-testing.md`.
6. Each tester opens the link **signed in with the Gmail you added**, taps **Become a tester**, then installs from Play.
7. The 14-day clock needs **12 or more testers opted in every single day**. Check **Testing › Closed testing › Testers** daily.

Later builds: `npm run mobile:aab`, then **Create new release** on the same track. Once the first release exists, `npm run submit:android` can upload for you, after you add a Google service account key in the EAS dashboard and change `"track"` in `eas.json` from `internal` to `alpha`.

---

## Step 8. Apply for production

After 14 full days with 12 or more opted-in testers, **Dashboard › Apply for production** becomes available. Answer using the drafts in `closed-testing.md`, changed to match what really happened. Google says the review usually takes 7 days or less.

When approved: **Production › Create new release**, choose the same bundle (or a newer one), paste the release notes, add India under Countries/regions, then **Send for review**.

---

## Checklist

- [ ] app.json permissions fixed (1a)
- [ ] Server .env owner details set, privacy page shows name and email (1c)
- [ ] Demo garage seeded on the server; 9876543210 logs in (1d)
- [ ] `.aab` built and tested on a phone: login, mic, camera, WhatsApp share (1e)
- [ ] App created with package `com.jasdigital.gnggarage` (2)
- [ ] Privacy policy, App access, Ads, Content rating, Target audience, News, Data safety, Government, Financial, Health, Advertising ID done (3)
- [ ] Store settings done (4)
- [ ] Main store listing + Hindi + Marathi done (5)
- [ ] India added to countries (6)
- [ ] Closed test approved, 12+ testers opted in, day 1 noted: ______ (7)
- [ ] Day 14 reached, production access requested (8)

## Sources (checked 9 December 2026)

- Closed testing for new personal accounts: https://support.google.com/googleplay/android-developer/answer/14151465
- Target API level: https://support.google.com/googleplay/android-developer/answer/11926878
- Store listing graphics: https://support.google.com/googleplay/android-developer/answer/9866151
- Data safety form: https://support.google.com/googleplay/android-developer/answer/10787469
- Foreground service declarations: https://support.google.com/googleplay/android-developer/answer/13392821
- Package name registration: https://developer.android.com/developer-verification/guides/google-play-console
- Expo: submitting to Google Play: https://docs.expo.dev/submit/android/
