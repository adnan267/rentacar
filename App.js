import React, { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, useColorScheme, Share, Alert, ActivityIndicator, StatusBar, Platform, Image, AppState } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as api from './src/api';
import * as auth from './src/auth';
import Login from './src/Login';
import { SuperAdmin, Users } from './src/Admin';
import { P, applyTheme, R, Btn, Card, T, Row, Pill, Pic, Footer } from './src/ui';
import { DEVELOPER, LOCK_AFTER_MIN } from './src/config';
import { Logo } from './src/logo';
import * as vid from './src/videos';

const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); // local date, not UTC
const D = d => ymd(new Date(Date.now() + d * 864e5));
const show = s => s.split('-').reverse().join('-');
const blank = () => ({ name: '', cnic: '', mobile: '', address: '', custId: null, car: null, from: D(0), to: D(3), deposit: 5000, advance: 10000, method: 'Cash', ph: {},
  vn: '', vyear: 2022, vreg: '', vrate: 0, vseats: 4, odo: 0, fuelS: 'Full', dmg: 0, fuelC: 0, oth: 0 });
const L = { en: { home: 'Home', cars: 'Cars', pay: 'Payments', book: 'New booking', tag: 'Drive Your Journey With Trust' },
            ur: { home: 'ہوم', cars: 'گاڑیاں', pay: 'ادائیگیاں', book: 'نئی بکنگ', tag: 'آپ کے سفر میں ہمارا ساتھ' } };
const ago = iso => { if (!iso) return 'never'; const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' day(s) ago'; };

const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const keep = async r => { // copy the photo into the app's own folder so it stays after the camera/gallery cache is cleared
  if (r.canceled || !r.assets || !r.assets[0]) return null;
  const dir = FileSystem.documentDirectory + 'photos/'; await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  const to = dir + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg'; await FileSystem.copyAsync({ from: r.assets[0].uri, to }); return to; };
const pickPhoto = () => new Promise(resolve => Alert.alert('Add photo', 'Choose a source', [
  { text: 'Camera', onPress: async () => { try { const p = await ImagePicker.requestCameraPermissionsAsync(); if (!p.granted) { Alert.alert('Permission needed', 'Allow camera access in the phone settings.'); return resolve(null); }
    resolve(await keep(await ImagePicker.launchCameraAsync({ quality: 0.6 }))); } catch (e) { Alert.alert('Camera failed', e.message); resolve(null); } } },
  { text: 'Gallery', onPress: async () => { try { resolve(await keep(await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 }))); } catch (e) { Alert.alert('Gallery failed', e.message); resolve(null); } } },
  { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) }], { cancelable: true, onDismiss: () => resolve(null) }));
const makePdf = async (co, b, no, lines, rem) => { try {
  const row = x => `<tr><td style="padding:6px;border-bottom:1px solid #ddd;color:#555">${esc(x[0])}</td><td style="padding:6px;border-bottom:1px solid #ddd;text-align:right"><b>${esc(x[1])}</b></td></tr>`;
  const html = `<html><body style="font-family:sans-serif;padding:24px">${co.logo ? `<div style="text-align:center"><img src="${co.logo}" style="max-height:80px;max-width:160px"/></div>` : ''}<h1 style="color:#0b4d2c;text-align:center;margin:0">${esc(co.name)}</h1>${co.phone || co.address ? `<p style="text-align:center;margin:4px 0;color:#555">${esc([co.address, co.phone].filter(Boolean).join(' · '))}</p>` : ''}<h3 style="text-align:center">Rental Invoice</h3><p style="text-align:center">${esc(no)} - ${esc(show(b.date))}</p><table style="width:100%;border-collapse:collapse">${lines.map(row).join('')}</table><h2 style="text-align:right">Remaining: ${esc(R(rem))}</h2><p style="text-align:center;color:#777">Thank you for choosing ${esc(co.name)}</p><p style="text-align:center;color:#aaa;font-size:10px">Software by ${esc(DEVELOPER)}</p></body></html>`;
  const { uri } = await Print.printToFileAsync({ html }); await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
} catch (x) { Alert.alert('PDF failed', x.message); } };

