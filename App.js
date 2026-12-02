import React, { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, Share, Alert, ActivityIndicator, Image, AppState, Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as api from './src/api';
import * as auth from './src/auth';
import Login from './src/Login';
import { SuperAdmin, Users, ChangePassword } from './src/Admin';
import { P, RED, R, Btn, Card, T, Row, Pill, Pic, Footer, Header, Tile, Grid, Icon, Section, Err } from './src/ui';
import { DEVELOPER, DEVELOPER_SITE, LOCK_AFTER_MIN } from './src/config';
import { Logo } from './src/logo';
import * as vid from './src/videos';

const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); // local date, not UTC
const D = d => ymd(new Date(Date.now() + d * 864e5));
const show = s => String(s || '').split('-').reverse().join('-');
const blank = () => ({ name: '', cnic: '', mobile: '', address: '', custId: null, ph: {}, car: null, vn: '', vreg: '', vyear: '', vrate: 0, vseats: 4,
  from: D(0), to: D(3), fixed: false, deposit: 5000, advance: 0, method: 'Cash', odo: 0, fuelS: 'Full', dmg: 0, fuelC: 0, oth: 0, cp: {}, rp: {}, rdate: D(0), rdays: 0, temp: 'T' + Date.now() });
const L = { en: { home: 'Home', cars: 'Cars', pay: 'Payments', book: 'New booking', cust: 'Customers', rep: 'Reports', bak: 'Backup', users: 'Users', lock: 'Lock', ret: 'Hand over / Return', vids: 'Car videos', acct: 'My account' },
            ur: { home: 'ہوم', cars: 'گاڑیاں', pay: 'ادائیگیاں', book: 'نئی بکنگ', cust: 'کسٹمرز', rep: 'رپورٹس', bak: 'بیک اپ', users: 'یوزرز', lock: 'لاک', ret: 'گاڑی دینا / واپسی', vids: 'گاڑی کی ویڈیوز', acct: 'میرا اکاؤنٹ' } };
const ago = iso => { if (!iso) return 'never'; const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' day(s) ago'; };
const fmtCnic = x => { const d = x.replace(/\D/g, '').slice(0, 13); return d.length > 12 ? d.slice(0, 5) + '-' + d.slice(5, 12) + '-' + d.slice(12) : d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d; };
const fmtMob = x => { const d = x.replace(/\D/g, '').slice(0, 11); return d.length > 4 ? d.slice(0, 4) + '-' + d.slice(4) : d; };
const digits = x => String(x || '').replace(/\D/g, '');
const PHOTOS = [['photo', 'Customer photo'], ['cnic_front', 'CNIC front'], ['cnic_back', 'CNIC back'], ['lic_front', 'Licence front'], ['lic_back', 'Licence back']];
const SIDES = [['front', 'Front'], ['back', 'Back'], ['left', 'Left side'], ['right', 'Right side']];
const today = () => D(0);
const lateDays = b => !b.returned && b.to && b.to < today() ? api.days(b.to, today()) : 0;

const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const keep = async r => { // copy the photo into the app's own folder so it stays after the camera/gallery cache is cleared
  if (r.canceled || !r.assets || !r.assets[0]) return null;
  const dir = FileSystem.documentDirectory + 'photos/'; await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  const to = dir + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg'; await FileSystem.copyAsync({ from: r.assets[0].uri, to }); return to; };
const pickPhoto = () => new Promise(resolve => Alert.alert('Add photo', 'Saved only on this phone.', [
  { text: 'Camera', onPress: async () => { try { const p = await ImagePicker.requestCameraPermissionsAsync(); if (!p.granted) { Alert.alert('Permission needed', 'Allow camera access in the phone settings.'); return resolve(null); }
    resolve(await keep(await ImagePicker.launchCameraAsync({ quality: 0.6 }))); } catch (e) { Alert.alert('Camera failed', e.message); resolve(null); } } },
  { text: 'Gallery', onPress: async () => { try { resolve(await keep(await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 }))); } catch (e) { Alert.alert('Gallery failed', e.message); resolve(null); } } },
  { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) }], { cancelable: true, onDismiss: () => resolve(null) }));
// Picture for the PDF: made smaller and put inside the page (files on the phone cannot be linked from a PDF).
const pic64 = async uri => { try {
  if (!uri || !(await FileSystem.getInfoAsync(uri)).exists) return null;
  const r = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: 900 } }], { compress: 0.6, format: ImageManipulator.SaveFormat.JPEG, base64: true });
  return 'data:image/jpeg;base64,' + r.base64; } catch (e) { return null; } };
const makePdf = async (co, b, no, lines, rem, cu) => { try {
  const ph = (cu && cu.photos) || {}, cp = b.carPhotos || {}, rp = b.retPhotos || {};
  const load = async list => (await Promise.all(list.map(async ([k, l, uri]) => [l, await pic64(uri)]))).filter(x => x[1]);
  const [face] = await load([['photo', 'Customer', ph.photo]]);
  const docs = await load(PHOTOS.filter(([k]) => k !== 'photo').map(([k, l]) => [k, l, ph[k]]));
  const out = await load(SIDES.map(([k, l]) => [k, l, cp[k]])), back = await load(SIDES.map(([k, l]) => [k, l, rp[k]]));
  const row = x => `<tr><td class="k">${esc(x[0])}</td><td class="v">${esc(x[1])}</td></tr>`;
  const grid = (title, items, note) => items.length ? `<div class="sec"><h3>${esc(title)}</h3>${note ? `<div class="note">${esc(note)}</div>` : ''}<div class="grid">${items.map(([l, src]) => `<div class="ph"><img src="${src}"/><div>${esc(l)}</div></div>`).join('')}</div></div>` : '';
  const site = DEVELOPER_SITE.replace(/^https?:\/\//, ''), h = b.handedOver, r = b.ret;
  const html = `<html><head><meta charset="utf-8"/><style>
    @page { size: A4; margin: 12mm; } * { box-sizing: border-box; } body { font-family: sans-serif; font-size: 11px; color: #222; margin: 0; }
    .top { background: #C62828; color: #fff; padding: 14px 18px; border-radius: 10px; display: flex; align-items: center; gap: 14px; }
    .top img { height: 60px; max-width: 120px; background: #fff; border-radius: 8px; padding: 3px; } .top h1 { margin: 0; font-size: 22px; } .top .inv { margin-left: auto; text-align: right; }
    h3 { color: #C62828; border-bottom: 2px solid #C62828; padding-bottom: 3px; margin: 14px 0 6px; font-size: 13px; }
    .cust { display: flex; gap: 14px; align-items: flex-start; } .cust table { flex: 1; } .face { width: 110px; height: 130px; object-fit: cover; border-radius: 8px; border: 1px solid #ccc; }
    table { width: 100%; border-collapse: collapse; } td { padding: 5px 6px; border-bottom: 1px solid #eee; } td.k { color: #666; width: 45%; } td.v { text-align: right; font-weight: bold; }
    .total { text-align: right; font-size: 18px; color: #C62828; font-weight: bold; margin-top: 8px; }
    .grid { display: flex; flex-wrap: wrap; gap: 8px; } .ph { width: calc(25% - 6px); text-align: center; color: #555; } .ph img { width: 100%; height: 115px; object-fit: cover; border-radius: 6px; border: 1px solid #ddd; }
    .sec { page-break-inside: avoid; } .note { color: #666; margin-bottom: 4px; } .terms { color: #555; font-size: 10px; line-height: 1.5; }
    .sign { display: flex; justify-content: space-between; margin-top: 34px; } .sign div { width: 42%; border-top: 1px solid #333; text-align: center; padding-top: 4px; }
    .foot { text-align: center; color: #999; font-size: 9px; margin-top: 16px; }</style></head><body>
    <div class="top">${co.logo ? `<img src="${co.logo}"/>` : ''}<div><h1>${esc(co.name)}</h1><div>${esc([co.address, co.phone].filter(Boolean).join(' · '))}</div></div>
      <div class="inv"><b>RENTAL INVOICE</b><br/>${esc(no)}<br/>${esc(show(b.date))}</div></div>
    <h3>Customer</h3><div class="cust"><table>${[['Name', b.name], ['CNIC', b.cnic], ['Mobile', b.mobile], ...(cu && cu.address ? [['Address', cu.address]] : [])].map(row).join('')}</table>${face ? `<img class="face" src="${face[1]}"/>` : ''}</div>
    <h3>Rental</h3><table>${lines.filter(x => !['Customer', 'CNIC', 'Mobile'].includes(x[0])).map(row).join('')}</table>
    <div class="total">${rem === null ? 'Balance: worked out when the car is returned (' + esc(R(b.rate)) + ' per day)' : (b.returned ? 'Balance' : 'Remaining') + ': ' + esc(R(rem))}</div>
    ${grid('Customer documents', docs)}
    ${grid('Car at handover', out, h ? `Odometer ${h.odometer} km · Fuel ${h.fuel} · ${new Date(h.at).toLocaleString()}` : '')}
    ${grid('Car at return', back, r ? `Odometer ${r.odometer} km · Fuel ${r.fuel} · ${show(r.date || '')}` : '')}
    <div class="sec"><h3>Terms</h3><div class="terms">1. The customer is responsible for the car, traffic fines and any damage during the rental.<br/>2. Rent is charged per day from pick-up to return. Damage, fuel and other charges are taken from the security deposit first.<br/>3. The car must be returned in the same condition as shown in the handover photos and video.</div>
    <div class="sign"><div>Customer signature</div><div>For ${esc(co.name)}</div></div></div>
    <div class="foot">Software developed by ${esc(DEVELOPER)} · ${esc(site)}</div></body></html>`;
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: no });
} catch (x) { Alert.alert('PDF failed', x.message); } };

