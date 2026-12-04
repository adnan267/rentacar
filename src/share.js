// WhatsApp messages, and saving / printing / sending the A4 PDF invoice.
import { Linking, Alert, Platform } from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { APP_NAME, DEVELOPER, DEVELOPER_SITE } from './config';

// 0300-1234567 / +92 300 1234567 / 3001234567 -> 923001234567 (WhatsApp wants the country code, no + or 0)
export const waNumber = m => {
  let d = String(m || '').replace(/\D/g, '');
  if (d.startsWith('0092')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('03')) d = '92' + d.slice(1);
  if (d.length === 10 && d.startsWith('3')) d = '92' + d;
  return /^92\d{10}$/.test(d) ? d : null;
};
export const brandLine = () => '— ' + APP_NAME + ' by ' + DEVELOPER + ' (' + DEVELOPER_SITE.replace(/^https?:\/\//, '') + ')';

// Opens WhatsApp (or WhatsApp Business) with the chat and the text ready; the user presses send.
export async function whatsApp(mobile, text) {
  const n = waNumber(mobile), t = encodeURIComponent(text);
  try { await Linking.openURL('whatsapp://send?' + (n ? 'phone=' + n + '&' : '') + 'text=' + t); return true; } catch (e) {}
  try { await Linking.openURL('https://wa.me/' + (n || '') + '?text=' + t); return true; }
  catch (e) { Alert.alert('WhatsApp not found', 'Install WhatsApp on this phone.'); return false; }
}

// Makes the PDF file with a clear name, e.g. INV-251204-AB12.pdf
export async function pdfFile(html, name) {
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
  const to = FileSystem.cacheDirectory + name + '.pdf';
  await FileSystem.deleteAsync(to, { idempotent: true });
  await FileSystem.moveAsync({ from: uri, to });
  return to;
}
// Share sheet: WhatsApp, email, Drive... (WhatsApp cannot be opened with a file for one chat directly)
export const sendPdf = (uri, title) => Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: title });
// Phone's print screen (a printer, or "Save as PDF"). Prints the same A4 file.
export const printPdf = uri => Print.printAsync({ uri });

// Saves the PDF into a folder the user picks once (e.g. Download/Invoices). The folder is remembered.
const DIR_KEY = 'rc_invoice_dir';
export async function savePdf(uri, name) {
  if (Platform.OS !== 'android') { await sendPdf(uri, name); return true; }
  const SAF = FileSystem.StorageAccessFramework;
  const write = async dir => {
    const f = await SAF.createFileAsync(dir, name, 'application/pdf');
    const b64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
    await FileSystem.writeAsStringAsync(f, b64, { encoding: FileSystem.EncodingType.Base64 });
  };
  const dir = await AsyncStorage.getItem(DIR_KEY);
  if (dir) { try { await write(dir); Alert.alert('Saved', name + '.pdf is saved in your invoices folder.'); return true; } catch (e) { await AsyncStorage.removeItem(DIR_KEY); } }
  const ok = await new Promise(res => Alert.alert('Choose a folder', 'Pick the folder for invoices, for example make a folder "Invoices" in Download and tap "Use this folder". This is asked only once.',
    [{ text: 'Cancel', style: 'cancel', onPress: () => res(false) }, { text: 'Choose folder', onPress: () => res(true) }], { cancelable: true, onDismiss: () => res(false) }));
  if (!ok) return false;
  const p = await SAF.requestDirectoryPermissionsAsync();
  if (!p.granted) return false;
  await write(p.directoryUri);
  await AsyncStorage.setItem(DIR_KEY, p.directoryUri);
  Alert.alert('Saved', name + '.pdf is saved. Next invoices go to the same folder.');
  return true;
}
