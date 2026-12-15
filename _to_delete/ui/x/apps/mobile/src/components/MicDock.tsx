import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSession } from '@/lib/session';
import { colors, font, radius, shadow, space, touch, type } from '@/lib/theme';
import { useCommand } from './command';

const HOLD_MS = 600;

/**
 * The big amber mic and the camera button.
 * Hold the mic to talk and release to send; or tap once to start and tap again to stop.
 */
export function MicDock({ bottom = 0 }: { bottom?: number }) {
  const { t } = useSession();
  const { phase, seconds, liveText, startRecording, stopAndSend, takePhoto } = useCommand();
  const pressedAt = useRef(0);
  const ignoreRelease = useRef(false);
  const pulse = useRef(new Animated.Value(1)).current;

  const recording = phase === 'recording';
  const thinking = phase === 'thinking';

  useEffect(() => {
    if (!recording) {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.18, duration: 600, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [recording, pulse]);

  const onPressIn = () => {
    if (recording) {
      // Tap mode: second tap stops.
      ignoreRelease.current = true;
      void stopAndSend();
      return;
    }
    pressedAt.current = Date.now();
    void startRecording();
  };

  const onPressOut = () => {
    if (ignoreRelease.current) {
      ignoreRelease.current = false;
      return;
    }
    // Held long enough: release sends. A quick tap leaves it recording until the next tap.
    if (Date.now() - pressedAt.current >= HOLD_MS) void stopAndSend();
  };

  const label = thinking ? t('thinking') : recording ? `${t('listening')}  0:${String(seconds).padStart(2, '0')}` : t('holdToSpeak');

  // Live transcript: the words appear while the mechanic is speaking.
  const showBubble = recording || (thinking && liveText.length > 0);

  return (
    <View pointerEvents="box-none" style={[styles.dock, { bottom }]}>
      {showBubble ? (
        <View style={styles.bubble} accessibilityLiveRegion="polite">
          <Ionicons name="mic" size={16} color={colors.amber} style={{ marginTop: 3 }} />
          <Text style={[styles.bubbleText, !liveText && styles.bubbleHint]} numberOfLines={6} ellipsizeMode="head">
            {liveText || t('liveHint')}
          </Text>
        </View>
      ) : null}
      <View style={[styles.labelPill, recording && { backgroundColor: colors.red }]}>
        <Text style={styles.labelText}>{label}</Text>
      </View>
      <View style={styles.row}>
        <Pressable
          onPress={() => void takePhoto()}
          disabled={phase !== 'idle'}
          accessibilityLabel={t('camera')}
          style={({ pressed }) => [styles.camera, pressed && { opacity: 0.8 }, phase !== 'idle' && { opacity: 0.4 }]}
        >
          <Ionicons name="camera" size={26} color={colors.navy} />
        </Pressable>
        <Animated.View style={[styles.halo, recording && { backgroundColor: 'rgba(214,69,69,0.22)' }, { transform: [{ scale: pulse }] }]}>
          <Pressable
            onPressIn={onPressIn}
            onPressOut={onPressOut}
            disabled={thinking}
            accessibilityLabel={t('holdToSpeak')}
            style={[styles.mic, recording && { backgroundColor: colors.red }]}
          >
            {thinking ? (
              <ActivityIndicator color={colors.navy} size="large" />
            ) : (
              <Ionicons name={recording ? 'stop' : 'mic'} size={34} color={recording ? colors.white : colors.navy} />
            )}
          </Pressable>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: { position: 'absolute', right: space.lg, alignItems: 'flex-end', gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  // Soft amber ring around the mic so it reads as the main control.
  halo: { padding: 6, borderRadius: touch.mic, backgroundColor: 'rgba(245,165,36,0.22)' },
  mic: {
    width: touch.mic,
    height: touch.mic,
    borderRadius: touch.mic / 2,
    backgroundColor: colors.amber,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.white,
    ...shadow,
    shadowOpacity: 0.25,
  },
  camera: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
  bubble: {
    flexDirection: 'row',
    gap: space.sm,
    maxWidth: 330,
    minWidth: 220,
    backgroundColor: colors.navy,
    borderRadius: radius.lg,
    borderBottomRightRadius: 6,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    ...shadow,
    shadowOpacity: 0.3,
  },
  bubbleText: { flex: 1, color: colors.white, fontSize: type.bodyLg, lineHeight: 25, ...font.semibold },
  bubbleHint: { color: '#9FAABD', ...font.medium },
  labelPill: { backgroundColor: colors.navy, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 6 },
  labelText: { color: colors.white, fontSize: type.small, ...font.bold },
});
