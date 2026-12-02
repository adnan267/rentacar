// Admin actions for Rent A Car Manager (Xeon Net).
// Only this function can create companies and users; the app itself can only read them.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
class Fail extends Error { constructor(msg: string, public status = 400) { super(msg); } }

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const email = (v: unknown) => {
  const e = String(v ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Fail('Enter a valid email.');
  return e;
};
const password = (v: unknown) => {
  const p = String(v ?? '');
  if (p.length < 8) throw new Fail('Password must be at least 8 characters.');
  return p;
};
const text = (v: unknown, label: string, min = 2) => {
  const t = String(v ?? '').trim();
  if (t.length < min) throw new Fail(`Enter the ${label}.`);
  return t;
};
const date = (v: unknown) => {
  if (v === null || v === undefined || v === '') return null;
  const d = String(v);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Fail('Use the date format YYYY-MM-DD.');
  return d;
};

const logo = (v: unknown) => {
  if (v === null || v === undefined || v === '') return null;
  const l = String(v);
  if (!/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(l)) throw new Fail('The logo must be a JPEG or PNG picture.');
  if (l.length > 300000) throw new Fail('The logo is too big.');
  return l;
};

const money = (v: unknown, label: string, min = 0) => {
  const n = Math.round(Number(v ?? 0));
  if (!Number.isFinite(n) || n < min) throw new Fail(`Enter a valid ${label}.`);
  return n;
};
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const addMonths = (from: string | null, n: number) => {
  const today = ymd(new Date());
  const d = new Date((from && from > today ? from : today) + 'T12:00:00Z');
  d.setUTCMonth(d.getUTCMonth() + n);
  return ymd(d);
};

// Mobile number login: the auth address is made from the number, so no SMS service is needed.
const PHONE_DOMAIN = 'phone.xeonnet.site';
const phone = (v: unknown) => {
  let d = String(v ?? '').replace(/\D/g, '');
  if (d.startsWith('0092')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('03')) d = '92' + d.slice(1);
  if (d.length === 10 && d.startsWith('3')) d = '92' + d;
  if (!/^923\d{9}$/.test(d)) throw new Fail('Enter a valid mobile number, like 0300-1234567.');
  return { login: d + '@' + PHONE_DOMAIN, show: '0' + d.slice(2, 5) + '-' + d.slice(5) };
};
const optEmail = (v: unknown) => String(v ?? '').trim() ? email(v) : null;

async function newUser(login: string, p: string, name: string) {
  const { data, error } = await sb.auth.admin.createUser({ email: login, password: p, email_confirm: true, user_metadata: { name } });
  if (error) throw new Fail(error.message.includes('already') ? 'This mobile number already has an account.' : error.message);
  return data.user.id;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? '');

    // One-time setup of the first Xeon Net admin. Disabled forever once an admin exists.
    if (action === 'setup') {
      const { count } = await sb.from('super_admins').select('*', { count: 'exact', head: true });
      if ((count ?? 0) > 0) throw new Fail('Setup is already done.', 403);
      const name = text(body.name, 'name');
      const id = await newUser(email(body.email), password(body.password), name);
      const { error } = await sb.from('super_admins').insert({ user_id: id, name });
      if (error) throw new Fail(error.message, 500);
      return json({ ok: true });
    }

    // Everything else needs a logged-in caller.
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: u, error: ue } = await sb.auth.getUser(jwt);
    if (ue || !u?.user) throw new Fail('Please log in again.', 401);
    const me = u.user.id;
    const { data: sa } = await sb.from('super_admins').select('user_id').eq('user_id', me).maybeSingle();
    const { data: mem } = await sb.from('members').select('*, companies(*)').eq('user_id', me).maybeSingle();
    const isSuper = !!sa;
    const isOwner = !!mem && mem.role === 'owner' && mem.active && mem.companies?.active;

    // Which company may the caller manage users in?
    const companyFor = (requested: unknown) => {
      if (isSuper) return text(requested, 'company');
      if (isOwner) return mem.company_id as string;
      throw new Fail('Only the company owner can manage users.', 403);
    };
    const targetMember = async (userId: unknown) => {
      const { data } = await sb.from('members').select('*').eq('user_id', String(userId ?? '')).maybeSingle();
      if (!data) throw new Fail('User not found.', 404);
      if (!isSuper && !(isOwner && data.company_id === mem.company_id)) throw new Fail('Not allowed.', 403);
      if (data.user_id === me) throw new Fail('You cannot change your own account here.');
      return data;
    };

    switch (action) {
      case 'create_company': {
        if (!isSuper) throw new Fail('Only Xeon Net admin can add companies.', 403);
        const ownerName = text(body.owner_name, 'owner name');
        const ownerPhone = phone(body.owner_phone);
        const ownerEmail = optEmail(body.owner_email);
        const ownerPass = password(body.owner_password);
        const { data: c, error } = await sb.from('companies').insert({
          name: text(body.name, 'company name'), phone: String(body.phone ?? '').trim() || null,
          address: String(body.address ?? '').trim() || null, expires_at: date(body.expires_at), logo: logo(body.logo), fee: money(body.fee, 'monthly fee'),
        }).select().single();
        if (error) throw new Fail(error.message, 500);
        try {
          const id = await newUser(ownerPhone.login, ownerPass, ownerName);
          const { error: me2 } = await sb.from('members').insert({ user_id: id, company_id: c.id, role: 'owner', name: ownerName, email: ownerEmail, phone: ownerPhone.show });
          if (me2) { await sb.auth.admin.deleteUser(id); throw new Fail(me2.message, 500); }
        } catch (e) { await sb.from('companies').delete().eq('id', c.id); throw e; }
        return json({ ok: true, company: c });
      }
      case 'update_company': {
        if (!isSuper) throw new Fail('Only Xeon Net admin can change companies.', 403);
        const patch: Record<string, unknown> = {};
        if ('active' in body) patch.active = !!body.active;
        if ('expires_at' in body) patch.expires_at = date(body.expires_at);
        if ('name' in body) patch.name = text(body.name, 'company name');
        if ('phone' in body) patch.phone = String(body.phone ?? '').trim() || null;
        if ('address' in body) patch.address = String(body.address ?? '').trim() || null;
        if ('logo' in body) patch.logo = logo(body.logo);
        if ('fee' in body) patch.fee = money(body.fee, 'monthly fee');
        const { data, error } = await sb.from('companies').update(patch).eq('id', String(body.id ?? '')).select().single();
        if (error) throw new Fail(error.message, 500);
        return json({ ok: true, company: data });
      }
      case 'delete_company': { // removes the company, its users' logins, its online records and payments
        if (!isSuper) throw new Fail('Only Xeon Net admin can delete companies.', 403);
        const id = text(body.id, 'company');
        const { data: c } = await sb.from('companies').select('id,name').eq('id', id).maybeSingle();
        if (!c) throw new Fail('Company not found.', 404);
        if (String(body.confirm ?? '').trim().toLowerCase() !== c.name.trim().toLowerCase()) throw new Fail('Type the company name exactly to confirm.');
        const { data: ms } = await sb.from('members').select('user_id').eq('company_id', id);
        for (const m of ms ?? []) await sb.auth.admin.deleteUser(m.user_id);
        const { error } = await sb.from('companies').delete().eq('id', id);
        if (error) throw new Fail(error.message, 500);
        return json({ ok: true });
      }
      case 'add_payment': {
        if (!isSuper) throw new Fail('Only Xeon Net admin can record payments.', 403);
        const id = text(body.company_id, 'company');
        const months = Math.round(Number(body.months ?? 0));
        if (!(months >= 0 && months <= 60)) throw new Fail('Months must be 0 to 60.');
        const { data: c } = await sb.from('companies').select('id,expires_at').eq('id', id).maybeSingle();
        if (!c) throw new Fail('Company not found.', 404);
        const { error } = await sb.from('subscription_payments').insert({ company_id: id, amount: money(body.amount, 'amount', 1), months,
          paid_on: date(body.paid_on) ?? ymd(new Date()), method: String(body.method ?? '').trim() || null, note: String(body.note ?? '').trim() || null, created_by: me });
        if (error) throw new Fail(error.message, 500);
        let expires_at = c.expires_at;
        if (months > 0) { expires_at = addMonths(c.expires_at, months); await sb.from('companies').update({ expires_at }).eq('id', id); }
        return json({ ok: true, expires_at });
      }
      case 'create_user': {
        const companyId = companyFor(body.company_id);
        const role = isSuper && body.role === 'owner' ? 'owner' : 'staff';
        const name = text(body.name, 'name');
        const ph = phone(body.phone), e = optEmail(body.email);
        const id = await newUser(ph.login, password(body.password), name);
        const { error } = await sb.from('members').insert({ user_id: id, company_id: companyId, role, name, email: e, phone: ph.show });
        if (error) { await sb.auth.admin.deleteUser(id); throw new Fail(error.message, 500); }
        return json({ ok: true });
      }
      case 'set_user_active': {
        const t = await targetMember(body.user_id);
        const active = !!body.active;
        await sb.from('members').update({ active }).eq('user_id', t.user_id);
        // A blocked user also loses their login token, so the phone locks at its next online check.
        await sb.auth.admin.updateUserById(t.user_id, { ban_duration: active ? 'none' : '876000h' });
        return json({ ok: true });
      }
      case 'set_phone': { // switch a user's login to a mobile number
        const t = await targetMember(body.user_id);
        const ph = phone(body.phone);
        const { error } = await sb.auth.admin.updateUserById(t.user_id, { email: ph.login, email_confirm: true });
        if (error) throw new Fail(error.message.includes('already') ? 'This mobile number already has an account.' : error.message);
        await sb.from('members').update({ phone: ph.show }).eq('user_id', t.user_id);
        return json({ ok: true });
      }
      case 'reset_password': {
        const t = await targetMember(body.user_id);
        const { error } = await sb.auth.admin.updateUserById(t.user_id, { password: password(body.password) });
        if (error) throw new Fail(error.message, 500);
        return json({ ok: true });
      }
      case 'change_password': { // anyone, for their own login; the current password must be right
        const check = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
        const { error: wrong } = await check.auth.signInWithPassword({ email: u.user.email!, password: String(body.current ?? '') });
        if (wrong) throw new Fail('The current password is wrong.');
        const { error } = await sb.auth.admin.updateUserById(me, { password: password(body.password) });
        if (error) throw new Fail(error.message, 500);
        return json({ ok: true });
      }
      default:
        throw new Fail('Unknown action.');
    }
  } catch (e) {
    const status = e instanceof Fail ? e.status : 500;
    return json({ message: e instanceof Error ? e.message : 'Server error' }, status);
  }
});
