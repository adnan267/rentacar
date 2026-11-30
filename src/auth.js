// Logins. First login needs the internet (email + password). After that a PIN opens the app offline,
// and the login is re-checked online at least every OFFLINE_DAYS days.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { sb, isNetworkError } from './supabase';
import { OFFLINE_DAYS, PIN_TRIES, SUPPORT, SUPABASE_URL } from './config';

const ACC = 'accounts';
const rtKey = id => 'rt_' + id, pinKey = id => 'pin_' + id;
export class Blocked extends Error {}

const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const timeout = (p, ms = 10000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('Network timed out')), ms))]);

// Mobile number (or email) -> the address used by the login server. Same rule as the admin function.
export const PHONE_DOMAIN = 'phone.xeonnet.site';
export function loginId(v) {
  const s = String(v || '').trim().toLowerCase();
  if (s.includes('@')) return s;
  let d = s.replace(/\D/g, '');
  if (d.startsWith('0092')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('03')) d = '92' + d.slice(1);
  if (d.length === 10 && d.startsWith('3')) d = '92' + d;
  if (!/^923\d{9}$/.test(d)) throw new Error('Enter a valid mobile number, like 0300-1234567.');
  return d + '@' + PHONE_DOMAIN;
}

export const listAccounts = async () => JSON.parse((await AsyncStorage.getItem(ACC)) || '[]');
const saveAccounts = l => AsyncStorage.setItem(ACC, JSON.stringify(l));
async function upsertAccount(a) { const l = (await listAccounts()).filter(x => x.userId !== a.userId); l.unshift(a); await saveAccounts(l); return a; }

// Keep the newest refresh token of whoever is signed in (the library rotates it).
let current = null; // userId of the unlocked account
sb.auth.onAuthStateChange((ev, s) => {
  if (s && s.refresh_token && s.user && (ev === 'TOKEN_REFRESHED' || ev === 'SIGNED_IN') && s.user.id === current)
    SecureStore.setItemAsync(rtKey(s.user.id), s.refresh_token).catch(() => {});
});

async function hashPin(userId, salt, pin) {
  let h = salt + ':' + userId + ':' + pin;
  for (let i = 0; i < 200; i++) h = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, h + pin);
  return h;
}

// Ask the server who this user is and whether they may use the app.
async function profile(userId) {
  const [{ data: sa, error: e1 }, { data: m, error: e2 }] = await Promise.all([
    sb.from('super_admins').select('user_id,name').eq('user_id', userId).maybeSingle(),
    sb.from('members').select('user_id,company_id,role,name,email,phone,active,companies(id,name,phone,address,logo,active,expires_at)').eq('user_id', userId).maybeSingle(),
  ]);
  if (e1 || e2) throw e1 || e2;
  if (sa) return { role: 'super', name: sa.name, companyId: null, company: null };
  if (!m) throw new Blocked('This account is not linked to any company. ' + SUPPORT);
  const c = m.companies;
  if (!m.active) throw new Blocked('Your account has been blocked. Ask your company owner.');
  if (!c || !c.active) throw new Blocked('This company account is blocked. ' + SUPPORT);
  if (c.expires_at && c.expires_at < today()) throw new Blocked('The subscription ended on ' + c.expires_at + '. ' + SUPPORT);
  return { role: m.role, name: m.name, companyId: m.company_id, company: c, email: m.phone || m.email, phone: m.phone || null };
}

// Step 1 (internet needed): email + password. Returns a pending login; call setPin to finish.
export async function loginOnline(login, password) {
  if (!SUPABASE_URL) throw new Error('The app is not connected to a server yet.');
  let r;
  const email = loginId(login);
  try { r = await timeout(sb.auth.signInWithPassword({ email, password })); }
  catch (e) { throw new Error(isNetworkError(e) ? 'No internet. The first login needs the internet.' : e.message); }
  if (r.error) throw new Error(isNetworkError(r.error) ? 'No internet. The first login needs the internet.' : /banned/i.test(r.error.message) ? 'This account has been blocked.' : /invalid/i.test(r.error.message) ? 'Wrong mobile number or password.' : r.error.message);
  const s = r.data.session;
  try {
    const p = await profile(s.user.id);
    return { account: { userId: s.user.id, email: s.user.email, ...p, verifiedAt: Date.now() }, refreshToken: s.refresh_token };
  } catch (e) { await sb.auth.signOut({ scope: 'local' }).catch(() => {}); throw e; }
}

