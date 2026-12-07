import { Alert, Linking } from 'react-native';

/** Open WhatsApp with a ready message. No paid API needed: the mechanic taps Send. */
export async function openWhatsApp(phone: string | null, text: string) {
  const to = phone ? `91${phone.replace(/\D/g, '').slice(-10)}` : '';
  const url = `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('WhatsApp', 'WhatsApp could not be opened on this phone.');
  }
}
