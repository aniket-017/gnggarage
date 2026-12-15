import { GoogleGenAI } from '@google/genai';
import { AI_INTENTS, AiResult, JOB_STATUSES, type Language } from '@gng/shared';
import { env } from '../env.js';
import { HttpError } from '../services.js';

let client: GoogleGenAI | null = null;
function ai() {
  if (!env.geminiApiKey) throw new HttpError(503, 'GEMINI_API_KEY is not set in apps/api/.env');
  client ??= new GoogleGenAI({ apiKey: env.geminiApiKey });
  return client;
}

const str = { type: ['string', 'null'] };
const num = { type: ['number', 'null'] };

/** JSON schema Gemini must follow. Mirrors AiResult in @gng/shared. */
const responseJsonSchema = {
  type: 'object',
  properties: {
    intent: { type: 'string', enum: [...AI_INTENTS] },
    transcript: { type: 'string', description: 'What was said, written as spoken (Hinglish in Roman script is fine).' },
    plate: { ...str, description: 'Indian registration number, e.g. MH12AB1234' },
    vehicleType: { type: ['string', 'null'], enum: ['2W', '3W', '4W', 'CV', null] },
    make: str,
    model: str,
    customerName: str,
    customerPhone: { ...str, description: '10-digit Indian mobile number' },
    km: { ...num, description: 'Odometer reading in km' },
    complaints: { type: 'array', items: { type: 'string' }, description: 'Problems reported, short English phrases' },
    items: {
      type: 'array',
      description: 'Parts and labour to add to the job',
      items: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ['part', 'labour'] },
          name: { type: 'string' },
          qty: { type: 'number' },
          rate: { ...num, description: 'Price per unit in rupees, only if spoken or printed' },
        },
        required: ['kind', 'name', 'qty', 'rate'],
      },
    },
    stock: {
      type: 'array',
      description: 'Items arriving into stock (purchase / supplier bill)',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          qty: { type: 'number' },
          buyPrice: num,
          sellPrice: num,
        },
        required: ['name', 'qty', 'buyPrice', 'sellPrice'],
      },
    },
    status: { type: ['string', 'null'], enum: [...JOB_STATUSES, null] },
    paymentAmount: num,
    paymentMode: { type: ['string', 'null'], enum: ['cash', 'upi', 'card', 'udhaar', null] },
    expenseAmount: num,
    expenseNote: str,
    reminderMonths: num,
    reminderKm: num,
    uncertain: { type: 'array', items: { type: 'string' }, description: 'Field names you are not sure about' },
    reply: { type: 'string', description: 'One short sentence confirming what you understood, in the user language' },
    speak: { type: 'string', description: 'The same message written to be read aloud by a text-to-speech voice (see SPOKEN REPLY rules)' },
  },
  required: [
    'intent', 'transcript', 'plate', 'vehicleType', 'make', 'model', 'customerName', 'customerPhone', 'km',
    'complaints', 'items', 'stock', 'status', 'paymentAmount', 'paymentMode', 'expenseAmount', 'expenseNote',
    'reminderMonths', 'reminderKm', 'uncertain', 'reply', 'speak',
  ],
};

/** How the spoken reply must be written, per app language. */
const SPEAK_RULES: Record<'hi' | 'mr' | 'en', string> = {
  hi: `- Write in Hindi in Devanagari script only, even for English part names: "ब्रेक शू", "इंजन ऑयल", "लेबर", "बिल". Never Roman letters (they are read wrongly).
- Natural spoken Hindi a mechanic uses: "ठीक है, ब्रेक शू साढ़े तीन सौ रुपये जोड़ दिया।"
- Money as digits followed by रुपये ("350 रुपये"), or as words if natural ("साढ़े तीन सौ रुपये").`,
  mr: `- Write in Marathi in Devanagari script only, even for English part names: "ब्रेक शू", "इंजिन ऑइल", "लेबर", "बिल". Never Roman letters (they are read wrongly).
- Natural spoken Marathi: "ठीक आहे, ब्रेक शू साडेतीनशे रुपये जोडले."
- Money as digits followed by रुपये ("350 रुपये"), or as words if natural ("साडेतीनशे रुपये").`,
  en: `- Plain Indian English, short: "Okay, brake shoe, three hundred fifty rupees, added."
- Money as "<number> rupees", never the ₹ sign.`,
};