// Step 2: choose a PIN for this phone.
export async function setPin(pending, pin) {
  if (!/^\d{4,6}$/.test(pin)) throw new Error('PIN must be 4 to 6 digits.');
  const a = pending.account, salt = Array.from(Crypto.getRandomBytes(16), b => b.toString(16).padStart(2, '0')).join('');
  await SecureStore.setItemAsync(pinKey(a.userId), await hashPin(a.userId, salt, pin));
  await SecureStore.setItemAsync(rtKey(a.userId), pending.refreshToken);
  current = a.userId;
  return upsertAccount({ ...a, salt, tries: 0, pinLen: pin.length });
}

// Remove the login from this phone (the company data stays on the phone for other users).
export async function forget(userId) {
  await SecureStore.deleteItemAsync(rtKey(userId)).catch(() => {});
  await SecureStore.deleteItemAsync(pinKey(userId)).catch(() => {});
  await saveAccounts((await listAccounts()).filter(x => x.userId !== userId));
  if (current === userId) { current = null; await sb.auth.signOut({ scope: 'local' }).catch(() => {}); }
}
export const lock = async () => { current = null; await sb.auth.signOut({ scope: 'local' }).catch(() => {}); };

// Online check with the saved token. Returns the updated account, or null if there is no internet.
// Throws Blocked if the server says no (the login is then removed from this phone).
export async function verifyOnline(a) {
  const rt = await SecureStore.getItemAsync(rtKey(a.userId));
  if (!rt) { await forget(a.userId); throw new Blocked('Please log in again with your password.'); }
  let r;
  try { r = await timeout(sb.auth.refreshSession({ refresh_token: rt })); } catch (e) { if (isNetworkError(e)) return null; throw e; }
  if (r.error) {
    if (isNetworkError(r.error)) return null;
    await forget(a.userId);
    throw new Blocked(/banned/i.test(r.error.message) ? 'This account has been blocked.' : 'Your login has expired. Please log in again with your password.');
  }
  await SecureStore.setItemAsync(rtKey(a.userId), r.data.session.refresh_token);
  let p;
  try { p = await timeout(profile(a.userId)); }
  catch (e) { if (e instanceof Blocked) { await forget(a.userId); throw e; } if (isNetworkError(e)) return null; throw e; }
  return upsertAccount({ ...a, ...p, verifiedAt: Date.now() });
}

// Open the app with the PIN. Works offline for OFFLINE_DAYS days after the last online check.
export async function unlock(userId, pin) {
  let a = (await listAccounts()).find(x => x.userId === userId);
  if (!a) throw new Error('Account not found on this phone.');
  const want = await SecureStore.getItemAsync(pinKey(userId));
  if (!want || (await hashPin(userId, a.salt, pin)) !== want) {
    const tries = (a.tries || 0) + 1;
    if (tries >= PIN_TRIES) { await forget(userId); throw new Blocked('Too many wrong PINs. Log in again with your email and password.'); }
    await upsertAccount({ ...a, tries });
    throw new Error('Wrong PIN. ' + (PIN_TRIES - tries) + ' tries left.');
  }
  a = await upsertAccount({ ...a, tries: 0 });
  current = userId;
  const fresh = await verifyOnline(a).catch(e => { current = null; throw e; });
  if (fresh) return { account: fresh, online: true };
  sb.auth.signOut({ scope: 'local' }).catch(() => {});
  const age = Date.now() - (a.verifiedAt || 0);
  if (age > OFFLINE_DAYS * 864e5) { current = null; throw new Error('Connect to the internet to continue. The login must be checked online every ' + OFFLINE_DAYS + ' days.'); }
  if (a.company && a.company.expires_at && a.company.expires_at < today()) { current = null; throw new Error('The subscription ended on ' + a.company.expires_at + '. ' + SUPPORT); }
  return { account: a, online: false };
}

// Used by sync after an offline unlock: get a server session when the internet comes back.
export async function ensureSession(a) {
  const { data } = await sb.auth.getSession();
  if (data.session && data.session.user.id === a.userId) return a;
  return verifyOnline(a); // null = still offline; throws Blocked
}
