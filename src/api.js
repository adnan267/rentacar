// ONE data layer for the whole app. Screens never touch storage or the server directly.
// Data is kept on the phone (per company). The text records (cars, bookings, payments, customers) are also sent
// to the cloud when there is internet, so a reset phone or a second phone of the same company gets them back.
// Pictures (CNIC, customer photos) stay ONLY on the phone that took them; they are never uploaded.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { computeSettlement } from './money';
import { sb } from './supabase';
import { ensureSession, Blocked } from './auth';
import { SUPABASE_URL } from './config';

let CO = null, ACCOUNT = null;
const KIND = { car: 'cars', booking: 'bk', customer: 'customers' };
const empty = () => ({ cars: [], bk: [], customers: [], dirty: {}, lastPull: null, lastSync: null });
const key = co => 'rc_' + co;
// Kept in memory after the first read, so screens do not re-read and re-parse the whole store each time (faster).
const cache = {};
const load = async co => cache[co] || (cache[co] = { ...empty(), ...(JSON.parse((await AsyncStorage.getItem(key(co))) || 'null') || {}) });
const save = (co, d) => AsyncStorage.setItem(key(co), JSON.stringify(d));

// All reads and writes go through one queue, so a sync never overwrites a change made at the same moment.
let queue = Promise.resolve();
const tx = (fn, co = CO) => { if (!co) return Promise.reject(new Error('Not logged in.'));
  const run = queue.then(async () => { const d = await load(co); let r;
    try { r = await fn(d); } catch (e) { delete cache[co]; throw e; } // a failed change is dropped: read it fresh from storage
    await save(co, d); return r; }); queue = run.catch(() => {}); return run; };
