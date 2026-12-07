// What a day looks like: the check-in questions, the Daily Log columns, and the numbers worked out automatically.
// Daily Log columns (0-based): 0 Date, 1-7 scales, 8 Active, 9 Sleep, 10 Bed, 11 Wake, 12 Caffeine, 13 Alcohol, 14 Outdoors,
// 15 Highlight, 16 Routines done, 17-22 automatic, 23 Saved at, 24 Confirmed on, 25 Notes, 26 Filled from watch.
import { D, T, addD, iso, pd, num, yes, call, loc, TZ, PROJ, writeMap } from './core.js';
import { logRows, bodyRows, conversations, people } from './data.js';

export const SC = [
  { k: 'mood', c: 1, n: 'Mood', lv: ['Very bad', 'Bad', 'Neutral', 'Good', 'Very good'], col: ['#9b1c1c', '#f4a3a3', '#d0d0d0', '#8fd19e', '#1b7a3a'] },
  { k: 'tired', c: 2, n: 'Tiredness', lv: ['Worn out', 'Wearing out', 'Maintaining', 'Rested', 'Well rested'], col: ['#e2621b', '#f7c08a', '#d0d0d0', '#8fb8ec', '#1f3f8f'] },
  { k: 'stress', c: 3, n: 'Stress', lv: ['Overwhelmed', 'Stressed', 'Some stress', 'Relaxed', 'Calm'], col: ['#8a1c6b', '#e0a3cf', '#d0d0d0', '#8fd3c8', '#0f6e66'] },
  { k: 'focus', c: 4, n: 'Focus', lv: ['Scattered', 'Distracted', 'Okay', 'Focused', 'Sharp'], col: ['#b8860b', '#f3dd8c', '#d0d0d0', '#b9a5e3', '#4b2a8a'] },
  { k: 'social', c: 5, n: 'Social battery', lv: ['Drained', 'Low', 'Okay', 'Good', 'Charged'], col: ['#a61e4d', '#f5b5c8', '#d0d0d0', '#99e0ec', '#0b7285'] },
  { k: 'phys', c: 6, n: 'Physical feel', lv: ['Sick or in pain', 'Achy or off', 'Okay', 'Good', 'Great'], col: ['#a8321e', '#f2b8a0', '#d0d0d0', '#a8d5ba', '#2f6f4f'] },
  { k: 'eat', c: 7, n: 'Eating', lv: ['Junk or skipped', 'Not great', 'Okay', 'Mostly good', 'Nourished'], col: ['#8a4b14', '#f5cf9f', '#d0d0d0', '#c6e08a', '#5c7f1a'] }];
export const NUMS = [
  { k: 'sleep', c: 9, n: 'Sleep hours', chips: [5, 6, 7, 7.5, 8, 9], step: .25, base: 'Sleep hours', unit: 'h', good: 1 },
  { k: 'active', c: 8, n: 'Active minutes', chips: [0, 15, 30, 45, 60, 90], base: 'Active minutes', unit: 'min', good: 1 },
  { k: 'out', c: 14, n: 'Outdoors (minutes)', chips: [0, 10, 20, 30, 60, 120], base: 'Outdoors', unit: 'min', good: 1 },
  { k: 'caf', c: 12, n: 'Caffeine (cups)', stepper: 1, base: 'Caffeine', unit: 'cups', good: -1 },
  { k: 'alc', c: 13, n: 'Alcohol (drinks)', stepper: 1, base: 'Alcohol', unit: 'drinks', good: -1 }];
