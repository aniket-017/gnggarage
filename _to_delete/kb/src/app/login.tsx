import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isValidIndianMobile, type Language } from '@gng/shared';
import { KeyboardAwareScroll, useKeyboardHeight } from '@/components/KeyboardAware';
import { Button, ErrorBanner, Field, Segmented } from '@/components/ui';
import { api } from '@/lib/api';
import { dictionaries, languageNames } from '@/lib/i18n';
import { errorText, useSession } from '@/lib/session';
import { colors, radius, space, type } from '@/lib/theme';

/**
 * Version 1: mobile number only, no OTP.
 * Existing number -> straight in. New number -> garage name + owner name.
 */
export default function Login() {
  const { signIn, lang, setLang } = useSession();
  const insets = useSafeAreaInsets();
  const keyboardOpen = useKeyboardHeight() > 0;
  const t = (k: keyof (typeof dictionaries)['en']) => dictionaries[lang][k];
  const [phone, setPhone] = useState('');
  const [step, setStep] = useState<'phone' | 'signup'>('phone');
  const [garageName, setGarageName] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const valid = isValidIndianMobile(phone);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.login({
        phone,
        ...(step === 'signup' ? { garageName: garageName.trim(), name: name.trim() || undefined, language: lang } : {}),
      });
      if (res.needsSignup) {
        setStep('signup');
        return;
      }
      await signIn(res.token, res.user, res.garage);
    } catch (e) {
      setError(errorText(e, (k) => dictionaries[lang][k]));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.navy }} behavior="padding">
      <KeyboardAwareScroll
        contentContainerStyle={[
          styles.wrap,
          keyboardOpen
            ? { justifyContent: 'flex-end', paddingTop: insets.top + space.lg, paddingBottom: space.lg }
            : { paddingTop: insets.top + space.xxl, paddingBottom: insets.bottom + space.xl },
        ]}
      >
        {/* While typing, hide the big logo so the number and the Continue button both fit above the keyboard. */}
        {!keyboardOpen ? <View style={styles.brand}>
          <View style={styles.logo}>
            <Ionicons name="construct" size={36} color={colors.navy} />
          </View>
          <Text style={styles.appName}>{t('appName')}</Text>
          <Text style={styles.tagline}>{t('tagline')}</Text>
        </View> : null}

        <View style={styles.card}>
          <Text style={styles.label}>{t('language')}</Text>
          <Segmented<Language>
            value={lang}
            onChange={(l) => void setLang(l)}
            options={(['hi', 'mr', 'en'] as Language[]).map((l) => ({ value: l, label: languageNames[l] }))}
          />

          {error ? <ErrorBanner text={error} /> : null}

          <Field
            label={t('mobile')}
            value={phone}
            onChangeText={(v) => {
              setPhone(v.replace(/[^\d+ ]/g, ''));
              if (step === 'signup') setStep('phone');
            }}
            keyboardType="phone-pad"
            maxLength={14}
            placeholder="98765 43210"
            style={{ fontSize: 24, fontWeight: '800', letterSpacing: 1.5 }}
            autoFocus
          />

          {step === 'signup' && (
            <View style={{ gap: space.md }}>
              <Text style={styles.signupTitle}>{t('newGarage')}</Text>
              <Field label={t('garageName')} value={garageName} onChangeText={setGarageName} placeholder="Shree Ganesh Auto Garage" />
              <Field label={t('yourName')} value={name} onChangeText={setName} placeholder="Ramesh" />
            </View>
          )}

          <Button
            title={step === 'signup' ? t('startGarage') : t('continue')}
            icon="arrow-forward"
            variant="accent"
            onPress={submit}
            loading={busy}
            disabled={!valid || (step === 'signup' && garageName.trim().length < 2)}
            style={{ minHeight: 60 }}
          />
        </View>
      </KeyboardAwareScroll>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { flexGrow: 1, padding: space.xl, gap: space.xl, justifyContent: 'center' },
  brand: { alignItems: 'center', gap: space.sm },
  logo: { width: 76, height: 76, borderRadius: 24, backgroundColor: colors.amber, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  appName: { color: colors.white, fontSize: type.hero, fontWeight: '900' },
  tagline: { color: '#B8C2D3', fontSize: type.body, textAlign: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: space.xl, gap: space.lg },
  label: { fontSize: type.small, fontWeight: '700', color: colors.textSoft, textTransform: 'uppercase', letterSpacing: 0.5 },
  signupTitle: { fontSize: type.bodyLg, fontWeight: '800', color: colors.text, marginTop: space.sm },
});