function Main({ account, setAccount, onLock, onLogout }) {
  const co = account.company || { name: 'Company' }, owner = account.role === 'owner';
  const [cars, setCars] = useState([]), [bk, setBk] = useState([]), [busy, setBusy] = useState(true), [ur, setUr] = useState(false), [custs, setCusts] = useState([]), [q, setQ] = useState(''), [tmp, setTmp] = useState({}), [dp, setDp] = useState(null), [st, setSt] = useState(api.syncStatus()), [pend, setPend] = useState(0);
  const [nav, setNav] = useState({ v: 'home', sel: null }), [step, setStep] = useState(1), [err, setErr] = useState({}), [f, setF] = useState(blank());
  const t = L[ur ? 'ur' : 'en'], go = (v, sel = null) => { setErr({}); setNav({ v, sel }); };
  const load = async () => { try { const [c, b, cu] = await Promise.all([api.listVehicles(), api.listBookings(), api.listCustomers()]); setCars(c); setBk(b); setCusts(cu); }
    catch (e) { Alert.alert('Connection problem', e.message); } setBusy(false); };
  const refresh = async () => setPend(await api.pendingCount());
  const [vids, setVids] = useState([]);
  const loadVids = async () => setVids(await vid.listVideos());
  useEffect(() => { loadVids(); }, [nav]);
  const carOf = b => cars.find(x => x.id === b.vehicleId) || cars.find(x => x.reg === b.reg) || {};
  const record = async meta => { if (await vid.addVideo(meta)) loadVids(); };
  const vrow = v => (<Card key={v.id}><Row><Text style={{ fontSize: 26 }}>🎬</Text><View style={{ flex: 1 }}>
      <T b>{v.label} · {v.car}{v.reg ? ' (' + v.reg + ')' : ''}</T>
      <T m>{new Date(v.at).toLocaleString()} · {vid.mb(v.size)}{v.seconds ? ' · ' + v.seconds + ' s' : ''}{v.inGallery ? ' · in gallery' : ''}</T></View></Row>
    <Row style={{ marginTop: 8, flexWrap: 'wrap' }}><Btn o t="▶ Play" onPress={() => go('vid', { id: v.id, back: nav })} />
      {!v.inGallery && <Btn o t="Save in gallery" onPress={async () => { await vid.saveToGallery(v); loadVids(); }} />}
      <Btn o danger t="Delete" onPress={() => Alert.alert('Delete video?', v.inGallery ? 'It stays in the phone gallery.' : 'It is not in the gallery, so it will be gone for good.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await vid.deleteVideo(v); loadVids(); } }])} /></Row></Card>);
  const vidBlock = (title, list, meta, btn) => (<><T b style={{ marginTop: 14 }}>{title}</T>
    <Btn o t={btn} style={{ marginTop: 6 }} onPress={() => record(meta)} />
    {list.map(vrow)}{!list.length ? <T m style={{ marginTop: 6 }}>No video yet. Videos stay only on this phone.</T> : null}</>);
  useEffect(() => {
    load().then(refresh); api.sync();
    const off = api.onEvent(ev => {
      if (ev.type === 'data') load();
      if (ev.type === 'status') { setSt(api.syncStatus()); refresh(); }
      if (ev.type === 'account') setAccount(ev.account);
      if (ev.type === 'blocked') { Alert.alert('Access stopped', ev.message); onLock(); }
    });
    return off;
  }, []);
  const syncLine = st.state === 'syncing' ? 'Backing up...' : st.state === 'offline' ? 'Offline' + (pend ? ' · ' + pend + ' change(s) will back up when online' : '') : st.state === 'error' ? 'Backup problem: ' + st.error : 'Backed up ' + ago(st.at) + (pend ? ' · ' + pend + ' waiting' : '');
  const newBk = id => { setF({ ...blank(), car: id || null }); setStep(1); setErr({}); go('book'); };
  const car = id => cars.find(c => c.id === id);

  const fld = (k, label, num) => (<View><T m style={{ marginTop: 12, marginBottom: 4 }}>{label}</T>
    <TextInput value={String(f[k])} keyboardType={num ? 'numeric' : 'default'} onChangeText={x => setF({ ...f, [k]: num ? +x.replace(/\D/g, '') : x })}
      style={{ borderWidth: 1.5, borderColor: P.l, borderRadius: 12, padding: 12, color: P.t, backgroundColor: P.card }} />
    {err[k] ? <Text style={{ color: '#c0392b', fontSize: 13, marginTop: 4 }}>{err[k]}</Text> : null}</View>);

  const shiftTo = k => { const d = new Date(f.to + 'T12:00:00'); if (isNaN(d)) return; d.setDate(d.getDate() + k); setF({ ...f, to: ymd(d) }); };
  const dateFld = (k, label) => (<View><T m style={{ marginTop: 12, marginBottom: 4 }}>{label}</T>
    <TouchableOpacity onPress={() => setDp(k)} style={{ borderWidth: 1.5, borderColor: P.l, borderRadius: 12, padding: 12, backgroundColor: P.card }}><T>{show(f[k])} 📅</T></TouchableOpacity>
    {dp === k && <DateTimePicker value={new Date(f[k] + 'T12:00:00')} mode="date" onChange={(ev, d) => { setDp(null); if (ev.type === 'set' && d) setF({ ...f, [k]: ymd(d) }); }} />}
    {err[k] ? <Text style={{ color: '#c0392b', fontSize: 13, marginTop: 4 }}>{err[k]}</Text> : null}</View>);
  const next = async () => {
    const e = {}, c = car(f.car), n = api.days(f.from, f.to);
    if (step === 1 && !f.custId) e.cust = 'Choose a customer or add a new one.';
    if (step === 2) { if (!f.car) e.car = 'Choose a vehicle.'; if (!/^\d{4}-\d{2}-\d{2}$/.test(f.from) || !/^\d{4}-\d{2}-\d{2}$/.test(f.to)) e.from = 'Use the format YYYY-MM-DD.'; else if (f.to <= f.from) e.to = 'Return date must be after pick-up.'; }
    if (step === 3 && f.advance > c.rate * n) e.advance = 'Advance cannot be more than ' + R(c.rate * n) + '.';
    setErr(e); if (Object.keys(e).length) return;
    if (step < 3) return setStep(step + 1);
    try { const cu = custs.find(x => x.id === f.custId); const b = await api.createBooking({ name: cu.name, cnic: cu.cnic, mobile: cu.mobile, vehicleId: f.car, from: f.from, to: f.to, deposit: f.deposit, advance: f.advance, method: f.method });
      await load(); go('inv', b.id); } catch (x) { Alert.alert('Booking failed', x.message); }
  };

  const home = () => (<>
    <View style={{ backgroundColor: '#0f6b3a', borderRadius: 20, padding: 20 }}>
      <Row><Logo co={co} s={56} /><Text style={{ color: '#fff', fontSize: 26, fontWeight: '700', flex: 1 }}>{co.name}</Text></Row>
      <Text style={{ color: '#d6efe0', marginVertical: 8 }}>{t.tag}</Text><Btn light t={t.book} onPress={() => newBk()} style={{ alignSelf: 'flex-start' }} />
      <Text style={{ color: '#d6efe0', marginTop: 10, fontSize: 12 }}>{account.name} ({owner ? 'Owner' : 'Staff'}) · {syncLine}</Text></View>
    <Row style={{ marginTop: 10 }}>{[['Vehicles', cars.length], ['Available', cars.filter(c => c.status === 'Available').length], ['Rented', cars.filter(c => c.status === 'Rented').length]].map(x =>
      <Card key={x[0]} style={{ flex: 1 }}><T big>{x[1]}</T><T m>{x[0]}</T></Card>)}</Row>
    <Card><T m>Received</T><T big>{R(bk.reduce((a, b) => a + b.paid, 0))}</T><T m>Outstanding {R(bk.reduce((a, b) => a + b.total - b.paid, 0))}</T></Card>
    <Row style={{ marginTop: 10, flexWrap: 'wrap' }}><Btn o t="Customers" onPress={() => go('cust')} /><Btn o t="Add vehicle" onPress={() => { setF(blank()); go('vadd'); }} /><Btn o t="Backup" onPress={() => go('bak')} />{owner && <Btn o t="Users" onPress={() => go('users')} />}<Btn o t="Lock" onPress={onLock} /></Row>
    <T b style={{ marginTop: 14 }}>Recent bookings</T>
    {bk.length ? bk.slice(-3).reverse().map(b => <Card key={b.id} onPress={() => go('inv', b.id)}><Row><View style={{ flex: 1 }}><T b>{b.id} · {b.name}</T><T m>{b.car} · {show(b.from)} → {show(b.to)}</T></View><Pill ok={b.paid >= b.total} /></Row></Card>)
      : <Card><T m>No bookings yet. Tap + to create the first one.</T></Card>}<Footer /></>);

  const list = () => cars.map(c => <Card key={c.id} onPress={() => go('det', c.id)}><Row><Pic c={c.color} /><View style={{ flex: 1 }}><T b>{c.name} {c.year}</T><T m>{R(c.rate)} / day</T></View><Pill ok={c.status === 'Available' ? true : undefined} />{c.status !== 'Available' && <T m>{c.status}</T>}</Row></Card>);

  const det = () => { const c = car(nav.sel); return (<>
    <Card style={{ alignItems: 'center' }}><Pic c={c.color} s={160} /><T b style={{ fontSize: 20, marginTop: 10 }}>{c.name} {c.year}</T><T big>{R(c.rate)} / day</T><T m>{c.status}</T></Card>
    <Card>{[['Registration', c.reg], ['Transmission', c.trans], ['Fuel', c.fuel], ['Seats', c.seats]].map(x => <Row key={x[0]} style={{ justifyContent: 'space-between', paddingVertical: 6 }}><T m>{x[0]}</T><T b>{x[1]}</T></Row>)}</Card>
    <Btn t={t.book} dis={c.status !== 'Available'} onPress={() => newBk(c.id)} />{c.status !== 'Rented' && <Btn o t={c.status === 'Maintenance' ? 'Mark available' : 'Send to maintenance'} style={{ marginTop: 8 }} onPress={async () => { await api.updateVehicle(c.id, { status: c.status === 'Maintenance' ? 'Available' : 'Maintenance' }); await load(); }} />}
    {vidBlock('Car videos', vids.filter(v => v.vehicleId === c.id), { vehicleId: c.id, car: c.name, reg: c.reg, label: 'General' }, '🎬 Record car video')}</>); };

  const book = () => { const c = car(f.car), n = api.days(f.from, f.to), total = c ? c.rate * n : 0; return (<>
    <Row style={{ marginVertical: 6 }}>{[1, 2, 3].map(i => <View key={i} style={{ flex: 1, height: 5, borderRadius: 9, backgroundColor: i <= step ? '#1f9d55' : P.l }} />)}</Row>
    <T m>Step {step} of 3 · {['Customer', 'Vehicle and dates', 'Payment'][step - 1]}</T>
    {step === 1 && <><T m style={{ marginTop: 12 }}>Customer</T>{custs.length ? custs.map(c => <Card key={c.id} sel={f.custId === c.id} onPress={() => setF({ ...f, custId: c.id })}><T b>{c.name}</T><T m>{c.cnic} · {c.mobile}</T></Card>) : <Card><T m>No customers yet.</T></Card>}{err.cust ? <Text style={{ color: '#c0392b' }}>{err.cust}</Text> : null}<Btn o t="+ Add new customer" onPress={() => go('cadd', 'book')} style={{ marginTop: 8 }} /></>}
    {step === 2 && <><T m style={{ marginTop: 12 }}>Select vehicle</T>{cars.filter(x => x.status === 'Available').map(x => <Card key={x.id} sel={f.car === x.id} onPress={() => setF({ ...f, car: x.id })}><Row><Pic c={x.color} s={48} /><View><T b>{x.name}</T><T m>{R(x.rate)} / day</T></View></Row></Card>)}
      {err.car ? <Text style={{ color: '#c0392b' }}>{err.car}</Text> : null}{dateFld('from', 'Pick-up date')}{dateFld('to', 'Return date')}<Row style={{ marginTop: 8 }}><Btn o t="- 1 day" onPress={() => shiftTo(-1)} /><Btn o t="+ 1 day" onPress={() => shiftTo(1)} /><T m>{n} day(s)</T></Row></>}
    {step === 3 && <><Card><Row style={{ justifyContent: 'space-between' }}><T>{c.name} × {n} day(s)</T><T b>{R(total)}</T></Row></Card>{fld('deposit', 'Security deposit (Rs.)', 1)}{fld('advance', 'Advance payment (Rs.)', 1)}
      <T m style={{ marginTop: 12 }}>Payment method</T><Row style={{ flexWrap: 'wrap', marginTop: 6 }}>{['Cash', 'JazzCash', 'Easypaisa', 'Bank Transfer'].map(m => <Btn key={m} o={f.method !== m} t={m} onPress={() => setF({ ...f, method: m })} />)}</Row>
      <Card><T m>Remaining balance</T><T big>{R(Math.max(0, total - f.advance))}</T></Card></>}
    <Row style={{ marginTop: 16 }}>{step > 1 && <Btn o t="Back" onPress={() => setStep(step - 1)} />}<Btn t={step < 3 ? 'Next' : 'Confirm booking'} onPress={next} style={{ flex: 1 }} /></Row></>); };

  const pay = () => bk.length ? bk.slice().reverse().map(b => <Card key={b.id}><Row><View style={{ flex: 1 }}><T b>{b.id} · {b.name}</T><T m>{b.car} · {b.method}</T></View><T b>{R(b.total)}</T></Row>
    <T m style={{ marginTop: 6 }}>Received {R(b.paid)} · Remaining {R(b.total - b.paid)}</T>
    <Row style={{ marginTop: 8 }}>{b.total > b.paid && !b.returned ? <Btn t="Record balance received" style={{ flex: 1 }} onPress={async () => { try { await api.recordPayment(b.id, b.total - b.paid, b.method); await load(); } catch (x) { Alert.alert('Payment failed', x.message); } }} /> : b.returned && b.settlement && b.settlement.extraDue > 0 ? <T m style={{ flex: 1 }}>Extra due {R(b.settlement.extraDue)}</T> : <View style={{ flex: 1 }}><Pill ok /></View>}
      <Btn o t="Invoice" onPress={() => go('inv', b.id)} /></Row>{b.returned ? <T m style={{ marginTop: 8 }}>Vehicle returned</T> : !b.handedOver ? <Btn o t="Hand over vehicle" style={{ marginTop: 8 }} onPress={() => { setF(blank()); go('hand', b.id); }} /> : <Btn o t="Return vehicle" style={{ marginTop: 8 }} onPress={() => { setF({ ...blank(), odo: b.handedOver.odometer }); go('ret', b.id); }} />}</Card>) : <Card><T m>No bookings yet. Tap + to create the first one.</T></Card>;

  const inv = () => { const b = bk.find(x => x.id === nav.sel), no = b.id.replace(/^(AH|BK)/, 'INV'), r = b.ret, st = b.settlement, done = b.returned && r && st, rem = done ? Math.max(0, b.total + r.late + r.damage + r.fuelCharge + r.other - b.paid - st.depositApplied) : b.total - b.paid;
    const LINES = [['Customer', b.name], ['CNIC', b.cnic], ['Vehicle', b.car + ' · ' + b.reg], ['Period', show(b.from) + ' to ' + show(b.to)], ['Rent (' + b.days + ' days)', R(b.total)], ['Security deposit', R(b.deposit)], ['Received', '- ' + R(b.paid)], ...(done ? [['Late charge', R(r.late)], ['Damage / fuel / other', R(r.damage + r.fuelCharge + r.other)], ['Taken from deposit', '- ' + R(st.depositApplied)], [st.refund > 0 ? 'Deposit refunded' : 'Extra to pay', R(st.refund > 0 ? st.refund : st.extraDue)]] : [])];
    const msg = `${co.name}\nInvoice ${no}\nCustomer: ${b.name}\nVehicle: ${b.car} (${b.reg})\nTotal: ${R(b.total)}\nReceived: ${R(b.paid)}\nRemaining: ${R(rem)}`;
    return (<><Card>{co.logo ? <Logo co={co} s={64} style={{ alignSelf: 'center', marginBottom: 6 }} /> : null}<Text style={{ textAlign: 'center', color: P.g, fontSize: 22, fontWeight: '700' }}>{co.name}</Text>{co.phone ? <T m style={{ textAlign: 'center' }}>{co.phone}</T> : null}<T b style={{ textAlign: 'center', marginTop: 8 }}>Rental Invoice</T><T m style={{ textAlign: 'center' }}>{no} · {show(b.date)}</T>
      {LINES.map(x =>
        <Row key={x[0]} style={{ justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderColor: P.l }}><T m>{x[0]}</T><T b>{x[1]}</T></Row>)}
      <Row style={{ justifyContent: 'space-between', marginTop: 10 }}><T>Remaining balance</T><T big>{R(rem)}</T></Row></Card>
      <Btn t="Share invoice (text)" onPress={() => Share.share({ message: msg })} /><Btn o t="Save / share PDF" style={{ marginTop: 8 }} onPress={() => makePdf(co, b, no, LINES, rem)} /><T m style={{ marginTop: 8 }}>Pick WhatsApp in the share sheet and press send yourself.</T>
      {vids.some(v => v.bookingId === b.id) ? <><T b style={{ marginTop: 14 }}>Car videos of this booking</T>{vids.filter(v => v.bookingId === b.id).map(vrow)}</> : null}</>); };

  const rep = () => { const m = D(0).slice(0, 7), mo = bk.filter(b => b.date.startsWith(m)), by = {};
    bk.forEach(b => { by[b.car] = (by[b.car] || 0) + b.paid; });
    const csv = ['ID,Customer,Vehicle,From,To,Total,Paid,Remaining', ...bk.map(b => [b.id, b.name, b.car, b.from, b.to, b.total, b.paid, b.total - b.paid].join(','))].join('\n');
    return (<>
      <Row><Card style={{ flex: 1 }}><T m>This month</T><T big>{R(mo.reduce((a, b) => a + b.paid, 0))}</T><T m>{mo.length} bookings</T></Card>
        <Card style={{ flex: 1 }}><T m>Outstanding</T><T big>{R(bk.reduce((a, b) => a + b.total - b.paid, 0))}</T><T m>{bk.filter(b => !b.returned).length} on rent</T></Card></Row>
      <T b style={{ marginTop: 14 }}>Revenue by vehicle</T>
      {Object.keys(by).length ? Object.keys(by).map(k => <Card key={k}><Row style={{ justifyContent: 'space-between' }}><T>{k}</T><T b>{R(by[k])}</T></Row></Card>) : <Card><T m>No data yet.</T></Card>}
      <Btn t="Share report (CSV)" dis={!bk.length} onPress={() => Share.share({ message: csv })} style={{ marginTop: 10 }} /></>); };
  const fuelRow = () => (<><T m style={{ marginTop: 12 }}>Fuel level</T><Row style={{ flexWrap: 'wrap', marginTop: 6 }}>{['Empty', '1/4', '1/2', '3/4', 'Full'].map(x => <Btn key={x} o={f.fuelS !== x} t={x} onPress={() => setF({ ...f, fuelS: x })} />)}</Row></>);
  const cust = () => { const l = custs.filter(c => (c.name + c.cnic + c.mobile).toLowerCase().includes(q.toLowerCase())); return (<>
    <TextInput value={q} onChangeText={setQ} placeholder="Search name, CNIC or mobile" placeholderTextColor={P.m} style={{ borderWidth: 1.5, borderColor: P.l, borderRadius: 12, padding: 12, color: P.t, backgroundColor: P.card }} />
    <Btn t="+ Add customer" onPress={() => go('cadd')} style={{ marginTop: 10 }} />
    {l.length ? l.map(c => <Card key={c.id}><T b>{c.name}</T><T m>{c.cnic} · {c.mobile}</T>{c.address ? <T m>{c.address}</T> : null}{c.photos && Object.keys(c.photos).length ? <Row style={{ marginTop: 6 }}>{Object.values(c.photos).map(u => <Image key={u} source={{ uri: u }} style={{ width: 64, height: 44, borderRadius: 6 }} />)}</Row> : null}<T m>{bk.filter(b => b.cnic === c.cnic).length} booking(s)</T></Card>) : <Card><T m>No customers found.</T></Card>}</>); };
  const cadd = () => (<>{fld('name', 'Full name')}{fld('cnic', 'CNIC (34101-1234567-9)')}{fld('mobile', 'Mobile (0300-1234567)')}{fld('address', 'Address (optional)')}
    <T m style={{ marginTop: 12 }}>Photos (optional)</T><Row style={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>{[['cnic_front', 'CNIC front'], ['cnic_back', 'CNIC back'], ['photo', 'Customer photo']].map(([k, l]) =>
      <TouchableOpacity key={k} onPress={async () => { const u = await pickPhoto(); if (u) setF({ ...f, ph: { ...f.ph, [k]: u } }); }} style={{ width: 104, alignItems: 'center' }}>
        {f.ph[k] ? <Image source={{ uri: f.ph[k] }} style={{ width: 100, height: 66, borderRadius: 8 }} /> : <View style={{ width: 100, height: 66, borderRadius: 8, borderWidth: 1.5, borderColor: P.l, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 22 }}>📷</Text></View>}<T m>{l}</T></TouchableOpacity>)}</Row>
    <Btn t="Save customer" style={{ marginTop: 16 }} onPress={async () => { const e = {};
      if (f.name.trim().length < 3) e.name = 'Enter the customer name.'; if (!/^\d{5}-\d{7}-\d$/.test(f.cnic)) e.cnic = 'Use the format 34101-1234567-9.'; if (!/^03\d{2}-?\d{7}$/.test(f.mobile)) e.mobile = 'Use the format 0300-1234567.';
      setErr(e); if (Object.keys(e).length) return;
      try { const c = await api.addCustomer({ name: f.name.trim(), cnic: f.cnic, mobile: f.mobile, address: f.address.trim(), photos: f.ph }); await load();
        const fromBook = nav.sel === 'book'; setF({ ...f, name: '', cnic: '', mobile: '', address: '', ph: {}, custId: fromBook ? c.id : f.custId }); go(fromBook ? 'book' : 'cust'); }
      catch (x) { Alert.alert('Could not save', x.message); } }} /></>);
  const vadd = () => (<>{fld('vn', 'Vehicle name (e.g. Toyota Corolla)')}{fld('vyear', 'Model year', 1)}{fld('vreg', 'Registration (LEE-1234)')}{fld('vrate', 'Daily rate (Rs.)', 1)}{fld('vseats', 'Seats', 1)}
    <Btn t="Save vehicle" style={{ marginTop: 16 }} onPress={async () => { const e = {};
      if (f.vn.trim().length < 3) e.vn = 'Enter the vehicle name.'; if (f.vreg.trim().length < 3) e.vreg = 'Enter the registration number.'; if (!f.vrate) e.vrate = 'Enter the daily rate.';
      setErr(e); if (Object.keys(e).length) return;
      try { await api.addVehicle({ name: f.vn.trim(), year: f.vyear || null, reg: f.vreg.trim().toUpperCase(), rate: f.vrate, seats: f.vseats || 4 }); await load(); go('cars'); }
      catch (x) { Alert.alert('Could not save', x.message); } }} /></>);
  const hand = () => { const b = bk.find(x => x.id === nav.sel), c = carOf(b); return (<>
    <Card><T b>{b.id} · {b.name}</T><T m>{b.car} · {show(b.from)} → {show(b.to)}</T></Card>
    {fld('odo', 'Odometer reading (km)', 1)}{fuelRow()}
    {vidBlock('Car video before handover', vids.filter(v => v.bookingId === b.id && v.label === 'Handover'), { vehicleId: c.id || b.vehicleId, car: b.car, reg: b.reg, bookingId: b.id, label: 'Handover' }, '🎬 Record car video (recommended)')}
    <Btn t="Confirm handover" style={{ marginTop: 16 }} onPress={async () => { try { await api.handover(nav.sel, { odometer: f.odo, fuel: f.fuelS }); await load(); go('pay'); } catch (x) { Alert.alert('Failed', x.message); } }} /></>); };
  const ret = () => { const b = bk.find(x => x.id === nav.sel), p = api.previewReturn(b, { damage: f.dmg, fuelCharge: f.fuelC, other: f.oth }); return (<>
    <Card><T b>{b.id} · {b.name}</T><T m>{b.car} · due {show(b.to)} · handed over at {b.handedOver.odometer} km</T></Card>
    {fld('odo', 'Odometer now (km)', 1)}{fuelRow()}{vidBlock('Car video at return', vids.filter(v => v.bookingId === b.id && v.label === 'Return'), { vehicleId: carOf(b).id || b.vehicleId, car: b.car, reg: b.reg, bookingId: b.id, label: 'Return' }, '🎬 Record car video at return')}
    {vids.some(v => v.bookingId === b.id && v.label === 'Handover') ? <T m style={{ marginTop: 6 }}>Compare with the handover video: {vids.filter(v => v.bookingId === b.id && v.label === 'Handover').length} saved (Payments → this booking → Invoice).</T> : null}
    {fld('dmg', 'Damage charge (Rs.)', 1)}{fld('fuelC', 'Fuel charge (Rs.)', 1)}{fld('oth', 'Other charges (Rs.)', 1)}
    <Card><Row style={{ justifyContent: 'space-between' }}><T m>Late charge</T><T b>{R(p.late)}</T></Row><Row style={{ justifyContent: 'space-between' }}><T m>Unpaid rent + charges</T><T b>{R(p.owed)}</T></Row><Row style={{ justifyContent: 'space-between' }}><T m>Deposit held</T><T b>{R(b.deposit)}</T></Row>
      <Row style={{ justifyContent: 'space-between', marginTop: 6 }}><T b>{p.extraDue > 0 ? 'Customer must pay' : 'Refund to customer'}</T><T big>{R(p.extraDue > 0 ? p.extraDue : p.refund)}</T></Row></Card>
    <Btn t="Confirm return" onPress={async () => { try { await api.returnVehicle(b.id, { odometer: f.odo, fuel: f.fuelS, damage: f.dmg, fuelCharge: f.fuelC, other: f.oth }); await load(); go('inv', b.id); } catch (x) { Alert.alert('Failed', x.message); } }} /></>); };
  const bak = () => (<><Card><T b>Online backup</T><T m>Everything is saved on this phone. Bookings, payments, customers and cars are also copied online automatically when there is internet. If the phone is reset or lost, install the app and log in to get them back.</T><T m style={{ marginTop: 6, color: '#b36b00' }}>CNIC and customer photos stay ONLY on this phone. They are not backed up online and are lost if the phone is reset.</T><T m style={{ marginTop: 6, color: '#b36b00' }}>Car videos also stay only on this phone ({vids.length} video(s), {vid.mb(vids.reduce((a, v) => a + (v.size || 0), 0))}). Use "Save in gallery" to keep a copy in the phone gallery.</T>
    <T style={{ marginTop: 8 }}>{syncLine}</T><T m>Last full sync: {ago(st.at)}</T>
    <Btn t={st.state === 'syncing' ? 'Backing up...' : 'Back up now'} dis={st.state === 'syncing'} style={{ marginTop: 10 }} onPress={() => api.sync()} /></Card>
    {owner && <><Card><T b>Extra copy as text (optional)</T><T m>Saves the data as text you can send to yourself. Photos are not included.</T>
      <Btn o t="Create text copy" style={{ marginTop: 10 }} onPress={async () => Share.share({ message: await api.exportAll() })} /></Card>
    <Card><T b>Restore from a text copy</T><T m>Paste the whole text here. This REPLACES the company data on all phones after the next backup.</T>
      <TextInput multiline value={tmp.text || ''} onChangeText={x => setTmp({ text: x })} style={{ minHeight: 100, borderWidth: 1.5, borderColor: P.l, borderRadius: 12, padding: 12, color: P.t, marginVertical: 8, textAlignVertical: 'top' }} />
      <Btn o t="Restore" onPress={() => Alert.alert('Replace all data?', 'All company data will be replaced by this copy.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Replace', style: 'destructive', onPress: async () => { try { await api.importAll(tmp.text || ''); setTmp({}); await load(); Alert.alert('Done', 'Data restored.'); } catch (x) { Alert.alert('Not restored', x.message); } } }])} /></Card></>}
    <Card><T b>Account</T><T m>{account.email}</T><T m>{co.name}{co.expires_at ? ' · subscription ends ' + show(co.expires_at) : ''}</T>
      <Row style={{ marginTop: 10 }}><Btn o t="Lock" style={{ flex: 1 }} onPress={onLock} /><Btn o danger t="Log out" style={{ flex: 1 }} onPress={onLogout} /></Row></Card>
    <Footer /></>);
  const users = () => <Users account={account} />;
  const vidv = () => { const v = vids.find(x => x.id === (nav.sel && nav.sel.id)); if (!v) return <Card><T m>Video not found.</T></Card>;
    return (<><vid.Player uri={v.uri} /><Card><T b>{v.label} · {v.car}{v.reg ? ' (' + v.reg + ')' : ''}</T><T m>{new Date(v.at).toLocaleString()} · {vid.mb(v.size)}{v.inGallery ? ' · in gallery' : ''}</T>
      {!v.inGallery && <Btn o t="Save in gallery" style={{ marginTop: 8 }} onPress={async () => { await vid.saveToGallery(v); loadVids(); }} />}</Card></>); };
  const V = { home, cars: list, det, book, pay, inv, rep, cust, cadd, vadd, hand, ret, bak, users, vid: vidv }, tab = nav.v === 'det' ? 'cars' : ['inv', 'hand', 'ret'].includes(nav.v) ? 'pay' : nav.v;
  const title = { home: co.name, cars: t.cars, det: 'Vehicle', book: t.book, pay: t.pay, inv: 'Invoice', rep: 'Reports', cust: 'Customers', cadd: 'New customer', vadd: 'New vehicle', hand: 'Hand over vehicle', ret: 'Return vehicle', bak: 'Backup & account', users: 'Users', vid: 'Car video' }[nav.v];
  const back = { det: 'cars', book: 'home', inv: 'pay', cust: 'home', cadd: nav.sel === 'book' ? 'book' : 'cust', vadd: 'home', hand: 'pay', ret: 'pay', bak: 'home', users: 'home', vid: 'x' }[nav.v];
  const Tab = ({ k, i, l }) => <TouchableOpacity onPress={() => go(k)} style={{ flex: 1, alignItems: 'center', padding: 8 }}><Text style={{ fontSize: 18 }}>{i}</Text><Text style={{ fontSize: 12, color: tab === k ? P.g : P.m, fontWeight: '600' }}>{l}</Text></TouchableOpacity>;
  return (<View style={{ flex: 1, backgroundColor: P.bg, paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 44 }}>
    <Row style={{ padding: 14 }}>{back && <Btn o t="←" onPress={() => nav.v === 'vid' ? go(nav.sel.back.v, nav.sel.back.sel) : go(back)} />}<Text style={{ flex: 1, fontSize: 18, fontWeight: '700', color: P.g }}>{title}</Text><Btn o t={ur ? 'EN' : 'اردو'} onPress={() => setUr(!ur)} /></Row>
    {busy ? <ActivityIndicator style={{ marginTop: 60 }} color={P.g} size="large" /> : <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 14, paddingTop: 0, paddingBottom: 110 }}>{V[nav.v]()}</ScrollView>}
    <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', backgroundColor: P.card, borderTopWidth: 1, borderColor: P.l, paddingBottom: 14 }}>
      <Tab k="home" i="🏠" l={t.home} /><Tab k="cars" i="🚗" l={t.cars} />
      <TouchableOpacity onPress={() => newBk()} style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: P.g, alignItems: 'center', justifyContent: 'center', marginTop: -22 }}><Text style={{ color: '#fff', fontSize: 28 }}>+</Text></TouchableOpacity>
      <Tab k="pay" i="💳" l={t.pay} /><Tab k="rep" i="📊" l="Reports" /></View></View>);
}