export const AUTO = [{ k: 'cal', c: 17, n: 'Calendar hours', base: 'Calendar hours', unit: 'h' }, { k: 'todo', c: 18, n: 'To-dos done', base: 'To-dos done', unit: '' }, { k: 'conv', c: 19, n: 'Conversations', base: 'Conversations', unit: '' }, { k: 'ppl', c: 20, n: 'People seen', base: 'People seen', unit: '' }, { k: 'cook', c: 21, n: 'Cooked dinner', base: 'Cooked dinner', unit: '' }, { k: 'outing', c: 22, n: 'Outings', base: 'Outings', unit: '' }];
export const BODY = [{ c: 1, n: 'Weight', base: 'Weight', unit: 'lb' }, { c: 8, n: 'BMI', base: 'BMI', unit: '' }, { c: 2, n: 'Waist', base: 'Waist', unit: 'in' }, { c: 3, n: 'Body fat', base: 'Body fat', unit: '%' }, { c: 4, n: 'Resting heart rate', base: 'Resting heart rate', unit: 'bpm' }, { c: 5, n: 'Blood pressure (top number)', base: 'Blood pressure (top number)', unit: '' }, { c: 6, n: 'Blood pressure (bottom number)', base: 'Blood pressure (bottom number)', unit: '' }, { k: 'steps', c: 7, n: 'Steps', base: 'Steps', unit: '' }];
export const REQ = ['mood', 'tired', 'stress', 'focus', 'social', 'phys', 'eat', 'sleep', 'active', 'caf', 'alc', 'out'];
export const QS = [
  { k: 'mood', t: 'scale', q: 'How was your mood today?' },
  { k: 'tired', t: 'scale', q: 'How rested or tired do you feel?' },
  { k: 'stress', t: 'scale', q: 'How stressed were you, from overwhelmed to calm?' },
  { k: 'focus', t: 'scale', q: 'How was your focus, from scattered to sharp?' },
  { k: 'social', t: 'scale', q: 'How is your social battery, from drained to charged?' },
  { k: 'phys', t: 'scale', q: 'How did your body feel physically?' },
  { k: 'eat', t: 'scale', q: 'How well did you eat today?' },
  { k: 'sleep', t: 'num', q: 'How many hours did you sleep last night?' },
  { k: 'bed', t: 'time', q: 'What time did you go to bed last night? You can say skip.' },
  { k: 'wake', t: 'time', q: 'And what time did you wake up?' },
  { k: 'active', t: 'num', q: 'About how many minutes were you active or exercising?' },
  { k: 'out', t: 'num', q: 'How many minutes did you spend outdoors?' },
  { k: 'caf', t: 'num', q: 'How many cups of coffee or other caffeine?' },
  { k: 'alc', t: 'num', q: 'Any alcoholic drinks? How many?' },
  { k: 'rt', t: 'rt', q: 'Which routines did you get done?' },
  { k: 'hi', t: 'text', q: 'Last one. What was the best moment of your day, or something you are grateful for?' }];
export const LBL = k => (SC.find(x => x.k === k) || NUMS.find(x => x.k === k) || {}).n || { bed: 'Bedtime', wake: 'Wake time', rt: 'Routines', hi: 'Highlight' }[k] || k;
export const colOf = k => (SC.find(x => x.k === k) || NUMS.find(x => x.k === k) || {}).c;

export const dkey = d => iso(d);
export function logMap() { const m = {}; for (const x of logRows()) m[dkey(x.d)] = x; return m }
export const logged = d => { const x = logMap()[dkey(d)]; return !!x && REQ.every(k => String(x.r[colOf(k)] ?? '').trim() !== '') };
export const gaps = x => x ? REQ.filter(k => String(x.r[colOf(k)] ?? '').trim() === '').map(LBL) : REQ.map(LBL);
export const isLocked = d => { const x = logMap()[dkey(d)]; return !!(x && x.r[24]) };
export const routines = () => (D.Routines || []).slice(1).filter(r => r[0] && !/^Example/i.test(r[0]) && !/^false$/i.test(String(r[7] || '').trim()));
export function to24(s) { const m = String(s || '').match(/(\d{1,2})(?::(\d\d))?\s*([ap])?/i); if (!m) return ''; let h = +m[1]; if (m[3]) { h %= 12; if (/p/i.test(m[3])) h += 12 } return `${String(h).padStart(2, '0')}:${m[2] || '00'}` }
export function to12(s) { if (!s) return ''; const [h, m] = s.split(':').map(Number); return `${(h % 12) || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` }

