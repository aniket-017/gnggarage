import { Stack } from 'expo-router';
import { useState } from 'react';
import { Image, Linking, StyleSheet, Text, View } from 'react-native';
import type { Language } from '@gng/shared';
import { KeyboardScreen } from '@/components/KeyboardAware';
import { VoiceSettings } from '@/components/VoiceSettings';
import { Button, Card, ErrorBanner, Field, ListRow, SectionTitle, Segmented } from '@/components/ui';
import { fileUrl, getApiUrl, getServerUrl, api } from '@/lib/api';
import { languageNames } from '@/lib/i18n';
import { pickPhoto } from '@/lib/photos';
import { errorText, useSession } from '@/lib/session';
import { colors, radius, space, type } from '@/lib/theme';

export default function Settings() {
  const { t, lang, setLang, garage, setGarage, user, signOut } = useSession();
  const [f, setF] = useState({
    name: garage?.name ?? '',
    address: garage?.address ?? '',
    gstin: garage?.gstin ?? '',
    ownerName: user?.name ?? '',
    labourGst: String(garage?.labourGstRate ?? 18),
  });
  const [logoBusy, setLogoBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const { garage: g } = await api.updateGarage({
        name: f.name,
        address: f.address || null,
        gstin: f.gstin || null,
        ownerName: f.ownerName,
        labourGstRate: Math.min(28, Number(f.labourGst) || 0),
      });
      setGarage(g);
      setMsg('✓');
    } catch (e) {
      setMsg(errorText(e, t));
    } finally {
      setBusy(false);
    }
  };

  const changeLogo = async () => {
    const uri = await pickPhoto('gallery', { png: true });
    if (!uri) return;
    setLogoBusy(true);
    setMsg(null);
    try {
      const { garage: g } = await api.uploadLogo(uri);
      setGarage(g);
    } catch (e) {
      setMsg(errorText(e, t));
    } finally {
      setLogoBusy(false);
    }
  };

  const removeLogo = async () => {
    setLogoBusy(true);
    try {
      const { garage: g } = await api.deleteLogo();
      setGarage(g);
    } catch (e) {
      setMsg(errorText(e, t));
    } finally {
      setLogoBusy(false);
    }
  };

  return (
    <KeyboardScreen style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 60 }}>
      <Stack.Screen options={{ title: t('settings') }} />
      <SectionTitle>{t('language')}</SectionTitle>
      <Segmented<Language>
        value={lang}
        onChange={(l) => void setLang(l)}
        options={(['hi', 'mr', 'en'] as Language[]).map((l) => ({ value: l, label: languageNames[l] }))}
      />

      <VoiceSettings />
      <SectionTitle>{t('garageName')}</SectionTitle>
      <Card style={styles.group}>
        {msg && msg !== '✓' ? <ErrorBanner text={msg} /> : null}
        <Field label={t('garageName')} value={f.name} onChangeText={(v) => setF({ ...f, name: v })} />
        <Field label={t('yourName')} value={f.ownerName} onChangeText={(v) => setF({ ...f, ownerName: v })} />
        <Field label={t('address')} value={f.address} onChangeText={(v) => setF({ ...f, address: v })} />
        <Field label="GSTIN" value={f.gstin} onChangeText={(v) => setF({ ...f, gstin: v.toUpperCase() })} autoCapitalize="characters" />
        {f.gstin.trim() ? (
          <>
            <Field
              label={t('labourGst')}
              keyboardType="number-pad"
              value={f.labourGst}
              onChangeText={(v) => setF({ ...f, labourGst: v.replace(/\D/g, '') })}
            />
            <Text style={styles.hint}>{t('labourGstHint')}</Text>
          </>
        ) : null}
        <Button title={msg === '✓' ? '✓ ' + t('save') : t('save')} icon="save" variant="accent" loading={busy} onPress={save} />
      </Card>

      <SectionTitle>{t('logo')}</SectionTitle>
      <Card style={styles.logoRow}>
        <View style={styles.logoBox}>
          {garage?.logoUrl ? (
            <Image source={{ uri: fileUrl(garage.logoUrl) }} style={{ width: 88, height: 88 }} resizeMode="contain" />
          ) : (
            <Text style={styles.hint}>—</Text>
          )}
        </View>
        <View style={{ flex: 1, gap: space.sm }}>
          <Button
            title={t('chooseLogo')}
            icon="image-outline"
            variant="ghost"
            compact
            loading={logoBusy}
            onPress={() => void changeLogo()}
          />
          {garage?.logoUrl ? (
            <Button title={t('remove')} icon="trash-outline" variant="ghost" compact onPress={() => void removeLogo()} />
          ) : null}
        </View>
      </Card>

      <Card style={{ paddingVertical: space.xs, marginTop: space.md }}>
        <ListRow
          icon="shield-checkmark-outline"
          label="Privacy policy"
          onPress={() => void Linking.openURL(`${getServerUrl()}/privacy/`)}
        />
        <ListRow icon="document-text-outline" label="Terms of service" onPress={() => void Linking.openURL(`${getServerUrl()}/terms/`)} />
        <ListRow
          icon="trash-outline"
          label="Delete account"
          danger
          last
          onPress={() => void Linking.openURL(`${getServerUrl()}/delete-account/`)}
        />
      </Card>
      <Button title={t('logout')} icon="log-out-outline" variant="danger" onPress={() => void signOut()} />
      <Text style={{ color: colors.textFaint, fontSize: type.small, textAlign: 'center' }}>
        {user?.phone} · {getApiUrl()}
      </Text>
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: type.small, color: colors.textSoft, marginTop: -space.sm },
  group: { gap: space.lg },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  logoBox: { width: 104, height: 104, borderRadius: radius.md, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
});
