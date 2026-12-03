import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

/** Lets the user pick a file and returns its text, or null if they cancelled. */
export async function pickTextFile(): Promise<{ name: string; text: string } | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true, multiple: false });
  if (r.canceled || !r.assets.length) return null;
  const a = r.assets[0];
  const text = Platform.OS === 'web'
    ? await (a.file ? a.file.text() : fetch(a.uri).then((res) => res.text()))
    : await new File(a.uri).text();
  return { name: a.name, text };
}
