// Car videos (condition at handover / return, or any time). Saved ONLY on this phone, never uploaded.
// The user can also copy a video into the phone's gallery.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Alert, TouchableOpacity, ActivityIndicator } from 'react-native';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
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

async function keep(uri, seconds) { // copy into the app's own folder so it stays after the camera/gallery cache is cleared
  await FileSystem.makeDirectoryAsync(VIDEO_DIR, { intermediates: true }).catch(() => {});
  const to = VIDEO_DIR + Date.now() + '-' + Math.random().toString(36).slice(2, 7) + '.mp4';
  await FileSystem.copyAsync({ from: uri, to });
  const info = await FileSystem.getInfoAsync(to, { size: true });
  return { uri: to, size: info.size || 0, seconds: seconds || null };
}

export async function saveToGallery(v) {
  try {
    const p = await MediaLibrary.requestPermissionsAsync(true, ['photo', 'video']); // only photos/videos (asking for audio fails on Android 13+)
    if (!p.granted) { Alert.alert('Permission needed', 'Allow saving to the gallery in the phone settings.'); return false; }
    await MediaLibrary.saveToLibraryAsync(v.uri);
    const l = await all(), x = l.find(y => y.id === v.id); if (x) { x.inGallery = true; await put(l); }
    Alert.alert('Saved', 'The video is now also in the phone gallery.');
    return true;
  } catch (e) { Alert.alert('Not saved', e.message); return false; }
}

// Record live (in-app camera) or choose from the gallery, then store it. meta: { vehicleId, car, reg, bookingId, label }
// openRecorder: () => Promise<{ uri, seconds } | null>, shows the <Recorder> screen (see App.js).
export const addVideo = (meta, openRecorder) => new Promise(resolve => {
  const done = async (uri, seconds) => {
    try {
      if (!uri) return resolve(null);
      const f = await keep(uri, seconds);
      const v = { id: 'VID' + Date.now(), at: Date.now(), ...meta, ...f, inGallery: false };
      await put([...(await all()), v]);
      Alert.alert('Video saved in the app', 'Also save it in the phone gallery?', [
        { text: 'Only in app', style: 'cancel', onPress: () => resolve(v) },
        { text: 'Save in gallery', onPress: async () => { await saveToGallery(v); resolve(v); } }]);
    } catch (e) { Alert.alert('Video failed', e.message); resolve(null); }
  };
  Alert.alert('Car video', 'Up to ' + MAX_SECONDS / 60 + ' minutes. Walk around the car and show any scratches.', [
    { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
    { text: 'From gallery', onPress: async () => { try { const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'] });
      if (r.canceled || !r.assets || !r.assets[0]) return resolve(null); await done(r.assets[0].uri, r.assets[0].duration ? Math.round(r.assets[0].duration / 1000) : null); } catch (e) { Alert.alert('Gallery failed', e.message); resolve(null); } } },
    { text: 'Record live', onPress: async () => { const r = await openRecorder(); await done(r && r.uri, r && r.seconds); } }], { cancelable: true, onDismiss: () => resolve(null) });
});

// Full-screen live recorder (back camera, sound, 720p, up to MAX_SECONDS).
export function Recorder({ onDone }) {
  const [cam, askCam] = useCameraPermissions(), [mic, askMic] = useMicrophonePermissions();
  const ref = useRef(null), secs = useRef(0), [ready, setReady] = useState(false), [on, setOn] = useState(false), [sec, setSec] = useState(0);
  useEffect(() => { if (cam && !cam.granted && cam.canAskAgain) askCam(); }, [cam && cam.status]);
  useEffect(() => { if (mic && !mic.granted && mic.canAskAgain) askMic(); }, [mic && mic.status]);
  useEffect(() => { if (!on) return; const t = setInterval(() => { secs.current += 1; setSec(secs.current); }, 1000); return () => clearInterval(t); }, [on]);
  const start = async () => {
    if (!ref.current || !ready || on) return;
    secs.current = 0; setSec(0); setOn(true);
    try { const v = await ref.current.recordAsync({ maxDuration: MAX_SECONDS }); setOn(false); onDone(v && v.uri ? { uri: v.uri, seconds: secs.current } : null); }
    catch (e) { setOn(false); Alert.alert('Recording failed', e.message); }
  };
  const stop = () => { if (ref.current && on) ref.current.stopRecording(); };
  const box = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000', zIndex: 100, elevation: 100 };
  const btn = (t, onPress) => <TouchableOpacity onPress={onPress} style={{ paddingHorizontal: 18, paddingVertical: 12, borderRadius: 12, borderWidth: 1.5, borderColor: '#fff', marginTop: 12 }}><Text style={{ color: '#fff', fontWeight: '700' }}>{t}</Text></TouchableOpacity>;
  if (!cam || !mic) return <View style={[box, { alignItems: 'center', justifyContent: 'center' }]}><ActivityIndicator color="#fff" /></View>;
  if (!cam.granted || !mic.granted) return (<View style={[box, { alignItems: 'center', justifyContent: 'center', padding: 24 }]}>
    <Text style={{ color: '#fff', fontSize: 16, textAlign: 'center' }}>Camera and microphone permission is needed to record the car video.</Text>
    {btn('Allow', async () => { await askCam(); await askMic(); })}{btn('Cancel', () => onDone(null))}
    <Text style={{ color: '#bbb', marginTop: 12, textAlign: 'center' }}>If nothing happens, allow Camera and Microphone for this app in the phone settings.</Text></View>);
  const mm = String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
  return (<View style={box}>
    <CameraView ref={ref} style={{ flex: 1 }} mode="video" facing="back" videoQuality="720p" onCameraReady={() => setReady(true)} onMountError={e => Alert.alert('Camera failed', e.message)} />
    <View style={{ position: 'absolute', top: 40, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18 }}>
      <TouchableOpacity disabled={on} onPress={() => onDone(null)} style={{ opacity: on ? 0.3 : 1, padding: 8 }}><Text style={{ color: '#fff', fontSize: 26 }}>✕</Text></TouchableOpacity>
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 99, paddingHorizontal: 12, paddingVertical: 6 }}>
        {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: '#E53935', marginRight: 8 }} /> : null}
        <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>{on ? mm + ' / 0' + MAX_SECONDS / 60 + ':00' : ready ? 'Ready' : 'Starting camera...'}</Text></View>
      <View style={{ width: 40 }} /></View>
    <View style={{ position: 'absolute', bottom: 40, left: 0, right: 0, alignItems: 'center' }}>
      <Text style={{ color: '#fff', marginBottom: 14, backgroundColor: 'rgba(0,0,0,0.4)', paddingHorizontal: 10, borderRadius: 8 }}>{on ? 'Tap to stop' : 'Tap to start recording'}</Text>
      <TouchableOpacity onPress={on ? stop : start} disabled={!ready} style={{ width: 84, height: 84, borderRadius: 42, borderWidth: 5, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', opacity: ready ? 1 : 0.4 }}>
        <View style={{ width: on ? 34 : 64, height: on ? 34 : 64, borderRadius: on ? 6 : 32, backgroundColor: '#E53935' }} /></TouchableOpacity></View>
  </View>);
}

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
