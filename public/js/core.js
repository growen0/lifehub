// Life Hub v2 core: capabilities, data, writes, logging, small helpers.
// Every sheet edit goes through write(), which logs before/after to the Change Log.
// Every agent action goes through alog(), which logs to the Agent Log.
export const SID = '1FpbNQsC36FqH6XQkdx_WXnn7hp7X6DVYCVT5JoIzWuw';
export const PROJ = '1221217142517137';
export const EVENTS_TRIGGER = 'trig_01SXqQ8x1u6mS5CJXNGNNVrv';
export const PLAUD_TRIGGER = 'trig_0144JyTo3q56pgRZRgQ4YJGg';

// ---------- tiny helpers ----------
export const $ = id => document.getElementById(id);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const DAY = 864e5;
export const T = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d })();
export const addD = (d, n) => new Date(d.getTime() + n * DAY);
export const us = d => `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const nice = d => d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
export const whenTxt = d => { const n = Math.round((d - T) / DAY); return n < 0 ? (n === -1 ? 'Yesterday' : -n + ' days late') : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : nice(d) };
export const yes = v => String(v).toUpperCase() === 'TRUE' || v === true;
export const num = v => { const n = parseFloat(String(v ?? '').replace(/[$,%\s]/g, '')); return isFinite(n) ? n : null };
export const pd = s => {
  if (!s) return null; s = String(s).trim(); if (!/\d/.test(s)) return null;
  let m = s.match(/^(\d{4})-(\d\d)-(\d\d)$/); if (m) return new Date(+m[1], m[2] - 1, +m[3]);
  s = s.replace(/^[A-Za-z]{3,9},?\s+(?=[A-Za-z])/, ''); const d = new Date(s);
  if (isNaN(d) || d.getFullYear() < 1990) return null; d.setHours(0, 0, 0, 0); return d
};
export const stamp = (d = new Date()) => `${us(d)} ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
export const pstamp = t => { const m = String(t).match(/^(\d+)\/(\d+)\/(\d{4})(?:\s+(\d+):(\d\d)\s*([AP]M)?)?/i); if (!m) return null; let h = +(m[4] || 0); if (m[6]) h = h % 12 + (/p/i.test(m[6]) ? 12 : 0); return new Date(+m[3], m[1] - 1, +m[2], h, +(m[5] || 0)) };
export const colN = l => [...l].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
export const colL = n => { let s = ''; n++; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26) } return s };
export const real = r => r && r[0] && !/^Example/i.test(String(r[0]));
export const wait = ms => new Promise(r => setTimeout(r, ms));
export const parseJSON = t => { try { return JSON.parse((String(t).match(/\{[\s\S]*\}|\[[\s\S]*\]/) || ['null'])[0]) } catch { return null } };

// ---------- a tiny event bus ----------
const subs = {};
export const on = (ev, f) => ((subs[ev] = subs[ev] || []).push(f), () => subs[ev] = subs[ev].filter(x => x !== f));
export const emit = (ev, x) => (subs[ev] || []).forEach(f => { try { f(x) } catch (e) { console.error(ev, e) } });

// ---------- capabilities ----------
export const cap = { mcp: null, sample: null, tts: null, dict: null, downloads: null };
export async function initCaps() {
  const src = window.__lhTest || window.claude; // __lhTest: a local test harness only
  if (!src) return cap;
  const names = { mcp: 'mcp', sample: 'sample', tts: 'tts', dict: 'dictation', downloads: 'downloads' };
  await Promise.all(Object.entries(names).map(async ([k, n]) => { try { cap[k] = await src.use(n) } catch { cap[k] = null } }));
  return cap
}
const unwrap = r => { let p = r && typeof r === 'object' && 'payload' in r ? r.payload : r; for (let i = 0; i < 3; i++) { if (typeof p === 'string') { try { p = JSON.parse(p) } catch { break } } else if (p && Array.isArray(p.content)) { const t = p.content.find(c => c.type === 'text'); if (!t) break; p = t.text } else if (p && p.content && typeof p.content === 'object') p = p.content; else break } return p };
export const conn = {}; // server -> {ok, err, at}
export async function call(server, tool, input) {
  if (!cap.mcp) throw Object.assign(new Error('Connectors need this page open in Claude'), { code: 'no_mcp' });
  try { const r = unwrap(await cap.mcp.callTool(server, tool, input)); conn[server] = { ok: true, at: new Date() }; emit('conn'); return r }
  catch (e) { const c = e && e.code; conn[server] = { ok: false, at: new Date(), err: c === 'needs_reauth' ? 'needs you to sign in again' : c === 'server_not_connected' ? 'isn’t connected to Claude' : c === 'not_granted' ? 'was not allowed for this page' : (e && e.message) || String(c || e) }; emit('conn'); throw e }
}
export async function ask(prompt, opts = {}) {
  if (!cap.sample) throw Object.assign(new Error('Claude is not available in this view'), { code: 'no_sample' });
  const msgs = Array.isArray(prompt) ? prompt : [{ role: 'user', content: prompt }];
  return cap.sample(msgs, Object.assign({ cache: false }, opts))
}
export async function askJSON(prompt, opts) { const r = await ask(prompt, opts); const j = parseJSON(r.text); if (!j) throw new Error('Claude did not return the expected format'); return j }

