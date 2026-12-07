// Speech for each Elder in their own ElevenLabs voice (Agents tab, column N: "ElevenLabs voice").
// Returns audio/mpeg. Voice names are looked up once and kept for ten minutes.
import { send, body, who, env, gfetch } from './_lib.js';

let cache = { at: 0, byElder: {}, byName: {} };
async function voices() {
  if (Date.now() - cache.at < 10 * 6e4) return cache;
  const byName = {}; const r = await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': env('ELEVENLABS_API_KEY') } });
  const j = await r.json(); for (const v of j.voices || []) byName[String(v.name).toLowerCase().split(/\s+-\s+/)[0]] = v.voice_id;
  const byElder = {};
  try { const a = await gfetch(`https://sheets.googleapis.com/v4/spreadsheets/${env('SHEET_ID')}/values/${encodeURIComponent("'Agents'!A2:N30")}`); for (const row of a.values || []) if (row[0] && row[13]) byElder[row[0].toLowerCase()] = row[13] } catch { }
  cache = { at: Date.now(), byElder, byName }; return cache
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
    await who(req); // anyone signed in (Glen, or family hearing an answer)
    const { text, who: speaker } = await body(req);
    if (!text) return send(res, 400, { error: 'No text' });
    const c = await voices();
    const name = String(c.byElder[String(speaker || '').toLowerCase()] || process.env.DEFAULT_VOICE || 'Aurora').toLowerCase();
    const id = c.byName[name] || Object.values(c.byName)[0];
    if (!id) return send(res, 502, { error: 'No ElevenLabs voices found' });
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${id}?output_format=mp3_44100_64`, { method: 'POST', headers: { 'xi-api-key': env('ELEVENLABS_API_KEY'), 'Content-Type': 'application/json', Accept: 'audio/mpeg' }, body: JSON.stringify({ text: String(text).slice(0, 2500), model_id: process.env.ELEVENLABS_MODEL || 'eleven_flash_v2_5' }) });
    if (!r.ok) { const t = await r.text(); return send(res, r.status === 429 ? 429 : 502, { error: 'ElevenLabs: ' + t.slice(0, 200) }) }
    res.status(200).setHeader('Content-Type', 'audio/mpeg'); res.setHeader('Cache-Control', 'no-store');
    res.end(Buffer.from(await r.arrayBuffer()))
  } catch (e) { send(res, e.status || 500, { error: e.message || String(e) }) }
}
