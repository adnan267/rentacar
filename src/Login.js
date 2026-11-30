import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, Alert, ActivityIndicator, TouchableOpacity } from 'react-native';
import * as auth from './auth';
import { P, Btn, Card, T, Row, Field, Err, Footer } from './ui';
import { APP_NAME, DEVELOPER } from './config';
import { Logo } from './logo';

const roleName = r => ({ super: DEVELOPER + ' admin', owner: 'Owner', staff: 'Staff' }[r] || r);

export default function Login({ onUnlocked }) {
  const [accs, setAccs] = useState(null), [mode, setMode] = useState('list'), [sel, setSel] = useState(null);
  const [f, setF] = useState({ email: '', password: '', pin: '', pin2: '' }), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [pending, setPending] = useState(null);
  const reload = async () => { const l = await auth.listAccounts(); setAccs(l); if (!l.length) setMode('login'); };
  useEffect(() => { reload(); }, []);
  const set = k => v => setF({ ...f, [k]: v });
  const run = async fn => { setErr(''); setBusy(true); try { await fn(); } catch (e) { setErr(e.message); if (e instanceof auth.Blocked) { setF({ ...f, pin: '' }); await reload(); setMode('login'); } } setBusy(false); };

  const login = () => run(async () => {
    if (!f.email.trim() || !f.password) throw new Error('Enter your email and password.');
    const p = await auth.loginOnline(f.email, f.password); setPending(p); setF({ ...f, password: '', pin: '', pin2: '' }); setMode('setpin');
  });
  const savePin = () => run(async () => {
    if (!/^\d{4,6}$/.test(f.pin)) throw new Error('PIN must be 4 to 6 digits.');
    if (f.pin !== f.pin2) throw new Error('The two PINs do not match.');
    const a = await auth.setPin(pending, f.pin); setPending(null); setF({ email: '', password: '', pin: '', pin2: '' }); onUnlocked(a, true);
  });
  const unlock = () => run(async () => {
    const r = await auth.unlock(sel.userId, f.pin); setF({ ...f, pin: '' }); onUnlocked(r.account, r.online);
  });
  const remove = a => Alert.alert('Remove this login?', a.email + ' will need the email, password and internet to log in again on this phone. Company data on the phone is kept.', [
    { text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: async () => { await auth.forget(a.userId); setSel(null); setMode('list'); reload(); } }]);
  const cancelPending = async () => { await auth.lock(); setPending(null); setMode(accs && accs.length ? 'list' : 'login'); };

  if (!accs) return <ActivityIndicator style={{ marginTop: 80 }} color={P.g} size="large" />;
  return (<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, paddingTop: 30 }}>
    <View style={{ backgroundColor: '#0f6b3a', borderRadius: 20, padding: 22, marginBottom: 8 }}>
      <Text style={{ color: '#fff', fontSize: 26, fontWeight: '700' }}>{APP_NAME}</Text>
      <Text style={{ color: '#d6efe0', marginTop: 6 }}>Bookings, customers, payments - safe on your phone and backed up online.</Text></View>

    {mode === 'list' && <>
      <T b style={{ marginTop: 10 }}>Choose your account</T>
      {accs.map(a => <Card key={a.userId} onPress={() => { setSel(a); setErr(''); setF({ ...f, pin: '' }); setMode('pin'); }}>
        <Row><Logo co={a.company || { name: DEVELOPER }} s={44} style={{ borderWidth: 1, borderColor: P.l }} /><View style={{ flex: 1 }}><T b>{a.name}</T><T m>{a.email}</T><T m>{roleName(a.role)}{a.company ? ' · ' + a.company.name : ''}</T></View><Text style={{ fontSize: 20 }}>🔒</Text></Row></Card>)}
      <Btn o t="+ Log in with another account" style={{ marginTop: 8 }} onPress={() => { setErr(''); setMode('login'); }} /></>}

    {mode === 'pin' && sel && <>
      <Card><Row><Logo co={sel.company || { name: DEVELOPER }} s={56} style={{ borderWidth: 1, borderColor: P.l }} /><View style={{ flex: 1 }}><T b>{sel.name}</T><T m>{sel.email}</T>{sel.company ? <T m>{sel.company.name}</T> : null}</View></Row></Card>
      <Field label="PIN" value={f.pin} onChange={x => set('pin')(x.replace(/\D/g, '').slice(0, 6))} secure num />
      <Err e={err} />
      <Btn t={busy ? 'Checking...' : 'Open'} dis={busy || f.pin.length < 4} style={{ marginTop: 14 }} onPress={unlock} />
      <Row style={{ marginTop: 10, justifyContent: 'space-between' }}><Btn o t="Back" onPress={() => { setErr(''); setMode('list'); }} /><Btn o danger t="Remove from phone" onPress={() => remove(sel)} /></Row>
      <T m style={{ marginTop: 10 }}>Forgot PIN? Remove the account and log in again with your email and password.</T></>}

    {mode === 'login' && <>
      <T b style={{ marginTop: 10 }}>Log in (internet needed)</T>
      <Field label="Email" value={f.email} onChange={set('email')} auto="email" ph="name@example.com" />
      <Field label="Password" value={f.password} onChange={set('password')} secure />
      <Err e={err} />
      <Btn t={busy ? 'Logging in...' : 'Log in'} dis={busy} style={{ marginTop: 14 }} onPress={login} />
      {accs.length ? <Btn o t="Back" style={{ marginTop: 8 }} onPress={() => { setErr(''); setMode('list'); }} /> : null}
      <T m style={{ marginTop: 10 }}>Your login is given by your company owner or {DEVELOPER}.</T></>}

    {mode === 'setpin' && pending && <>
      <Card>{pending.account.company ? <Logo co={pending.account.company} s={56} style={{ marginBottom: 6 }} /> : null}<T b>Welcome, {pending.account.name}</T><T m>{roleName(pending.account.role)}{pending.account.company ? ' · ' + pending.account.company.name : ''}</T></Card>
      <T m style={{ marginTop: 6 }}>Set a PIN for this phone. Next time the app opens with this PIN, even without internet.</T>
      <Field label="New PIN (4-6 digits)" value={f.pin} onChange={x => set('pin')(x.replace(/\D/g, '').slice(0, 6))} secure num />
      <Field label="Repeat PIN" value={f.pin2} onChange={x => set('pin2')(x.replace(/\D/g, '').slice(0, 6))} secure num />
      <Err e={err} />
      <Btn t={busy ? 'Saving...' : 'Save PIN and continue'} dis={busy} style={{ marginTop: 14 }} onPress={savePin} />
      <TouchableOpacity onPress={cancelPending} style={{ marginTop: 12 }}><T m style={{ textAlign: 'center' }}>Cancel</T></TouchableOpacity></>}
    <Footer /></ScrollView>);
}
