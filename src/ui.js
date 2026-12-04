// Shared look for every screen: light theme, red and white.
import React from 'react';
import { View, Text, TouchableOpacity, TextInput, Platform, StatusBar, Image, Linking } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'; // only this icon font goes in the app
import { DEVELOPER, DEVELOPER_SITE, APP_NAME } from './config';
import Constants from 'expo-constants';
// e.g. 1.1.0 (16): the number in brackets is the GitHub build number
export const APP_VERSION = ((Constants.expoConfig && Constants.expoConfig.version) || '1.0.0') + (Constants.nativeBuildVersion ? ' (' + Constants.nativeBuildVersion + ')' : '');
export const DEV_LOGO = require('../assets/xeonnet.png');
export const DEV_LOGO_FULL = require('../assets/xeonnet-full.png');
// Xeon Net mark on a white chip, for the red header
export const DevBadge = ({ s = 34 }) => <View style={{ width: s, height: s, borderRadius: s * 0.25, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Image source={DEV_LOGO} style={{ width: s * 0.86, height: s * 0.86 }} /></View>;

export const RED = '#C62828', DARK_RED = '#B71C1C';
export let P = { bg: '#F4F5F7', card: '#FFFFFF', t: '#1E1E1E', m: '#6E6E73', l: '#E4E4E7', g: RED, sel: '#FDECEC', ok: '#2E7D32', warn: '#B26A00' };
export const applyTheme = () => P; // always light
export const Icon = ({ n, s = 22, c }) => <MaterialCommunityIcons name={n} size={s} color={c || P.g} />;

export const R = n => 'Rs. ' + Math.round(n || 0).toLocaleString('en-US');
export const Btn = ({ t, onPress, o, light, dis, danger, style, icon }) => {
  const fg = light ? RED : o ? (danger ? DARK_RED : RED) : '#fff';
  return (<TouchableOpacity disabled={dis} onPress={onPress} activeOpacity={0.75} style={[{ minHeight: 46, borderRadius: 12, paddingHorizontal: 16, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', opacity: dis ? .5 : 1,
    backgroundColor: light ? '#fff' : o ? P.card : danger ? DARK_RED : RED, borderWidth: o ? 1.5 : 0, borderColor: danger ? DARK_RED : RED }, style]}>
    {icon ? <Icon n={icon} s={18} c={fg} /> : null}<Text style={{ fontWeight: '700', color: fg }}>{t}</Text></TouchableOpacity>);
};
export const Card = ({ children, sel, style, onPress }) => { const C = onPress ? TouchableOpacity : View;
  return <C onPress={onPress} activeOpacity={0.8} style={[{ backgroundColor: sel ? P.sel : P.card, borderColor: sel ? RED : P.l, borderWidth: sel ? 2 : 1, borderRadius: 14, padding: 14, marginVertical: 6,
    shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 }, style]}>{children}</C>; };
export const T = ({ children, m, b, big, style }) => <Text style={[{ color: m ? P.m : P.t, fontSize: big ? 24 : m ? 13 : 15, fontWeight: b || big ? '700' : '400' }, big && { color: RED }, style]}>{children}</Text>;
export const Row = ({ children, style }) => <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, style]}>{children}</View>;
export const Pill = ({ ok, t }) => <Text style={{ backgroundColor: ok ? '#E8F5E9' : '#FFF3E0', color: ok ? P.ok : P.warn, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 99, fontSize: 12, fontWeight: '700', overflow: 'hidden' }}>{t || (ok === true ? 'Paid' : ok === false ? 'Pending' : '')}</Text>;
export const Pic = ({ c, s = 56 }) => <View style={{ width: s, height: s * .7, borderRadius: 10, backgroundColor: P.sel, alignItems: 'center', justifyContent: 'center' }}><Icon n="car-side" s={s * .5} /></View>;
export const Err = ({ e }) => e ? <Text style={{ color: DARK_RED, fontSize: 13, marginTop: 4 }}>{e}</Text> : null;
export const Field = ({ label, value, onChange, secure, num, ph, err, auto, caps }) => (<View>
  <T m style={{ marginTop: 12, marginBottom: 4 }}>{label}</T>
  <TextInput value={String(value ?? '')} onChangeText={onChange} secureTextEntry={secure} keyboardType={num ? 'number-pad' : auto === 'email' ? 'email-address' : auto === 'phone' ? 'phone-pad' : 'default'}
    autoCapitalize={auto === 'email' || secure ? 'none' : caps ? 'characters' : 'sentences'} autoCorrect={false} placeholder={ph} placeholderTextColor="#A1A1AA"
    style={{ borderWidth: 1.5, borderColor: err ? DARK_RED : P.l, borderRadius: 12, padding: 12, color: P.t, backgroundColor: P.card }} />
  <Err e={err} /></View>);
