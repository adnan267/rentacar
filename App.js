import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, useColorScheme, Share, Alert, ActivityIndicator, StatusBar, Platform, Image } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as api from './src/api';

const R = n => 'Rs. ' + Math.round(n).toLocaleString('en-US');
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); // local date, not UTC
const D = d => ymd(new Date(Date.now() + d * 864e5));
const show = s => s.split('-').reverse().join('-');
const blank = () => ({ name: '', cnic: '', mobile: '', address: '', custId: null, car: null, from: D(0), to: D(3), deposit: 5000, advance: 10000, method: 'Cash', ph: {},
  vn: '', vyear: 2022, vreg: '', vrate: 0, vseats: 4, odo: 0, fuelS: 'Full', dmg: 0, fuelC: 0, oth: 0 });
const L = { en: { home: 'Home', cars: 'Cars', pay: 'Payments', book: 'New booking', tag: 'Drive Your Journey With Trust' },
            ur: { home: 'ہوم', cars: 'گاڑیاں', pay: 'ادائیگیاں', book: 'نئی بکنگ', tag: 'آپ کے سفر میں ہمارا ساتھ' } };
let P;
const pal = d => d ? { bg: '#0e1511', card: '#17201b', t: '#e8efea', m: '#9aa8a0', l: '#28352d', g: '#2b9460', sel: '#1b3326' }
                    : { bg: '#f1f4f2', card: '#fff', t: '#1d2421', m: '#66726c', l: '#e0e7e3', g: '#0b4d2c', sel: '#e6f4ec' };
const Btn = ({ t, onPress, o, light, dis, style }) => (
  <TouchableOpacity disabled={dis} onPress={onPress} style={[{ minHeight: 46, borderRadius: 12, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', opacity: dis ? .5 : 1,
    backgroundColor: light ? '#fff' : o ? P.card : P.g, borderWidth: o ? 1.5 : 0, borderColor: P.g }, style]}>
    <Text style={{ fontWeight: '700', color: light ? '#0b4d2c' : o ? P.g : '#fff' }}>{t}</Text></TouchableOpacity>);
const Card = ({ children, sel, style, onPress }) => { const C = onPress ? TouchableOpacity : View;
  return <C onPress={onPress} style={[{ backgroundColor: sel ? P.sel : P.card, borderColor: sel ? P.g : P.l, borderWidth: sel ? 2 : 1, borderRadius: 16, padding: 14, marginVertical: 6 }, style]}>{children}</C>; };
const T = ({ children, m, b, big, style }) => <Text style={[{ color: m ? P.m : P.t, fontSize: big ? 26 : m ? 13 : 15, fontWeight: b || big ? '700' : '400' }, big && { color: P.g }, style]}>{children}</Text>;
const Row = ({ children, style }) => <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, style]}>{children}</View>;
const Pill = ({ ok }) => <Text style={{ backgroundColor: ok ? P.sel : '#fdecd0', color: ok ? P.g : '#b36b00', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 99, fontSize: 12, fontWeight: '700', overflow: 'hidden' }}>{ok === true ? 'Paid' : ok === false ? 'Pending' : ''}</Text>;
const Pic = ({ c, s = 56 }) => <View style={{ width: s, height: s * .7, borderRadius: 10, backgroundColor: c, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: P.l }}><Text style={{ fontSize: s * .4 }}>🚗</Text></View>;

const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const keep = async r => { // copy the photo into the app's own folder so it stays after the camera/gallery cache is cleared
  if (r.canceled || !r.assets || !r.assets[0]) return null;
  const dir = FileSystem.documentDirectory + 'photos/'; await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  const to = dir + Date.now() + '.jpg'; await FileSystem.copyAsync({ from: r.assets[0].uri, to }); return to; };
const pickPhoto = () => new Promise(resolve => Alert.alert('Add photo', 'Choose a source', [
  { text: 'Camera', onPress: async () => { try { const p = await ImagePicker.requestCameraPermissionsAsync(); if (!p.granted) { Alert.alert('Permission needed', 'Allow camera access in the phone settings.'); return resolve(null); }
    resolve(await keep(await ImagePicker.launchCameraAsync({ quality: 0.6 }))); } catch (e) { Alert.alert('Camera failed', e.message); resolve(null); } } },
  { text: 'Gallery', onPress: async () => { try { resolve(await keep(await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 }))); } catch (e) { Alert.alert('Gallery failed', e.message); resolve(null); } } },
  { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) }], { cancelable: true, onDismiss: () => resolve(null) }));