function Main({ account, setAccount, onLock, onLogout }) {
  const co = account.company || { name: 'Company' }, owner = account.role === 'owner';
  const [cars, setCars] = useState([]), [bk, setBk] = useState([]), [custs, setCusts] = useState([]), [busy, setBusy] = useState(true), [ur, setUr] = useState(false);
  const [q, setQ] = useState(''), [tmp, setTmp] = useState({}), [dp, setDp] = useState(null), [st, setSt] = useState(api.syncStatus()), [pend, setPend] = useState(0), [vids, setVids] = useState([]);
  const [nav, setNav] = useState({ v: 'home', sel: null }), [rec, setRec] = useState(null), [step, setStep] = useState(1), [err, setErr] = useState({}), [f, setF] = useState(blank());
  const t = L[ur ? 'ur' : 'en'], go = (v, sel = null) => { setErr({}); setNav({ v, sel }); };
  const load = async () => { try { const [c, b, cu] = await Promise.all([api.listVehicles(), api.listBookings(), api.listCustomers()]); setCars(c); setBk(b); setCusts(cu); }
    catch (e) { Alert.alert('Problem', e.message); } setBusy(false); };
  const refresh = async () => setPend(await api.pendingCount());
  const loadVids = async () => setVids(await vid.listVideos());
  useEffect(() => { loadVids(); }, [nav]);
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
  const syncLine = st.state === 'syncing' ? 'Backing up...' : st.state === 'offline' ? 'Offline' + (pend ? ' · ' + pend + ' change(s) waiting' : '') : st.state === 'error' ? 'Backup problem: ' + st.error : 'Backed up ' + ago(st.at) + (pend ? ' · ' + pend + ' waiting' : '');
  const car = id => cars.find(c => c.id === id);
  const carOf = b => cars.find(x => x.id === b.vehicleId) || cars.find(x => x.reg === b.reg) || {};
  const newBk = id => { const c = id && car(id); setF({ ...blank(), ...(c ? { car: c.id, vn: c.name, vreg: c.reg, vyear: c.year || '', vrate: c.rate } : {}) }); setStep(1); setErr({}); go('book'); };

  // ---- small building blocks ----
  const fld = (k, label, o = {}) => (<View><T m style={{ marginTop: 12, marginBottom: 4 }}>{label}</T>
    <TextInput value={o.num && !f[k] ? '' : String(f[k] ?? '')} placeholder={o.ph || (o.num ? '0' : undefined)} placeholderTextColor="#A1A1AA" keyboardType={o.num ? 'number-pad' : o.phone ? 'phone-pad' : 'default'} autoCapitalize={o.caps ? 'characters' : 'words'} autoCorrect={false}
      onChangeText={x => { const v = o.num ? +x.replace(/\D/g, '') : o.fmt ? o.fmt(x) : x; o.on ? o.on(v) : setF({ ...f, [k]: v }); }}
      style={{ borderWidth: 1.5, borderColor: err[k] ? RED : P.l, borderRadius: 12, padding: 12, color: P.t, backgroundColor: P.card }} />
    <Err e={err[k]} /></View>);
  const shiftTo = k => { const d = new Date(f.to + 'T12:00:00'); if (isNaN(d)) return; d.setDate(d.getDate() + k); setF({ ...f, to: ymd(d) }); };
  const dateFld = (k, label) => (<View style={{ flex: 1 }}><T m style={{ marginTop: 12, marginBottom: 4 }}>{label}</T>
    <TouchableOpacity onPress={() => setDp(k)} style={{ borderWidth: 1.5, borderColor: err[k] ? RED : P.l, borderRadius: 12, padding: 12, backgroundColor: P.card, flexDirection: 'row', justifyContent: 'space-between' }}><T>{show(f[k])}</T><Icon n="calendar" s={20} /></TouchableOpacity>
    {dp === k && <DateTimePicker value={new Date(f[k] + 'T12:00:00')} mode="date" onChange={(ev, d) => { setDp(null); if (ev.type === 'set' && d) setF({ ...f, [k]: ymd(d) }); }} />}
    <Err e={err[k]} /></View>);
  const photoGrid = (title, list, key, cols = 3) => (<><T m style={{ marginTop: 12 }}>{title}</T><Row style={{ flexWrap: 'wrap', alignItems: 'flex-start', marginTop: 6, gap: 8 }}>{list.map(([k, l]) =>
    <TouchableOpacity key={k} onPress={async () => { const u = await pickPhoto(); if (u) setF(x => ({ ...x, [key]: { ...x[key], [k]: u } })); }} style={{ width: cols === 2 ? '48%' : '31%', alignItems: 'center' }}>
      {f[key][k] ? <Image source={{ uri: f[key][k] }} style={{ width: '100%', aspectRatio: 1.4, borderRadius: 10 }} /> : <View style={{ width: '100%', aspectRatio: 1.4, borderRadius: 10, borderWidth: 1.5, borderStyle: 'dashed', borderColor: RED, alignItems: 'center', justifyContent: 'center', backgroundColor: P.sel }}><Icon n={k === 'photo' ? 'account-box' : k.startsWith('lic') ? 'card-account-details-outline' : k.startsWith('cnic') ? 'card-account-details' : 'car-side'} s={28} /></View>}
      <T m style={{ textAlign: 'center', marginTop: 2 }}>{l}</T></TouchableOpacity>)}</Row></>);
  const photoRow = () => photoGrid('Customer photo, CNIC and driving licence (saved only on this phone)', PHOTOS, 'ph');
  const thumbs = (title, list, obj) => list.some(([k]) => obj && obj[k]) ? <><Section t={title} /><Row style={{ flexWrap: 'wrap', gap: 8 }}>{list.filter(([k]) => obj[k]).map(([k, l]) => <View key={k} style={{ width: '31%' }}><Image source={{ uri: obj[k] }} style={{ width: '100%', aspectRatio: 1.4, borderRadius: 10 }} /><T m style={{ textAlign: 'center' }}>{l}</T></View>)}</Row></> : null;
  const chip = (label, sel, onPress) => <TouchableOpacity key={label} onPress={onPress} style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 99, borderWidth: 1.5, borderColor: RED, backgroundColor: sel ? RED : '#fff' }}><Text style={{ color: sel ? '#fff' : RED, fontWeight: '700' }}>{label}</Text></TouchableOpacity>;
  const kv = (k, v) => <Row key={k} style={{ justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderColor: P.l }}><T m>{k}</T><T b style={{ flexShrink: 1, textAlign: 'right' }}>{v}</T></Row>;

  // ---- videos (phone only) ----
  const openRecorder = () => new Promise(res => setRec({ res }));
  const record = async meta => { if (await vid.addVideo(meta, openRecorder)) loadVids(); };
  const vrow = v => (<Card key={v.id}><Row><View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: P.sel, alignItems: 'center', justifyContent: 'center' }}><Icon n="video" s={24} /></View><View style={{ flex: 1 }}>
      <T b>{v.label} · {v.car}{v.reg ? ' (' + v.reg + ')' : ''}</T>
      <T m>{new Date(v.at).toLocaleString()} · {vid.mb(v.size)}{v.seconds ? ' · ' + v.seconds + ' s' : ''}{v.inGallery ? ' · in gallery' : ''}</T></View></Row>
    <Row style={{ marginTop: 8, flexWrap: 'wrap' }}><Btn o icon="play" t="Play" onPress={() => go('vid', { id: v.id, back: nav })} />
      {!v.inGallery && <Btn o icon="download" t="Save in gallery" onPress={async () => { await vid.saveToGallery(v); loadVids(); }} />}
      <Btn o danger icon="delete" t="Delete" onPress={() => Alert.alert('Delete video?', v.inGallery ? 'It stays in the phone gallery.' : 'It is not in the gallery, so it will be gone for good.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await vid.deleteVideo(v); loadVids(); } }])} /></Row></Card>);
  const vidBlock = (title, list, meta, btn) => (<><Section t={title} />
    <Btn o icon="video-plus" t={btn} style={{ marginTop: 6 }} onPress={() => record(meta)} />
    {list.map(vrow)}{!list.length ? <T m style={{ marginTop: 6 }}>No video yet. Videos stay only on this phone.</T> : null}</>);

  // ---- booking: customer and car typed here, saved automatically ----
  const custMatches = () => { if (f.custId) return []; const c = digits(f.cnic), n = f.name.trim().toLowerCase(), m = digits(f.mobile);
    return custs.filter(x => (c.length >= 4 && digits(x.cnic).startsWith(c)) || (n.length >= 3 && x.name.toLowerCase().includes(n)) || (m.length >= 6 && digits(x.mobile).startsWith(m))).slice(0, 4); };
  const pickCust = x => setF({ ...f, custId: x.id, name: x.name, cnic: x.cnic, mobile: x.mobile, address: x.address || '', ph: { ...(x.photos || {}), ...f.ph } });
  const onCnic = v => { const x = digits(v).length === 13 && custs.find(c => digits(c.cnic) === digits(v)); if (x) pickCust({ ...x, cnic: v }); else setF({ ...f, cnic: v, custId: f.custId && v === f.cnic ? f.custId : null }); };
  const carMatches = () => { if (f.car) return []; const r = api.normReg(f.vreg), n = f.vn.trim().toLowerCase();
    return cars.filter(x => (r.length >= 2 && api.normReg(x.reg).includes(r)) || (n.length >= 3 && x.name.toLowerCase().includes(n))).slice(0, 4); };
  const pickCar = x => setF({ ...f, car: x.id, vn: x.name, vreg: x.reg, vyear: x.year || '', vrate: x.rate });
  const clash = () => cars.find(x => api.normReg(x.reg) === api.normReg(f.vreg) && x.status !== 'Available');
  const next = async () => {
    const e = {}, n = f.fixed ? api.days(f.from, f.to) : 1, total = f.fixed ? f.vrate * n : Infinity;
    if (step === 1) { if (f.name.trim().length < 3) e.name = 'Enter the customer name.'; if (digits(f.cnic).length !== 13) e.cnic = 'CNIC must have 13 digits (with or without dashes).'; if (!/^03\d{9}$/.test(digits(f.mobile))) e.mobile = 'Mobile must be 11 digits, like 03001234567.'; }
    if (step === 2) { if (f.vn.trim().length < 2) e.vn = 'Enter the car name.'; if (api.normReg(f.vreg).length < 3) e.vreg = 'Enter the car number.'; else if (clash()) e.vreg = clash().name + ' (' + clash().reg + ') is ' + (clash().status === 'Rented' ? 'already on rent.' : 'in maintenance.');
      if (!f.vrate) e.vrate = 'Enter the rent per day.'; if (f.fixed && f.to <= f.from) e.to = 'Return date must be after pick-up.'; }
    if (step === 3 && f.advance > total) e.advance = 'Advance cannot be more than ' + R(total) + '.';
    setErr(e); if (Object.keys(e).length) return;
    if (step < 3) return setStep(step + 1);
    try {
      const b = await api.createBooking({ customer: { name: f.name.trim(), cnic: fmtCnic(f.cnic), mobile: fmtMob(f.mobile), address: f.address.trim(), photos: f.ph },
        vehicle: { name: f.vn.trim(), reg: f.vreg, year: +f.vyear || null, rate: f.vrate }, from: f.from, to: f.fixed ? f.to : null, deposit: f.deposit, advance: f.advance, method: f.method, carPhotos: f.cp });
      await vid.attach(f.temp, { bookingId: b.id, vehicleId: b.vehicleId, car: b.car, reg: b.reg });
      await load(); go('inv', b.id);
    } catch (x) { Alert.alert('Booking failed', x.message); }
  };
  const book = () => { const n = api.days(f.from, f.to), total = f.vrate * n, cm = step === 1 ? custMatches() : [], km = step === 2 ? carMatches() : [], avail = cars.filter(x => x.status === 'Available'); return (<>
    <Row style={{ marginVertical: 8 }}>{['Customer', 'Car & dates', 'Payment'].map((l, i) => <View key={l} style={{ flex: 1, alignItems: 'center' }}>
      <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: i + 1 <= step ? RED : P.l, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '800' }}>{i + 1}</Text></View>
      <T m style={{ marginTop: 4, color: i + 1 === step ? RED : P.m, fontWeight: '700' }}>{l}</T></View>)}</Row>
    {step === 1 && <Card>
      <Row><Icon n="account" /><T b style={{ fontSize: 16 }}>Customer details</T></Row>
      {fld('cnic', 'CNIC number', { phone: true, fmt: fmtCnic, on: onCnic, ph: '3410112345679 or 34101-1234567-9' })}
      {cm.length ? <><T m style={{ marginTop: 8 }}>Returning customer? Tap to fill:</T>{cm.map(x => <Card key={x.id} onPress={() => pickCust(x)} style={{ backgroundColor: P.sel, borderColor: RED }}><Row><Icon n="account-check" /><View style={{ flex: 1 }}><T b>{x.name}</T><T m>{x.cnic} · {x.mobile}</T></View></Row></Card>)}</> : null}
      {f.custId ? <Pill ok t="Saved customer — details filled" /> : null}
      {fld('name', 'Full name', { ph: 'Customer name' })}
      {fld('mobile', 'Mobile', { phone: true, fmt: fmtMob, ph: '0300-1234567' })}
      {fld('address', 'Address (optional)')}
      {photoRow()}
      <T m style={{ marginTop: 10 }}>New customers are saved automatically with the booking.</T></Card>}
    {step === 2 && <><Card>
      <Row><Icon n="car" /><T b style={{ fontSize: 16 }}>Car details</T></Row>
      {avail.length && !f.car ? <><T m style={{ marginTop: 8 }}>Your available cars (tap to fill):</T><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 6 }}>{avail.map(x => chip(x.name + ' · ' + x.reg, false, () => pickCar(x)))}</ScrollView></> : null}
      {fld('vreg', 'Car number (registration)', { caps: true, ph: 'LEA-1234', on: v => setF({ ...f, vreg: v.toUpperCase(), car: null }) })}
      {km.length ? km.map(x => <Card key={x.id} onPress={() => x.status === 'Available' ? pickCar(x) : Alert.alert('Not available', x.name + ' is ' + x.status + '.')} style={{ backgroundColor: P.sel, borderColor: RED }}><Row><Icon n="car-info" /><View style={{ flex: 1 }}><T b>{x.name} {x.year || ''}</T><T m>{x.reg} · {R(x.rate)}/day · {x.status}</T></View></Row></Card>) : null}
      {fld('vn', 'Car name', { ph: 'Toyota Corolla', on: v => setF({ ...f, vn: v }) })}
      <Row style={{ alignItems: 'flex-start' }}><View style={{ flex: 1 }}>{fld('vyear', 'Model (year)', { num: true, ph: '2022' })}</View><View style={{ flex: 1 }}>{fld('vrate', 'Rent per day (Rs.)', { num: true })}</View></Row>
      {f.car ? <Pill ok t="Saved car — details filled" /> : f.vreg ? <T m style={{ marginTop: 6 }}>New car — it will be saved automatically.</T> : null}</Card>
      <Card><Row><Icon n="calendar-range" /><T b style={{ fontSize: 16 }}>Dates</T></Row>
        <Row style={{ alignItems: 'flex-start' }}>{dateFld('from', 'Car given on (pick-up)')}</Row>
        <T m style={{ marginTop: 12 }}>Return date</T>
        <Row style={{ flexWrap: 'wrap', marginTop: 6 }}>{chip('Not fixed — at return', !f.fixed, () => setF({ ...f, fixed: false }))}{chip('Set return date', f.fixed, () => setF({ ...f, fixed: true, to: f.to > f.from ? f.to : f.from }))}</Row>
        {f.fixed ? <><Row style={{ alignItems: 'flex-start' }}>{dateFld('to', 'Return')}</Row>
          <Row style={{ marginTop: 8 }}><Btn o t="- 1 day" onPress={() => shiftTo(-1)} /><Btn o t="+ 1 day" onPress={() => shiftTo(1)} /><T b>{n} day(s)</T></Row></>
          : <T m style={{ marginTop: 8 }}>The return date is filled in automatically when the car comes back, and the rent is worked out then ({R(f.vrate)} per day).</T>}</Card>
      <Card><Row><Icon n="camera" /><T b style={{ fontSize: 16 }}>Car photos before giving</T></Row>{photoGrid('Front, back, left and right (saved only on this phone)', SIDES, 'cp', 2)}</Card>
      {vidBlock('Car video (condition before giving the car)', vids.filter(v => v.temp === f.temp), { temp: f.temp, car: f.vn || 'Car', reg: f.vreg, label: 'Handover' }, 'Record car video')}</>}
    {step === 3 && <><Card><Row><Icon n="receipt" /><T b style={{ fontSize: 16 }}>Summary</T></Row>
      {kv('Customer', f.name)}{kv('CNIC', fmtCnic(f.cnic))}{kv('Car', f.vn + ' · ' + f.vreg)}{kv('Pick-up', show(f.from))}{kv('Return', f.fixed ? show(f.to) : 'Not fixed (at return)')}{kv('Rent', R(f.vrate) + (f.fixed ? ' × ' + n + ' day(s)' : ' per day'))}
      <Row style={{ justifyContent: 'space-between', marginTop: 8 }}><T b>{f.fixed ? 'Total rent' : 'Rent per day'}</T><T big>{R(f.fixed ? total : f.vrate)}</T></Row></Card>
      <Card>{fld('deposit', 'Security deposit (Rs.)', { num: true })}{fld('advance', 'Advance payment (Rs.)', { num: true })}
        <T m style={{ marginTop: 12 }}>Payment method</T><Row style={{ flexWrap: 'wrap', marginTop: 6 }}>{['Cash', 'JazzCash', 'Easypaisa', 'Bank Transfer'].map(m => chip(m, f.method === m, () => setF({ ...f, method: m })))}</Row>
        {f.fixed ? <Row style={{ justifyContent: 'space-between', marginTop: 12 }}><T b>Remaining balance</T><T big>{R(Math.max(0, total - f.advance))}</T></Row> : <T m style={{ marginTop: 12 }}>The balance is worked out at return.</T>}</Card></>}
    <Row style={{ marginTop: 12 }}>{step > 1 && <Btn o icon="arrow-left" t="Back" onPress={() => setStep(step - 1)} />}<Btn icon={step < 3 ? 'arrow-right' : 'check'} t={step < 3 ? 'Next' : 'Confirm booking'} onPress={next} style={{ flex: 1 }} /></Row></>); };

  // ---- screens ----
  const month = D(0).slice(0, 7), onRent = bk.filter(b => !b.returned), dueBack = onRent.filter(b => b.to <= D(0)).length;
  const home = () => (<>
    <Row style={{ marginTop: 12 }}>{[['Available', cars.filter(c => c.status === 'Available').length, 'car'], ['On rent', onRent.length, 'car-arrow-right'], ['Due back', dueBack, 'calendar-clock']].map(x =>
      <Card key={x[0]} style={{ flex: 1, alignItems: 'center', paddingVertical: 10 }}><Icon n={x[2]} s={22} /><T big>{x[1]}</T><T m>{x[0]}</T></Card>)}</Row>
    <Card><Row style={{ justifyContent: 'space-between' }}><View><T m>Received this month</T><T big>{R(bk.filter(b => b.date.startsWith(month)).reduce((a, b) => a + b.paid, 0))}</T></View>
      <View style={{ alignItems: 'flex-end' }}><T m>Outstanding</T><T b style={{ color: P.warn, fontSize: 18 }}>{R(bk.reduce((a, b) => a + Math.max(0, b.total - b.paid), 0))}</T></View></Row></Card>
    <Grid>
      <Tile icon="calendar-plus" t={t.book} onPress={() => newBk()} />
      <Tile icon="car-key" t={t.ret} badge={onRent.length || null} onPress={() => go('pay')} />
      <Tile icon="video" t={t.vids} badge={vids.length || null} onPress={() => go('vlist')} />
      <Tile icon="car-multiple" t={t.cars} onPress={() => go('cars')} />
      <Tile icon="account-multiple" t={t.cust} onPress={() => go('cust')} />
      <Tile icon="chart-bar" t={t.rep} onPress={() => go('rep')} />
      <Tile icon="cloud-sync" t={t.bak} badge={pend || null} onPress={() => go('bak')} />
      {owner ? <Tile icon="account-cog" t={t.users} onPress={() => go('users')} /> : <Tile icon="lock" t={t.lock} onPress={onLock} />}
      <Tile icon="account-key" t={t.acct} onPress={() => go('acct')} />
    </Grid>
    <Section t="Recent bookings" />
    {bk.length ? bk.slice(-4).reverse().map(b => <Card key={b.id} onPress={() => go('inv', b.id)}><Row><View style={{ flex: 1 }}><T b>{b.name}</T><T m>{b.car} · {b.reg} · {show(b.from)} → {b.to ? show(b.to) : 'open'}</T></View><Pill ok={b.returned ? b.paid >= b.total : b.open ? null : b.paid >= b.total} t={b.returned ? 'Returned' : b.open ? 'On rent' : undefined} /></Row></Card>)
      : <Card><T m>No bookings yet. Tap "New booking" to start.</T></Card>}<Footer /></>);

  const list = () => (<>{cars.length ? null : <Card><T m>No cars yet. Cars are saved automatically when you make a booking.</T></Card>}
    {cars.map(c => <Card key={c.id} onPress={() => go('det', c.id)}><Row><Pic c={c.color} /><View style={{ flex: 1 }}><T b>{c.name} {c.year || ''}</T><T m>{c.reg} · {R(c.rate)} / day</T></View><Pill ok={c.status === 'Available'} t={c.status} /></Row></Card>)}
    <Btn o icon="plus" t="Add car (optional)" style={{ marginTop: 8 }} onPress={() => { setF(blank()); go('vadd'); }} /></>);

  const det = () => { const c = car(nav.sel); if (!c) return <Card><T m>Car not found.</T></Card>; return (<>
    <Card style={{ alignItems: 'center' }}><Pic c={c.color} s={150} /><T b style={{ fontSize: 20, marginTop: 10 }}>{c.name} {c.year || ''}</T><T big>{R(c.rate)} / day</T><Pill ok={c.status === 'Available'} t={c.status} /></Card>
    <Card>{kv('Car number', c.reg)}{kv('Model', c.year || '-')}{kv('Bookings', bk.filter(b => b.vehicleId === c.id || b.reg === c.reg).length)}</Card>
    <Btn icon="calendar-plus" t={t.book} dis={c.status !== 'Available'} onPress={() => newBk(c.id)} />{c.status !== 'Rented' && <Btn o t={c.status === 'Maintenance' ? 'Mark available' : 'Send to maintenance'} style={{ marginTop: 8 }} onPress={async () => { await api.updateVehicle(c.id, { status: c.status === 'Maintenance' ? 'Available' : 'Maintenance' }); await load(); }} />}
    {vidBlock('Car videos', vids.filter(v => v.vehicleId === c.id), { vehicleId: c.id, car: c.name, reg: c.reg, label: 'General' }, 'Record car video')}</>); };

  const pay = () => bk.length ? bk.slice().reverse().map(b => { const late = lateDays(b), soFar = b.open && !b.returned ? api.daysUsed(b) : 0; return (<Card key={b.id}>
    <Row><View style={{ flex: 1 }}><T b>{b.name}</T><T m>{b.id} · {b.car} · {b.reg}</T><T m>{show(b.from)} → {b.to ? show(b.to) : 'return not fixed'}</T></View>
      <View style={{ alignItems: 'flex-end' }}><T b>{b.open && !b.returned ? R(b.rate) + '/day' : R(b.total)}</T>{late ? <Pill ok={false} t={'Late ' + late + ' day(s)'} /> : null}</View></Row>
    {b.open && !b.returned ? <T m style={{ marginTop: 6 }}>{soFar} day(s) so far ≈ {R(soFar * b.rate)} · received {R(b.paid)} · rent is worked out at return</T>
      : <T m style={{ marginTop: 6 }}>Received {R(b.paid)} · Remaining {R(Math.max(0, b.total - b.paid))}</T>}
    <Row style={{ marginTop: 8, flexWrap: 'wrap' }}>{b.total > b.paid && !b.returned && !b.open ? <Btn icon="cash-check" t="Balance received" style={{ flex: 1 }} onPress={async () => { try { await api.recordPayment(b.id, b.total - b.paid, b.method); await load(); } catch (x) { Alert.alert('Payment failed', x.message); } }} /> : b.returned && b.settlement && b.settlement.extraDue > 0 ? <T m style={{ flex: 1 }}>Extra due {R(b.settlement.extraDue)}</T> : <View style={{ flex: 1 }}>{b.returned || !b.open ? <Pill ok /> : null}</View>}
      <Btn o icon="phone" t="Call" onPress={() => Linking.openURL('tel:' + digits(b.mobile)).catch(() => {})} />
      <Btn o icon="file-document" t="Invoice" onPress={() => go('inv', b.id)} /></Row>
    {b.returned ? <T m style={{ marginTop: 8 }}>Car returned {b.ret && b.ret.date ? 'on ' + show(b.ret.date) : ''}</T> : !b.handedOver ? <Btn o icon="car-arrow-right" t="Hand over car" style={{ marginTop: 8 }} onPress={() => { setF({ ...blank(), cp: { ...(b.carPhotos || {}) } }); go('hand', b.id); }} /> : <Btn o icon="car-arrow-left" t="Return car" style={{ marginTop: 8 }} onPress={() => { setF({ ...blank(), odo: b.handedOver.odometer, rdate: today() < b.from ? b.from : today() }); go('ret', b.id); }} />}</Card>); }) : <Card><T m>No bookings yet.</T></Card>;

  const inv = () => { const b = bk.find(x => x.id === nav.sel); if (!b) return <Card><T m>Booking not found.</T></Card>;
    const no = b.id.replace(/^(AH|BK)/, 'INV'), r = b.ret, s = b.settlement, done = b.returned && r && s, rem = done ? Math.max(0, b.total + (r.late || 0) + r.damage + r.fuelCharge + r.other - b.paid - s.depositApplied) : b.open ? null : Math.max(0, b.total - b.paid);
    const cu = custs.find(x => x.id === b.customerId) || custs.find(x => digits(x.cnic) === digits(b.cnic)), ph = (cu && cu.photos) || {};
    const LINES = [['Customer', b.name], ['CNIC', b.cnic], ['Mobile', b.mobile], ['Car', b.car + ' · ' + b.reg + (b.model ? ' · ' + b.model : '')], ['Period', show(b.from) + ' to ' + (b.to ? show(b.to) : 'not fixed yet')], ...(b.open && !b.returned ? [['Rent per day', R(b.rate)]] : [['Rent (' + b.days + ' day(s) × ' + R(b.rate) + ')', R(b.total)]]), ['Security deposit', R(b.deposit)], ['Received', '- ' + R(b.paid)], ...(done ? [...(r.late ? [['Late charge', R(r.late)]] : []), ['Damage / fuel / other', R(r.damage + r.fuelCharge + r.other)], ['Taken from deposit', '- ' + R(s.depositApplied)], [s.refund > 0 ? 'Deposit refunded' : 'Extra to pay', R(s.refund > 0 ? s.refund : s.extraDue)]] : [])];
    const msg = `${co.name}\nInvoice ${no}\nCustomer: ${b.name}\nCar: ${b.car} (${b.reg})\n` + (rem === null ? `Rent: ${R(b.rate)} per day (balance at return)\nReceived: ${R(b.paid)}` : `Total: ${R(b.total)}\nReceived: ${R(b.paid)}\nRemaining: ${R(rem)}`);
    return (<><Card style={{ padding: 0, overflow: 'hidden' }}>
      <View style={{ backgroundColor: RED, padding: 14, alignItems: 'center' }}>{co.logo ? <Logo co={co} s={56} style={{ marginBottom: 6 }} /> : null}<Text style={{ color: '#fff', fontSize: 20, fontWeight: '800' }}>{co.name}</Text>{co.phone ? <Text style={{ color: '#FFDADA' }}>{co.phone}</Text> : null}</View>
      <View style={{ padding: 14 }}><T b style={{ textAlign: 'center' }}>Rental Invoice</T><T m style={{ textAlign: 'center' }}>{no} · {show(b.date)}</T>
      {LINES.map(x => kv(x[0], x[1]))}
      {rem === null ? <T m style={{ marginTop: 10 }}>Return date not fixed: the balance is worked out when the car comes back.</T> : <Row style={{ justifyContent: 'space-between', marginTop: 10 }}><T b>Remaining balance</T><T big>{R(rem)}</T></Row>}</View></Card>
      {thumbs('Customer photos (this phone)', PHOTOS, ph)}{thumbs('Car at handover', SIDES, b.carPhotos)}{thumbs('Car at return', SIDES, b.retPhotos)}
      <Btn icon="share-variant" t="Share invoice (text)" style={{ marginTop: 10 }} onPress={() => Share.share({ message: msg })} /><Btn o icon="file-pdf-box" t="A4 PDF invoice (with photos)" style={{ marginTop: 8 }} onPress={() => makePdf(co, b, no, LINES, rem, cu)} /><T m style={{ marginTop: 8 }}>Pick WhatsApp in the share sheet and press send yourself.</T>
      {vids.some(v => v.bookingId === b.id) ? <><Section t="Car videos of this booking" />{vids.filter(v => v.bookingId === b.id).map(vrow)}</> : null}</>); };

  const rep = () => { const mo = bk.filter(b => b.date.startsWith(month)), by = {};
    bk.forEach(b => { by[b.car + ' · ' + b.reg] = (by[b.car + ' · ' + b.reg] || 0) + b.paid; });
    const csv = ['ID,Customer,CNIC,Car,Number,From,To,Total,Paid,Remaining', ...bk.map(b => [b.id, b.name, b.cnic, b.car, b.reg, b.from, b.to, b.total, b.paid, b.total - b.paid].join(','))].join('\n');
    return (<>
      <Row><Card style={{ flex: 1 }}><T m>This month</T><T big>{R(mo.reduce((a, b) => a + b.paid, 0))}</T><T m>{mo.length} bookings</T></Card>
        <Card style={{ flex: 1 }}><T m>Outstanding</T><T big>{R(bk.reduce((a, b) => a + Math.max(0, b.total - b.paid), 0))}</T><T m>{onRent.length} on rent</T></Card></Row>
      <Section t="Income by car" />
      {Object.keys(by).length ? Object.keys(by).sort((a, b) => by[b] - by[a]).map(k => <Card key={k}><Row style={{ justifyContent: 'space-between' }}><T style={{ flex: 1 }}>{k}</T><T b>{R(by[k])}</T></Row></Card>) : <Card><T m>No data yet.</T></Card>}
      <Btn icon="share-variant" t="Share report (CSV)" dis={!bk.length} onPress={() => Share.share({ message: csv })} style={{ marginTop: 10 }} /></>); };
  const fuelRow = () => (<><T m style={{ marginTop: 12 }}>Fuel level</T><Row style={{ flexWrap: 'wrap', marginTop: 6 }}>{['Empty', '1/4', '1/2', '3/4', 'Full'].map(x => chip(x, f.fuelS === x, () => setF({ ...f, fuelS: x })))}</Row></>);
  const cust = () => { const l = custs.filter(c => (c.name + ' ' + c.cnic + ' ' + c.mobile).toLowerCase().includes(q.toLowerCase().trim()) || (digits(q).length >= 3 && (digits(c.cnic).includes(digits(q)) || digits(c.mobile).includes(digits(q))))); return (<>
    <TextInput value={q} onChangeText={setQ} placeholder="Search name, CNIC or mobile" placeholderTextColor="#A1A1AA" style={{ borderWidth: 1.5, borderColor: P.l, borderRadius: 12, padding: 12, color: P.t, backgroundColor: P.card, marginTop: 6 }} />
    <T m style={{ marginTop: 8 }}>Customers are saved automatically when you make a booking.</T>
    {l.length ? l.map(c => <Card key={c.id}><Row style={{ alignItems: 'flex-start' }}>{c.photos && c.photos.photo ? <Image source={{ uri: c.photos.photo }} style={{ width: 52, height: 52, borderRadius: 26 }} /> : <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: P.sel, alignItems: 'center', justifyContent: 'center' }}><Icon n="account" s={28} /></View>}
      <View style={{ flex: 1 }}><T b>{c.name}</T><T m>{c.cnic} · {c.mobile}</T>{c.address ? <T m>{c.address}</T> : null}<T m>{bk.filter(b => digits(b.cnic) === digits(c.cnic)).length} booking(s)</T></View></Row>
      {c.photos && ['cnic_front', 'cnic_back', 'lic_front', 'lic_back'].some(k => c.photos[k]) ? <Row style={{ marginTop: 8, flexWrap: 'wrap', gap: 6 }}>{['cnic_front', 'cnic_back', 'lic_front', 'lic_back'].filter(k => c.photos[k]).map(k => <Image key={k} source={{ uri: c.photos[k] }} style={{ width: 96, height: 62, borderRadius: 8 }} />)}</Row> : null}</Card>) : <Card><T m>No customers found.</T></Card>}
    <Btn o icon="account-plus" t="Add customer (optional)" style={{ marginTop: 8 }} onPress={() => { setF(blank()); go('cadd'); }} /></>); };
  const cadd = () => (<Card>{fld('cnic', 'CNIC number', { phone: true, fmt: fmtCnic, ph: '3410112345679 or 34101-1234567-9' })}{fld('name', 'Full name')}{fld('mobile', 'Mobile', { phone: true, fmt: fmtMob, ph: '0300-1234567' })}{fld('address', 'Address (optional)')}
    {photoRow()}
    <Btn icon="content-save" t="Save customer" style={{ marginTop: 16 }} onPress={async () => { const e = {};
      if (f.name.trim().length < 3) e.name = 'Enter the customer name.'; if (digits(f.cnic).length !== 13) e.cnic = 'CNIC must have 13 digits (with or without dashes).'; if (!/^03\d{9}$/.test(digits(f.mobile))) e.mobile = 'Mobile must be 11 digits, like 03001234567.';
      setErr(e); if (Object.keys(e).length) return;
      try { await api.addCustomer({ name: f.name.trim(), cnic: fmtCnic(f.cnic), mobile: fmtMob(f.mobile), address: f.address.trim(), photos: f.ph }); await load(); go('cust'); }
      catch (x) { Alert.alert('Could not save', x.message); } }} /></Card>);
  const vadd = () => (<Card>{fld('vreg', 'Car number (registration)', { caps: true, ph: 'LEA-1234', on: v => setF({ ...f, vreg: v.toUpperCase() }) })}{fld('vn', 'Car name', { ph: 'Toyota Corolla' })}{fld('vyear', 'Model (year)', { num: true })}{fld('vrate', 'Rent per day (Rs.)', { num: true })}
    <Btn icon="content-save" t="Save car" style={{ marginTop: 16 }} onPress={async () => { const e = {};
      if (f.vn.trim().length < 2) e.vn = 'Enter the car name.'; if (api.normReg(f.vreg).length < 3) e.vreg = 'Enter the car number.'; if (!f.vrate) e.vrate = 'Enter the rent per day.';
      setErr(e); if (Object.keys(e).length) return;
      try { await api.addVehicle({ name: f.vn.trim(), year: +f.vyear || null, reg: api.normReg(f.vreg), rate: f.vrate, seats: 4 }); await load(); go('cars'); }
      catch (x) { Alert.alert('Could not save', x.message); } }} /></Card>);
  const hand = () => { const b = bk.find(x => x.id === nav.sel), c = carOf(b); return (<>
    <Card><T b>{b.name}</T><T m>{b.car} · {b.reg} · {show(b.from)} → {b.to ? show(b.to) : 'return not fixed'}</T></Card>
    <Card>{fld('odo', 'Odometer reading (km)', { num: true })}{fuelRow()}</Card>
    <Card><Row><Icon n="camera" /><T b style={{ fontSize: 16 }}>Car photos</T></Row>{photoGrid('Front, back, left and right (saved only on this phone)', SIDES, 'cp', 2)}</Card>
    {vidBlock('Car video before handover', vids.filter(v => v.bookingId === b.id && v.label === 'Handover'), { vehicleId: c.id || b.vehicleId, car: b.car, reg: b.reg, bookingId: b.id, label: 'Handover' }, 'Record car video')}
    <Btn icon="check" t="Confirm handover" style={{ marginTop: 16 }} onPress={async () => { try { await api.handover(nav.sel, { odometer: f.odo, fuel: f.fuelS, carPhotos: f.cp }); await load(); go('pay'); } catch (x) { Alert.alert('Failed', x.message); } }} /></>); };
  const ret = () => { const b = bk.find(x => x.id === nav.sel), auto = api.daysUsed(b, f.rdate), p = api.previewReturn(b, { date: f.rdate, days: f.rdays || auto, damage: f.dmg, fuelCharge: f.fuelC, other: f.oth }), hv = vids.filter(v => v.bookingId === b.id && v.label === 'Handover'); return (<>
    <Card><T b>{b.name}</T><T m>{b.car} · {b.reg} · given {show(b.from)}{b.to ? ' · due ' + show(b.to) : ''} · {b.handedOver.odometer} km at handover</T></Card>
    <Card><Row><Icon n="calendar-check" /><T b style={{ fontSize: 16 }}>Return date and rent</T></Row>
      <Row style={{ alignItems: 'flex-start' }}>{dateFld('rdate', 'Returned on (today)')}<View style={{ flex: 1 }}>{fld('rdays', 'Days to charge', { num: true, ph: String(auto) })}</View></Row>
      <T m style={{ marginTop: 6 }}>{auto} day(s) from {show(b.from)} to {show(f.rdate)}. Change "Days to charge" only if you agreed something else.</T>
      {kv('Rent', p.days + ' day(s) × ' + R(b.rate) + ' = ' + R(p.rent))}</Card>
    <Card>{fld('odo', 'Odometer now (km)', { num: true })}{fuelRow()}</Card>
    {thumbs('Car at handover (compare)', SIDES, b.carPhotos)}
    <Card><Row><Icon n="camera" /><T b style={{ fontSize: 16 }}>Car photos at return</T></Row>{photoGrid('Front, back, left and right (saved only on this phone)', SIDES, 'rp', 2)}</Card>
    {hv.length ? <><Section t="Handover video (compare)" />{hv.map(vrow)}</> : null}
    {vidBlock('Car video at return', vids.filter(v => v.bookingId === b.id && v.label === 'Return'), { vehicleId: carOf(b).id || b.vehicleId, car: b.car, reg: b.reg, bookingId: b.id, label: 'Return' }, 'Record car video')}
    <Card>{fld('dmg', 'Damage charge (Rs.)', { num: true })}{fld('fuelC', 'Fuel charge (Rs.)', { num: true })}{fld('oth', 'Other charges (Rs.)', { num: true })}</Card>
    <Card>{kv('Rent', R(p.rent))}{kv('Already received', '- ' + R(b.paid))}{kv('Damage / fuel / other', R(f.dmg + f.fuelC + f.oth))}{kv('Total still owed', R(p.owed))}{kv('Deposit held', R(b.deposit))}
      <Row style={{ justifyContent: 'space-between', marginTop: 6 }}><T b>{p.extraDue > 0 ? 'Customer must pay' : 'Refund to customer'}</T><T big>{R(p.extraDue > 0 ? p.extraDue : p.refund)}</T></Row></Card>
    <Btn icon="check" t="Confirm return" onPress={async () => { try { await api.returnVehicle(b.id, { date: f.rdate, days: f.rdays || auto, odometer: f.odo, fuel: f.fuelS, damage: f.dmg, fuelCharge: f.fuelC, other: f.oth, retPhotos: f.rp }); await load(); go('inv', b.id); } catch (x) { Alert.alert('Failed', x.message); } }} /></>); };
  const bak = () => (<><Card><Row><Icon n="cloud-check" /><T b style={{ fontSize: 16 }}>Online backup</T></Row>
    <T m style={{ marginTop: 6 }}>Everything is saved on this phone. Bookings, payments, customer details and cars are also copied online automatically when there is internet. If the phone is reset, install the app and log in to get them back.</T>
    <T m style={{ marginTop: 6, color: P.warn }}>CNIC photos, customer photos and car videos stay ONLY on this phone ({vids.length} video(s), {vid.mb(vids.reduce((a, v) => a + (v.size || 0), 0))}). They are not backed up online. Use "Save in gallery" on a video to keep a copy in the gallery.</T>
    <T style={{ marginTop: 8 }}>{syncLine}</T>
    <Btn icon="cloud-upload" t={st.state === 'syncing' ? 'Backing up...' : 'Back up now'} dis={st.state === 'syncing'} style={{ marginTop: 10 }} onPress={() => api.sync()} /></Card>
    {owner && <><Card><T b>Extra copy as text (optional)</T><T m>Saves the data as text you can send to yourself. Photos and videos are not included.</T>
      <Btn o t="Create text copy" style={{ marginTop: 10 }} onPress={async () => Share.share({ message: await api.exportAll() })} /></Card>
    <Card><T b>Restore from a text copy</T><T m>Paste the whole text here. This REPLACES the company data on all phones after the next backup.</T>
      <TextInput multiline value={tmp.text || ''} onChangeText={x => setTmp({ text: x })} style={{ minHeight: 100, borderWidth: 1.5, borderColor: P.l, borderRadius: 12, padding: 12, color: P.t, marginVertical: 8, textAlignVertical: 'top' }} />
      <Btn o t="Restore" onPress={() => Alert.alert('Replace all data?', 'All company data will be replaced by this copy.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Replace', style: 'destructive', onPress: async () => { try { await api.importAll(tmp.text || ''); setTmp({}); await load(); Alert.alert('Done', 'Data restored.'); } catch (x) { Alert.alert('Not restored', x.message); } } }])} /></Card></>}
    <Footer /></>);
  const acct = () => (<><Card><Row><Icon n="account-circle" s={30} /><View style={{ flex: 1 }}><T b style={{ fontSize: 17 }}>{account.name}</T><T m>{account.email} · {owner ? 'Owner' : 'Staff'}</T></View></Row>
      <T m style={{ marginTop: 6 }}>{co.name}{co.expires_at ? ' · subscription till ' + show(co.expires_at) : ''}</T></Card>
    <Card><Row><Icon n="key-variant" /><T b style={{ fontSize: 16 }}>Password</T></Row><T m style={{ marginTop: 4 }}>Change the password you use to log in (internet needed).</T><ChangePassword account={account} /></Card>
    <Card><Row><Icon n="shield-lock" /><T b style={{ fontSize: 16 }}>PIN</T></Row><T m style={{ marginTop: 4 }}>To change your PIN: log out, then log in again with your mobile number and password and choose a new PIN.</T></Card>
    <Row><Btn o icon="lock" t="Lock now" style={{ flex: 1 }} onPress={onLock} /><Btn o danger icon="logout" t="Log out" style={{ flex: 1 }} onPress={onLogout} /></Row><Footer /></>);
  const users = () => <Users account={account} />;
  const vlist = () => (<><T m style={{ marginTop: 6 }}>All car videos on this phone ({vid.mb(vids.reduce((a, v) => a + (v.size || 0), 0))}). They are never uploaded.</T>{vids.length ? vids.map(vrow) : <Card><T m>No videos yet. Record them in a booking, at handover or return, or on a car's page.</T></Card>}</>);
  const vidv = () => { const v = vids.find(x => x.id === (nav.sel && nav.sel.id)); if (!v) return <Card><T m>Video not found.</T></Card>;
    return (<><View style={{ marginTop: 10 }}><vid.Player uri={v.uri} /></View><Card><T b>{v.label} · {v.car}{v.reg ? ' (' + v.reg + ')' : ''}</T><T m>{new Date(v.at).toLocaleString()} · {vid.mb(v.size)}{v.inGallery ? ' · in gallery' : ''}</T>
      {!v.inGallery && <Btn o icon="download" t="Save in gallery" style={{ marginTop: 8 }} onPress={async () => { await vid.saveToGallery(v); loadVids(); }} />}</Card></>); };

  const V = { home, cars: list, det, book, pay, inv, rep, cust, cadd, vadd, hand, ret, bak, users, vid: vidv, vlist, acct }, tab = nav.v === 'det' ? 'cars' : ['inv', 'hand', 'ret'].includes(nav.v) ? 'pay' : nav.v;
  const title = { cars: t.cars, det: 'Car', book: t.book, pay: t.ret, inv: 'Invoice', rep: t.rep, cust: t.cust, cadd: 'New customer', vadd: 'New car', hand: 'Hand over car', ret: 'Return car', bak: 'Backup', users: t.users, vid: 'Car video', vlist: t.vids, acct: t.acct }[nav.v];
  const back = { det: 'cars', book: 'home', inv: 'pay', cust: 'home', cadd: 'cust', vadd: 'cars', hand: 'pay', ret: 'pay', bak: 'home', users: 'home', rep: 'home', pay: 'home', cars: 'home', vlist: 'home', acct: 'home' }[nav.v];
  const goBack = () => nav.v === 'vid' ? go(nav.sel.back.v, nav.sel.back.sel) : nav.v === 'book' && step > 1 ? setStep(step - 1) : go(back);
  const Tab = ({ k, i, l }) => <TouchableOpacity onPress={() => go(k)} style={{ flex: 1, alignItems: 'center', paddingTop: 8 }}><Icon n={i} s={24} c={tab === k ? RED : '#8E8E93'} /><Text style={{ fontSize: 11.5, color: tab === k ? RED : '#8E8E93', fontWeight: '700' }}>{l}</Text></TouchableOpacity>;
  const langBtn = <TouchableOpacity onPress={() => setUr(!ur)} style={{ borderWidth: 1.5, borderColor: '#fff', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 }}><Text style={{ color: '#fff', fontWeight: '700' }}>{ur ? 'EN' : 'اردو'}</Text></TouchableOpacity>;
  return (<View style={{ flex: 1, backgroundColor: P.bg }}>
    {nav.v === 'home'
      ? <Header title={co.name} sub={account.name + ' · ' + (owner ? 'Owner' : 'Staff')} right={<Row>{langBtn}<TouchableOpacity onPress={onLock} style={{ padding: 4 }}><Icon n="lock" s={24} c="#fff" /></TouchableOpacity></Row>}>
          <Row style={{ marginTop: 12 }}><Logo co={co} s={54} /><View style={{ flex: 1 }}><Text numberOfLines={2} style={{ color: '#fff', fontSize: 13 }}>{syncLine}</Text>{co.expires_at ? <Text style={{ color: '#FFDADA', fontSize: 12 }}>Subscription till {show(co.expires_at)}</Text> : null}</View></Row></Header>
      : <Header title={title} sub={co.name} onBack={back || nav.v === 'vid' ? goBack : null} right={langBtn} />}
    {busy ? <ActivityIndicator style={{ marginTop: 60 }} color={RED} size="large" /> : <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 14, paddingTop: 4, paddingBottom: 110 }}>{V[nav.v]()}</ScrollView>}
    <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderTopWidth: 1, borderColor: P.l, paddingBottom: 12, elevation: 8 }}>
      <Tab k="home" i="home" l={t.home} /><Tab k="cars" i="car-multiple" l={t.cars} />
      <TouchableOpacity onPress={() => newBk()} style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: RED, alignItems: 'center', justifyContent: 'center', marginTop: -26, borderWidth: 4, borderColor: '#fff', elevation: 6 }}><Icon n="plus" s={32} c="#fff" /></TouchableOpacity>
      <Tab k="pay" i="cash-multiple" l={t.pay} /><Tab k="rep" i="chart-bar" l={t.rep} /></View>
    {rec ? <vid.Recorder onDone={r => { const x = rec; setRec(null); x.res(r); }} /> : null}</View>);
}

export default function App() {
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
  if (!account) return <View style={{ flex: 1, backgroundColor: P.bg }}><Login onUnlocked={unlocked} /></View>;
  if (account.role === 'super') return <SuperAdmin account={account} onLock={lockNow} onLogout={logout} />;
  return <Main key={account.userId} account={account} setAccount={a => { api.setAccount(a); setAccount(a); }} onLock={lockNow} onLogout={logout} />;
}