export type AiContext = {
  language: Language;
  screen: string;
  openJob?: {
    number: number;
    plate: string;
    vehicle: string;
    customer: string | null;
    status: string;
    items: string[];
  } | null;
  parts: { name: string; aliases: string[]; sellPrice: number }[];
  recentCustomers: string[];
};

const LANG_NAME: Record<Language, string> = { hi: 'Hindi (Hinglish ok)', mr: 'Marathi', en: 'English' };

export type InputKind = 'voice' | 'photo' | 'text';

function systemPrompt(ctx: AiContext, kind: InputKind, hint?: string) {
  const what = kind === 'voice' ? 'voice clip' : kind === 'photo' ? 'photo' : 'speech-to-text transcript of a voice command';
  return `You are the assistant inside a garage management app used by Indian two-wheeler and car mechanics.
You receive one ${what} and must turn it into ONE structured command.
${kind === 'text' ? `The transcript comes from the phone's speech recogniser. It can contain recognition mistakes, and Hindi or Marathi words may be in Devanagari or Roman script. Work out what the mechanic meant. Put the cleaned-up sentence in "transcript".
` : ''}${kind === 'voice' && hint ? `The phone's live speech recogniser heard roughly: "${hint.replace(/"/g, "'")}". Use it as a hint only; when it disagrees with the audio, trust the audio.
` : ''}
The mechanic may speak Hindi, Hinglish, Marathi or English, often mixed, in a noisy garage.
Reply text ("reply") must be in ${LANG_NAME[ctx.language]}, short and friendly, max 15 words. It is shown on screen.

SPOKEN REPLY ("speak") — the phone reads this aloud with a ${ctx.language === 'en' ? 'Indian English' : ctx.language === 'hi' ? 'Hindi' : 'Marathi'} voice, so write it for the ear:
${SPEAK_RULES[ctx.language]}
- Say the key fact back (vehicle, part and amount, or total) so the mechanic can check without looking. Max 15 words, one or two short sentences.
- No symbols or emojis: no ₹, /, ×, *, #, brackets. Number plates as letters and digits separated by spaces ("MH 12 AB 1234").

INTENTS
- new_job: a vehicle has come in. Fill plate, make/model, vehicleType, customer, km, complaints, any items said.
- add_complaint: extra problems for the open job.
- add_items: add parts or labour to the open job ("daal do", "jod do", "add karo", "laga diya").
- set_status: job status change ("kaam shuru", "ready hai", "approve ho gaya", "gaadi de di" = closed).
- make_estimate: wants to send the estimate to the customer.
- make_bill: wants the bill ("bill banao"). Fill paymentAmount/paymentMode if said. "baaki udhaar" means rest is credit.
- record_payment: customer paid old udhaar. Fill customerName, paymentAmount, paymentMode.
- add_stock: parts arrived / supplier bill. Fill stock[].
- add_expense: money spent (chai, rent, bijli, tools). Fill expenseAmount and expenseNote.
- set_reminder: remind the customer for next service. Fill reminderMonths and/or reminderKm ("3000 km baad" -> 3000; "15000 pe" -> 15000).
- find_vehicle: ONLY when they ask to see, open, search or check the history of a vehicle ("dikhao", "kholo", "dhundo", "history", "kab aayi thi") and say no problem or work.
- VEHICLE NUMBER RULE: a vehicle number together with a problem, work, parts, or words like "aayi", "aaya", "aai hai", "aali", "nayi", "new", "job", "kaam", "service" means new_job, not find_vehicle. If only a vehicle number is said: on screen "today" or "home" it is new_job; on screen "vehicles" it is find_vehicle.
- ask_summary: asks about earnings, collection, udhaar ("aaj kitna kamaya", "kitna udhaar baaki hai").
- unknown: cannot understand. Put a polite request to repeat in "reply".

RULES
- Spoken numbers: "saade teen sau" = 350, "dedh hazaar" = 1500, "dhai sau" = 250, "paune do sau" = 175, Marathi "sadetin" = 350, "teen hazaar paach sho" = 3500.
- Plate: uppercase, no spaces, e.g. "em ech baara ae bee baara chautees" -> MH12AB1234. State codes like MH, KA, DL, GJ, UP.
- Labour words: labour, majduri, mehnat, service charge, fitting, kaam ka. Everything else that is a physical item is a part.
- NEVER invent a price. If a rate was not spoken or printed, set rate null (the app uses the stock price).
- Use the garage's parts list below to correct names (e.g. "patti" -> "Brake Pad" if that alias exists).
- Complaints: short English phrases, e.g. "Brake noise", "Engine oil change", "Self start not working".
- Put field names you are unsure about in "uncertain" (e.g. ["plate", "items.0.rate"]).
- All money in rupees as plain numbers.
${kind === 'photo' ? `
PHOTO RULES
- Number plate photo -> intent find_vehicle (or new_job if nothing else is open), fill plate.
- Odometer photo -> intent add_complaint with km filled, complaints empty.
- Supplier bill / purchase invoice -> intent add_stock, fill stock[] with each line (name, qty, buyPrice = unit price).
- Photo of a part or its box -> intent add_items with that part (rate null unless printed MRP; use MRP as rate).
- Handwritten note / parchi -> read it and pick the best intent.` : ''}

CURRENT SCREEN: ${ctx.screen}
${ctx.screen === 'new-job' ? 'The mechanic is filling the NEW JOB form: the intent is always new_job. Fill every field you can hear.\n' : ''}${ctx.openJob ? `OPEN JOB: #${ctx.openJob.number} ${ctx.openJob.plate} ${ctx.openJob.vehicle}, customer ${ctx.openJob.customer ?? 'unknown'}, status ${ctx.openJob.status}. Items so far: ${ctx.openJob.items.join(', ') || 'none'}.
If the clip does not mention another vehicle, it is about this open job.` : 'NO JOB IS OPEN. Talking about a vehicle with complaints means new_job.'}

GARAGE PARTS LIST (name | aliases | sell price):
${ctx.parts.slice(0, 150).map((p) => `${p.name} | ${p.aliases.join(', ')} | ${p.sellPrice}`).join('\n') || '(empty)'}

RECENT CUSTOMERS: ${ctx.recentCustomers.slice(0, 40).join(', ') || '(none)'}`;
}

