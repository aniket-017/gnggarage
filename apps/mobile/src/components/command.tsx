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
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert } from 'react-native';
import type { AiResult } from '@gng/shared';
import { api } from '@/lib/api';
import { speechLang } from '@/lib/i18n';
import { errorText, useSession } from '@/lib/session';
import { ConfirmSheet } from './ConfirmSheet';
import { Toast } from './Toast';

type Phase = 'idle' | 'recording' | 'thinking' | 'confirm';

type CommandApi = {
  phase: Phase;
  seconds: number;
  startRecording: () => Promise<void>;
  stopAndSend: () => Promise<void>;
  takePhoto: () => Promise<void>;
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
  const micReady = useRef(false);

  const showToast = useCallback((text: string, kind: 'ok' | 'error' = 'ok') => {
    setToast({ text, kind });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const say = useCallback(
    (text: string) => {
      if (!text) return;
      Speech.stop();
      Speech.speak(text, { language: speechLang[lang], rate: 1.0 });
    },
    [lang],
  );

  const afterApply = useCallback(
    (res: Awaited<ReturnType<typeof api.apply>>, result: AiResult) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      refresh();
      showToast(res.message);
      say(result.reply || res.message);
      if (res.jobId && res.jobId !== activeJobId) router.push(`/job/${res.jobId}`);
      else if (result.intent === 'find_vehicle' && res.vehicleId) router.push(`/vehicle/${res.vehicleId}`);
      else if (result.intent === 'ask_summary') router.navigate('/money');
    },
    [activeJobId, refresh, say, showToast],
  );

  const send = useCallback(
    async (file: { uri: string; mimeType: string; name: string }, kind: 'voice' | 'photo') => {
      setPhase('thinking');
      const jobId = activeJobId;
      console.log('[GNG AI] send start', {
        kind,
        name: file.name,
        mimeType: file.mimeType,
        uriTail: file.uri.slice(-48),
        screen,
        jobId,
      });
      try {
        const { commandId, result } = await api.understand(file, kind, { jobId, screen });
        console.log('[GNG AI] send understood', { commandId, intent: result.intent, reply: result.reply?.slice(0, 80) });
        if (result.intent === 'unknown') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          showToast(result.reply || t('tryAgain'), 'error');
          say(result.reply);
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
      } catch (e) {
        console.warn('[GNG AI] send failed', {
          kind,
          message: e instanceof Error ? e.message : String(e),
        });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        showToast(errorText(e, t), 'error');
        setPhase('idle');
      }
    },
    [activeJobId, afterApply, say, screen, showToast, t],
  );

  const startRecording = useCallback(async () => {
    if (phase !== 'idle') return;
    if (!micReady.current) {
      const { granted } = await AudioModule.requestRecordingPermissionsAsync();
      if (!granted) {
        Alert.alert('Mic', 'Please allow microphone access in Settings.');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      micReady.current = true;
    }
    Speech.stop();
    await recorder.prepareToRecordAsync();
    recorder.record();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    setPhase('recording');
  }, [phase, recorder]);

  const stopAndSend = useCallback(async () => {
    if (phase !== 'recording') return;
    await recorder.stop();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const uri = recorder.uri;
    const ms = recState.durationMillis;
    console.log('[GNG AI] recording stopped', { uri: uri?.slice(-48) ?? null, durationMs: ms });
    if (!uri) {
      console.warn('[GNG AI] recorder.uri missing after stop');
      setPhase('idle');
      return;
    }
    await send({ uri, mimeType: 'audio/mp4', name: 'voice.m4a' }, 'voice');
  }, [phase, recState.durationMillis, recorder, send]);

  // Safety: stop at 60 seconds.
  useEffect(() => {
    if (phase === 'recording' && recState.durationMillis >= MAX_SECONDS * 1000) void stopAndSend();
  }, [phase, recState.durationMillis, stopAndSend]);

  const takePhoto = useCallback(async () => {
    if (phase !== 'idle') return;
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      console.warn('[GNG AI] camera permission denied');
      Alert.alert('Camera', 'Please allow camera access in Settings.');
      return;
    }
    const res = await ImagePicker.launchCameraAsync({ quality: 0.6, allowsEditing: false });
    if (res.canceled || !res.assets?.[0]) {
      console.log('[GNG AI] camera canceled');
      return;
    }
    const a = res.assets[0];
    console.log('[GNG AI] photo captured', {
      mimeType: a.mimeType,
      width: a.width,
      height: a.height,
      fileSize: a.fileSize,
      uriTail: a.uri.slice(-48),
    });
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
    <Ctx.Provider
      value={{ phase, seconds: Math.floor(recState.durationMillis / 1000), startRecording, stopAndSend, takePhoto }}
    >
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
