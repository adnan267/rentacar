// Car videos (condition at handover / return, or any time). Saved ONLY on this phone, never uploaded.
// The user can also copy a video into the phone's gallery.
import React from 'react';
import { View, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library';
import { useVideoPlayer, VideoView } from 'expo-video';

export const VIDEO_DIR = FileSystem.documentDirectory + 'videos/';
const MAX_SECONDS = 120; // keeps files a sensible size
let CO = null;
export const useVideoCompany = co => { CO = co; };
const key = () => 'rcv_' + CO;
const all = async () => JSON.parse((await AsyncStorage.getItem(key())) || '[]');
const put = l => AsyncStorage.setItem(key(), JSON.stringify(l));

export const listVideos = async vehicleId => (await all()).filter(v => !vehicleId || v.vehicleId === vehicleId).sort((a, b) => b.at - a.at);
export const countFor = async bookingId => (await all()).filter(v => v.bookingId === bookingId).length;
export const mb = n => (n / 1048576).toFixed(n > 10485760 ? 0 : 1) + ' MB';

async function keep(r) { // copy into the app's own folder so it stays after the camera/gallery cache is cleared
  if (r.canceled || !r.assets || !r.assets[0]) return null;
  await FileSystem.makeDirectoryAsync(VIDEO_DIR, { intermediates: true }).catch(() => {});
  const to = VIDEO_DIR + Date.now() + '-' + Math.random().toString(36).slice(2, 7) + '.mp4';
  await FileSystem.copyAsync({ from: r.assets[0].uri, to });
  const info = await FileSystem.getInfoAsync(to, { size: true });
  return { uri: to, size: info.size || 0, seconds: r.assets[0].duration ? Math.round(r.assets[0].duration / 1000) : null };
}

export async function saveToGallery(v) {
  try {
    const p = await MediaLibrary.requestPermissionsAsync(true);
    if (!p.granted) { Alert.alert('Permission needed', 'Allow saving to the gallery in the phone settings.'); return false; }
    await MediaLibrary.saveToLibraryAsync(v.uri);
    const l = await all(), x = l.find(y => y.id === v.id); if (x) { x.inGallery = true; await put(l); }
    Alert.alert('Saved', 'The video is now also in the phone gallery.');
    return true;
  } catch (e) { Alert.alert('Not saved', e.message); return false; }
}

// Record (or choose) a video and store it. meta: { vehicleId, car, reg, bookingId, label }
export const addVideo = meta => new Promise(resolve => {
  const done = async r => {
    try {
      const f = await keep(r); if (!f) return resolve(null);
      const v = { id: 'VID' + Date.now(), at: Date.now(), ...meta, ...f, inGallery: false };
      await put([...(await all()), v]);
      Alert.alert('Video saved in the app', 'Also save it in the phone gallery?', [
        { text: 'Only in app', style: 'cancel', onPress: () => resolve(v) },
        { text: 'Save in gallery', onPress: async () => { await saveToGallery(v); resolve(v); } }]);
    } catch (e) { Alert.alert('Video failed', e.message); resolve(null); }
  };
  Alert.alert('Car video', 'Up to ' + MAX_SECONDS / 60 + ' minutes. Walk around the car and show any scratches.', [
    { text: 'Record', onPress: async () => { try { const p = await ImagePicker.requestCameraPermissionsAsync(); if (!p.granted) { Alert.alert('Permission needed', 'Allow camera access in the phone settings.'); return resolve(null); }
      await done(await ImagePicker.launchCameraAsync({ mediaTypes: ['videos'], videoMaxDuration: MAX_SECONDS, quality: 0.7 })); } catch (e) { Alert.alert('Camera failed', e.message); resolve(null); } } },
    { text: 'From gallery', onPress: async () => { try { await done(await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'] })); } catch (e) { Alert.alert('Gallery failed', e.message); resolve(null); } } },
    { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) }], { cancelable: true, onDismiss: () => resolve(null) });
});

// Link videos recorded during a new booking (before it had a number) to the booking.
export async function attach(temp, meta) {
  const l = await all(); let n = 0;
  l.forEach(v => { if (v.temp === temp) { Object.assign(v, meta); delete v.temp; n++; } });
  if (n) await put(l); return n;
}

export async function deleteVideo(v) {
  await FileSystem.deleteAsync(v.uri, { idempotent: true }).catch(() => {});
  await put((await all()).filter(x => x.id !== v.id));
}

export function Player({ uri }) {
  const player = useVideoPlayer(uri, p => { p.play(); });
  return <View style={{ borderRadius: 14, overflow: 'hidden', backgroundColor: '#000' }}>
    <VideoView player={player} style={{ width: '100%', height: 440 }} contentFit="contain" nativeControls allowsFullscreen /></View>;
}