const read = (co = CO) => { const run = queue.then(() => load(co)); queue = run.catch(() => {}); return run; };
const mark = (d, kind, rec) => { rec._u = Math.max(Date.now(), (rec._u || 0) + 1); d.dirty[kind + ':' + rec.id] = 1; };
const rnd = n => Array.from({ length: n }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
const yymmdd = () => { const d = new Date(); return String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'); };
const localDay = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }; // phone's own date, not UTC
const digits = x => String(x || '').replace(/\D/g, '');
const days = (a, b) => Math.max(1, Math.round((new Date(b) - new Date(a)) / 864e5));

// ---- events (screens reload when data or sync status changes) ----
const listeners = new Set();
export const onEvent = cb => { listeners.add(cb); return () => listeners.delete(cb); };
const emit = ev => listeners.forEach(f => { try { f(ev); } catch (e) {} });
let status = { state: 'idle', at: null, error: null };
export const syncStatus = () => status;
const setStatus = s => { status = { ...status, ...s }; emit({ type: 'status' }); };
let timer = null;
const changed = () => { clearTimeout(timer); timer = setTimeout(() => sync(), 2500); };

export function useAccount(a) { CO = a ? a.companyId : null; ACCOUNT = a; status = { state: 'idle', at: null, error: null }; }
export const setAccount = a => { ACCOUNT = a; };

// ---- reads ----
export const listVehicles = async () => (await read()).cars.slice();
export const listBookings = async () => (await read()).bk.slice().sort((a, b) => (a.created || 0) - (b.created || 0));
export const listCustomers = async () => (await read()).customers.slice();
export const pendingCount = async () => Object.keys((await read()).dirty).length;
export const lastSync = async () => (await read()).lastSync;

// ---- writes ----
export const normReg = r => String(r || '').toUpperCase().replace(/\s+/g, '');
// One step: the customer and the car are typed in the booking. A known CNIC / registration updates the
// saved customer / car; a new one is saved automatically.
// p: { customer: {name,cnic,mobile,address,photos}, vehicle: {name,reg,year,rate}, from, to (optional: null = open), deposit, advance, method, carPhotos }
export async function createBooking(p) {
  const b = await tx(d => {
    const pc = p.customer, pv = p.vehicle;
    let cu = d.customers.find(x => digits(x.cnic) === digits(pc.cnic)); // same person with or without dashes
    if (cu) Object.assign(cu, { cnic: pc.cnic, name: pc.name, mobile: pc.mobile, address: pc.address || cu.address || '', photos: { ...(cu.photos || {}), ...(pc.photos || {}) } });
    else { cu = { id: 'C' + Date.now().toString(36).toUpperCase() + rnd(3), name: pc.name, cnic: pc.cnic, mobile: pc.mobile, address: pc.address || '', photos: pc.photos || {} }; d.customers.push(cu); }
    const reg = normReg(pv.reg);
    let c = d.cars.find(x => normReg(x.reg) === reg);
    if (c && c.status !== 'Available') throw new Error(c.name + ' (' + c.reg + ') is ' + (c.status === 'Rented' ? 'already on rent.' : 'in maintenance.'));
    if (c) Object.assign(c, { name: pv.name || c.name, year: pv.year || c.year, rate: pv.rate || c.rate });
    else { c = { id: 'V' + Date.now().toString(36).toUpperCase() + rnd(3), name: pv.name, reg, year: pv.year || null, rate: pv.rate, seats: 4, color: '#d7dde0', trans: 'Manual', fuel: 'Petrol', status: 'Available' }; d.cars.push(c); }
    const n = p.to ? days(p.from, p.to) : 1; // open booking: rent is worked out at return
    const b = { id: 'BK-' + yymmdd() + '-' + rnd(4), created: Date.now(), by: ACCOUNT && ACCOUNT.name, customerId: cu.id, name: cu.name, cnic: cu.cnic, mobile: cu.mobile,
      vehicleId: c.id, car: c.name, reg: c.reg, model: c.year, rate: c.rate, days: n, total: c.rate * n, from: p.from, to: p.to || null, open: !p.to, carPhotos: p.carPhotos || {},
      deposit: p.deposit, paid: p.advance, method: p.method, returned: false, date: localDay() };
    c.status = 'Rented'; mark(d, 'car', c); mark(d, 'customer', cu); d.bk.push(b); mark(d, 'booking', b); return b;
  });
  changed(); return b;
}
// What the customer still has to pay. Open bookings (no return date) are worked out at return, so 0 here.
export const due = b => b.cancelled ? 0 : b.returned ? Math.max(0, (b.settlement && b.settlement.extraDue) || 0) : b.open ? 0 : Math.max(0, b.total - b.paid);
// Any payment at any time (advance, balance, or extra after return). Kept in a list for the invoice.
export async function recordPayment(id, amount, method) {
  amount = Math.round(+amount || 0); if (amount <= 0) throw new Error('Enter the amount received.');
  const b = await tx(d => { const b = d.bk.find(x => x.id === id); if (!b) throw new Error('Booking not found.'); if (b.cancelled) throw new Error('This booking is cancelled.');
    b.paid += amount; b.lastMethod = method; b.payments = [...(b.payments || []), { amount, method, date: localDay(), by: ACCOUNT && ACCOUNT.name }];
    if (b.returned && b.settlement) b.settlement = { ...b.settlement, extraDue: Math.max(0, (b.settlement.extraDue || 0) - amount) };
    mark(d, 'booking', b); return b; });
  changed(); return b;
}
// Cancel a booking before the car is handed over. The car becomes available again.
// refund = true: the advance was given back (received becomes 0). false: the advance is kept.
export async function cancelBooking(id, refund) {
  const b = await tx(d => { const b = d.bk.find(x => x.id === id);
    if (!b || b.returned || b.cancelled) throw new Error('This booking cannot be cancelled.');
    if (b.handedOver) throw new Error('The car is already handed over. Use "Return car" instead.');
    b.cancelled = { at: new Date().toISOString(), by: ACCOUNT && ACCOUNT.name, refunded: refund ? b.paid : 0 };
    if (refund) b.paid = 0; b.total = b.paid; b.open = false; mark(d, 'booking', b);
    const c = d.cars.find(x => x.id === b.vehicleId) || d.cars.find(x => x.reg === b.reg);
    if (c && c.status === 'Rented' && !d.bk.some(x => x !== b && !x.returned && !x.cancelled && (x.vehicleId === c.id || x.reg === c.reg))) { c.status = 'Available'; mark(d, 'car', c); }
    return b; });
  changed(); return b;
}
export async function updateCustomer(id, patch) {
  await tx(d => { const c = d.customers.find(x => x.id === id); if (!c) throw new Error('Customer not found.');
    Object.assign(c, { ...patch, photos: { ...(c.photos || {}), ...(patch.photos || {}) } }); mark(d, 'customer', c);
    d.bk.forEach(b => { if (b.customerId === id && !b.returned && !b.cancelled) { b.name = c.name; b.mobile = c.mobile; mark(d, 'booking', b); } }); });
  changed();
}
export async function addCustomer(c) {
  const n = await tx(d => {
    if (d.customers.some(x => digits(x.cnic) === digits(c.cnic))) throw new Error('A customer with this CNIC already exists.');
    const n = { id: 'C' + Date.now().toString(36).toUpperCase() + rnd(3), ...c }; d.customers.push(n); mark(d, 'customer', n); return n;
  });
  changed(); return n;
}
export async function addVehicle(v) {
  await tx(d => {
    if (d.cars.some(x => String(x.reg).toUpperCase() === v.reg)) throw new Error('This registration number already exists.');
    const c = { id: 'V' + Date.now().toString(36).toUpperCase() + rnd(3), color: '#d7dde0', trans: 'Manual', fuel: 'Petrol', status: 'Available', ...v };
    d.cars.push(c); mark(d, 'car', c);
  });
  changed();
}
export async function updateVehicle(id, patch) {
  await tx(d => { const c = d.cars.find(x => x.id === id); if (!c) throw new Error('Vehicle not found.'); Object.assign(c, patch); mark(d, 'car', c); });
  changed();
}
export async function handover(id, p) {
  await tx(d => {
    const b = d.bk.find(x => x.id === id);
    if (!b || b.returned || b.handedOver) throw new Error('Handover is not possible for this booking.');
    b.handedOver = { odometer: p.odometer, fuel: p.fuel, at: new Date().toISOString(), by: ACCOUNT && ACCOUNT.name };
    if (p.carPhotos) b.carPhotos = { ...(b.carPhotos || {}), ...p.carPhotos };
    mark(d, 'booking', b);
  });
  changed();
}
// At return the rent is worked out from the real return date: days from pick-up to return (at least 1),
// each day at the daily rate. The days can be changed by hand (x.days).
export const daysUsed = (b, date) => days(b.from, date || localDay());
export function previewReturn(b, x) {
  const n = Math.max(1, Math.round(x.days || daysUsed(b, x.date))), rent = b.rate * n;
  return { days: n, rent, late: 0, ...computeSettlement({ depositHeld: b.deposit, unpaidRental: rent - b.paid, charges: [x.damage || 0, x.fuelCharge || 0, x.other || 0] }) };
}
export async function returnVehicle(id, p) {
  await tx(d => {
    const b = d.bk.find(x => x.id === id);
    if (!b || b.returned || !b.handedOver) throw new Error('Return is not possible for this booking.');
    if (p.odometer < b.handedOver.odometer) throw new Error('Odometer cannot be below the handover reading (' + b.handedOver.odometer + ' km).');
    const s = previewReturn(b, p), date = p.date || localDay();
    if (date < b.from) throw new Error('Return date cannot be before the pick-up date.');
    b.ret = { date, days: s.days, rent: s.rent, odometer: p.odometer, fuel: p.fuel, late: 0, damage: p.damage, fuelCharge: p.fuelCharge, other: p.other, at: new Date().toISOString(), by: ACCOUNT && ACCOUNT.name };
    b.plannedTo = b.to; b.to = date; b.days = s.days; b.total = s.rent; b.open = false;
    if (p.retPhotos) b.retPhotos = { ...(b.retPhotos || {}), ...p.retPhotos };
    b.settlement = { owed: s.owed, depositApplied: s.depositApplied, refund: s.refund, extraDue: s.extraDue }; b.returned = true; mark(d, 'booking', b);
    const c = d.cars.find(x => x.id === b.vehicleId) || d.cars.find(x => x.reg === b.reg);
    if (c) { c.status = 'Available'; mark(d, 'car', c); }
  });
  changed();
}

// ---- manual backup file (extra safety, owner only) ----
const strip = r => { const { _u, ...x } = r; return x; };
export async function exportAll() {
  const d = await read();
  return JSON.stringify({ app: 'rentacar', version: 3, company: ACCOUNT && ACCOUNT.company && ACCOUNT.company.name, at: new Date().toISOString(),
    cars: d.cars.map(strip), bk: d.bk.map(b => strip({ ...b, carPhotos: undefined, retPhotos: undefined })), customers: d.customers.map(c => strip({ ...c, photos: undefined })) });
}
export async function importAll(text) {
  let x; try { x = JSON.parse(text.trim()); } catch (e) { throw new Error('This is not a valid backup.'); }
  const ok = x && (x.app === 'rentacar' || x.app === 'allah-hu') && Array.isArray(x.cars) && Array.isArray(x.bk) && x.cars.every(c => c.id && typeof c.rate === 'number') && x.bk.every(b => b.id && typeof b.total === 'number');
  if (!ok) throw new Error('This is not a valid backup.');
  await tx(d => {
    const had = Object.fromEntries(d.customers.map(c => [c.id, c.photos])), hb = Object.fromEntries(d.bk.map(b => [b.id, b]));
    d.cars = x.cars; d.bk = x.bk.map(b => ({ ...b, carPhotos: (hb[b.id] && hb[b.id].carPhotos) || {}, retPhotos: (hb[b.id] && hb[b.id].retPhotos) || {} })); d.customers = Array.isArray(x.customers) ? x.customers.map(c => ({ ...c, photos: had[c.id] || {} })) : [];
    d.cars.forEach(c => mark(d, 'car', c)); d.bk.forEach(b => mark(d, 'booking', b)); d.customers.forEach(c => mark(d, 'customer', c));
  });
  changed();
}

// ---- cloud sync ----
const toMs = s => new Date(String(s).replace(/(\.\d{3})\d+/, '$1')).getTime();

async function push(co) {
  const d = await read(co), rows = [], gone = [];
  Object.keys(d.dirty).forEach(k => { const i = k.indexOf(':'), kind = k.slice(0, i), id = k.slice(i + 1);
    const r = (d[KIND[kind]] || []).find(x => x.id === id);
    if (!r) gone.push(k); else { const { _u, photos, carPhotos, retPhotos, ...data } = r; rows.push({ company_id: co, kind, id, data, client_u: _u || Date.now() }); } });
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await sb.from('records').upsert(rows.slice(i, i + 200), { onConflict: 'company_id,kind,id' });
    if (error) throw error;
  }
  if (rows.length || gone.length) await tx(d2 => {
    gone.forEach(k => delete d2.dirty[k]);
    rows.forEach(r => { const cur = d2[KIND[r.kind]].find(x => x.id === r.id); if (!cur || cur._u === r.client_u) delete d2.dirty[r.kind + ':' + r.id]; });
  }, co);
}
async function pull(co) {
  const d0 = await read(co), all = [];
  let since = d0.lastPull ? new Date(toMs(d0.lastPull) - 120000).toISOString() : '1970-01-01T00:00:00Z', maxAt = d0.lastPull;
  for (;;) {
    const { data, error } = await sb.from('records').select('kind,id,data,client_u,deleted,updated_at').eq('company_id', co).gte('updated_at', since).order('updated_at').limit(1000);
    if (error) throw error;
    all.push(...data); if (data.length) maxAt = data[data.length - 1].updated_at;
    if (data.length < 1000) break; since = maxAt;
  }
  return tx(d => {
    let n = 0;
    for (const row of all) {
      const list = d[KIND[row.kind]]; if (!list) continue;
      const i = list.findIndex(x => x.id === row.id), cu = Number(row.client_u);
      if (i >= 0 && (list[i]._u || 0) >= cu) continue; // the phone has the same or a newer version
      n++; delete d.dirty[row.kind + ':' + row.id];
      if (row.deleted) { if (i >= 0) list.splice(i, 1); continue; }
      const { photos, photoKeys, carPhotos, retPhotos, ...data } = row.data, rec = { ...data, _u: cu };
      // pictures never come from the server: keep the ones on this phone
      if (row.kind === 'customer') rec.photos = (i >= 0 && list[i].photos) || {};
      if (row.kind === 'booking') { rec.carPhotos = (i >= 0 && list[i].carPhotos) || {}; rec.retPhotos = (i >= 0 && list[i].retPhotos) || {}; }
      if (i >= 0) list[i] = rec; else list.push(rec);
    }
    d.lastPull = maxAt; d.lastSync = new Date().toISOString(); return n;
  }, co);
}

let running = null;
export function sync() { if (!running) running = doSync().finally(() => { running = null; }); return running; }
async function doSync() {
  const co = CO; if (!co || !SUPABASE_URL || !ACCOUNT) return;
  setStatus({ state: 'syncing', error: null });
  try {
    const a = await ensureSession(ACCOUNT);
    if (!a) return setStatus({ state: 'offline' });
    if (co !== CO) return;
    ACCOUNT = a; emit({ type: 'account', account: a });
    await push(co);
    const n = await pull(co);
    setStatus({ state: 'ok', at: new Date().toISOString() });
    if (n) emit({ type: 'data' });
  } catch (e) {
    if (e instanceof Blocked) { emit({ type: 'blocked', message: e.message }); return setStatus({ state: 'error', error: e.message }); }
    setStatus({ state: /network|fetch|timed/i.test(String(e.message)) ? 'offline' : 'error', error: e.message });
  }
}
export { days };
