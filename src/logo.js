// Company logo: picked from the gallery, made small (256 px) so it fits in the database and loads fast.
import React from 'react';
import { View, Text, Image, Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';

export async function pickLogo() {
  try {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
    if (r.canceled || !r.assets || !r.assets[0]) return null;
    const a = r.assets[0], small = { resize: { width: 256 } };
    let out = await ImageManipulator.manipulateAsync(a.uri, [small], { format: ImageManipulator.SaveFormat.PNG, base64: true }); // keeps a transparent background
    if (out.base64.length > 250000) out = await ImageManipulator.manipulateAsync(a.uri, [small], { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG, base64: true });
    if (out.base64.length > 250000) { Alert.alert('Logo too big', 'Choose a simpler picture.'); return null; }
    return 'data:image/' + (out.base64.startsWith('iVBOR') ? 'png' : 'jpeg') + ';base64,' + out.base64;
  } catch (e) { Alert.alert('Logo failed', e.message); return null; }
}

// Shows the logo, or the first letters of the company name when there is no logo.
export const Logo = ({ co, s = 48, style }) => {
  const box = { width: s, height: s, borderRadius: s * 0.22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' };
  if (co && co.logo) return <View style={[box, style]}><Image source={{ uri: co.logo }} style={{ width: s * 0.92, height: s * 0.92 }} resizeMode="contain" /></View>;
  const ini = String((co && co.name) || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  return <View style={[box, { backgroundColor: '#d6efe0' }, style]}><Text style={{ color: '#0b4d2c', fontWeight: '800', fontSize: s * 0.38 }}>{ini}</Text></View>;
};
