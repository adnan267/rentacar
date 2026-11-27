// ONE data layer for the whole app. Screens never touch storage or fetch directly.
// Today: runs on the phone (AsyncStorage). Next session: set API_URL and it talks to the online backend.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { lateCharge, computeSettlement } from './money';

export const API_URL = ''; // e.g. 'https://api.allahhu.pk/v1'  (empty = offline demo mode)
let token = null;
export const setToken = t => { token = t; }; // call after login

async function http(path, method = 'GET', body) {
  const r = await fetch(API_URL + path, {
    method, body: body ? JSON.stringify(body) : undefined,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.message || 'Server error ' + r.status);
  return j;
}

const SEED = [
  { id: '1', name: 'Toyota Corolla', year: 2022, reg: 'LEE-1234', rate: 8000, color: '#e9edf0', trans: 'Automatic', fuel: 'Petrol', seats: 5, status: 'Available' },
  { id: '2', name: 'Honda Civic', year: 2021, reg: 'LEB-5521', rate: 9500, color: '#2b2f33', trans: 'Automatic', fuel: 'Petrol', seats: 5, status: 'Available' },
  { id: '3', name: 'Suzuki Alto', year: 2023, reg: 'LES-0912', rate: 3500, color: '#f4f4f4', trans: 'Manual', fuel: 'Petrol', seats: 4, status: 'Rented' },
  { id: '4', name: 'Toyota Yaris', year: 2022, reg: 'LEC-7788', rate: 6500, color: '#8d949a', trans: 'Automatic', fuel: 'Petrol', seats: 5, status: 'Available' },
  { id: '5', name: 'Honda City', year: 2020, reg: 'LED-3345', rate: 7000, color: '#274b8a', trans: 'Manual', fuel: 'Petrol', seats: 5, status: 'Maintenance' },
  { id: '6', name: 'Suzuki Cultus', year: 2021, reg: 'LEA-6410', rate: 4500, color: '#b9bec3', trans: 'Manual', fuel: 'Petrol', seats: 4, status: 'Available' },
];
const db = async () => { const d = JSON.parse((await AsyncStorage.getItem('ah')) || 'null') || { cars: SEED, bk: [] }; d.customers = d.customers || []; return d; };
const put = d => AsyncStorage.setItem('ah', JSON.stringify(d));
const days = (a, b) => Math.max(1, Math.round((new Date(b) - new Date(a)) / 864e5));

// ---- Contract the backend must implement (same shapes) ----
// GET  /vehicles                 -> Vehicle[]
// GET  /bookings                 -> Booking[]
// POST /bookings                 -> Booking   (server checks overlap, computes total, returns 409 on conflict)
// POST /bookings/:id/payments    -> Booking   body { amount, method }
export const listVehicles = async () => API_URL ? http('/vehicles') : (await db()).cars;
export const listBookings = async () => API_URL ? http('/bookings') : (await db()).bk;

export async function createBooking(p) { // p: {name,cnic,mobile,vehicleId,from,to,deposit,advance,method}
  if (API_URL) return http('/bookings', 'POST', p);
  const d = await db(), c = d.cars.find(x => x.id === p.vehicleId);
  if (!c || c.status !== 'Available') throw new Error('Vehicle is not available.');
  const n = days(p.from, p.to);
  const b = { id: 'AH-' + String(125 + d.bk.length).padStart(5, '0'), name: p.name, cnic: p.cnic, mobile: p.mobile,
    car: c.name, reg: c.reg, rate: c.rate, days: n, total: c.rate * n, from: p.from, to: p.to,
    deposit: p.deposit, paid: p.advance, method: p.method, returned: false, date: new Date().toISOString().slice(0, 10) };
  c.status = 'Rented'; d.bk.push(b); await put(d); return b;
}
export async function recordPayment(id, amount, method) {
  if (API_URL) return http(`/bookings/${id}/payments`, 'POST', { amount, method });
  const d = await db(), b = d.bk.find(x => x.id === id); b.paid += amount; await put(d); return b;
}
// Phone-only features (no server yet)
export const listCustomers = async () => (await db()).customers;
export async function addCustomer(c) {
  const d = await db(); if (d.customers.some(x => x.cnic === c.cnic)) throw new Error('A customer with this CNIC already exists.');
  const n = { id: 'C' + Date.now(), ...c }; d.customers.push(n); await put(d); return n;
}
export async function addVehicle(v) {
  const d = await db(); if (d.cars.some(x => String(x.reg).toUpperCase() === v.reg)) throw new Error('This registration number already exists.');
  d.cars.push({ id: 'V' + Date.now(), color: '#d7dde0', trans: 'Manual', fuel: 'Petrol', status: 'Available', ...v }); await put(d);
}
export async function updateVehicle(id, patch) { const d = await db(); Object.assign(d.cars.find(x => x.id === id), patch); await put(d); }
export async function handover(id, p) {
  const d = await db(), b = d.bk.find(x => x.id === id);
  if (!b || b.returned || b.handedOver) throw new Error('Handover is not possible for this booking.');
  b.handedOver = { odometer: p.odometer, fuel: p.fuel, at: new Date().toISOString() }; await put(d);
}
// Late = after the end of the return date (23:59). Policy: every started day is charged at the daily rate.
export function previewReturn(b, x, now = new Date()) {
  const late = lateCharge(new Date(b.to + 'T23:59:59'), now, b.rate);
  return { late, ...computeSettlement({ depositHeld: b.deposit, unpaidRental: b.total - b.paid, charges: [late, x.damage, x.fuelCharge, x.other] }) };
}
export async function returnVehicle(id, p) {
  const d = await db(), b = d.bk.find(x => x.id === id);
  if (!b || b.returned || !b.handedOver) throw new Error('Return is not possible for this booking.');
  if (p.odometer < b.handedOver.odometer) throw new Error('Odometer cannot be below the handover reading (' + b.handedOver.odometer + ' km).');
  const s = previewReturn(b, p);
  b.ret = { odometer: p.odometer, fuel: p.fuel, late: s.late, damage: p.damage, fuelCharge: p.fuelCharge, other: p.other, at: new Date().toISOString() };
  b.settlement = { owed: s.owed, depositApplied: s.depositApplied, refund: s.refund, extraDue: s.extraDue }; b.returned = true;
  const c = d.cars.find(x => x.reg === b.reg); if (c) c.status = 'Available'; await put(d);
}
export async function exportAll() { return JSON.stringify({ app: 'allah-hu', version: 2, at: new Date().toISOString(), ...(await db()) }); }
export async function importAll(text) {
  let x; try { x = JSON.parse(text.trim()); } catch (e) { throw new Error('This is not a valid backup.'); }
  const ok = x && x.app === 'allah-hu' && Array.isArray(x.cars) && Array.isArray(x.bk) && x.cars.every(c => c.id && typeof c.rate === 'number') && x.bk.every(b => b.id && typeof b.total === 'number');
  if (!ok) throw new Error('This is not a valid backup.');
  await put({ cars: x.cars, bk: x.bk, customers: Array.isArray(x.customers) ? x.customers : [] });
}
export { days };
