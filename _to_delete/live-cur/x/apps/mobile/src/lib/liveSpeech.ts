/**
 * Live speech-to-text while the mechanic is talking (Android's / iOS's own recogniser).
 *
 * The native module only exists in real builds (APK/AAB, dev builds). In Expo Go it is
 * missing, so everything here returns "not available" and the app falls back to plain
 * audio recording (no live words, same result).
 */
import type { ExpoSpeechRecognitionNativeEventMap, ExpoSpeechRecognitionOptions } from 'expo-speech-recognition';

type Module = {
  start(options: ExpoSpeechRecognitionOptions): void;
  stop(): void;
  abort(): void;
  requestPermissionsAsync(): Promise<{ granted: boolean }>;
  isRecognitionAvailable(): boolean;
  supportsRecording(): boolean;
  addListener<K extends keyof ExpoSpeechRecognitionNativeEventMap>(
    event: K,
    listener: (e: ExpoSpeechRecognitionNativeEventMap[K]) => void,
  ): { remove(): void };
};

let mod: Module | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  mod = require('expo-speech-recognition').ExpoSpeechRecognitionModule as Module;
} catch {
  mod = null; // Expo Go or web: no native module
}

export const speechRecognizer = mod;

export function liveSpeechAvailable(): boolean {
  try {
    return !!mod && mod.isRecognitionAvailable();
  } catch {
    return false;
  }
}

/** Can the recogniser also save the audio (Android 13+, iOS)? */
export function canSaveRecognizedAudio(): boolean {
  try {
    return !!mod && mod.supportsRecording();
  } catch {
    return false;
  }
}
