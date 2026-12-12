// Read-only check that each connected service answers. Reports ok/failed only, never values or secrets.
// Glen only.
import { send, gfetch, env, adminOnly } from './_lib.js';

async function check(fn) {
  try { await fn(); return 'ok' } catch (e) { return 'failed: ' + String(e.message || e).slice(0, 120) }
}

export default async function handler(req, res) {
  try { await adminOnly(req) } catch (e) { return send(res, e.status || 401, { error: e.message }) }
  const r = {};
  r.sheet = await check(() => gfetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(env('SHEET_ID'))}?fields=properties.title`));
  r.calendar = await check(() => gfetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(env('GOOGLE_CALENDAR_ID'))}/events?maxResults=1&timeMin=${new Date().toISOString()}`));
  r.asana = await check(async () => { const x = await fetch('https://app.asana.com/api/1.0/users/me', { headers: { authorization: 'Bearer ' + env('ASANA_TOKEN') } }); if (!x.ok) throw new Error('HTTP ' + x.status) });
  r.elevenlabs = await check(async () => { const x = await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': env('ELEVENLABS_API_KEY') } }); if (!x.ok) throw new Error('HTTP ' + x.status + ' ' + (await x.text()).slice(0, 160)) });
  r.ai_gateway = await check(async () => {
    const t = req.headers['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN; if (!t) throw new Error('no OIDC token');
    const x = await fetch('https://ai-gateway.vercel.sh/v1/messages', { method: 'POST', headers: { authorization: 'Bearer ' + t, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify({ model: 'anthropic/claude-sonnet-5.5', max_tokens: 5, messages: [{ role: 'user', content: 'Say ok' }] }) });
    if (!x.ok) throw new Error('HTTP ' + x.status + ' ' + (await x.text()).slice(0, 100));
  });
  send(res, 200, r);
}
