// Xeon Net admin panel (companies) and the owner's staff screen. Both need the internet.
import React, { useEffect, useState } from 'react';
import { View, ScrollView, Alert, ActivityIndicator, Platform, StatusBar, Text } from 'react-native';
import { sb, callAdmin } from './supabase';
import { ensureSession } from './auth';
import { P, Btn, Card, T, Row, Field, Err, Footer } from './ui';
import { APP_NAME, DEVELOPER } from './config';
import { Logo, pickLogo } from './logo';

const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const addMonths = (from, n) => { const base = from && from > ymd(new Date()) ? new Date(from + 'T12:00:00') : new Date(); base.setMonth(base.getMonth() + n); return ymd(base); };
const coState = c => !c.active ? 'Blocked' : c.expires_at && c.expires_at < ymd(new Date()) ? 'Expired' : 'Active';

async function online(account) {
  const a = await ensureSession(account);
  if (!a) throw new Error('No internet. This screen needs the internet.');
  return a;
}

// List of users of one company with add / block / reset password.
function Members({ companyId, members, asSuper, reload, meId }) {
  const [f, setF] = useState({ name: '', email: '', password: '', role: 'staff' }), [pw, setPw] = useState({}), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [open, setOpen] = useState(false);
  const run = async (fn, ok) => { setErr(''); setBusy(true); try { await fn(); if (ok) Alert.alert('Done', ok); await reload(); } catch (e) { setErr(e.message); } setBusy(false); };
  const list = members.filter(m => m.company_id === companyId);
  return (<>
    <T b style={{ marginTop: 14 }}>Users ({list.length})</T>
    {list.map(m => <Card key={m.user_id}>
      <Row><View style={{ flex: 1 }}><T b>{m.name}{m.user_id === meId ? ' (you)' : ''}</T><T m>{m.email}</T><T m>{m.role === 'owner' ? 'Owner' : 'Staff'} · {m.active ? 'Active' : 'Blocked'}</T></View></Row>
      {m.user_id !== meId && (asSuper || m.role === 'staff') ? <>
        <Row style={{ marginTop: 8, flexWrap: 'wrap' }}>
          <Btn o danger={m.active} t={m.active ? 'Block' : 'Unblock'} dis={busy} onPress={() => run(() => callAdmin('set_user_active', { user_id: m.user_id, active: !m.active }), m.active ? m.name + ' is blocked. Their phone locks at the next online check.' : m.name + ' can log in again.')} />
          <Btn o t="Reset password" dis={busy} onPress={() => setPw({ ...pw, [m.user_id]: pw[m.user_id] === undefined ? '' : undefined })} /></Row>
        {pw[m.user_id] !== undefined && <><Field label="New password (min 8)" value={pw[m.user_id]} onChange={x => setPw({ ...pw, [m.user_id]: x })} secure />
          <Btn t="Save password" dis={busy} style={{ marginTop: 8 }} onPress={() => run(async () => { await callAdmin('reset_password', { user_id: m.user_id, password: pw[m.user_id] }); setPw({ ...pw, [m.user_id]: undefined }); }, 'Password changed. Tell the user the new password.')} /></>}
      </> : null}</Card>)}
    {!open ? <Btn o t="+ Add user" style={{ marginTop: 6 }} onPress={() => setOpen(true)} /> : <Card>
      <T b>New user</T>
      <Field label="Name" value={f.name} onChange={x => setF({ ...f, name: x })} />
      <Field label="Email (used to log in)" value={f.email} onChange={x => setF({ ...f, email: x })} auto="email" />
      <Field label="Password (min 8)" value={f.password} onChange={x => setF({ ...f, password: x })} secure />
      {asSuper && <Row style={{ marginTop: 10 }}>{['staff', 'owner'].map(r => <Btn key={r} o={f.role !== r} t={r === 'owner' ? 'Owner' : 'Staff'} onPress={() => setF({ ...f, role: r })} />)}</Row>}
      <Err e={err} />
      <Row style={{ marginTop: 10 }}><Btn o t="Cancel" onPress={() => { setOpen(false); setErr(''); }} />
        <Btn t={busy ? 'Saving...' : 'Create user'} dis={busy} style={{ flex: 1 }} onPress={() => run(async () => { await callAdmin('create_user', { ...f, company_id: companyId }); setF({ name: '', email: '', password: '', role: 'staff' }); setOpen(false); }, 'User created. Give them the email and password.')} /></Row></Card>}
    {!open && err ? <Err e={err} /> : null}</>);
}

