// Shared server helpers: who is signed in, Google service-account tokens, JSON replies.
// Secrets live only in Vercel environment variables, never in the page.
import crypto from 'node:crypto';

export const env = k => { const v = process.env[k]; if (!v) throw Object.assign(new Error(`Missing setting ${k}`), { status: 500 }); return v };
export const send = (res, status, body) => { res.status(status).setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)) };
export async function body(req) { if (req.body && typeof req.body === 'object') return req.body; let s = ''; for await (const c of req) s += c; return s ? JSON.parse(s) : {} }

/** The signed-in person, checked with Supabase. Returns {id, email, admin}. */
export async function who(req) {
  const tok = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!tok) throw Object.assign(new Error('Not signed in'), { status: 401 });
  const r = await fetch(`${env('SUPABASE_URL')}/auth/v1/user`, { headers: { Authorization: `Bearer ${tok}`, apikey: env('SUPABASE_ANON_KEY') } });
  if (!r.ok) throw Object.assign(new Error('Not signed in'), { status: 401 });
  const u = await r.json(); const email = String(u.email || '').toLowerCase();
  const admins = env('ADMIN_EMAILS').toLowerCase().split(/[,\s]+/).filter(Boolean);
  return { id: u.id, email, admin: admins.includes(email) }
}
export async function adminOnly(req) { const u = await who(req); if (!u.admin) throw Object.assign(new Error('Only Glen can use this'), { status: 403 }); return u }

// ---------- Google service account (Sheets + Calendar) ----------
let gTok = null, gExp = 0;
const b64u = b => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
export async function googleToken() {
  if (gTok && Date.now() < gExp - 60e3) return gTok;
  const sa = JSON.parse(env('GOOGLE_SERVICE_ACCOUNT_JSON'));
  const now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64u(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/calendar', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const sig = b64u(crypto.createSign('RSA-SHA256').update(`${head}.${claim}`).sign(sa.private_key));
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claim}.${sig}` }) });
  const j = await r.json(); if (!r.ok) throw Object.assign(new Error('Google sign-in failed: ' + (j.error_description || j.error)), { status: 502 });
  gTok = j.access_token; gExp = Date.now() + j.expires_in * 1000; return gTok
}
export async function gfetch(url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { Authorization: `Bearer ${await googleToken()}`, 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  const t = await r.text(); let j; try { j = t ? JSON.parse(t) : {} } catch { j = { raw: t } }
  if (!r.ok) throw Object.assign(new Error((j.error && j.error.message) || `Google error ${r.status}`), { status: 502 });
  return j
}
