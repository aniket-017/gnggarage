import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Alert, Linking } from 'react-native';
import { fileUrl } from './api';

/** Open the bill or estimate PDF in the phone's PDF viewer / browser. */
export async function openPdf(link: string) {
  await Linking.openURL(fileUrl(link));
}

/** Download the PDF and open the share sheet (WhatsApp, Drive, print…). */
export async function sharePdf(link: string, filename: string) {
  if (!(await Sharing.isAvailableAsync())) {
    await openPdf(link);
    return;
  }
  const dest = new File(Paths.cache, filename);
  try {
    if (dest.exists) dest.delete();
    const file = await File.downloadFileAsync(`${fileUrl(link)}&dl=1`, dest);
    await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: filename });
  } catch {
    Alert.alert('PDF', 'Could not download the PDF. Check internet and try again.');
  }
}