export default function App() {
  applyTheme(useColorScheme() === 'dark');
  const [account, setAccount] = useState(null), awayFrom = useRef(null);
  const lockNow = async () => { api.useAccount(null); vid.useVideoCompany(null); setAccount(null); await auth.lock(); };
  useEffect(() => {
    const s = AppState.addEventListener('change', x => {
      if (x === 'background') { if (!awayFrom.current) awayFrom.current = Date.now(); }
      else if (x === 'active') { const away = awayFrom.current ? Date.now() - awayFrom.current : 0; awayFrom.current = null;
        if (away > LOCK_AFTER_MIN * 60000) lockNow(); else api.sync(); }
    });
    return () => s.remove();
  }, []);
  const unlocked = a => { api.useAccount(a.role === 'super' ? null : a); vid.useVideoCompany(a.companyId); setAccount(a); };
  const logout = () => Alert.alert('Log out?', 'Your login will be removed from this phone. To log in again you need the email, password and internet. Data stays on the phone and online.', [
    { text: 'Cancel', style: 'cancel' }, { text: 'Log out', style: 'destructive', onPress: async () => { const id = account.userId; await lockNow(); await auth.forget(id); } }]);
  if (!account) return <View style={{ flex: 1, backgroundColor: P.bg, paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 44 }}><Login onUnlocked={unlocked} /></View>;
  if (account.role === 'super') return <SuperAdmin account={account} onLock={lockNow} onLogout={logout} />;
  return <Main key={account.userId} account={account} setAccount={a => { api.setAccount(a); setAccount(a); }} onLock={lockNow} onLogout={logout} />;
}