export function baseRow(name) { const B = D.Baselines || []; const r = B.find((x, i) => i > 0 && x[0] === name); return r ? { target: num(r[2]), targetTxt: r[2] || '', ref: r[3] || '', src: r[4] || '', link: r[5] || '', a7: num(r[6]), a30: num(r[7]), all: num(r[8]), n: num(r[9]) } : {} }

// ---------- numbers worked out from the calendar, to-dos, conversations, people, meals, outings ----------
export const hist = { cal: null, done: null, days: 0 };
export async function loadHist(days = 90) {
  const st = addD(T, -Math.max(days, 30)), en = addD(T, 1);
  try { let all = [], tok; for (let i = 0; i < 6; i++) { const r = await call('Google Calendar', 'list_events', Object.assign({ startTime: loc(st), endTime: loc(en), timeZone: TZ, orderBy: 'startTime', pageSize: 250 }, tok ? { pageToken: tok } : {})); all = all.concat((r && (r.items || r.events)) || []); tok = r && r.nextPageToken; if (!tok) break } hist.cal = all.filter(e => e && e.status !== 'cancelled') } catch { }
  try { let all = [], off; for (let i = 0; i < 5; i++) { const a = await call('Asana', 'get_tasks', Object.assign({ project: PROJ, completed_since: st.toISOString().replace(/\.\d+Z$/, 'Z'), opt_fields: 'name,completed,completed_at', limit: 100 }, off ? { offset: off } : {})); all = all.concat(a.data || []); off = a.next_page?.offset; if (!off) break } hist.done = all.filter(t => t.completed) } catch { }
  hist.days = days
}
export function autoFor(d) {
  const k = dkey(d), out = {};
  if (hist.cal) { let h = 0; for (const e of hist.cal) { if (!e.start || !e.start.dateTime) continue; const a = new Date(e.start.dateTime), b = new Date((e.end && e.end.dateTime) || a); const s = Math.max(a, d), t = Math.min(b, addD(d, 1)); if (t > s) h += (t - s) / 36e5 } out.cal = Math.round(Math.min(h, 24) * 10) / 10 }
  if (hist.done) out.todo = hist.done.filter(t => t.completed_at && dkey(new Date(t.completed_at)) === k).length;
  const cv = conversations().filter(c => { const x = pd(c.r[1]); return x && dkey(x) === k }); out.conv = cv.length;
  const ppl = new Set(); for (const c of cv) for (const n of String(c.r[6] || '').split(/[,;]/)) if (n.trim()) ppl.add(n.trim().toLowerCase());
  for (const p of people()) { const x = pd(p.r[5]); if (x && dkey(x) === k) ppl.add(String(p.r[0]).toLowerCase()) } out.ppl = ppl.size;
  const M = (D.Meals || []).slice(2).filter(r => { const a = pd(r[1]), m = pd(r[10]); return (a && dkey(a) === k) || (m && dkey(m) === k) }); if (M.length) out.cook = M.some(r => yes(r[11]) || pd(r[10])) ? 1 : 0;
  out.outing = (D.Outings || []).slice(5).filter(r => /^went/i.test(r[5] || '') && pd(r[3]) && dkey(pd(r[3])) === k).length;
  return out
}
/** Write the automatic columns for recent, unconfirmed days whose numbers changed. */
export async function snapAuto() {
  const ed = []; for (const x of logRows()) { if ((T - x.d) / 864e5 > 35 || x.r[24]) continue; const a = autoFor(x.d); for (const m of AUTO) { if (a[m.k] == null) continue; if (num(x.r[m.c]) !== a[m.k]) ed.push({ row: x.row, col: m.c, val: a[m.k] }) } }
  if (ed.length) try { await writeMap('Daily Log', ed, `Updated automatic life numbers (${ed.length})`) } catch { }
  return ed.length
}
export { logRows, bodyRows };
