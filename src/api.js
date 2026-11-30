// ONE data layer for the whole app. Screens never touch storage or the server directly.
// Data is kept on the phone (per company). Every change is also sent to the cloud when there is internet,
// so a reset phone or a second phone of the same company gets everything back after login.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import { lateCharge, computeSettlement } from './money';
import { sb } from './supabase';
import { ensureSession, Blocked } from './auth';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config';

let CO = null, ACCOUNT = null;
export const PHOTO_DIR = FileSystem.documentDirectory + 'photos/';
const KIND = { car: 'cars', booking: 'bk', customer: 'customers' };
const empty = () => ({ cars: [], bk: [], customers: [], dirty: {}, lastPull: null, lastSync: null });
const key = co => 'rc_' + co;
const load = async co => ({ ...empty(), ...(JSON.parse((await AsyncStorage.getItem(key(co))) || 'null') || {}) });
const save = (co, d) => AsyncStorage.setItem(key(co), JSON.stringify(d));

// All reads and writes go through one queue, so a sync never overwrites a change made at the same moment.
let queue = Promise.resolve();
const tx = (fn, co = CO) => { if (!co) return Promise.reject(new Error('Not logged in.'));
  const run = queue.then(async () => { const d = await load(co); const r = await fn(d); await save(co, d); return r; }); queue = run.catch(() => {}); return run; };
