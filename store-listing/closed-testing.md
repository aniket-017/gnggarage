# Closed testing plan: GNG Garage

New personal developer accounts must run a **closed test with at least 12 testers who stay opted in for 14 days in a row** before production access unlocks. Internal testing and open testing don't count towards this.

## 1. Find testers (aim for 15 to 20)

You need 12 on every single day of the 14, so recruit extra to cover anyone who drops out. The best testers are real users:

| Who | How many | Why |
| --- | --- | --- |
| Pilot garage owners and their mechanics | 5 to 8 | Real feedback, real usage; Google asks about this later |
| Friends and family with Android phones | 5 to 8 | Reliable to stay opted in |
| Colleagues, other developers | 3 to 5 | Good bug reports |

Every tester needs an **Android phone** and a **Gmail address** (the one signed in to their Play Store). Collect them in `testers.csv`.

## 2. Add them in Play Console

**Testing › Closed testing › Closed testing - Alpha › Manage track › Testers**

- Choose **Email lists** › **Create email list**
- List name: `GNG pilot testers`
- Add the emails: copy the Gmail column from `testers.csv` and paste it, separated by commas
- Feedback URL or email address: `aniketkhillare17@gmail.com`
- Save

After Google approves the release, copy the **Join on Android** link from this tab.

## 3. Invite message (WhatsApp)

Send each tester the link. Hinglish:

```
Namaste 🙏 Main GNG Garage app bana raha hoon, garage ke liye: bolkar job card, bill aur udhaar ka hisaab.

Kya aap 2 hafte ke liye tester banenge? Bas yeh karna hai:
1. Yeh link apne phone pe kholo (jis Gmail se Play Store chalta hai): <JOIN LINK>
2. "Become a tester" dabao
3. Play Store se GNG Garage install karo
4. 14 din tak app phone mein rakho, aur hafte mein 2-3 baar kholo

Login ke liye apna mobile number daalo. Jo bhi problem ya idea ho, mujhe WhatsApp karo.
Dhanyavaad!
```

English:

```
Hi! I'm launching GNG Garage, an app that lets garages make job cards and bills by speaking. Could you help as a tester for 2 weeks?
1. Open this link on your Android phone, signed in with the Gmail you gave me: <JOIN LINK>
2. Tap "Become a tester"
3. Install GNG Garage from the Play Store
4. Keep it installed for 14 days and open it 2-3 times a week
Log in with your mobile number. Send me any problems or ideas on WhatsApp. Thank you!
```

## 4. Daily routine for the 14 days

- Check **Testing › Closed testing › Testers** each day: the opted-in count must stay at **12 or more**. If it drops, add and invite a new tester straight away.
- Note day 1 in the checklist in `README.md`. Day 15 is the earliest date to apply.
- Ask 2 or 3 testers each week what they tried and what went wrong. Keep notes; Google asks about them.
- Ship at least one improved build during the test (`npm run mobile:aab`, then a new release on the same track). It shows Google you act on feedback.
- Keep the Play Console notes and tester feedback in one place (a sheet or a WhatsApp group) to answer the questions below.

## 5. Apply for production: draft answers

**Dashboard › Apply for production.** Google asks about your test, your app and how ready it is. Edit these drafts so every sentence is true; vague or invented answers are a common reason for rejection.

**How did you recruit users for your closed test?**
> I invited garage owners and mechanics from our pilot in [city], plus friends and colleagues with Android phones, directly on WhatsApp. [N] people opted in.

**How easy was it to recruit testers?**
> Moderately easy. Garage owners were interested because the app saves them writing bills by hand, but some needed help joining through the Play Store link, so I helped them in person.

**Describe the engagement you received from testers.**
> Testers opened the app several times a week. Pilot garages created about [N] job cards and [N] bills, mostly using voice in Hindi and Marathi. Other testers tried the main flows: login, new job by voice and by typing, bills on WhatsApp, udhaar and stock.

**Provide a summary of the feedback you received and how you acted on it.**
> Feedback: [e.g. some spoken prices were misheard in a noisy workshop; owners wanted the bill PDF; text was too small on one older phone]. Changes: [e.g. improved number recognition and highlighted uncertain fields; larger text on the job card; fixed a crash when the camera permission was denied]. I released [N] updated builds during the test.

**Who is the intended audience of your app?**
> Owners and mechanics of small two-wheeler and car garages in India, usually 1 to 5 people, who keep job cards and bills on paper today. The app is for adults (18+) running a business.

**Describe how your app provides value to users.**
> Garage owners can create job cards, estimates and bills by speaking in Hindi, Marathi or English, or by taking a photo, instead of writing parchis. Totals are calculated automatically, bills go to customers on WhatsApp, and unpaid amounts (udhaar) and stock are tracked without a separate register.

**How many installs do you expect in your first year?**
> Choose the honest range; for a local pilot, 1,000 to 10,000 or fewer.

**What changes did you make to the app based on what you learned during testing?**
> [List 2 to 4 real changes, with the build in which they shipped.]

**How did you decide your app is ready for production?**
> The main flows work reliably for our pilot garages: login, job cards by voice and typing, bills on WhatsApp, udhaar and stock. There were no crashes in the last [N] days of testing according to Play Console's Android vitals, and testers asked to keep using it after the test.

## 6. If Google says no

Google emails the reason. Usually it is too few engaged testers or answers that are too vague. Keep the testers opted in, run the test for another 14 days with real usage, and reapply with specific numbers and changes.
