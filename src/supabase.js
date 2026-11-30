import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config';

// Sessions are kept by auth.js (one per saved account), not by the library.
export const sb = createClient(SUPABASE_URL || 'https://not-configured.supabase.co', SUPABASE_ANON_KEY || 'x', {
  auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false },
});

// Network trouble (no internet, server down) vs. a real "no" from the server.
export const isNetworkError = e => {
  if (!e) return false;
  const n = String(e.name || ''), m = String(e.message || '');
  return n === 'AuthRetryableFetchError' || n === 'TypeError' || /network|fetch|timed? ?out|failed to connect/i.test(m) || e.status === 0;
};

export async function callAdmin(action, body = {}) {
  const { data: s } = await sb.auth.getSession();
  const r = await fetch(SUPABASE_URL + '/functions/v1/admin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + (s.session ? s.session.access_token : SUPABASE_ANON_KEY) },
    body: JSON.stringify({ action, ...body }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.message || 'Server error ' + r.status);
  return j;
}
