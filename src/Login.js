import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, Alert, ActivityIndicator, TouchableOpacity, Image } from 'react-native';
import * as auth from './auth';
import { P, RED, Btn, Card, T, Row, Field, Err, Footer, Header, PinPad, Icon, DEV_LOGO, DEV_LOGO_FULL, DevBadge } from './ui';
import { APP_NAME, DEVELOPER } from './config';
import { Logo } from './logo';

const roleName = r => ({ super: DEVELOPER + ' admin', owner: 'Owner', staff: 'Staff' }[r] || r);
const APP_ICON = require('../assets/icon.png');

export default function Login({ onUnlocked }) {
  const [accs, setAccs] = useState(null), [mode, setMode] = useState('list'), [sel, setSel] = useState(null);
  const [f, setF] = useState({ email: '', password: '' }), [useMail, setUseMail] = useState(false), [pin, setPin] = useState(''), [first, setFirst] = useState(null);
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false), [pending, setPending] = useState(null);
  const reload = async () => { const l = await auth.listAccounts(); setAccs(l); if (!l.length) setMode('login'); };
  useEffect(() => { reload(); }, []);
  const run = async fn => { setErr(''); setBusy(true); try { await fn(); } catch (e) { setErr(e.message); setPin(''); if (e instanceof auth.Blocked) { await reload(); setMode('login'); } } setBusy(false); };

  const login = () => run(async () => {
    if (!f.email.trim() || !f.password) throw new Error(useMail ? 'Enter your email and password.' : 'Enter your mobile number and password.');
    const p = await auth.loginOnline(f.email, f.password); setPending(p); setF({ ...f, password: '' }); setPin(''); setFirst(null); setMode('setpin');
  });
  const pinEntered = v => {
    if (!first) { setFirst(v); setPin(''); setErr(''); return; }
    if (v !== first) { setErr('The PINs did not match. Try again.'); setFirst(null); setPin(''); return; }
    run(async () => { const a = await auth.setPin(pending, v); setPending(null); setF({ email: '', password: '' }); onUnlocked(a, true); });
  };
  const unlock = v => run(async () => { const r = await auth.unlock(sel.userId, v); setPin(''); onUnlocked(r.account, r.online); });
  const remove = a => Alert.alert('Remove this login?', a.email + ' will need the email, password and internet to log in again on this phone. Company data on the phone is kept.', [
    { text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: async () => { await auth.forget(a.userId); setSel(null); setMode('list'); reload(); } }]);
  const cancelPending = async () => { await auth.lock(); setPending(null); setMode(accs && accs.length ? 'list' : 'login'); };

  if (!accs) return <ActivityIndicator style={{ marginTop: 80 }} color={RED} size="large" />;
  const brand = (<Header title={APP_NAME} sub={'Developed by ' + DEVELOPER + ' · xeonnet.site'} right={<DevBadge />}>
    <View style={{ alignItems: 'center', marginTop: 14 }}><Image source={APP_ICON} style={{ width: 84, height: 84, borderRadius: 20, borderWidth: 3, borderColor: '#fff' }} />
      <Text style={{ color: '#fff', marginTop: 10, textAlign: 'center' }}>Bookings, customers and payments — on your phone, backed up online.</Text></View></Header>);
  const devCard = (<Card style={{ alignItems: 'center', marginTop: 16 }}><T m>Developed by</T><Image source={DEV_LOGO_FULL} style={{ width: 200, height: 143, marginTop: 4 }} resizeMode="contain" /></Card>);

  if (mode === 'pin' && sel) return (<View style={{ flex: 1, backgroundColor: P.bg }}>
    <Header title="Enter PIN" sub={sel.email} onBack={() => { setErr(''); setPin(''); setMode('list'); }} />
    <ScrollView contentContainerStyle={{ padding: 18, alignItems: 'center' }}>
      {sel.company ? <Logo co={sel.company} s={72} style={{ borderWidth: 1, borderColor: P.l }} /> : <DevBadge s={72} />}
      <T b style={{ fontSize: 18, marginTop: 10 }}>{sel.name}</T><T m>{roleName(sel.role)}{sel.company ? ' · ' + sel.company.name : ''}</T>
      <PinPad value={pin} len={sel.pinLen || 6} onChange={x => { setErr(''); setPin(x); }} onDone={unlock} busy={busy} />
      {busy ? <ActivityIndicator style={{ marginTop: 12 }} color={RED} /> : null}
      <View style={{ minHeight: 24, marginTop: 8 }}><Err e={err} /></View>
      <TouchableOpacity onPress={() => remove(sel)} style={{ marginTop: 6 }}><T m style={{ color: RED, textAlign: 'center' }}>Forgot PIN? Remove this login and sign in again</T></TouchableOpacity>
      <Footer /></ScrollView></View>);

  if (mode === 'setpin' && pending) return (<View style={{ flex: 1, backgroundColor: P.bg }}>
    <Header title={first ? 'Confirm PIN' : 'Create PIN'} sub={pending.account.email} onBack={cancelPending} />
    <ScrollView contentContainerStyle={{ padding: 18, alignItems: 'center' }}>
      {pending.account.company ? <Logo co={pending.account.company} s={64} /> : <Icon n="shield-lock" s={56} />}
      <T b style={{ fontSize: 18, marginTop: 10 }}>Welcome, {pending.account.name}</T>
      <T m style={{ textAlign: 'center', marginTop: 4 }}>{first ? 'Enter the same 4-digit PIN again.' : 'Choose a 4-digit PIN. Next time the app opens with this PIN, even without internet.'}</T>
      <PinPad value={pin} len={4} onChange={x => { setErr(''); setPin(x); }} onDone={pinEntered} busy={busy} />
      <View style={{ minHeight: 24, marginTop: 8 }}><Err e={err} /></View><Footer /></ScrollView></View>);

  return (<View style={{ flex: 1, backgroundColor: P.bg }}>{brand}
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18 }}>
    {mode === 'list' && <>
      <T b style={{ fontSize: 16 }}>Choose your account</T>
      {accs.map(a => <Card key={a.userId} onPress={() => { setSel(a); setErr(''); setPin(''); setMode('pin'); }}>
        <Row>{a.company ? <Logo co={a.company} s={46} style={{ borderWidth: 1, borderColor: P.l }} /> : <DevBadge s={46} />}<View style={{ flex: 1 }}><T b>{a.name}</T><T m>{a.email}</T><T m>{roleName(a.role)}{a.company ? ' · ' + a.company.name : ''}</T></View><Icon n="chevron-right" s={26} /></Row></Card>)}
      <Btn o icon="account-plus" t="Log in with another account" style={{ marginTop: 8 }} onPress={() => { setErr(''); setMode('login'); }} /></>}

    {mode === 'login' && <Card>
      <Row><Icon n="shield-account" s={26} /><T b style={{ fontSize: 17 }}>Log in</T></Row>
      <T m style={{ marginTop: 4 }}>Internet is needed for the first login.</T>
      {useMail ? <Field label="Email" value={f.email} onChange={x => setF({ ...f, email: x })} auto="email" ph="name@example.com" />
        : <Field label="Mobile number" value={f.email} onChange={x => setF({ ...f, email: x.replace(/[^\d+\- ]/g, '') })} auto="phone" ph="0300-1234567" />}
      <Field label="Password" value={f.password} onChange={x => setF({ ...f, password: x })} secure />
      <Err e={err} />
      <Btn t={busy ? 'Logging in...' : 'Log in'} dis={busy} style={{ marginTop: 14 }} onPress={login} />
      <TouchableOpacity onPress={() => { setUseMail(!useMail); setF({ ...f, email: '' }); setErr(''); }} style={{ marginTop: 12 }}><T m style={{ color: RED, textAlign: 'center' }}>{useMail ? 'Log in with mobile number' : 'Log in with email instead (optional)'}</T></TouchableOpacity>
      {accs.length ? <Btn o t="Back" style={{ marginTop: 8 }} onPress={() => { setErr(''); setMode('list'); }} /> : null}
      <T m style={{ marginTop: 10 }}>Your mobile number and password are given by your company owner or {DEVELOPER}.</T></Card>}
    {devCard}<Footer /></ScrollView></View>);
}
