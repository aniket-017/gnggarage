import * as Speech from 'expo-speech';
import { Linking, Platform } from 'react-native';
import type { Language } from '@gng/shared';
import { speechLang } from './i18n';
import { storage } from './storage';

/**
 * The app's spoken replies. Picks the best installed voice for the app language
 * (or the one chosen in Settings), cleans text so the voice doesn't read symbols,
 * and can be switched off.
 */

const ON_KEY = 'gng.voice.on';
const voiceKey = (lang: Language) => `gng.voice.id.${lang}`;

let enabled: boolean | null = null;
let cache: Speech.Voice[] | null = null;
const chosen: Partial<Record<Language, string | null>> = {};

export type VoiceOption = { id: string; language: string; label: string; hd: boolean };

const norm = (l: string) => l.toLowerCase().replace('_', '-');

async function allVoices() {
  if (cache && cache.length) return cache;
  try {
    cache = await Speech.getAvailableVoicesAsync();
  } catch {
    cache = [];
  }
  return cache;
}

function isHd(v: Speech.Voice) {
  return v.quality === Speech.VoiceQuality.Enhanced || /network|premium|enhanced/i.test(v.identifier);
}

/** Voices that can read this language, best first. Marathi falls back to Hindi voices (same script). */
export async function voicesFor(lang: Language): Promise<VoiceOption[]> {
  const voices = await allVoices();
  const match = (prefix: string) => voices.filter((v) => norm(v.language).startsWith(prefix));
  let list = lang === 'en' ? match('en-in') : match(lang);
  if (lang === 'en' && !list.length) list = match('en');
  if (lang === 'mr' && !list.length) list = match('hi');
  const sorted = [...list].sort((a, b) => Number(isHd(b)) - Number(isHd(a)) || a.identifier.localeCompare(b.identifier));
  return sorted.map((v, i) => ({
    id: v.identifier,
    language: v.language,
    label: `${String.fromCharCode(65 + (i % 26))}`,
    hd: isHd(v),
  }));
}

export async function isVoiceOn() {
  if (enabled == null) enabled = (await storage.get(ON_KEY)) !== '0';
  return enabled;
}

export async function setVoiceOn(on: boolean) {
  enabled = on;
  if (!on) Speech.stop();
  await storage.set(ON_KEY, on ? '1' : '0');
}

export async function getChosenVoice(lang: Language) {
  if (!(lang in chosen)) chosen[lang] = await storage.get(voiceKey(lang));
  return chosen[lang] ?? null;
}

export async function setChosenVoice(lang: Language, id: string) {
  chosen[lang] = id;
  await storage.set(voiceKey(lang), id);
}

/** Make text safe to read aloud: no symbols, emojis or markdown. */
export function cleanForSpeech(text: string, lang: Language) {
  const rupee = lang === 'en' ? ' rupees' : ' रुपये';
  return text
    .replace(/₹\s?([\d,]+)/g, (_, n: string) => `${n.replace(/,/g, '')}${rupee}`)
    .replace(/₹/g, rupee)
    .replace(/(\d),(?=\d)/g, '$1')
    .replace(/[*_#~`|<>[\]{}]/g, ' ')
    .replace(/\//g, ' ')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Say a line in the app language. Does nothing when voice is off or the text is empty. */
export async function speak(text: string, lang: Language, opts: { force?: boolean } = {}) {
  if (!text?.trim()) return;
  if (!opts.force && !(await isVoiceOn())) return;
  const options = await voicesFor(lang);
  const saved = await getChosenVoice(lang);
  const voice = options.find((v) => v.id === saved) ?? options[0];
  Speech.stop();
  Speech.speak(cleanForSpeech(text, lang), {
    language: voice?.language ?? speechLang[lang],
    voice: voice?.id,
    rate: 0.92,
    pitch: 1.0,
  });
}

/** A sample line to try a voice in Settings. */
export const SAMPLE: Record<Language, string> = {
  hi: 'ठीक है, ब्रेक शू 350 रुपये जोड़ दिया।',
  mr: 'ठीक आहे, ब्रेक शू 350 रुपये जोडले.',
  en: 'Okay, brake shoe, 350 rupees, added.',
};

/** Android: open the phone's text-to-speech settings to install a voice. */
export async function openTtsSettings() {
  if (Platform.OS !== 'android') return Linking.openSettings();
  try {
    await Linking.sendIntent('com.android.settings.TTS_SETTINGS');
  } catch {
    await Linking.openSettings();
  }
}
