// Xeon Net admin panel (companies, subscriptions, income, data use) and the owner's staff screen.
// Both need the internet.
import React, { useEffect, useState } from 'react';
import { View, ScrollView, Alert, ActivityIndicator, Text, TouchableOpacity } from 'react-native';
import { sb, callAdmin } from './supabase';
import { ensureSession } from './auth';
import { P, RED, R, Btn, Card, T, Row, Field, Err, Footer, Header, Icon, Section, Pill, DevBadge } from './ui';
import { APP_NAME, DEVELOPER } from './config';
import { Logo, pickLogo } from './logo';
import About from './About';

const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const today = () => ymd(new Date());
const inDays = n => ymd(new Date(Date.now() + n * 864e5));
const show = s => s ? String(s).split('-').reverse().join('-') : 'never';
const addMonths = (from, n) => { const base = from && from > today() ? new Date(from + 'T12:00:00') : new Date(); base.setMonth(base.getMonth() + n); return ymd(base); };
const coState = c => !c.active ? 'Blocked' : c.expires_at && c.expires_at < today() ? 'Expired' : c.expires_at && c.expires_at <= inDays(7) ? 'Ends soon' : 'Active';
const stateOk = s => s === 'Active';
const mb = b => ((b || 0) / 1048576).toFixed(b > 10485760 ? 0 : 2) + ' MB';
const FREE_DB = 500 * 1048576; // Supabase free plan database size
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

async function online(account) {
  const a = await ensureSession(account);
  if (!a) throw new Error('No internet. This screen needs the internet.');
  return a;
}
const chip = (label, sel, onPress) => <TouchableOpacity key={label} onPress={onPress} style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 99, borderWidth: 1.5, borderColor: RED, backgroundColor: sel ? RED : '#fff' }}><Text style={{ color: sel ? '#fff' : RED, fontWeight: '700' }}>{label}</Text></TouchableOpacity>;
const kv = (k, v, strong) => <Row key={k} style={{ justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderColor: P.l }}><T m>{k}</T><T b style={strong ? { color: RED } : null}>{v}</T></Row>;
const Stat = ({ icon, label, value, sub, color }) => (<Card style={{ flex: 1, minWidth: '46%' }}><Row><Icon n={icon} s={20} c={color} /><T m style={{ flex: 1 }}>{label}</T></Row>
  <Text style={{ fontSize: 20, fontWeight: '800', color: color || RED, marginTop: 4 }}>{value}</Text>{sub ? <T m>{sub}</T> : null}</Card>);
const Bar = ({ part, color }) => <View style={{ height: 8, borderRadius: 4, backgroundColor: P.l, overflow: 'hidden', marginTop: 6 }}><View style={{ width: Math.min(100, Math.max(1, (part || 0) * 100)) + '%', height: 8, backgroundColor: color || RED }} /></View>;

// Change your own password (any user)
export function ChangePassword({ account }) {
  const [open, setOpen] = useState(false), [f, setF] = useState({ current: '', password: '', again: '' }), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  if (!open) return <Btn o icon="key-variant" t="Change password" style={{ marginTop: 10 }} onPress={() => setOpen(true)} />;
  const save = async () => { setErr(''); if (f.password !== f.again) return setErr('The new passwords do not match.'); setBusy(true);
    try { await online(account); await callAdmin('change_password', { current: f.current, password: f.password }); setOpen(false); setF({ current: '', password: '', again: '' }); Alert.alert('Done', 'Password changed. Use the new password next time you log in.'); }
    catch (e) { setErr(e.message); } setBusy(false); };
  return (<View style={{ marginTop: 6 }}><Field label="Current password" value={f.current} onChange={x => setF({ ...f, current: x })} secure />
    <Field label="New password (min 8)" value={f.password} onChange={x => setF({ ...f, password: x })} secure />
    <Field label="New password again" value={f.again} onChange={x => setF({ ...f, again: x })} secure /><Err e={err} />
    <Row style={{ marginTop: 10 }}><Btn o t="Cancel" onPress={() => { setOpen(false); setErr(''); }} /><Btn t={busy ? 'Saving...' : 'Save password'} dis={busy} style={{ flex: 1 }} onPress={save} /></Row></View>);
}