// ---------- data ----------
// Every tab the system reads. Header row index (0-based) where it is not the first row.
export const TABS = {
  Profile: ['A1:C60'], Meals: ['A1:T400', 1], Shopping: ['A1:E200'], 'Recipe Log': ['A1:J400'], Pantry: ['A1:G200', 2], Dislikes: ['A1:D200'],
  'Meal Rules': ['A1:E90'], 'Rule Presets': ['A1:C200'], 'Meal Plan Weeks': ['A1:B200'], Move: ['A1:F80', 2], Routines: ['A1:H80'],
  Outings: ['A1:H500', 4], Bills: ['A1:F60'], Health: ['A1:F80'], Renewals: ['A1:F80'], Taxes: ['A1:D60'], Insurance: ['A1:G30'],
  Documents: ['A1:F60', 2], Savings: ['A1:H60'], People: ['A1:AZ400'], Car: ['A1:H40', 3], Work: ['A1:H60'], Errands: ['A1:G120'],
  Goals: ['A1:H60', 2], Travel: ['A1:H80'], Digital: ['A1:F60'], Conversations: ['A1:V2000'], 'Review Queue': ['A1:P3000'],
  Relationships: ['A1:G500'], 'Daily Log': ['A1:AA1200'], Baselines: ['A1:K60'], Body: ['A1:J1000'], Agents: ['A1:O30'],
  Meetings: ['A1:G300'], Improvements: ['A1:J500'], Spending: ['A1:F2000'], 'Agent Log': ['A1:G3000'], 'Change Log': ['A1:F5000'],
  'Counsel Sessions': ['A1:K1000']
};
export const D = {};
export let tasks = [];
export const sync = { at: null, busy: false, err: '' };
export const hdrRow = tab => (TABS[tab] && TABS[tab][1]) || 0;
export const rowsOf = tab => (D[tab] || []).slice(hdrRow(tab) + 1).map((r, i) => ({ r, row: hdrRow(tab) + 2 + i })).filter(x => x.r && x.r.some(v => String(v ?? '').trim() !== ''));

export async function loadAll() {
  if (sync.busy) return; sync.busy = true; sync.err = '';
  try {
    const r = await call('Google Sheets', 'get_spreadsheet', { spreadsheetId: SID, includeGridData: true, fields: ['sheets.properties.title', 'sheets.data.rowData.values.formattedValue'], ranges: Object.entries(TABS).map(([t, [a]]) => `'${t}'!${a}`) });
    for (const k of Object.keys(D)) delete D[k];
    for (const s of (r.sheets || [])) D[s.properties.title] = (s.data?.[0]?.rowData || []).map(x => (x.values || []).map(v => v.formattedValue ?? ''));
    let all = [], off;
    for (let i = 0; i < 4; i++) { const a = await call('Asana', 'get_tasks', Object.assign({ project: PROJ, completed_since: new Date().toISOString().replace(/\.\d+Z$/, 'Z'), opt_fields: 'name,due_on,completed,notes', limit: 100 }, off ? { offset: off } : {})); all = all.concat(a.data || []); off = a.next_page?.offset; if (!off) break }
    tasks = all.filter(t => !t.completed);
    sync.at = new Date(); emit('data')
  } catch (e) { sync.err = e.message || String(e); emit('error', sync.err) }
  finally { sync.busy = false; emit('sync') }
}