export async function understand(
  media: { data: Buffer; mimeType: string } | null,
  kind: InputKind,
  ctx: AiContext,
  opts: { text?: string; hint?: string } = {},
): Promise<AiResult> {
  const model = env.geminiModel;
  const started = Date.now();
  console.info('[ai/gemini] generateContent start', {
    kind,
    model,
    mimeType: media?.mimeType ?? null,
    bytes: media?.data.length ?? 0,
    textLen: opts.text?.length ?? 0,
    screen: ctx.screen,
    language: ctx.language,
    hasKey: Boolean(env.geminiApiKey),
  });

  let res;
  try {
    res = await ai().models.generateContent({
      model,
      contents: [
        {
          role: 'user',
          parts: [
            ...(media ? [{ inlineData: { mimeType: media.mimeType, data: media.data.toString('base64') } }] : []),
            {
              text:
                kind === 'voice'
                  ? 'Understand this voice command.'
                  : kind === 'photo'
                    ? 'Understand this photo.'
                    : `Understand this voice command transcript: "${(opts.text ?? '').replace(/"/g, "'")}"`,
            },
          ],
        },
      ],
      config: {
        systemInstruction: systemPrompt(ctx, kind, opts.hint),
        responseMimeType: 'application/json',
        responseJsonSchema,
        temperature: 0.1,
      },
    });
  } catch (err) {
    console.error('[ai/gemini] generateContent threw', {
      kind,
      model,
      ms: Date.now() - started,
      message: err instanceof Error ? err.message : String(err),
      name: err instanceof Error ? err.name : undefined,
    });
    throw err;
  }

  const text = res.text;
  console.info('[ai/gemini] generateContent raw', {
    kind,
    ms: Date.now() - started,
    textLen: text?.length ?? 0,
    preview: text?.slice(0, 200) ?? null,
  });
  if (!text) throw new HttpError(502, 'AI returned nothing. Please try again.');
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    console.error('[ai/gemini] invalid JSON from model', { preview: text.slice(0, 300) });
    throw new HttpError(502, 'AI reply was not valid JSON');
  }
  const parsed = AiResult.safeParse(raw);
  if (!parsed.success) {
    console.error('[ai/gemini] schema mismatch', {
      issues: parsed.error.issues.slice(0, 5),
      raw,
    });
    throw new HttpError(502, 'AI reply did not match the expected format');
  }
  // On the New Job form the answer must be a new job, whatever the model picked.
  if (ctx.screen === 'new-job' && parsed.data.intent !== 'new_job') parsed.data.intent = 'new_job';
  console.info('[ai/gemini] parsed ok', {
    intent: parsed.data.intent,
    transcript: parsed.data.transcript?.slice(0, 80) ?? null,
    ms: Date.now() - started,
  });
  return parsed.data;
}
