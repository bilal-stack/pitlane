import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { printHtmlOnWeb } from './printWeb';

/**
 * Turns a report into a PDF and opens the share sheet; on the web, the browser's print dialog
 * (where "Save as PDF" is one of the printers). Throws if it cannot.
 */
export async function sharePdf(html: string, title: string): Promise<void> {
  if (Platform.OS === 'web') return printHtmlOnWeb(html);
  const { uri } = await Print.printToFileAsync({ html });
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this phone.');
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: title });
}