// ---------- logging ----------
export let actor = null; export const setActor = a => actor = a;
const LOGQ = { 'Change Log': [], 'Agent Log': [] }; let logT = null;
export const undoStack = [];
function qlog(tab, row) { row = row.map(v => String(v ?? '').slice(0, 1500)); LOGQ[tab].push(row); (D[tab] = D[tab] || [[]]).push(row); clearTimeout(logT); logT = setTimeout(flushLogs, 2000); emit('log', tab) }
export async function flushLogs() { if (!cap.mcp) return; for (const tab of Object.keys(LOGQ)) { const rows = LOGQ[tab].splice(0); if (!rows.length) continue; try { await call('Google Sheets', 'append_values', { spreadsheetId: SID, range: `'${tab}'!A1`, values: rows }) } catch { LOGQ[tab].unshift(...rows) } } }
addEventListener('pagehide', () => { flushLogs() });
const think = t => { if (!t) return ''; if (typeof t === 'string') return t; const z = v => Array.isArray(v) ? v.filter(Boolean).join('; ') : v || ''; return [['Noticed', t.noticed], ['Weighed', t.weighed], ['Concluded', t.concluded], ['Decided', t.decided]].filter(x => z(x[1])).map(x => x[0] + ': ' + z(x[1])).join('\n') };
/** Agent Log: who, action, what, reasoning, outcome, where. */
export function alog(who, action, what, reasoning, outcome, where) { if (!who) return; qlog('Agent Log', [stamp(), who, action, what, think(reasoning), outcome || '', where || '']) }
export function clog(what, where, before, after) { qlog('Change Log', [stamp(), actor || 'You', what, where || '', before || '', after || '']) }

// ---------- writes ----------
export const prettyRange = r => { const m = String(r).match(/^'?([^'!]+)'?!\$?([A-Z]+)\$?(\d+)(?::\$?([A-Z]+)\$?(\d+))?/); if (!m) return r; const [, tab, c0, r0, c1, r1] = m; return `${tab} · ${c1 && (c1 !== c0 || r1 !== r0) ? `${c0}${r0}:${c1}${r1}` : c0 + r0}` };
function diff(range, old, vals) {
  const m = String(range).match(/!\$?([A-Z]+)\$?(\d+)/); if (!m) return {}; const c0 = colN(m[1]), r0 = +m[2], tab = String(range).replace(/!.*/, '').replace(/'/g, ''); const hdr = (D[tab] || [])[hdrRow(tab)] || [];
  const B = [], A = [];
  vals.forEach((row, i) => (row || []).forEach((v, j) => { if (v == null) return; const o = (old[i] || [])[j]; if (String(o ?? '') === String(v)) return; const a = colL(c0 + j) + (r0 + i), h = hdr[c0 + j] ? ` (${String(hdr[c0 + j]).slice(0, 24)})` : ''; B.push(`${a}${h}: ${String(o ?? '') === '' ? '(empty)' : String(o).slice(0, 80)}`); A.push(`${a}${h}: ${String(v) === '' ? '(cleared)' : String(v).slice(0, 80)}`) }));
  return { before: B.slice(0, 8).join('\n'), after: A.slice(0, 8).join('\n'), n: B.length }
}
/** Write cells. Never overwrites formulas. Logs before/after and keeps an undo. */
export async function write(range, values, what) {
  const g = await call('Google Sheets', 'get_spreadsheet', { spreadsheetId: SID, includeGridData: true, ranges: [range], fields: ['sheets.data.rowData.values.userEnteredValue'] });
  const rows = g.sheets?.[0]?.data?.[0]?.rowData || [];
  const cell = (i, j) => rows[i]?.values?.[j]?.userEnteredValue || {};
  const old = values.map((row, i) => row.map((_, j) => { const u = cell(i, j); return u.formulaValue ? null : (u.stringValue ?? u.numberValue ?? u.boolValue ?? '') }));
  const safe = values.map((row, i) => row.map((v, j) => cell(i, j).formulaValue ? null : v));
  await call('Google Sheets', 'update_values', { spreadsheetId: SID, range, values: safe });
  // keep the local copy in step so the page updates at once
  const m = String(range).match(/^'?([^'!]+)'?!\$?([A-Z]+)\$?(\d+)/);
  if (m) { const tab = m[1], c0 = colN(m[2]), r0 = +m[3] - 1; D[tab] = D[tab] || []; safe.forEach((row, i) => { const R = D[tab][r0 + i] = D[tab][r0 + i] || []; row.forEach((v, j) => { if (v != null) R[c0 + j] = v === true ? 'TRUE' : v === false ? 'FALSE' : String(v) }) }) }
  const d = diff(range, old, safe);
  if (d.n) { undoStack.unshift({ what: what || `Updated ${prettyRange(range)}`, range, old, at: new Date() }); undoStack.length = Math.min(undoStack.length, 50); clog(what || `Updated ${prettyRange(range)}`, prettyRange(range), d.before, d.after) }
  emit('changed', { range }); return { ok: true }
}
export const saveCell = (a1, v, what) => write(a1, [[v]], what);
export async function undo(i = 0) { const u = undoStack[i]; if (!u) return; await write(u.range, u.old, 'Undo: ' + u.what); undoStack.splice(i + 1, 1); undoStack.splice(i, 1) }
/** Append rows to a tab (logged). */
export async function append(tab, rows, what) { await call('Google Sheets', 'append_values', { spreadsheetId: SID, range: `'${tab}'!A1`, values: rows }); (D[tab] = D[tab] || []).push(...rows.map(r => r.map(v => String(v ?? '')))); clog(what || `Added ${rows.length} row(s) to ${tab}`, tab, '', rows.map(r => r.filter(Boolean).slice(0, 4).join(' · ')).slice(0, 5).join('\n')); emit('changed', { tab }) }
/** First empty row (1-based) in a tab, by column A, after the header. */
export const firstEmpty = tab => { const R = D[tab] || []; for (let i = hdrRow(tab) + 1; i < R.length; i++) if (!R[i] || !R[i].some(v => String(v ?? '').trim())) return i + 1; return R.length + 1 };