// "Developed by Xeon Net" with logo; tap opens the website.
export const Footer = () => (<TouchableOpacity onPress={() => Linking.openURL(DEVELOPER_SITE).catch(() => {})} activeOpacity={0.7} style={{ alignItems: 'center', marginTop: 24, marginBottom: 8 }}>
  <Row style={{ gap: 8 }}><Image source={DEV_LOGO} style={{ width: 26, height: 26, borderRadius: 6 }} /><Text style={{ color: P.m, fontSize: 12 }}>Developed by <Text style={{ fontWeight: '800', color: P.t }}>{DEVELOPER}</Text></Text></Row>
  <Text style={{ color: RED, fontSize: 12, marginTop: 2, fontWeight: '600' }}>{DEVELOPER_SITE.replace(/^https?:\/\//, '')}</Text>
  <Text style={{ color: P.m, fontSize: 11, marginTop: 2 }}>App version {APP_VERSION}</Text></TouchableOpacity>);
export const Section = ({ t, style }) => <T b style={[{ marginTop: 16, marginBottom: 2, fontSize: 16 }, style]}>{t}</T>;

// Red top bar (like government service apps)
const TOP = Platform.OS === 'ios' ? 44 : 0;
export const Bar = () => <StatusBar barStyle="light-content" backgroundColor={DARK_RED} />;
export const Header = ({ title, sub, onBack, right, children }) => (<View style={{ backgroundColor: RED, paddingTop: TOP + 10, paddingBottom: children ? 18 : 12, paddingHorizontal: 14, borderBottomLeftRadius: children ? 22 : 0, borderBottomRightRadius: children ? 22 : 0 }}>
  <Bar />
  <Row>{onBack ? <TouchableOpacity onPress={onBack} style={{ padding: 4 }}><Icon n="arrow-left" s={26} c="#fff" /></TouchableOpacity> : null}
    <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ color: '#fff', fontSize: 19, fontWeight: '800' }}>{title}</Text>{sub ? <Text numberOfLines={1} style={{ color: '#FFDADA', fontSize: 12 }}>{sub}</Text> : null}</View>{right}</Row>
  {children}</View>);

// Square menu tile with an icon (home grid)
export const Tile = ({ icon, t, onPress, badge }) => (<TouchableOpacity onPress={onPress} activeOpacity={0.8} style={{ width: '31%', aspectRatio: 1, backgroundColor: '#fff', borderRadius: 16, alignItems: 'center', justifyContent: 'center', padding: 6,
  borderWidth: 1, borderColor: P.l, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 }}>
  <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: P.sel, alignItems: 'center', justifyContent: 'center', marginBottom: 6 }}><Icon n={icon} s={28} /></View>
  <Text numberOfLines={2} style={{ fontSize: 12.5, fontWeight: '700', color: P.t, textAlign: 'center' }}>{t}</Text>
  {badge ? <View style={{ position: 'absolute', top: 8, right: 8, backgroundColor: RED, borderRadius: 10, minWidth: 20, paddingHorizontal: 5, alignItems: 'center' }}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{badge}</Text></View> : null}</TouchableOpacity>);
export const Grid = ({ children }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12, marginTop: 12 }}>{children}</View>;

// Bank-style PIN entry: dots and a big number pad.
export function PinPad({ value, len = 4, onChange, onDone, busy }) {
  const press = k => {
    if (busy) return;
    if (k === 'del') return onChange(value.slice(0, -1));
    if (k === 'ok') return value.length >= 4 && onDone && onDone(value);
    if (value.length >= len) return;
    const v = value + k; onChange(v);
    if (v.length === len && onDone) setTimeout(() => onDone(v), 120);
  };
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', len > 4 ? 'ok' : '', '0', 'del'];
  return (<View style={{ alignItems: 'center', marginTop: 8 }}>
    <Row style={{ gap: 18, marginVertical: 18 }}>{Array.from({ length: len }, (_, i) => <View key={i} style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: RED, backgroundColor: i < value.length ? RED : 'transparent' }} />)}</Row>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', width: 288, justifyContent: 'space-between', rowGap: 14 }}>
      {keys.map((k, i) => k === '' ? <View key={i} style={{ width: 84, height: 84 }} /> :
        <TouchableOpacity key={i} onPress={() => press(k)} activeOpacity={0.6} style={{ width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: k === 'del' || k === 'ok' ? 'transparent' : '#fff', borderWidth: k === 'del' || k === 'ok' ? 0 : 1, borderColor: P.l, elevation: k === 'del' || k === 'ok' ? 0 : 1 }}>
          {k === 'del' ? <Icon n="backspace-outline" s={30} c={P.t} /> : k === 'ok' ? <Icon n="check-circle" s={40} /> : <Text style={{ fontSize: 30, fontWeight: '600', color: P.t }}>{k}</Text>}</TouchableOpacity>)}
    </View></View>);
}

// Start screen: shown for a moment while the app opens, so everyone sees who made the app.
const APP_ICON = require('../assets/icon.png');
export const Splash = () => (<View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', zIndex: 200, elevation: 200 }}>
  <StatusBar barStyle="dark-content" backgroundColor="#fff" />
  <Image source={APP_ICON} style={{ width: 96, height: 96, borderRadius: 22 }} />
  <Text style={{ fontSize: 22, fontWeight: '800', color: P.t, marginTop: 12 }}>{APP_NAME}</Text>
  <Text style={{ color: P.m, marginTop: 40 }}>Developed by</Text>
  <Image source={DEV_LOGO_FULL} style={{ width: 210, height: 150, marginTop: 6 }} resizeMode="contain" />
  <Text style={{ color: RED, fontWeight: '700', marginTop: 4 }}>{DEVELOPER_SITE.replace(/^https?:\/\//, '')}</Text></View>);
