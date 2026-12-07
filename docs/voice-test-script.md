# Week-2 voice test script

Goal: decide whether voice is good enough to be the main way in. Record each line **inside a real garage** (compressor on, traffic outside), from 3–5 mechanics, in their own words. Don't read the lines out exactly; say the same thing naturally.

For each clip, note on a sheet: mechanic, language, what the confirm card showed, and the result:

- **Right**: saved with no change
- **One fix**: one field corrected
- **Wrong**: wrong intent, or two or more fields fixed

Go/no-go: if most clips are Right or One fix, voice stays primary. If not, make photo and tap the main way in, with voice as an extra.

## Clips (about 25 per mechanic)

| # | Situation | Example (Hinglish) | Expected intent |
| --- | --- | --- | --- |
| 1 | New bike | "MH12 AB 1234 Activa, brake se awaaz aa rahi hai, oil change bhi karna hai" | new_job |
| 2 | New bike with customer | "Pulsar MH14 CX 9087, Patil saheb ki, number 98900 11122, clutch hard hai" | new_job |
| 3 | New car | "Swift MH12 KL 4455, AC thanda nahi kar raha, 45 hazaar km" | new_job |
| 4 | Marathi | "MH12 XY 5678 Jupiter, self start hot nahi" | new_job |
| 5 | Add parts | "Brake shoe saade teen sau, labour do sau daal do" | add_items |
| 6 | Part by alias | "Patti badli, chaar sau assi" | add_items |
| 7 | Part, no price | "Ek plug laga diya" | add_items (rate from stock) |
| 8 | Two of same | "Do engine oil ke dabbe" | add_items, qty 2 |
| 9 | Extra complaint | "Aur headlight bhi nahi jal rahi" | add_complaint |
| 10 | Odometer | "Meter pe atharah hazaar chaar sau" | add_complaint, km 18400 |
| 11 | Status | "Kaam shuru kar diya" | set_status in_progress |
| 12 | Status | "Gaadi ready hai" | set_status ready |
| 13 | Estimate | "Estimate bhej do" | make_estimate |
| 14 | Bill, full cash | "Bill bana do, cash mila" | make_bill |
| 15 | Bill, part udhaar | "Bill banao, paanch sau UPI se, baaki udhaar" | make_bill, 500 upi |
| 16 | Udhaar paid | "Sharma ji ne teen sau diye" | record_payment |
| 17 | Stock in | "Engine oil ke dus dabbe aaye, teen sau tees ka ek" | add_stock |
| 18 | Expense | "Chai ka sau rupaye kharcha" | add_expense |
| 19 | Reminder | "Teen mahine baad yaad dilana" | set_reminder |
| 20 | Find | "MH12 AB 1234 dikhao" | find_vehicle |
| 21 | Summary | "Aaj kitna kamaya?" | ask_summary |
| 22 | Summary | "Kitna udhaar baaki hai?" | ask_summary |
| 23 | Noise | Any line said with the compressor running | — |
| 24 | Far away | Any line said from 1 m away | — |
| 25 | Mixed | "Oil change, filter, aur washing, total aath sau" | add_items |

## Photos (10 per mechanic)

Number plate (day, night, dirty plate), odometer, supplier bill (printed, handwritten), part box with MRP, a page from the old register.
