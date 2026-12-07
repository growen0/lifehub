// One endpoint that speaks the same tool names the dashboard used inside Claude,
// so the dashboard code did not have to change: Google Sheets, Asana, Google Calendar.
import { send, body, adminOnly, gfetch, env } from './_lib.js';

const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets/';
const CAL = 'https://www.googleapis.com/calendar/v3/';
const ASANA = 'https://app.asana.com/api/1.0/';

// Text that starts with "=" is stored as text, never run as a formula.
const safe = v => (v || []).map(r => (r || []).map(x => typeof x === 'string' && x.startsWith('=') ? "'" + x : x));

const sheets = {
  async get_spreadsheet({ spreadsheetId, ranges = [], includeGridData, fields }) {
    const q = new URLSearchParams(); for (const r of ranges) q.append('ranges', r);
    if (includeGridData) q.set('includeGridData', 'true');
    if (fields) q.set('fields', Array.isArray(fields) ? fields.join(',') : fields);
    return gfetch(SHEETS + encodeURIComponent(spreadsheetId) + '?' + q)
  },
  get_values: ({ spreadsheetId, range }) => gfetch(`${SHEETS}${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`),
  update_values: ({ spreadsheetId, range, values }) => gfetch(`${SHEETS}${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`, { method: 'PUT', body: JSON.stringify({ values: safe(values) }) }),
  append_values: ({ spreadsheetId, range, values }) => gfetch(`${SHEETS}${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`, { method: 'POST', body: JSON.stringify({ values: safe(values) }) })
};

// "2026-12-07T18:00:00" in a time zone -> RFC 3339 with that zone's offset on that date.
function rfc(local, tz) {
  if (!local || /[zZ]|[+-]\d\d:\d\d$/.test(local)) return local;
  const guess = new Date(local + 'Z');
  const off = new Intl.DateTimeFormat('en-US', { timeZone: tz || 'America/New_York', timeZoneName: 'longOffset' }).formatToParts(guess).find(p => p.type === 'timeZoneName').value.replace('GMT', '') || '+00:00';
  return local + (off === '' ? '+00:00' : off)
}
const calId = () => encodeURIComponent(env('GOOGLE_CALENDAR_ID'));
const calendar = {
  async list_events({ startTime, endTime, timeZone, orderBy, pageSize, pageToken }) {
    const q = new URLSearchParams({ singleEvents: 'true', timeMin: rfc(startTime, timeZone), timeMax: rfc(endTime, timeZone), maxResults: String(pageSize || 250) });
    if (orderBy) q.set('orderBy', orderBy); if (timeZone) q.set('timeZone', timeZone); if (pageToken) q.set('pageToken', pageToken);
    return gfetch(`${CAL}calendars/${calId()}/events?${q}`)
  },
  async create_event({ summary, description, startTime, endTime, timeZone, recurrenceData, overrideReminders }) {
    const ev = { summary, description, start: { dateTime: startTime, timeZone }, end: { dateTime: endTime, timeZone } };
    if (recurrenceData) ev.recurrence = recurrenceData;
    if (overrideReminders) ev.reminders = { useDefault: false, overrides: overrideReminders };
    return gfetch(`${CAL}calendars/${calId()}/events`, { method: 'POST', body: JSON.stringify(ev) })
  },
  list_calendars: () => gfetch(`${CAL}users/me/calendarList`)
};

async function afetch(path, opts = {}) {
  const r = await fetch(ASANA + path, { ...opts, headers: { Authorization: `Bearer ${env('ASANA_TOKEN')}`, 'Content-Type': 'application/json', Accept: 'application/json' } });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error((j.errors && j.errors[0] && j.errors[0].message) || `Asana error ${r.status}`), { status: 502 }); return j
}
const asana = {
  async get_tasks({ project, completed_since, opt_fields, limit, offset }) {
    const q = new URLSearchParams({ project }); if (completed_since) q.set('completed_since', completed_since); if (opt_fields) q.set('opt_fields', opt_fields); q.set('limit', String(limit || 100)); if (offset) q.set('offset', offset);
    return afetch('tasks?' + q)
  },
  async create_tasks({ default_project, tasks }) {
    const out = []; for (const t of tasks || []) { const d = { name: t.name, notes: t.notes || '', assignee: t.assignee || 'me', projects: [t.project || default_project] }; if (t.due_on) d.due_on = t.due_on; out.push((await afetch('tasks', { method: 'POST', body: JSON.stringify({ data: d }) })).data) }
    return { data: out }
  },
  async update_tasks({ tasks }) {
    const out = []; for (const t of tasks || []) { const { task, ...d } = t; out.push((await afetch('tasks/' + task, { method: 'PUT', body: JSON.stringify({ data: d }) })).data) }
    return { data: out }
  }
};

const SERVERS = { 'Google Sheets': sheets, 'Google Calendar': calendar, Asana: asana };

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
    await adminOnly(req);
    const { server, tool, input } = await body(req);
    const s = SERVERS[server]; const f = s && s[tool];
    if (!f) return send(res, 404, { error: `${server} ${tool} isn’t available on the hosted site yet`, code: 'server_not_connected' });
    send(res, 200, await f(input || {}))
  } catch (e) { send(res, e.status || 500, { error: e.message || String(e) }) }
}
