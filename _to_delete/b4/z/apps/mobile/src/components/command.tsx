import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import * as Speech from 'expo-speech';
import { speak } from '@/lib/voice';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Platform } from 'react-native';
import type { AiResult } from '@gng/shared';
import { api } from '@/lib/api';
import { speechLang } from '@/lib/i18n';
import { canSaveRecognizedAudio, liveSpeechAvailable, speechRecognizer } from '@/lib/liveSpeech';
import { errorText, useSession } from '@/lib/session';
import { ConfirmSheet } from './ConfirmSheet';
import { Toast } from './Toast';

type Phase = 'idle' | 'recording' | 'thinking' | 'confirm';
/** 'live' = phone's speech recogniser (words appear while speaking); 'file' = plain audio recording. */
type Engine = 'live' | 'file';
/** A screen (e.g. New Job) can take over the result to fill its own form instead of the confirm card. */
type FillHandler = (result: AiResult) => void;

type CommandApi = {
  phase: Phase;
  seconds: number;
  /** Words heard so far (live engine only). */
  liveText: string;
  startRecording: () => Promise<void>;
  stopAndSend: () => Promise<void>;
  /** Photo for the AI: from the camera (default) or the gallery. */
  takePhoto: (source?: 'camera' | 'gallery') => Promise<void>;
  registerFill: (handler: FillHandler | null) => void;
};

const Ctx = createContext<CommandApi | null>(null);
const MAX_SECONDS = 60;
/** Read-only commands run straight away, no confirm card needed. */
const NO_CONFIRM = new Set(['ask_summary', 'find_vehicle']);