const read = (co = CO) => { const run = queue.then(() => load(co)); queue = run.catch(() => {}); return run; };
const mark = (d, kind, rec) => { rec._u = Math.max(Date.now(), (rec._u || 0) + 1); d.dirty[kind + ':' + rec.id] = 1; };
const rnd = n => Array.from({ length: n }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
const yymmdd = () => { const d = new Date(); return String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'); };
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
export const listVehicles = async () => (await read()).cars;
export const listBookings = async () => (await read()).bk.slice().sort((a, b) => (a.created || 0) - (b.created || 0));
export const listCustomers = async () => (await read()).customers;
export const pendingCount = async () => Object.keys((await read()).dirty).length;
export const lastSync = async () => (await read()).lastSync;

// ---- writes ----
export async function createBooking(p) { // p: {name,cnic,mobile,vehicleId,from,to,deposit,advance,method}
  const b = await tx(d => {
    const c = d.cars.find(x => x.id === p.vehicleId);
    if (!c || c.status !== 'Available') throw new Error('Vehicle is not available.');
    const n = days(p.from, p.to);
    const b = { id: 'BK-' + yymmdd() + '-' + rnd(4), created: Date.now(), by: ACCOUNT && ACCOUNT.name, name: p.name, cnic: p.cnic, mobile: p.mobile,
      vehicleId: c.id, car: c.name, reg: c.reg, rate: c.rate, days: n, total: c.rate * n, from: p.from, to: p.to,
      deposit: p.deposit, paid: p.advance, method: p.method, returned: false, date: new Date().toISOString().slice(0, 10) };
    c.status = 'Rented'; mark(d, 'car', c); d.bk.push(b); mark(d, 'booking', b); return b;
  });
  changed(); return b;
}
export async function recordPayment(id, amount, method) {
  const b = await tx(d => { const b = d.bk.find(x => x.id === id); if (!b) throw new Error('Booking not found.'); b.paid += amount; b.lastMethod = method; mark(d, 'booking', b); return b; });
  changed(); return b;
}
export async function addCustomer(c) {
  const n = await tx(d => {
    if (d.customers.some(x => x.cnic === c.cnic)) throw new Error('A customer with this CNIC already exists.');
    const n = { id: 'C' + Date.now().toString(36).toUpperCase() + rnd(3), ...c, photoKeys: {} }; d.customers.push(n); mark(d, 'customer', n); return n;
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
    b.handedOver = { odometer: p.odometer, fuel: p.fuel, at: new Date().toISOString(), by: ACCOUNT && ACCOUNT.name }; mark(d, 'booking', b);
  });
  changed();
}
// Late = after the end of the return date (23:59). Policy: every started day is charged at the daily rate.
export function previewReturn(b, x, now = new Date()) {
  const late = lateCharge(new Date(b.to + 'T23:59:59'), now, b.rate);
  return { late, ...computeSettlement({ depositHeld: b.deposit, unpaidRental: b.total - b.paid, charges: [late, x.damage, x.fuelCharge, x.other] }) };
}
export async function returnVehicle(id, p) {
  await tx(d => {
    const b = d.bk.find(x => x.id === id);
    if (!b || b.returned || !b.handedOver) throw new Error('Return is not possible for this booking.');
    if (p.odometer < b.handedOver.odometer) throw new Error('Odometer cannot be below the handover reading (' + b.handedOver.odometer + ' km).');
    const s = previewReturn(b, p);
    b.ret = { odometer: p.odometer, fuel: p.fuel, late: s.late, damage: p.damage, fuelCharge: p.fuelCharge, other: p.other, at: new Date().toISOString(), by: ACCOUNT && ACCOUNT.name };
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
    cars: d.cars.map(strip), bk: d.bk.map(strip), customers: d.customers.map(c => strip({ ...c, photos: undefined })) });
}
export async function importAll(text) {
  let x; try { x = JSON.parse(text.trim()); } catch (e) { throw new Error('This is not a valid backup.'); }
  const ok = x && (x.app === 'rentacar' || x.app === 'allah-hu') && Array.isArray(x.cars) && Array.isArray(x.bk) && x.cars.every(c => c.id && typeof c.rate === 'number') && x.bk.every(b => b.id && typeof b.total === 'number');
  if (!ok) throw new Error('This is not a valid backup.');
  await tx(d => {
    d.cars = x.cars; d.bk = x.bk; d.customers = Array.isArray(x.customers) ? x.customers.map(c => ({ ...c, photos: localPhotos(c.photoKeys), photoKeys: c.photoKeys || {} })) : [];
    d.cars.forEach(c => mark(d, 'car', c)); d.bk.forEach(b => mark(d, 'booking', b)); d.customers.forEach(c => mark(d, 'customer', c));
  });
  changed();
}

// ---- cloud sync ----
const localPhotos = keys => Object.fromEntries(Object.entries(keys || {}).map(([k, v]) => [k, PHOTO_DIR + String(v).split('/').pop()]));
const toMs = s => new Date(String(s).replace(/(\.\d{3})\d+/, '$1')).getTime();
const authHeaders = async () => { const { data } = await sb.auth.getSession(); return { Authorization: 'Bearer ' + data.session.access_token, apikey: SUPABASE_ANON_KEY }; };

async function uploadPhotos(co) {
  const d = await read(co), todo = [];
  d.customers.forEach(c => Object.entries(c.photos || {}).forEach(([k, uri]) => { if (uri && !(c.photoKeys || {})[k]) todo.push({ id: c.id, k, uri }); }));
  for (const t of todo) {
    const info = await FileSystem.getInfoAsync(t.uri); if (!info.exists) continue;
    const path = co + '/' + t.uri.split('/').pop();
    const r = await FileSystem.uploadAsync(SUPABASE_URL + '/storage/v1/object/photos/' + path, t.uri, {
      httpMethod: 'POST', uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
      headers: { ...(await authHeaders()), 'Content-Type': 'image/jpeg', 'x-upsert': 'true' } });
    if (r.status >= 300) throw new Error('Photo upload failed (' + r.status + ').');
    await tx(d2 => { const c = d2.customers.find(x => x.id === t.id); if (c && c.photos && c.photos[t.k] === t.uri) { c.photoKeys = { ...(c.photoKeys || {}), [t.k]: path }; mark(d2, 'customer', c); } }, co);
  }
}
async function downloadPhotos(co) {
  const d = await read(co); let h = null;
  await FileSystem.makeDirectoryAsync(PHOTO_DIR, { intermediates: true }).catch(() => {});
  for (const c of d.customers) for (const path of Object.values(c.photoKeys || {})) {
    const to = PHOTO_DIR + String(path).split('/').pop();
    if ((await FileSystem.getInfoAsync(to)).exists) continue;
    h = h || await authHeaders();
    const r = await FileSystem.downloadAsync(SUPABASE_URL + '/storage/v1/object/authenticated/photos/' + path, to, { headers: h }).catch(() => null);
    if (!r || r.status !== 200) await FileSystem.deleteAsync(to, { idempotent: true }).catch(() => {});
  }
}
async function push(co) {
  const d = await read(co), rows = [], gone = [];
  Object.keys(d.dirty).forEach(k => { const i = k.indexOf(':'), kind = k.slice(0, i), id = k.slice(i + 1);
    const r = (d[KIND[kind]] || []).find(x => x.id === id);
    if (!r) gone.push(k); else { const { _u, photos, ...data } = r; rows.push({ company_id: co, kind, id, data, client_u: _u || Date.now() }); } });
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
      const rec = { ...row.data, _u: cu };
      if (row.kind === 'customer') rec.photos = localPhotos(rec.photoKeys);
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
    await uploadPhotos(co);
    await push(co);
    const n = await pull(co);
    await downloadPhotos(co).catch(() => {});
    setStatus({ state: 'ok', at: new Date().toISOString() });
    if (n) emit({ type: 'data' });
  } catch (e) {
    if (e instanceof Blocked) { emit({ type: 'blocked', message: e.message }); return setStatus({ state: 'error', error: e.message }); }
    setStatus({ state: /network|fetch|timed/i.test(String(e.message)) ? 'offline' : 'error', error: e.message });
  }
}
export { days };
