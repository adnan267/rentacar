// Shared look for every screen.
import React from 'react';
import { View, Text, TouchableOpacity, TextInput } from 'react-native';
import { DEVELOPER } from './config';

export let P;
export const applyTheme = dark => {
  P = dark ? { bg: '#0e1511', card: '#17201b', t: '#e8efea', m: '#9aa8a0', l: '#28352d', g: '#2b9460', sel: '#1b3326' }
           : { bg: '#f1f4f2', card: '#fff', t: '#1d2421', m: '#66726c', l: '#e0e7e3', g: '#0b4d2c', sel: '#e6f4ec' };
  return P;
};
applyTheme(false);

export const R = n => 'Rs. ' + Math.round(n).toLocaleString('en-US');
export const Btn = ({ t, onPress, o, light, dis, danger, style }) => (
  <TouchableOpacity disabled={dis} onPress={onPress} style={[{ minHeight: 46, borderRadius: 12, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', opacity: dis ? .5 : 1,
    backgroundColor: light ? '#fff' : o ? P.card : danger ? '#b3261e' : P.g, borderWidth: o ? 1.5 : 0, borderColor: danger ? '#b3261e' : P.g }, style]}>
    <Text style={{ fontWeight: '700', color: light ? '#0b4d2c' : o ? (danger ? '#b3261e' : P.g) : '#fff' }}>{t}</Text></TouchableOpacity>);
export const Card = ({ children, sel, style, onPress }) => { const C = onPress ? TouchableOpacity : View;
  return <C onPress={onPress} style={[{ backgroundColor: sel ? P.sel : P.card, borderColor: sel ? P.g : P.l, borderWidth: sel ? 2 : 1, borderRadius: 16, padding: 14, marginVertical: 6 }, style]}>{children}</C>; };
export const T = ({ children, m, b, big, style }) => <Text style={[{ color: m ? P.m : P.t, fontSize: big ? 26 : m ? 13 : 15, fontWeight: b || big ? '700' : '400' }, big && { color: P.g }, style]}>{children}</Text>;
export const Row = ({ children, style }) => <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, style]}>{children}</View>;
export const Pill = ({ ok }) => <Text style={{ backgroundColor: ok ? P.sel : '#fdecd0', color: ok ? P.g : '#b36b00', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 99, fontSize: 12, fontWeight: '700', overflow: 'hidden' }}>{ok === true ? 'Paid' : ok === false ? 'Pending' : ''}</Text>;
export const Pic = ({ c, s = 56 }) => <View style={{ width: s, height: s * .7, borderRadius: 10, backgroundColor: c, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: P.l }}><Text style={{ fontSize: s * .4 }}>🚗</Text></View>;
export const Err = ({ e }) => e ? <Text style={{ color: '#c0392b', fontSize: 13, marginTop: 4 }}>{e}</Text> : null;
export const Field = ({ label, value, onChange, secure, num, ph, err, auto }) => (<View>
  <T m style={{ marginTop: 12, marginBottom: 4 }}>{label}</T>
  <TextInput value={String(value ?? '')} onChangeText={onChange} secureTextEntry={secure} keyboardType={num ? 'number-pad' : auto === 'email' ? 'email-address' : 'default'}
    autoCapitalize={auto === 'email' || secure ? 'none' : 'sentences'} autoCorrect={false} placeholder={ph} placeholderTextColor={P.m}
    style={{ borderWidth: 1.5, borderColor: err ? '#c0392b' : P.l, borderRadius: 12, padding: 12, color: P.t, backgroundColor: P.card }} />
  <Err e={err} /></View>);
export const Footer = () => <T m style={{ textAlign: 'center', marginTop: 24, marginBottom: 8, fontSize: 12 }}>Developed by {DEVELOPER}</T>;