// List of users of one company with add / block / reset password.
function Members({ companyId, members, asSuper, reload, meId }) {
  const [f, setF] = useState({ name: '', phone: '', email: '', password: '', role: 'staff' }), [pw, setPw] = useState({}), [ph, setPh] = useState({}), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [open, setOpen] = useState(false);
  const run = async (fn, ok) => { setErr(''); setBusy(true); try { await fn(); if (ok) Alert.alert('Done', ok); await reload(); } catch (e) { setErr(e.message); } setBusy(false); };
  const list = members.filter(m => m.company_id === companyId);
  return (<>
    <Section t={'Users (' + list.length + ')'} />
    {list.map(m => <Card key={m.user_id}>
      <Row><View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: P.sel, alignItems: 'center', justifyContent: 'center' }}><Icon n={m.role === 'owner' ? 'account-tie' : 'account'} /></View>
        <View style={{ flex: 1 }}><T b>{m.name}{m.user_id === meId ? ' (you)' : ''}</T><T m>{m.phone || 'No mobile login'}</T>{m.email ? <T m>{m.email}</T> : null}</View><Pill ok={m.active} t={(m.role === 'owner' ? 'Owner' : 'Staff') + (m.active ? '' : ' · Blocked')} /></Row>
      {m.user_id !== meId && (asSuper || m.role === 'staff') ? <>
        <Row style={{ marginTop: 8, flexWrap: 'wrap' }}>
          <Btn o danger={m.active} icon={m.active ? 'account-cancel' : 'account-check'} t={m.active ? 'Block' : 'Unblock'} dis={busy} onPress={() => run(() => callAdmin('set_user_active', { user_id: m.user_id, active: !m.active }), m.active ? m.name + ' is blocked. Their phone locks at the next online check.' : m.name + ' can log in again.')} />
          <Btn o icon="key-variant" t="Reset password" dis={busy} onPress={() => setPw({ ...pw, [m.user_id]: pw[m.user_id] === undefined ? '' : undefined })} />
          <Btn o icon="cellphone-key" t={m.phone ? 'Change mobile' : 'Set mobile login'} dis={busy} onPress={() => setPh({ ...ph, [m.user_id]: ph[m.user_id] === undefined ? (m.phone || '') : undefined })} /></Row>
        {ph[m.user_id] !== undefined && <><Field label="Mobile number (used to log in)" value={ph[m.user_id]} onChange={x => setPh({ ...ph, [m.user_id]: x })} auto="phone" ph="0300-1234567" />
          <Btn t="Save mobile" dis={busy} style={{ marginTop: 8 }} onPress={() => run(async () => { await callAdmin('set_phone', { user_id: m.user_id, phone: ph[m.user_id] }); setPh({ ...ph, [m.user_id]: undefined }); }, m.name + ' now logs in with this mobile number and the same password.')} /></>}
        {pw[m.user_id] !== undefined && <><Field label="New password (min 8)" value={pw[m.user_id]} onChange={x => setPw({ ...pw, [m.user_id]: x })} secure />
          <Btn t="Save password" dis={busy} style={{ marginTop: 8 }} onPress={() => run(async () => { await callAdmin('reset_password', { user_id: m.user_id, password: pw[m.user_id] }); setPw({ ...pw, [m.user_id]: undefined }); }, 'Password changed. Tell the user the new password.')} /></>}
      </> : null}</Card>)}
    {!open ? <Btn o icon="account-plus" t="Add user" style={{ marginTop: 6 }} onPress={() => setOpen(true)} /> : <Card>
      <T b>New user</T>
      <Field label="Name" value={f.name} onChange={x => setF({ ...f, name: x })} />
      <Field label="Mobile number (used to log in)" value={f.phone} onChange={x => setF({ ...f, phone: x })} auto="phone" ph="0300-1234567" />
      <Field label="Email (optional)" value={f.email} onChange={x => setF({ ...f, email: x })} auto="email" />
      <Field label="Password (min 8)" value={f.password} onChange={x => setF({ ...f, password: x })} secure />
      {asSuper && <Row style={{ marginTop: 10 }}>{['staff', 'owner'].map(r => chip(r === 'owner' ? 'Owner' : 'Staff', f.role === r, () => setF({ ...f, role: r })))}</Row>}
      <Err e={err} />
      <Row style={{ marginTop: 10 }}><Btn o t="Cancel" onPress={() => { setOpen(false); setErr(''); }} />
        <Btn t={busy ? 'Saving...' : 'Create user'} dis={busy} style={{ flex: 1 }} onPress={() => run(async () => { await callAdmin('create_user', { ...f, company_id: companyId }); setF({ name: '', phone: '', email: '', password: '', role: 'staff' }); setOpen(false); }, 'User created. Give them the mobile number and password.')} /></Row></Card>}
    {!open && err ? <Err e={err} /> : null}</>);
}