// Owner: manage own staff
export function Users({ account }) {
  const [members, setMembers] = useState(null), [err, setErr] = useState('');
  const reload = async () => { setErr(''); try { await online(account); const { data, error } = await sb.from('members').select('*').eq('company_id', account.companyId).order('created_at'); if (error) throw error; setMembers(data); } catch (e) { setErr(e.message); setMembers(m => m || []); } };
  useEffect(() => { reload(); }, []);
  if (!members) return <ActivityIndicator style={{ marginTop: 40 }} color={P.g} />;
  return (<>{err ? <Card><Err e={err} /><Btn o t="Try again" style={{ marginTop: 8 }} onPress={reload} /></Card> : null}
    <T m>Staff log in with their own email and password. Block a user to stop them at their next online check.</T>
    <Members companyId={account.companyId} members={members} asSuper={false} reload={reload} meId={account.userId} /></>);
}

// Xeon Net admin
export function SuperAdmin({ account, onLock, onLogout }) {
  const [cos, setCos] = useState(null), [members, setMembers] = useState([]), [view, setView] = useState('list'), [sel, setSel] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [q, setQ] = useState('');
  const blank = { name: '', phone: '', address: '', logo: null, expires_at: addMonths(null, 12), owner_name: '', owner_email: '', owner_password: '' };
  const [f, setF] = useState(blank), [exp, setExp] = useState(''), [ed, setEd] = useState(null);
  const reload = async () => { setErr(''); try { await online(account);
    const [c, m] = await Promise.all([sb.from('companies').select('*').order('created_at', { ascending: false }), sb.from('members').select('*').order('created_at')]);
    if (c.error || m.error) throw c.error || m.error; setCos(c.data); setMembers(m.data); } catch (e) { setErr(e.message); setCos(x => x || []); } };
  useEffect(() => { reload(); }, []);
  const run = async (fn, ok) => { setErr(''); setBusy(true); let good = false; try { await fn(); good = true; if (ok) Alert.alert('Done', ok); await reload(); } catch (e) { setErr(e.message); } setBusy(false); return good; };
  const upd = (patch, ok) => run(() => callAdmin('update_company', { id: sel, ...patch }), ok);
  const c = cos && cos.find(x => x.id === sel);

  const body = () => {
    if (!cos) return <ActivityIndicator style={{ marginTop: 40 }} color={P.g} />;
    if (view === 'new') return (<>
      <Field label="Company name (shown in the app and on invoices)" value={f.name} onChange={x => setF({ ...f, name: x })} />
      <T m style={{ marginTop: 12, marginBottom: 6 }}>Company logo</T>
      <Row><Logo co={f} s={72} style={{ borderWidth: 1, borderColor: P.l }} /><Btn o t={f.logo ? 'Change logo' : 'Choose logo'} onPress={async () => { const l = await pickLogo(); if (l) setF({ ...f, logo: l }); }} />{f.logo ? <Btn o danger t="Remove" onPress={() => setF({ ...f, logo: null })} /> : null}</Row>
      <Field label="Phone" value={f.phone} onChange={x => setF({ ...f, phone: x })} />
      <Field label="Address" value={f.address} onChange={x => setF({ ...f, address: x })} />
      <Field label="Subscription ends (YYYY-MM-DD, empty = never)" value={f.expires_at} onChange={x => setF({ ...f, expires_at: x })} />
      <T b style={{ marginTop: 16 }}>Owner login</T>
      <Field label="Owner name" value={f.owner_name} onChange={x => setF({ ...f, owner_name: x })} />
      <Field label="Owner email" value={f.owner_email} onChange={x => setF({ ...f, owner_email: x })} auto="email" />
      <Field label="Owner password (min 8)" value={f.owner_password} onChange={x => setF({ ...f, owner_password: x })} secure />
      <Err e={err} />
      <Btn t={busy ? 'Saving...' : 'Create company'} dis={busy} style={{ marginTop: 14 }} onPress={() => run(async () => { await callAdmin('create_company', f); setF(blank); setView('list'); }, 'Company and owner login created.')} /></>);
    if (view === 'co' && c) return (<>
      <Card><Row style={{ alignItems: 'flex-start' }}><Logo co={c} s={64} style={{ borderWidth: 1, borderColor: P.l }} /><View style={{ flex: 1 }}>
        <T b style={{ fontSize: 18 }}>{c.name}</T>{c.phone ? <T m>{c.phone}</T> : null}{c.address ? <T m>{c.address}</T> : null}
        <T style={{ marginTop: 6 }}>Status: <T b>{coState(c)}</T></T><T m>Subscription ends: {c.expires_at || 'never'}</T></View></Row>
        {!ed ? <Btn o t="Edit name, logo, phone" style={{ marginTop: 10 }} onPress={() => setEd({ name: c.name, phone: c.phone || '', address: c.address || '', logo: c.logo || null })} /> : <>
          <Field label="Company name" value={ed.name} onChange={x => setEd({ ...ed, name: x })} />
          <T m style={{ marginTop: 12, marginBottom: 6 }}>Logo</T>
          <Row><Logo co={ed} s={64} style={{ borderWidth: 1, borderColor: P.l }} /><Btn o t="Change" onPress={async () => { const l = await pickLogo(); if (l) setEd({ ...ed, logo: l }); }} />{ed.logo ? <Btn o danger t="Remove" onPress={() => setEd({ ...ed, logo: null })} /> : null}</Row>
          <Field label="Phone" value={ed.phone} onChange={x => setEd({ ...ed, phone: x })} />
          <Field label="Address" value={ed.address} onChange={x => setEd({ ...ed, address: x })} />
          <Row style={{ marginTop: 10 }}><Btn o t="Cancel" onPress={() => setEd(null)} /><Btn t={busy ? 'Saving...' : 'Save'} dis={busy} style={{ flex: 1 }} onPress={() => upd(ed, 'Saved. Company phones show the new name and logo the next time they open online.').then(g => g && setEd(null))} /></Row></>}</Card>
      <Row style={{ flexWrap: 'wrap' }}>
        <Btn o danger={c.active} t={c.active ? 'Block company' : 'Unblock company'} dis={busy} onPress={() => upd({ active: !c.active }, c.active ? 'Company blocked. All its phones lock at their next online check.' : 'Company unblocked.')} />
        <Btn o t="+1 month" dis={busy} onPress={() => upd({ expires_at: addMonths(c.expires_at, 1) })} />
        <Btn o t="+1 year" dis={busy} onPress={() => upd({ expires_at: addMonths(c.expires_at, 12) })} />
        <Btn o t="No expiry" dis={busy} onPress={() => upd({ expires_at: null })} /></Row>
      <Field label="Set end date (YYYY-MM-DD)" value={exp} onChange={setExp} />
      <Btn o t="Save date" dis={busy || !exp} style={{ marginTop: 8 }} onPress={() => upd({ expires_at: exp }).then(g => g && setExp(''))} />
      <Err e={err} />
      <Members companyId={c.id} members={members} asSuper reload={reload} meId={account.userId} /></>);
    const l = cos.filter(x => x.name.toLowerCase().includes(q.toLowerCase()));
    return (<>
      <Row><Card style={{ flex: 1 }}><T big>{cos.length}</T><T m>Companies</T></Card><Card style={{ flex: 1 }}><T big>{cos.filter(x => coState(x) === 'Active').length}</T><T m>Active</T></Card><Card style={{ flex: 1 }}><T big>{members.length}</T><T m>Users</T></Card></Row>
      <Btn t="+ New company" onPress={() => { setErr(''); setF(blank); setView('new'); }} />
      {err ? <Card><Err e={err} /><Btn o t="Try again" style={{ marginTop: 8 }} onPress={reload} /></Card> : null}
      <Field label="Search" value={q} onChange={setQ} />
      {l.map(x => <Card key={x.id} onPress={() => { setSel(x.id); setErr(''); setEd(null); setView('co'); }}><Row><Logo co={x} s={44} style={{ borderWidth: 1, borderColor: P.l }} /><View style={{ flex: 1 }}><T b>{x.name}</T><T m>{members.filter(m => m.company_id === x.id).length} user(s) · ends {x.expires_at || 'never'}</T></View><T b style={{ color: coState(x) === 'Active' ? P.g : '#b3261e' }}>{coState(x)}</T></Row></Card>)}
      {!l.length ? <Card><T m>No companies yet.</T></Card> : null}
      <Row style={{ marginTop: 14 }}><Btn o t="Lock" onPress={onLock} style={{ flex: 1 }} /><Btn o danger t="Log out" onPress={onLogout} style={{ flex: 1 }} /></Row></>);
  };
  return (<View style={{ flex: 1, backgroundColor: P.bg, paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 44 }}>
    <Row style={{ padding: 14 }}>{view !== 'list' && <Btn o t="←" onPress={() => { setErr(''); setView('list'); }} />}
      <View style={{ flex: 1 }}><Text style={{ fontSize: 18, fontWeight: '700', color: P.g }}>{view === 'new' ? 'New company' : view === 'co' && c ? c.name : DEVELOPER + ' Admin'}</Text><T m>{APP_NAME} · {account.name}</T></View></Row>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 14, paddingTop: 0, paddingBottom: 40 }}>{body()}<Footer /></ScrollView></View>);
}
