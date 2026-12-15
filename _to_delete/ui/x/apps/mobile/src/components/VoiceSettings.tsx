import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Card, SectionTitle, Segmented } from '@/components/ui';
import { useSession } from '@/lib/session';
import { colors, font, radius, space, type } from '@/lib/theme';
import {
  SAMPLE,
  getChosenVoice,
  isVoiceOn,
  openTtsSettings,
  setChosenVoice,
  setVoiceOn,
  speak,
  voicesFor,
  type VoiceOption,
} from '@/lib/voice';

/** Turn the spoken replies on or off and pick the voice for the app language. */
export function VoiceSettings() {
  const { t, lang } = useSession();
  const [on, setOn] = useState(true);
  const [voices, setVoices] = useState<VoiceOption[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  const load = async () => {
    setOn(await isVoiceOn());
    const list = await voicesFor(lang);
    setVoices(list);
    const saved = await getChosenVoice(lang);
    setPicked(list.find((v) => v.id === saved)?.id ?? list[0]?.id ?? null);
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  const choose = async (v: VoiceOption) => {
    setPicked(v.id);
    await setChosenVoice(lang, v.id);
    await speak(SAMPLE[lang], lang, { force: true });
  };

  const usesHindi = lang === 'mr' && !!voices?.length && voices.every((v) => v.language.toLowerCase().startsWith('hi'));

  return (
    <>
      <SectionTitle>{t('appVoice')}</SectionTitle>
      <Segmented<'on' | 'off'>
        value={on ? 'on' : 'off'}
        onChange={(v) => {
          setOn(v === 'on');
          void setVoiceOn(v === 'on');
        }}
        options={[
          { value: 'on', label: t('on') },
          { value: 'off', label: t('off') },
        ]}
      />
      {on && voices ? (
        <Card style={{ gap: space.md }}>
          {voices.length ? (
            <View style={{ gap: space.sm }}>
              <Text style={styles.hint}>{t('voiceHint')}</Text>
              {usesHindi ? <Text style={styles.warn}>{t('mrUsesHindi')}</Text> : null}
              <View style={styles.grid}>
                {voices.slice(0, 8).map((v) => {
                  const sel = v.id === picked;
                  return (
                    <Pressable
                      key={v.id}
                      onPress={() => void choose(v)}
                      style={[styles.voice, sel && styles.voiceOn]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: sel }}
                    >
                      <Ionicons name={sel ? 'volume-high' : 'play-circle-outline'} size={20} color={sel ? colors.white : colors.navy} />
                      <Text style={[styles.voiceText, sel && { color: colors.white }]}>
                        {t('voiceName')} {v.label}
                      </Text>
                      {v.hd ? (
                        <View style={[styles.hd, sel && { backgroundColor: colors.amber }]}>
                          <Text style={styles.hdText}>HD</Text>
                        </View>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
              <Button title={t('installVoice')} icon="download-outline" variant="ghost" compact onPress={() => void openTtsSettings()} />
            </View>
          ) : (
            <View style={{ gap: space.sm }}>
              <Text style={styles.warn}>{t('noVoice')}</Text>
              <Button title={t('installVoice')} icon="download-outline" variant="ghost" compact onPress={() => void openTtsSettings()} />
            </View>
          )}
        </Card>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: type.small, color: colors.textSoft },
  warn: { fontSize: type.small, color: colors.amberDark, ...font.bold },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  voice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 48,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  voiceOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  voiceText: { fontSize: type.body, ...font.bold, color: colors.text },
  hd: { backgroundColor: colors.amberTint, borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 1 },
  hdText: { fontSize: 11, ...font.heavy, color: colors.navy },
});