export function CommandProvider({ children }: { children: ReactNode }) {
  const { t, lang, activeJobId, screen, refresh } = useSession();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recState = useAudioRecorderState(recorder, 250);
  const [phase, setPhase] = useState<Phase>('idle');
  const [pending, setPending] = useState<{ commandId: string; result: AiResult; jobId: string | null } | null>(null);
  const [toast, setToast] = useState<{ text: string; kind: 'ok' | 'error' } | null>(null);
  const [saving, setSaving] = useState(false);
  const [liveText, setLiveText] = useState('');
  const [liveSeconds, setLiveSeconds] = useState(0);
  const micReady = useRef(false);
  const engine = useRef<Engine>('file');
  const liveBroken = useRef(false); // recogniser failed once: use plain recording for the rest of the session
  const fillHandler = useRef<FillHandler | null>(null);
  const phaseRef = useRef<Phase>('idle');
  phaseRef.current = phase;

  // Live recogniser session state
  const finals = useRef<string[]>([]);
  const interim = useRef('');
  const audioUri = useRef<string | null>(null);
  const endWaiter = useRef<(() => void) | null>(null);
  const ended = useRef(false); // recogniser already sent 'end'
  const finishingLive = useRef(false);

  const showToast = useCallback((text: string, kind: 'ok' | 'error' = 'ok') => {
    setToast({ text, kind });
    setTimeout(() => setToast(null), 3500);
  }, []);

  /**
   * Read a reply aloud. Prefer text written for the voice (Devanagari for Hindi/Marathi);
   * Roman-script Hinglish is skipped for Hindi/Marathi voices because they read it wrongly.
   */
  const say = useCallback(
    (...candidates: (string | undefined)[]) => {
      const text = candidates.find((c) => c?.trim() && (lang === 'en' || /[\u0900-\u097F]/.test(c)));
      if (text) void speak(text, lang);
    },
    [lang],
  );

  const registerFill = useCallback((handler: FillHandler | null) => {
    fillHandler.current = handler;
  }, []);

  const afterApply = useCallback(
    (res: Awaited<ReturnType<typeof api.apply>>, result: AiResult) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      refresh();
      showToast(res.message);
      say(res.speak, result.speak, result.reply, res.message);
      if (res.jobId && res.jobId !== activeJobId) router.push(`/job/${res.jobId}`);
      else if (result.intent === 'find_vehicle' && res.vehicleId) router.push(`/vehicle/${res.vehicleId}`);
      else if (result.intent === 'ask_summary') router.navigate('/money');
    },
    [activeJobId, refresh, say, showToast],
  );

  /** What happens once the AI has understood a voice clip, transcript or photo. */
  const handleUnderstood = useCallback(
    async (commandId: string, result: AiResult, jobId: string | null) => {
      console.log('[GNG AI] understood', { commandId, intent: result.intent, reply: result.reply?.slice(0, 80) });
      if (fillHandler.current) {
        // e.g. the New Job form: fill the fields and let the mechanic check them there.
        fillHandler.current(result);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        showToast(t('formFilled'));
        setPhase('idle');
        return;
      }
      if (result.intent === 'unknown') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        showToast(result.reply || t('tryAgain'), 'error');
        say(result.speak, result.reply);
        setPhase('idle');
        return;
      }
      if (NO_CONFIRM.has(result.intent)) {
        const res = await api.apply({ commandId, result, jobId });
        setPhase('idle');
        afterApply(res, result);
        return;
      }
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setPending({ commandId, result, jobId });
      setPhase('confirm');
    },
    [afterApply, say, showToast, t],
  );

  const fail = useCallback(
    (e: unknown, where: string) => {
      console.warn('[GNG AI] failed', { where, message: e instanceof Error ? e.message : String(e) });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showToast(errorText(e, t), 'error');
      setPhase('idle');
    },
    [showToast, t],
  );

  const send = useCallback(
    async (file: { uri: string; mimeType: string; name: string }, kind: 'voice' | 'photo', hint?: string) => {
      setPhase('thinking');
      const jobId = activeJobId;
      console.log('[GNG AI] send start', { kind, name: file.name, mimeType: file.mimeType, screen, jobId, hint: hint?.slice(0, 60) });
      try {
        const { commandId, result } = await api.understand(file, kind, { jobId, screen, hint });
        await handleUnderstood(commandId, result, jobId);
      } catch (e) {
        fail(e, 'send');
      }
    },
    [activeJobId, fail, handleUnderstood, screen],
  );

  const sendText = useCallback(
    async (text: string) => {
      setPhase('thinking');
      const jobId = activeJobId;
      console.log('[GNG AI] send text', { screen, jobId, text: text.slice(0, 80) });
      try {
        const { commandId, result } = await api.understandText(text, { jobId, screen });
        await handleUnderstood(commandId, result, jobId);
      } catch (e) {
        fail(e, 'sendText');
      }
    },
    [activeJobId, fail, handleUnderstood, screen],
  );

  /* ---------- Live recogniser events ---------- */

  const currentText = () => [...finals.current, interim.current].filter(Boolean).join(' ').trim();

  const finishLive = useCallback(async () => {
    if (finishingLive.current) return;
    finishingLive.current = true;
    try {
      // Wait for the recogniser to deliver its last words and close the audio file.
      if (!ended.current) {
        await new Promise<void>((resolve) => {
          endWaiter.current = resolve;
          setTimeout(resolve, 3000);
        });
      }
      endWaiter.current = null;
      const text = currentText();
      const uri = audioUri.current;
      console.log('[GNG AI] live finished', { textLen: text.length, hasAudio: Boolean(uri) });
      if (uri) {
        await send({ uri, mimeType: 'audio/wav', name: 'voice.wav' }, 'voice', text || undefined);
      } else if (text) {
        await sendText(text);
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        showToast(t('noSpeech'), 'error');
        setPhase('idle');
      }
    } finally {
      finishingLive.current = false;
    }
  }, [send, sendText, showToast, t]);

  const finishLiveRef = useRef(finishLive);
  finishLiveRef.current = finishLive;

  useEffect(() => {
    const sr = speechRecognizer;
    if (!sr) return;
    const subs = [
      sr.addListener('result', (e) => {
        const text = e.results[0]?.transcript ?? '';
        if (Platform.OS === 'ios') {
          // iOS sends the whole session's text each time.
          interim.current = text;
          finals.current = [];
        } else if (e.isFinal) {
          if (text) finals.current.push(text);
          interim.current = '';
        } else {
          interim.current = text;
        }
        setLiveText(currentText());
      }),
      sr.addListener('audioend', (e) => {
        if (e.uri) audioUri.current = e.uri;
      }),
      sr.addListener('end', () => {
        ended.current = true;
        if (endWaiter.current) {
          endWaiter.current();
        } else if (engine.current === 'live' && phaseRef.current === 'recording') {
          // The recogniser stopped by itself (silence, older Android): send what we have.
          setPhase('thinking');
          void finishLiveRef.current();
        }
      }),
      sr.addListener('error', (e) => {
        console.warn('[GNG AI] live recogniser error', e.error, e.message);
        if (e.error === 'no-speech' || e.error === 'speech-timeout' || e.error === 'aborted') return; // handled on 'end'
        if (['not-allowed', 'service-not-allowed', 'language-not-supported', 'audio-capture'].includes(e.error)) {
          liveBroken.current = true; // fall back to plain recording from now on
        }
      }),
    ];
    return () => subs.forEach((s) => s.remove());
  }, []);

  /* ---------- Start / stop ---------- */

  const startFileRecording = useCallback(async () => {
    if (!micReady.current) {
      const { granted } = await AudioModule.requestRecordingPermissionsAsync();
      if (!granted) {
        Alert.alert('Mic', 'Please allow microphone access in Settings.');
        return false;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      micReady.current = true;
    }
    await recorder.prepareToRecordAsync();
    recorder.record();
    engine.current = 'file';
    return true;
  }, [recorder]);

  const startLiveRecording = useCallback(async () => {
    const sr = speechRecognizer!;
    const perm = await sr.requestPermissionsAsync();
    if (!perm.granted) return false;
    finals.current = [];
    interim.current = '';
    audioUri.current = null;
    ended.current = false;
    setLiveText('');
    sr.start({
      lang: speechLang[lang],
      interimResults: true,
      continuous: true,
      maxAlternatives: 1,
      androidAudioFocus: true,
      // Android 13+ / iOS: also save the audio, so Gemini can hear it (best accuracy).
      ...(canSaveRecognizedAudio() ? { recordingOptions: { persist: true } } : {}),
    });
    engine.current = 'live';
    return true;
  }, [lang]);

  const startRecording = useCallback(async () => {
    if (phase !== 'idle') return;
    Speech.stop();
    setLiveText('');
    setLiveSeconds(0);
    let started = false;
    if (!liveBroken.current && liveSpeechAvailable()) {
      try {
        started = await startLiveRecording();
      } catch (e) {
        console.warn('[GNG AI] live start failed, using plain recording', e);
        liveBroken.current = true;
      }
    }
    if (!started) started = await startFileRecording();
    if (!started) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    setPhase('recording');
  }, [phase, startFileRecording, startLiveRecording]);

  const stopAndSend = useCallback(async () => {
    if (phase !== 'recording') return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (engine.current === 'live') {
      setPhase('thinking');
      speechRecognizer?.stop();
      await finishLive();
      return;
    }
    await recorder.stop();
    const uri = recorder.uri;
    console.log('[GNG AI] recording stopped', { uri: uri?.slice(-48) ?? null, durationMs: recState.durationMillis });
    if (!uri) {
      setPhase('idle');
      return;
    }
    await send({ uri, mimeType: 'audio/mp4', name: 'voice.m4a' }, 'voice');
  }, [finishLive, phase, recState.durationMillis, recorder, send]);

  // Seconds counter for the live engine (the file recorder has its own).
  useEffect(() => {
    if (phase !== 'recording' || engine.current !== 'live') return;
    const id = setInterval(() => setLiveSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [phase]);

  const seconds = engine.current === 'live' ? liveSeconds : Math.floor(recState.durationMillis / 1000);

  // Safety: stop at 60 seconds.
  useEffect(() => {
    if (phase === 'recording' && seconds >= MAX_SECONDS) void stopAndSend();
  }, [phase, seconds, stopAndSend]);

  const takePhoto = useCallback(async (source: 'camera' | 'gallery' = 'camera') => {
    if (phase !== 'idle') return;
    const perm =
      source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      console.warn('[GNG AI] photo permission denied', source);
      Alert.alert(source === 'camera' ? 'Camera' : 'Gallery', 'Please allow access in Settings.');
      return;
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, allowsEditing: false };
    const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled || !res.assets?.[0]) {
      console.log('[GNG AI] camera canceled');
      return;
    }
    const a = res.assets[0];
    console.log('[GNG AI] photo captured', { mimeType: a.mimeType, width: a.width, height: a.height, fileSize: a.fileSize });
    setLiveText('');
    await send({ uri: a.uri, mimeType: a.mimeType ?? 'image/jpeg', name: a.fileName ?? 'photo.jpg' }, 'photo');
  }, [phase, send]);

  const confirm = useCallback(
    async (edited: AiResult) => {
      if (!pending) return;
      setSaving(true);
      try {
        const res = await api.apply({ commandId: pending.commandId, result: edited, jobId: pending.jobId });
        setPending(null);
        setPhase('idle');
        afterApply(res, edited);
      } catch (e) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        Alert.alert(t('error'), errorText(e, t));
      } finally {
        setSaving(false);
      }
    },
    [afterApply, pending, t],
  );

  const dismiss = useCallback(() => {
    setPending(null);
    setPhase('idle');
  }, []);

  const retry = useCallback(async () => {
    setPending(null);
    setPhase('idle');
    setTimeout(() => void startRecordingRef.current(), 250);
  }, []);
  const startRecordingRef = useRef(startRecording);
  startRecordingRef.current = startRecording;

  return (
    <Ctx.Provider value={{ phase, seconds, liveText, startRecording, stopAndSend, takePhoto, registerFill }}>
      {children}
      <ConfirmSheet
        visible={phase === 'confirm' && !!pending}
        result={pending?.result ?? null}
        saving={saving}
        onSave={confirm}
        onCancel={dismiss}
        onRetry={retry}
      />
      {toast ? <Toast text={toast.text} kind={toast.kind} /> : null}
    </Ctx.Provider>
  );
}

export function useCommand() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useCommand must be inside CommandProvider');
  return c;
}
