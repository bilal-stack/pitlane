import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

const TYPES = {
  csv: { mime: 'text/csv', uti: 'public.comma-separated-values-text' },
  json: { mime: 'application/json', uti: 'public.json' },
} as const;

/**
 * Hands a file to the user: a download on the web; on a phone, a file in the app's cache shared
 * through the share sheet (Drive, email, Files...). A file, not text in the share message:
 * Android caps what one share can carry, and a long log or a backup is far over it.
 */
export async function shareFile(name: string, content: string, type: keyof typeof TYPES): Promise<void> {
  const { mime, uti } = TYPES[type];
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const a = document.createElement('a');
    a.href = url; a.download = name; a.click();
    URL.revokeObjectURL(url);
    return;
  }
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(content);
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this phone.');
  await Sharing.shareAsync(file.uri, { mimeType: mime, dialogTitle: name, UTI: uti });
}

export const shareCsv = (name: string, csv: string) => shareFile(name, csv, 'csv');