// ---------- Asana and Calendar ----------
export async function addTask(name, due, notes, who) { const t = { name, assignee: 'me', notes: notes || '' }; if (due) t.due_on = iso(due); const r = await call('Asana', 'create_tasks', { default_project: PROJ, tasks: [t] }); clog(`Added to-do: ${name}`, 'To-dos', '', name + (due ? ` (due ${us(due)})` : '')); if (who) alog(who, 'Added a to-do', name, null, 'Added', 'Asana'); return r }
export async function finishTask(gid, name) { await call('Asana', 'update_tasks', { tasks: [{ task: gid, completed: true }] }); tasks = tasks.filter(t => t.gid !== gid); clog(`Marked done: ${name || gid}`, 'To-dos'); emit('changed', { tasks: true }) }
export const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York';
export const loc = d => `${iso(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:00`;
/** ev: {summary, description, startTime, endTime, timeZone, recurrenceData?, overrideReminders?} (local times via loc()). */
export async function addEvent(ev, who) { ev = Object.assign({ timeZone: TZ }, ev); const r = await call('Google Calendar', 'create_event', ev); clog(`Added to Google Calendar: ${ev.summary}`, 'Google Calendar', '', `${ev.summary} ${ev.startTime || ''}`); if (who) alog(who, 'Added a calendar event', ev.summary, null, 'Added', 'Google Calendar'); return r }

// ---------- confirm dialog ----------
export function confirmBox(text, yesLabel = 'Yes') {
  return new Promise(res => {
    const d = document.createElement('dialog'); d.className = 'cfm';
    d.innerHTML = `<p>${esc(text)}</p><div class="row end"><button type="button" data-n>Cancel</button><button type="button" class="go" data-y>${esc(yesLabel)}</button></div>`;
    document.body.append(d); d.showModal();
    d.addEventListener('click', e => { if (e.target.closest('[data-y]')) { d.close(); d.remove(); res(true) } else if (e.target.closest('[data-n]')) { d.close(); d.remove(); res(false) } });
    d.addEventListener('cancel', () => { d.remove(); res(false) })
  })
}
export function toast(msg, bad) { let t = $('toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.append(t) } t.textContent = msg; t.className = 'toast' + (bad ? ' bad' : ''); t.hidden = false; clearTimeout(t._t); t._t = setTimeout(() => t.hidden = true, bad ? 9000 : 4000) }
/** Sparse edits [{row, col (0-based), val}] on one tab, written in one call. Untouched cells stay as they are. */
export async function writeMap(tab, edits, what) {
  if (!edits.length) return { ok: true };
  const rs = edits.map(e => e.row), cs = edits.map(e => e.col), r0 = Math.min(...rs), r1 = Math.max(...rs), c0 = Math.min(...cs), c1 = Math.max(...cs);
  const vals = [...Array(r1 - r0 + 1)].map(() => Array(c1 - c0 + 1).fill(null));
  for (const e of edits) vals[e.row - r0][e.col - c0] = e.val;
  return write(`'${tab}'!${colL(c0)}${r0}:${colL(c1)}${r1}`, vals, what)
}