// Owner: manage own staff
export function Users({ account }) {
  const [members, setMembers] = useState(null), [err, setErr] = useState('');
  const reload = async () => { setErr(''); try { await online(account); const { data, error } = await sb.from('members').select('*').eq('company_id', account.companyId).order('created_at'); if (error) throw error; setMembers(data); } catch (e) { setErr(e.message); setMembers(m => m || []); } };
  useEffect(() => { reload(); }, []);
  if (!members) return <ActivityIndicator style={{ marginTop: 40 }} color={RED} />;
  return (<>{err ? <Card><Err e={err} /><Btn o t="Try again" style={{ marginTop: 8 }} onPress={reload} /></Card> : null}
    <T m style={{ marginTop: 6 }}>Staff log in with their own mobile number and password. Block a user to stop them at their next online check.</T>
    <Members companyId={account.companyId} members={members} asSuper={false} reload={reload} meId={account.userId} /></>);
}

// Xeon Net admin
export function SuperAdmin({ account, onLock, onLogout }) {
  const [cos, setCos] = useState(null), [members, setMembers] = useState([]), [pays, setPays] = useState([]), [use, setUse] = useState({ db_bytes: 0, companies: [] });
  const [view, setView] = useState('dash'), [sel, setSel] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [q, setQ] = useState('');
  const blank = { name: '', phone: '', address: '', logo: null, fee: 0, expires_at: addMonths(null, 1), owner_name: '', owner_phone: '', owner_email: '', owner_password: '' };
  const [f, setF] = useState(blank), [exp, setExp] = useState(''), [ed, setEd] = useState(null), [pf, setPf] = useState(null), [del, setDel] = useState(null);
  const reload = async () => { setErr(''); try { await online(account);
    const [c, m, p, u] = await Promise.all([sb.from('companies').select('*').order('created_at', { ascending: false }), sb.from('members').select('*').order('created_at'),
      sb.from('subscription_payments').select('*').order('paid_on', { ascending: false }).limit(1000), sb.rpc('admin_usage')]);
    const e = c.error || m.error || p.error || u.error; if (e) throw e;
    setCos(c.data); setMembers(m.data); setPays(p.data); setUse(u.data || { db_bytes: 0, companies: [] }); } catch (e) { setErr(e.message); setCos(x => x || []); } };
  useEffect(() => { reload(); }, []);
  const run = async (fn, ok) => { setErr(''); setBusy(true); let good = false; try { await fn(); good = true; if (ok) Alert.alert('Done', ok); await reload(); } catch (e) { setErr(e.message); } setBusy(false); return good; };
  const upd = (patch, ok) => run(() => callAdmin('update_company', { id: sel, ...patch }), ok);
  const c = cos && cos.find(x => x.id === sel);
  const usageOf = id => use.companies.find(x => x.company_id === id) || { records: 0, bytes: 0, bookings: 0, customers: 0, cars: 0, last_change: null };
  const paidBy = id => pays.filter(p => p.company_id === id);
  const open = id => { setSel(id); setErr(''); setEd(null); setPf(null); setDel(null); setView('co'); };

  const dash = () => {
    const live = cos.filter(x => x.active && !(x.expires_at && x.expires_at < today())), m = today().slice(0, 7), y = today().slice(0, 4);
    const monthly = live.reduce((a, x) => a + (x.fee || 0), 0), recvM = pays.filter(p => p.paid_on.startsWith(m)).reduce((a, p) => a + p.amount, 0), recvY = pays.filter(p => p.paid_on.startsWith(y)).reduce((a, p) => a + p.amount, 0);
    const due = cos.filter(x => x.active && x.expires_at && x.expires_at <= inDays(7)).sort((a, b) => a.expires_at < b.expires_at ? -1 : 1);
    const last6 = Array.from({ length: 6 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 5 + i); const k = ymd(d).slice(0, 7); return { k, l: MONTHS[d.getMonth()], v: pays.filter(p => p.paid_on.startsWith(k)).reduce((a, p) => a + p.amount, 0) }; });
    const top = Math.max(1, ...last6.map(x => x.v)), totalBytes = use.companies.reduce((a, x) => a + (x.bytes || 0), 0);
    return (<>
      <Section t="Income" />
      <Row style={{ flexWrap: 'wrap', gap: 8 }}>
        <Stat icon="cash-multiple" label="Monthly income (active)" value={R(monthly)} sub={live.length + ' paying companies'} />
        <Stat icon="cash-check" label="Received this month" value={R(recvM)} color={P.ok} />
        <Stat icon="calendar-check" label={'Received in ' + y} value={R(recvY)} color={P.ok} />
        <Stat icon="alert-circle" label="Expired / ending in 7 days" value={String(due.length)} sub={R(due.reduce((a, x) => a + (x.fee || 0), 0)) + ' to collect'} color={P.warn} /></Row>
      <Card><T b>Payments received — last 6 months</T>
        <Row style={{ alignItems: 'flex-end', height: 130, marginTop: 10, gap: 8 }}>{last6.map(x => <View key={x.k} style={{ flex: 1, alignItems: 'center' }}>
          <T m style={{ fontSize: 10 }}>{x.v ? Math.round(x.v / 1000) + 'k' : ''}</T><View style={{ width: '70%', height: Math.max(3, (x.v / top) * 96), backgroundColor: x.k === m ? RED : '#EF9A9A', borderRadius: 6 }} /><T m style={{ fontSize: 11 }}>{x.l}</T></View>)}</Row></Card>
      {due.length ? <><Section t="Collect payment" />{due.map(x => <Card key={x.id} onPress={() => open(x.id)}><Row><Logo co={x} s={40} style={{ borderWidth: 1, borderColor: P.l }} /><View style={{ flex: 1 }}><T b>{x.name}</T><T m>{x.expires_at < today() ? 'Expired' : 'Ends'} {show(x.expires_at)} · {R(x.fee)}/month</T></View><Pill ok={false} t={coState(x)} /></Row></Card>)}</> : null}
      <Section t="Online data use" />
      <Card><Row style={{ justifyContent: 'space-between' }}><T>Database used</T><T b>{mb(use.db_bytes)} of {mb(FREE_DB)}</T></Row><Bar part={use.db_bytes / FREE_DB} color={use.db_bytes > FREE_DB * 0.8 ? RED : P.ok} />
        <T m style={{ marginTop: 6 }}>Company records: {mb(totalBytes)}. Photos and videos are not stored online.</T>
        {use.companies.slice().sort((a, b) => b.bytes - a.bytes).slice(0, 5).map(u => { const x = cos.find(k => k.id === u.company_id); return x ? <View key={u.company_id} style={{ marginTop: 8 }}><Row style={{ justifyContent: 'space-between' }}><T>{x.name}</T><T m>{mb(u.bytes)} · {u.records} records</T></Row><Bar part={u.bytes / Math.max(1, totalBytes)} /></View> : null; })}</Card>
      <Section t="Recent payments" />
      {pays.slice(0, 8).map(p => { const x = cos.find(k => k.id === p.company_id); return <Card key={p.id}><Row><Icon n="cash" /><View style={{ flex: 1 }}><T b>{x ? x.name : 'Company'}</T><T m>{show(p.paid_on)}{p.months ? ' · ' + p.months + ' month(s)' : ''}{p.method ? ' · ' + p.method : ''}</T></View><T b style={{ color: P.ok }}>{R(p.amount)}</T></Row></Card>; })}
      {!pays.length ? <Card><T m>No payments recorded yet. Open a company and tap "Record payment".</T></Card> : null}</>);
  };

  const list = () => { const l = cos.filter(x => x.name.toLowerCase().includes(q.toLowerCase())); return (<>
    <Btn icon="domain-plus" t="New company" style={{ marginTop: 8 }} onPress={() => { setErr(''); setF(blank); setView('new'); }} />
    <Field label="Search" value={q} onChange={setQ} />
    {l.map(x => { const u = usageOf(x.id); return <Card key={x.id} onPress={() => open(x.id)}><Row><Logo co={x} s={46} style={{ borderWidth: 1, borderColor: P.l }} /><View style={{ flex: 1 }}><T b>{x.name}</T>
      <T m>{R(x.fee)}/month · ends {show(x.expires_at)}</T><T m>{members.filter(m => m.company_id === x.id).length} user(s) · {u.bookings} bookings · {mb(u.bytes)}</T></View><Pill ok={stateOk(coState(x))} t={coState(x)} /></Row></Card>; })}
    {!l.length ? <Card><T m>No companies yet.</T></Card> : null}</>); };

  const payList = () => (<>{pays.map(p => { const x = cos.find(k => k.id === p.company_id); return <Card key={p.id} onPress={() => x && open(x.id)}><Row><Icon n="cash" /><View style={{ flex: 1 }}><T b>{x ? x.name : 'Company'}</T><T m>{show(p.paid_on)}{p.months ? ' · ' + p.months + ' month(s) added' : ''}{p.method ? ' · ' + p.method : ''}</T>{p.note ? <T m>{p.note}</T> : null}</View><T b style={{ color: P.ok }}>{R(p.amount)}</T></Row></Card>; })}
    {!pays.length ? <Card><T m>No payments yet.</T></Card> : null}</>);

  const newCo = () => (<Card>
    <Field label="Company name (shown in the app and on invoices)" value={f.name} onChange={x => setF({ ...f, name: x })} />
    <T m style={{ marginTop: 12, marginBottom: 6 }}>Company logo</T>
    <Row><Logo co={f} s={72} style={{ borderWidth: 1, borderColor: P.l }} /><Btn o icon="image" t={f.logo ? 'Change logo' : 'Choose logo'} onPress={async () => { const l = await pickLogo(); if (l) setF({ ...f, logo: l }); }} />{f.logo ? <Btn o danger t="Remove" onPress={() => setF({ ...f, logo: null })} /> : null}</Row>
    <Field label="Phone" value={f.phone} onChange={x => setF({ ...f, phone: x })} auto="phone" />
    <Field label="Address" value={f.address} onChange={x => setF({ ...f, address: x })} />
    <Section t="Subscription" />
    <Field label="Monthly fee (Rs.)" value={f.fee || ''} onChange={x => setF({ ...f, fee: +x.replace(/\D/g, '') })} num />
    <Field label="Subscription ends (YYYY-MM-DD, empty = never)" value={f.expires_at} onChange={x => setF({ ...f, expires_at: x })} />
    <Section t="Owner login" />
    <Field label="Owner name" value={f.owner_name} onChange={x => setF({ ...f, owner_name: x })} />
    <Field label="Owner mobile number (used to log in)" value={f.owner_phone} onChange={x => setF({ ...f, owner_phone: x })} auto="phone" ph="0300-1234567" />
    <Field label="Owner email (optional)" value={f.owner_email} onChange={x => setF({ ...f, owner_email: x })} auto="email" />
    <Field label="Owner password (min 8)" value={f.owner_password} onChange={x => setF({ ...f, owner_password: x })} secure />
    <Err e={err} />
    <Btn icon="check" t={busy ? 'Saving...' : 'Create company'} dis={busy} style={{ marginTop: 14 }} onPress={() => run(async () => { await callAdmin('create_company', f); setF(blank); setView('list'); }, 'Company created. The owner logs in with the mobile number and password.')} /></Card>);

  const company = () => { if (!c) return <Card><T m>Company not found.</T></Card>; const u = usageOf(c.id), cp = paidBy(c.id), st = coState(c); return (<>
    <Card><Row style={{ alignItems: 'flex-start' }}><Logo co={c} s={64} style={{ borderWidth: 1, borderColor: P.l }} /><View style={{ flex: 1 }}>
      <T b style={{ fontSize: 18 }}>{c.name}</T>{c.phone ? <T m>{c.phone}</T> : null}{c.address ? <T m>{c.address}</T> : null}<View style={{ marginTop: 6, alignSelf: 'flex-start' }}><Pill ok={stateOk(st)} t={st} /></View></View></Row>
      {!ed ? <Btn o icon="pencil" t="Edit name, logo, phone, fee" style={{ marginTop: 10 }} onPress={() => setEd({ name: c.name, phone: c.phone || '', address: c.address || '', logo: c.logo || null, fee: c.fee || 0 })} /> : <>
        <Field label="Company name" value={ed.name} onChange={x => setEd({ ...ed, name: x })} />
        <T m style={{ marginTop: 12, marginBottom: 6 }}>Logo</T>
        <Row><Logo co={ed} s={64} style={{ borderWidth: 1, borderColor: P.l }} /><Btn o t="Change" onPress={async () => { const l = await pickLogo(); if (l) setEd({ ...ed, logo: l }); }} />{ed.logo ? <Btn o danger t="Remove" onPress={() => setEd({ ...ed, logo: null })} /> : null}</Row>
        <Field label="Phone" value={ed.phone} onChange={x => setEd({ ...ed, phone: x })} auto="phone" />
        <Field label="Address" value={ed.address} onChange={x => setEd({ ...ed, address: x })} />
        <Field label="Monthly fee (Rs.)" value={ed.fee || ''} onChange={x => setEd({ ...ed, fee: +x.replace(/\D/g, '') })} num />
        <Row style={{ marginTop: 10 }}><Btn o t="Cancel" onPress={() => setEd(null)} /><Btn t={busy ? 'Saving...' : 'Save'} dis={busy} style={{ flex: 1 }} onPress={() => upd(ed, 'Saved. Company phones show the new name and logo the next time they open online.').then(g => g && setEd(null))} /></Row></>}</Card>

    <Section t="Subscription" />
    <Card>{kv('Monthly fee', R(c.fee))}{kv('Ends', show(c.expires_at), st !== 'Active')}{kv('Total received', R(cp.reduce((a, p) => a + p.amount, 0)))}{kv('Last payment', cp[0] ? show(cp[0].paid_on) + ' · ' + R(cp[0].amount) : 'none')}
      {!pf ? <Btn icon="cash-plus" t="Record payment" style={{ marginTop: 10 }} onPress={() => setPf({ months: 1, amount: c.fee || 0, method: 'Cash', note: '' })} /> : <>
        <T m style={{ marginTop: 12 }}>Months paid for (extends the subscription)</T>
        <Row style={{ flexWrap: 'wrap', marginTop: 6 }}>{[1, 3, 6, 12, 0].map(n => chip(n ? n + ' mo' : 'No extension', pf.months === n, () => setPf({ ...pf, months: n, amount: n ? (c.fee || 0) * n : pf.amount })))}</Row>
        <Field label="Amount received (Rs.)" value={pf.amount || ''} onChange={x => setPf({ ...pf, amount: +x.replace(/\D/g, '') })} num />
        <T m style={{ marginTop: 12 }}>Method</T><Row style={{ flexWrap: 'wrap', marginTop: 6 }}>{['Cash', 'Bank', 'JazzCash', 'Easypaisa'].map(m => chip(m, pf.method === m, () => setPf({ ...pf, method: m })))}</Row>
        <Field label="Note (optional)" value={pf.note} onChange={x => setPf({ ...pf, note: x })} />
        {pf.months ? <T m style={{ marginTop: 6 }}>New end date: {show(addMonths(c.expires_at, pf.months))}</T> : null}
        <Row style={{ marginTop: 10 }}><Btn o t="Cancel" onPress={() => setPf(null)} /><Btn t={busy ? 'Saving...' : 'Save payment'} dis={busy || !pf.amount} style={{ flex: 1 }} onPress={() => run(() => callAdmin('add_payment', { company_id: c.id, ...pf }), 'Payment saved.').then(g => g && setPf(null))} /></Row></>}</Card>
    <Row style={{ flexWrap: 'wrap' }}>
      <Btn o danger={c.active} icon={c.active ? 'cancel' : 'check-circle'} t={c.active ? 'Block company' : 'Unblock company'} dis={busy} onPress={() => upd({ active: !c.active }, c.active ? 'Company blocked. All its phones lock at their next online check.' : 'Company unblocked.')} />
      <Btn o t="No expiry" dis={busy} onPress={() => upd({ expires_at: null })} /></Row>
    <Field label="Set end date by hand (YYYY-MM-DD)" value={exp} onChange={setExp} />
    <Btn o t="Save date" dis={busy || !exp} style={{ marginTop: 8 }} onPress={() => upd({ expires_at: exp }).then(g => g && setExp(''))} />
    <Err e={err} />
    {cp.length ? <><Section t="Payment history" />{cp.map(p => <Card key={p.id}><Row><View style={{ flex: 1 }}><T b>{R(p.amount)}</T><T m>{show(p.paid_on)}{p.months ? ' · ' + p.months + ' month(s)' : ''}{p.method ? ' · ' + p.method : ''}{p.note ? ' · ' + p.note : ''}</T></View></Row></Card>)}</> : null}

    <Section t="Online data use" />
    <Card>{kv('Data size', mb(u.bytes))}{kv('Bookings', u.bookings)}{kv('Customers', u.customers)}{kv('Cars', u.cars)}{kv('Last activity', u.last_change ? new Date(u.last_change).toLocaleString() : 'none')}</Card>
    <Members companyId={c.id} members={members} asSuper reload={reload} meId={account.userId} />

    <Section t="Delete company" style={{ color: '#B71C1C' }} />
    <Card style={{ borderColor: '#EF9A9A' }}><T m>Deletes the company, all its user logins, its online backup (bookings, customers, cars) and its payment history. Data already on the company's phones stays there, but they can no longer log in. This cannot be undone.</T>
      {del === null ? <Btn o danger icon="delete" t="Delete this company" style={{ marginTop: 10 }} onPress={() => setDel('')} /> : <>
        <Field label={'Type the company name to confirm: ' + c.name} value={del} onChange={setDel} />
        <Row style={{ marginTop: 10 }}><Btn o t="Cancel" onPress={() => setDel(null)} />
          <Btn danger icon="delete-forever" t={busy ? 'Deleting...' : 'Delete for good'} dis={busy || del.trim().toLowerCase() !== c.name.trim().toLowerCase()} style={{ flex: 1 }}
            onPress={() => Alert.alert('Delete ' + c.name + '?', 'All its logins and online data will be deleted. This cannot be undone.', [{ text: 'Cancel', style: 'cancel' },
              { text: 'Delete', style: 'destructive', onPress: () => run(() => callAdmin('delete_company', { id: c.id, confirm: del }), c.name + ' was deleted.').then(g => { if (g) { setDel(null); setSel(null); setView('list'); } }) }])} /></Row></>}</Card></>); };

  const tabs = [['dash', 'Dashboard', 'view-dashboard'], ['list', 'Companies', 'domain'], ['pays', 'Payments', 'cash-multiple'], ['me', 'Account', 'account-circle']];
  const me = () => (<Card><Row><Icon n="shield-account" /><T b style={{ fontSize: 16 }}>{account.name}</T></Row><T m>{account.email}</T>
    <ChangePassword account={account} />
    <Row style={{ marginTop: 10 }}><Btn o icon="lock" t="Lock" onPress={onLock} style={{ flex: 1 }} /><Btn o danger icon="logout" t="Log out" onPress={onLogout} style={{ flex: 1 }} /></Row></Card>);
  const meAll = () => <>{me()}<About account={account} /></>;
  const body = () => !cos ? <ActivityIndicator style={{ marginTop: 40 }} color={RED} /> : { dash, list, pays: payList, new: newCo, co: company, me: meAll }[view]();
  const sub = view === 'new' ? 'New company' : view === 'co' && c ? c.name : APP_NAME;
  return (<View style={{ flex: 1, backgroundColor: P.bg }}>
    <Header title={DEVELOPER + ' Admin'} sub={sub} onBack={['new', 'co'].includes(view) ? () => { setErr(''); setView('list'); } : null}
      right={<Row style={{ gap: 6 }}><TouchableOpacity onPress={reload} style={{ padding: 4 }}><Icon n="refresh" s={24} c="#fff" /></TouchableOpacity><TouchableOpacity onPress={onLogout} style={{ padding: 4 }}><Icon n="logout" s={24} c="#fff" /></TouchableOpacity><DevBadge s={32} /></Row>} />
    {!['new', 'co'].includes(view) ? <Row style={{ backgroundColor: '#fff', borderBottomWidth: 1, borderColor: P.l }}>{tabs.map(([k, l, i]) =>
      <TouchableOpacity key={k} onPress={() => { setErr(''); setView(k); }} style={{ flex: 1, alignItems: 'center', paddingVertical: 8, borderBottomWidth: 3, borderColor: view === k ? RED : 'transparent' }}>
        <Icon n={i} s={22} c={view === k ? RED : '#8E8E93'} /><Text style={{ fontSize: 11.5, fontWeight: '700', color: view === k ? RED : '#8E8E93' }}>{l}</Text></TouchableOpacity>)}</Row> : null}
    {err && !['new', 'co'].includes(view) ? <View style={{ padding: 14, paddingBottom: 0 }}><Card><Err e={err} /><Btn o t="Try again" style={{ marginTop: 8 }} onPress={reload} /></Card></View> : null}
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 14, paddingTop: 4, paddingBottom: 40 }}>{body()}<Footer /></ScrollView></View>);
}
