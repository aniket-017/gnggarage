import { Stack } from 'expo-router';
import { useState } from 'react';
import { Linking, Text } from 'react-native';
import type { Language } from '@gng/shared';
import { KeyboardScreen } from '@/components/KeyboardAware';
import { Button, ErrorBanner, Field, SectionTitle, Segmented } from '@/components/ui';
import { getApiUrl, getServerUrl, api } from '@/lib/api';
import { languageNames } from '@/lib/i18n';
import { errorText, useSession } from '@/lib/session';
import { colors, space, type } from '@/lib/theme';

export default function Settings() {
  const { t, lang, setLang, garage, user, signOut } = useSession();
  const [f, setF] = useState({ name: garage?.name ?? '', address: garage?.address ?? '', gstin: garage?.gstin ?? '', ownerName: user?.name ?? '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await api.updateGarage({ name: f.name, address: f.address || null, gstin: f.gstin || null, ownerName: f.ownerName });
      setMsg('✓');
    } catch (e) {
      setMsg(errorText(e, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardScreen style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 60 }}>
      <Stack.Screen options={{ title: t('settings') }} />
      <SectionTitle>{t('language')}</SectionTitle>
      <Segmented<Language> value={lang} onChange={(l) => void setLang(l)} options={(['hi', 'mr', 'en'] as Language[]).map((l) => ({ value: l, label: languageNames[l] }))} />
      <SectionTitle>{t('garageName')}</SectionTitle>
      {msg && msg !== '✓' ? <ErrorBanner text={msg} /> : null}
      <Field label={t('garageName')} value={f.name} onChangeText={(v) => setF({ ...f, name: v })} />
      <Field label={t('yourName')} value={f.ownerName} onChangeText={(v) => setF({ ...f, ownerName: v })} />
      <Field label="Address" value={f.address} onChangeText={(v) => setF({ ...f, address: v })} />
      <Field label="GSTIN" value={f.gstin} onChangeText={(v) => setF({ ...f, gstin: v.toUpperCase() })} autoCapitalize="characters" />
      <Button title={msg === '✓' ? '✓ ' + t('save') : t('save')} icon="save" variant="accent" loading={busy} onPress={save} />
      <Button title="Privacy policy" icon="shield-checkmark-outline" variant="ghost" onPress={() => Linking.openURL(`${getServerUrl()}/privacy/`)} />
      <Button title="Terms of service" icon="document-text-outline" variant="ghost" onPress={() => Linking.openURL(`${getServerUrl()}/terms/`)} />
      <Button title={t('logout')} icon="log-out-outline" variant="danger" onPress={() => void signOut()} />
      <Button title="Delete account" icon="trash-outline" variant="ghost" onPress={() => Linking.openURL(`${getServerUrl()}/delete-account/`)} />
      <Text style={{ color: colors.textFaint, fontSize: type.small, textAlign: 'center' }}>
        {user?.phone} · {getApiUrl()}
      </Text>
    </KeyboardScreen>
  );
}
