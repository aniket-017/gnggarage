# Data safety form: GNG Garage

**Policy › App content › Data safety › Start.** The answers below match what the app and server actually do today (see the privacy policy). If you add analytics, crash reporting (Sentry, Expo Observe), ads or any other SDK later, update this form before releasing that version.

Two facts drive most answers:

- **Google Gemini and your hosting are service providers.** They process data only on your behalf, so under Google's definition sending data to them is **not sharing**.
- **Voice clips and photos are processed ephemerally.** The server sends them to Gemini, keeps the text result, and doesn't store the audio or image file.

---

## Screen 1: Overview
Read and tap **Next**.

## Screen 2: Data collection and security

| Question | Answer |
| --- | --- |
| Does your app collect or share any of the required user data types? | **Yes** |
| Is all of the user data collected by your app encrypted in transit? | **Yes** (all traffic goes over HTTPS) |
| Which of the following methods of account creation does your app support? | **Other**. Describe: `Users sign up with their mobile number.` |
| Delete account URL | `https://gnggarage.jasdigitaltechnologies.com/delete-account/` |
| Do you provide a way for users to request that some or all of their data is deleted, without requiring them to delete their account? | **Yes**. URL: `https://gnggarage.jasdigitaltechnologies.com/contact/` |
| Has your app successfully completed an independent security review (MASA)? | **No** |

## Screen 3: Data types

Tick **only** these:

| Category | Data type | Tick |
| --- | --- | --- |
| Personal info | Name | ✓ |
| Personal info | Phone number | ✓ |
| Personal info | Address | ✓ |
| Personal info | Other info | ✓ (GSTIN, garage name) |
| Financial info | Other financial info | ✓ (bills, payments, udhaar records) |
| Photos and videos | Photos | ✓ |
| Audio | Voice or sound recordings | ✓ |
| App activity | Other user-generated content | ✓ (job cards, complaints, voice transcripts) |

Leave everything else unticked: Location, Email address, User IDs, Race and ethnicity, Political or religious beliefs, Sexual orientation, Purchase history, Credit score, User payment info, Health and fitness, Messages, Videos, Music files, Other audio files, Files and docs, Calendar, Contacts, App interactions, In-app search history, Installed apps, Web browsing, App info and performance, Device or other IDs.

Contacts stays unticked: GNG never reads the phone's contact list. Customer numbers are typed or spoken by the garage.

## Screen 4: Data usage and handling (one card per data type)

For every type, answer **Collected = Yes**, **Shared = No**.

| Data type | Processed ephemerally? | Required or optional? | Purposes (tick) |
| --- | --- | --- | --- |
| Name | No | **Users can choose** | App functionality, Account management |
| Phone number | No | **Required** | App functionality, Account management |
| Address | No | **Users can choose** | App functionality |
| Other info | No | **Users can choose** | App functionality |
| Other financial info | No | **Users can choose** | App functionality |
| Photos | **Yes** | **Users can choose** | App functionality |
| Voice or sound recordings | **Yes** | **Users can choose** | App functionality |
| Other user-generated content | No | **Required** | App functionality, Analytics |

Why these answers:

- **Phone number is required**: it is the login.
- **Photos and voice are optional**: everything can also be typed.
- **Other user-generated content includes Analytics** because voice transcripts and corrections are kept to measure and improve accuracy. That is what Google means by Analytics.
- **Never tick** Advertising or marketing, Personalisation, or Fraud prevention: GNG doesn't use data for those.

## Screen 5: Preview
Check the summary reads: data collected but **not shared**, **encrypted in transit**, and **you can request data deletion**. Then **Save** and **Submit**.

---

## Keep these in sync

| If you change… | …then update |
| --- | --- |
| Add OTP or SMS login | Account creation method on screen 2 |
| Start storing audio or photo files | Set "Processed ephemerally" to No for that type |
| Add crash reporting or analytics SDK | Tick App info and performance › Crash logs / Diagnostics |
| Add ads or an ad SDK | Ads declaration, Advertising ID, and the Data safety purposes |
| Read the phone's contacts | Tick Contacts |
| Change what the privacy policy says | Make the form match the policy |