const makePdf = async (b, no, lines, rem) => { try {
  const row = x => `<tr><td style="padding:6px;border-bottom:1px solid #ddd;color:#555">${esc(x[0])}</td><td style="padding:6px;border-bottom:1px solid #ddd;text-align:right"><b>${esc(x[1])}</b></td></tr>`;
  const html = `<html><body style="font-family:sans-serif;padding:24px"><h1 style="color:#0b4d2c;text-align:center;margin:0">Allah Hu Rent a Car</h1><h3 style="text-align:center">Rental Invoice</h3><p style="text-align:center">${esc(no)} - ${esc(show(b.date))}</p><table style="width:100%;border-collapse:collapse">${lines.map(row).join('')}</table><h2 style="text-align:right">Remaining: ${esc(R(rem))}</h2><p style="text-align:center;color:#777">Thank you for choosing Allah Hu Rent a Car</p></body></html>`;
  const { uri } = await Print.printToFileAsync({ html }); await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
} catch (x) { Alert.alert('PDF failed', x.message); } };

export default function App() {
  P = pal(useColorScheme() === 'dark');
  const [cars, setCars] = useState([]), [bk, setBk] = useState([]), [busy, setBusy] = useState(true), [ur, setUr] = useState(false), [custs, setCusts] = useState([]), [q, setQ] = useState(''), [tmp, setTmp] = useState({}), [dp, setDp] = useState(null);
  const [nav, setNav] = useState({ v: 'home', sel: null }), [step, setStep] = useState(1), [err, setErr] = useState({}), [f, setF] = useState(blank());
  const t = L[ur ? 'ur' : 'en'], go = (v, sel = null) => { setErr({}); setNav({ v, sel }); };
  const load = async () => { try { const [c, b, cu] = await Promise.all([api.listVehicles(), api.listBookings(), api.listCustomers()]); setCars(c); setBk(b); setCusts(cu); }
    catch (e) { Alert.alert('Connection problem', e.message); } setBusy(false); };
  useEffect(() => { load(); }, []);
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
      <Text style={{ color: '#fff', fontSize: 28, fontWeight: '700' }}>{'Allah Hu\nRent a Car'}</Text>
      <Text style={{ color: '#d6efe0', marginVertical: 8 }}>{t.tag}</Text><Btn light t={t.book} onPress={() => newBk()} style={{ alignSelf: 'flex-start' }} /></View>
    <Row style={{ marginTop: 10 }}>{[['Vehicles', cars.length], ['Available', cars.filter(c => c.status === 'Available').length], ['Rented', cars.filter(c => c.status === 'Rented').length]].map(x =>
      <Card key={x[0]} style={{ flex: 1 }}><T big>{x[1]}</T><T m>{x[0]}</T></Card>)}</Row>
    <Card><T m>Received</T><T big>{R(bk.reduce((a, b) => a + b.paid, 0))}</T><T m>Outstanding {R(bk.reduce((a, b) => a + b.total - b.paid, 0))}</T></Card>
    <Row style={{ marginTop: 10, flexWrap: 'wrap' }}><Btn o t="Customers" onPress={() => go('cust')} /><Btn o t="Add vehicle" onPress={() => { setF(blank()); go('vadd'); }} /><Btn o t="Backup" onPress={() => go('bak')} /></Row>
    <T b style={{ marginTop: 14 }}>Recent bookings</T>
    {bk.length ? bk.slice(-3).reverse().map(b => <Card key={b.id} onPress={() => go('inv', b.id)}><Row><View style={{ flex: 1 }}><T b>{b.id} · {b.name}</T><T m>{b.car} · {show(b.from)} → {show(b.to)}</T></View><Pill ok={b.paid >= b.total} /></Row></Card>)
      : <Card><T m>No bookings yet. Tap + to create the first one.</T></Card>}</>);

  const list = () => cars.map(c => <Card key={c.id} onPress={() => go('det', c.id)}><Row><Pic c={c.color} /><View style={{ flex: 1 }}><T b>{c.name} {c.year}</T><T m>{R(c.rate)} / day</T></View><Pill ok={c.status === 'Available' ? true : undefined} />{c.status !== 'Available' && <T m>{c.status}</T>}</Row></Card>);

  const det = () => { const c = car(nav.sel); return (<>
    <Card style={{ alignItems: 'center' }}><Pic c={c.color} s={160} /><T b style={{ fontSize: 20, marginTop: 10 }}>{c.name} {c.year}</T><T big>{R(c.rate)} / day</T><T m>{c.status}</T></Card>
    <Card>{[['Registration', c.reg], ['Transmission', c.trans], ['Fuel', c.fuel], ['Seats', c.seats]].map(x => <Row key={x[0]} style={{ justifyContent: 'space-between', paddingVertical: 6 }}><T m>{x[0]}</T><T b>{x[1]}</T></Row>)}</Card>
    <Btn t={t.book} dis={c.status !== 'Available'} onPress={() => newBk(c.id)} />{c.status !== 'Rented' && <Btn o t={c.status === 'Maintenance' ? 'Mark available' : 'Send to maintenance'} style={{ marginTop: 8 }} onPress={async () => { await api.updateVehicle(c.id, { status: c.status === 'Maintenance' ? 'Available' : 'Maintenance' }); await load(); }} />}</>); };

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

  const inv = () => { const b = bk.find(x => x.id === nav.sel), no = b.id.replace('AH', 'INV'), r = b.ret, st = b.settlement, done = b.returned && r && st, rem = done ? Math.max(0, b.total + r.late + r.damage + r.fuelCharge + r.other - b.paid - st.depositApplied) : b.total - b.paid;
    const LINES = [['Customer', b.name], ['CNIC', b.cnic], ['Vehicle', b.car + ' · ' + b.reg], ['Period', show(b.from) + ' to ' + show(b.to)], ['Rent (' + b.days + ' days)', R(b.total)], ['Security deposit', R(b.deposit)], ['Received', '- ' + R(b.paid)], ...(done ? [['Late charge', R(r.late)], ['Damage / fuel / other', R(r.damage + r.fuelCharge + r.other)], ['Taken from deposit', '- ' + R(st.depositApplied)], [st.refund > 0 ? 'Deposit refunded' : 'Extra to pay', R(st.refund > 0 ? st.refund : st.extraDue)]] : [])];
    const msg = `Allah Hu Rent a Car\nInvoice ${no}\nCustomer: ${b.name}\nVehicle: ${b.car} (${b.reg})\nTotal: ${R(b.total)}\nReceived: ${R(b.paid)}\nRemaining: ${R(rem)}`;
    return (<><Card><Text style={{ textAlign: 'center', color: P.g, fontSize: 22, fontWeight: '700' }}>{'Allah Hu\nRent a Car'}</Text><T b style={{ textAlign: 'center', marginTop: 8 }}>Rental Invoice</T><T m style={{ textAlign: 'center' }}>{no} · {show(b.date)}</T>
      {LINES.map(x =>
        <Row key={x[0]} style={{ justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderColor: P.l }}><T m>{x[0]}</T><T b>{x[1]}</T></Row>)}
      <Row style={{ justifyContent: 'space-between', marginTop: 10 }}><T>Remaining balance</T><T big>{R(rem)}</T></Row></Card>
      <Btn t="Share invoice (text)" onPress={() => Share.share({ message: msg })} /><Btn o t="Save / share PDF" style={{ marginTop: 8 }} onPress={() => makePdf(b, no, LINES, rem)} /><T m style={{ marginTop: 8 }}>Pick WhatsApp in the share sheet and press send yourself.</T></>); };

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
  const hand = () => (<>{fld('odo', 'Odometer reading (km)', 1)}{fuelRow()}
    <Btn t="Confirm handover" style={{ marginTop: 16 }} onPress={async () => { try { await api.handover(nav.sel, { odometer: f.odo, fuel: f.fuelS }); await load(); go('pay'); } catch (x) { Alert.alert('Failed', x.message); } }} /></>);
  const ret = () => { const b = bk.find(x => x.id === nav.sel), p = api.previewReturn(b, { damage: f.dmg, fuelCharge: f.fuelC, other: f.oth }); return (<>
    <Card><T b>{b.id} · {b.name}</T><T m>{b.car} · due {show(b.to)} · handed over at {b.handedOver.odometer} km</T></Card>
    {fld('odo', 'Odometer now (km)', 1)}{fuelRow()}{fld('dmg', 'Damage charge (Rs.)', 1)}{fld('fuelC', 'Fuel charge (Rs.)', 1)}{fld('oth', 'Other charges (Rs.)', 1)}
    <Card><Row style={{ justifyContent: 'space-between' }}><T m>Late charge</T><T b>{R(p.late)}</T></Row><Row style={{ justifyContent: 'space-between' }}><T m>Unpaid rent + charges</T><T b>{R(p.owed)}</T></Row><Row style={{ justifyContent: 'space-between' }}><T m>Deposit held</T><T b>{R(b.deposit)}</T></Row>
      <Row style={{ justifyContent: 'space-between', marginTop: 6 }}><T b>{p.extraDue > 0 ? 'Customer must pay' : 'Refund to customer'}</T><T big>{R(p.extraDue > 0 ? p.extraDue : p.refund)}</T></Row></Card>
    <Btn t="Confirm return" onPress={async () => { try { await api.returnVehicle(b.id, { odometer: f.odo, fuel: f.fuelS, damage: f.dmg, fuelCharge: f.fuelC, other: f.oth }); await load(); go('inv', b.id); } catch (x) { Alert.alert('Failed', x.message); } }} /></>); };
  const bak = () => (<><Card><T b>Save a copy of your data</T><T m>Data lives only on this phone. If you delete the app or lose the phone it is gone. Send the backup to yourself (WhatsApp Saved Messages or email) often. Customer photos are NOT inside the backup text; they stay only on this phone.</T>
    <Btn t="Create backup" style={{ marginTop: 10 }} onPress={async () => Share.share({ message: await api.exportAll() })} /></Card>
    <Card><T b>Restore from a backup</T><T m>Paste the whole backup text here. This REPLACES all data on this phone.</T>
      <TextInput multiline value={tmp.text || ''} onChangeText={x => setTmp({ text: x })} style={{ minHeight: 100, borderWidth: 1.5, borderColor: P.l, borderRadius: 12, padding: 12, color: P.t, marginVertical: 8, textAlignVertical: 'top' }} />
      <Btn o t="Restore" onPress={() => Alert.alert('Replace all data?', 'Everything on this phone will be replaced by the backup.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Replace', style: 'destructive', onPress: async () => { try { await api.importAll(tmp.text || ''); setTmp({}); await load(); Alert.alert('Done', 'Backup restored.'); } catch (x) { Alert.alert('Not restored', x.message); } } }])} /></Card></>);
  const V = { home, cars: list, det, book, pay, inv, rep, cust, cadd, vadd, hand, ret, bak }, tab = nav.v === 'det' ? 'cars' : ['inv', 'hand', 'ret'].includes(nav.v) ? 'pay' : nav.v;
  const title = { home: 'Allah Hu Rent a Car', cars: t.cars, det: 'Vehicle', book: t.book, pay: t.pay, inv: 'Invoice', rep: 'Reports', cust: 'Customers', cadd: 'New customer', vadd: 'New vehicle', hand: 'Hand over vehicle', ret: 'Return vehicle', bak: 'Backup' }[nav.v];
  const back = { det: 'cars', book: 'home', inv: 'pay', cust: 'home', cadd: nav.sel === 'book' ? 'book' : 'cust', vadd: 'home', hand: 'pay', ret: 'pay', bak: 'home' }[nav.v];
  const Tab = ({ k, i, l }) => <TouchableOpacity onPress={() => go(k)} style={{ flex: 1, alignItems: 'center', padding: 8 }}><Text style={{ fontSize: 18 }}>{i}</Text><Text style={{ fontSize: 12, color: tab === k ? P.g : P.m, fontWeight: '600' }}>{l}</Text></TouchableOpacity>;
  return (<View style={{ flex: 1, backgroundColor: P.bg, paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 44 }}>
    <Row style={{ padding: 14 }}>{back && <Btn o t="←" onPress={() => go(back)} />}<Text style={{ flex: 1, fontSize: 18, fontWeight: '700', color: P.g }}>{title}</Text><Btn o t={ur ? 'EN' : 'اردو'} onPress={() => setUr(!ur)} /></Row>
    {busy ? <ActivityIndicator style={{ marginTop: 60 }} color={P.g} size="large" /> : <ScrollView contentContainerStyle={{ padding: 14, paddingTop: 0, paddingBottom: 110 }}>{V[nav.v]()}</ScrollView>}
    <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', backgroundColor: P.card, borderTopWidth: 1, borderColor: P.l, paddingBottom: 14 }}>
      <Tab k="home" i="🏠" l={t.home} /><Tab k="cars" i="🚗" l={t.cars} />
      <TouchableOpacity onPress={() => newBk()} style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: P.g, alignItems: 'center', justifyContent: 'center', marginTop: -22 }}><Text style={{ color: '#fff', fontSize: 28 }}>+</Text></TouchableOpacity>
      <Tab k="pay" i="💳" l={t.pay} /><Tab k="rep" i="📊" l="Reports" /></View></View>);
}
