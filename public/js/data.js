// Domain helpers shared by every view and every Elder: meals, money, health, people, and the digests the Elders read.
import { D, T, addD, pd, num, yes, nice, iso, real, rowsOf, tasks, call, loc, TZ, hdrRow } from './core.js';
import { ownerOf, elders } from './elders.js';

// ---------- Profile ----------
export function prof(re) { const P = D.Profile || []; const i = P.findIndex(r => re.test(r[0] || '')); return i > 0 ? { row: i + 1, v: P[i][1] || '' } : { row: 0, v: '' } }

// ---------- Meals (Meals tab: row 2 is the header; O Plan status, P Expected leftovers, Q Leftovers eaten on, R On calendar, S How it's obtained, T Estimated cost) ----------
export const monOf = d => addD(d, -((d.getDay() + 6) % 7));
export const mealDate = d => `${d.toLocaleDateString('en-US', { weekday: 'short' })} ${d.toLocaleDateString('en-US', { month: 'short' })} ${d.getDate()}, ${d.getFullYear()}`;
export function meals() {
  const M = D.Meals || [], out = [];
  M.forEach((r, i) => {
    if (i < 2) return; const d = pd(r[1]); if (!d || !r[3] || r[14] === 'Rejected') return;
    const exp = r[15] !== undefined && r[15] !== '' ? +r[15] || 0 : 0, cooked = yes(r[11]), left = cooked && r[12] !== '' && r[12] != null ? +r[12] || 0 : exp;
    const placed = String(r[16] || '').split(/[,;]\s*/).map(pd).filter(Boolean);
    out.push({ row: i + 1, date: d, dish: r[3], prep: r[4], veg: r[5], cooked, left, exp, placed, by: pd(r[13]) || addD(cooked && pd(r[10]) || d, 4), status: r[14] || '', cal: String(r[17] || ''), how: r[18] || '', cost: num(r[19]) })
  }); return out
}
export function weekTargetRow(mon) { const W = D['Meal Plan Weeks'] || []; for (let i = 1; i < W.length; i++) { const d = pd((W[i] || [])[0]); if (d && +d === +mon) return i + 1 } return 0 }
export function weekTarget(mon) { const r = weekTargetRow(mon); if (!r) return 7; const v = parseInt(((D['Meal Plan Weeks'] || [])[r - 1] || [])[1]); return isNaN(v) ? 7 : Math.max(0, Math.min(7, v)) }

// ---------- Money ----------
export function spending() { return (D.Spending || []).slice(1).map(r => ({ d: pd(r[0]), amt: num(r[1]), cat: String(r[2] || 'Other'), where: String(r[3] || ''), kind: String(r[4] || ''), note: String(r[5] || '') })).filter(x => x.d && x.amt != null) }
const FOOD = /food|grocer|restaurant|take ?out|takeaway|deliver|dining|eat(ing)? out|lunch|dinner|breakfast|snack|coffee|cafe|pizza|burger|instacart|supermarket|doordash|grubhub|uber ?eats/i;
const GROC = /grocer|supermarket|instacart/i;
export function foodBudget() {
  const b = prof(/weekly grocery budget/i); const bud = num(b.v); const mon = monOf(T);
  const S = spending().filter(x => x.d >= mon && FOOD.test(x.cat + ' ' + x.where + ' ' + x.note));
  const spent = Math.round(S.reduce((a, x) => a + x.amt, 0) * 100) / 100; const daysLeft = 7 - ((T.getDay() + 6) % 7);
  return { bud, spent, left: bud != null ? Math.round((bud - spent) * 100) / 100 : null, daysLeft, perDay: bud != null ? Math.max(0, Math.round((bud - spent) / daysLeft * 100) / 100) : null, row: b.row, n: S.length }
}
const sum = a => Math.round(a.reduce((s, x) => s + x.amt, 0));

// ---------- Health ----------
export const logRows = () => (D['Daily Log'] || []).map((r, i) => ({ row: i + 1, r, d: pd(r[0]) })).filter(x => x.row > 1 && x.d);
export const bodyRows = () => (D.Body || []).map((r, i) => ({ row: i + 1, r, d: pd(r[0]) })).filter(x => x.row > 1 && x.d);
export function base(name) { const B = D.Baselines || []; const r = B.find((x, i) => i > 0 && x[0] === name); return r ? { target: num(r[2]), targetTxt: r[2] || '', ref: r[3] || '', a7: num(r[6]), a30: num(r[7]), all: num(r[8]) } : {} }
export function baseNames() { return (D.Baselines || []).slice(1).map(r => r[0]).filter(Boolean) }

// ---------- People and conversations ----------
export const people = () => { const P = D.People || [], H = P[0] || []; return P.map((r, i) => ({ row: i + 1, r, H })).filter(x => x.row > 1 && x.r[0] && !/^Example/i.test(x.r[0])) };
export const conversations = () => (D.Conversations || []).map((r, i) => ({ row: i + 1, r })).filter(x => x.row > 1 && x.r[0]);
export const reviewQueue = () => (D['Review Queue'] || []).map((r, i) => ({ row: i + 1, r })).filter(x => x.row > 1 && x.r[0]);

// ---------- Calendar ----------
export const cal = { events: null, err: '' };
export async function loadCal(days = 7) {
  const st = new Date(); st.setHours(0, 0, 0, 0); const en = addD(st, days); let all = [], tok;
  try { for (let i = 0; i < 4; i++) { const r = await call('Google Calendar', 'list_events', Object.assign({ startTime: loc(st), endTime: loc(en), timeZone: TZ, orderBy: 'startTime', pageSize: 250 }, tok ? { pageToken: tok } : {})); all = all.concat((r && (r.items || r.events)) || []); tok = r && r.nextPageToken; if (!tok) break } cal.events = all.filter(e => e && e.status !== 'cancelled'); cal.err = '' }
  catch (e) { cal.err = e.code === 'needs_reauth' ? 'Google Calendar needs you to sign in again.' : e.code === 'server_not_connected' ? 'Google Calendar isn’t connected to Claude.' : (e.message || e.code || 'unknown error'); if (!cal.events) cal.events = [] }
}

// ---------- generic "what's due" scan over every tab ----------
const DATE_H = /due|date|renews|expires|deadline|next|leave|return|remind/i, DONE_H = /done|paid|got it|booked|have it|have a copy|cancel/i;
export function dueScan(tab, within = 30) {
  const R = D[tab] || []; const h = R[hdrRow(tab)] || []; const dc = h.map((x, i) => DATE_H.test(x || '') ? i : -1).filter(i => i >= 0); const done = h.findIndex(x => DONE_H.test(x || ''));
  const out = [];
  for (const { r } of rowsOf(tab)) { if (!real(r)) continue; if (done >= 0 && yes(r[done])) continue; for (const c of dc) { const d = pd(r[c]); if (d && (d - T) / 864e5 <= within) { out.push({ what: r[0], col: h[c], d, late: d < T }); break } } }
  return out.sort((a, b) => a.d - b.d)
}
const fill = tab => { const R = rowsOf(tab).filter(x => real(x.r)); return R.length };
const own = tab => { const o = ownerOf(tab); return o ? ` (${o.name})` : '' };
const lateTxt = x => `${x.what} ${x.col ? x.col.toLowerCase() + ' ' : ''}${nice(x.d)}${x.late ? `, OVERDUE ${Math.round((T - x.d) / 864e5)} days` : ''}`;

// ---------- briefs ----------
export function moneyBrief() {
  const S = spending(); const m0 = new Date(T.getFullYear(), T.getMonth(), 1), m1 = new Date(T.getFullYear(), T.getMonth() - 1, 1), dim = new Date(T.getFullYear(), T.getMonth() + 1, 0).getDate();
  const thisM = S.filter(x => x.d >= m0), lastM = S.filter(x => x.d >= m1 && x.d < m0), wk = S.filter(x => (T - x.d) / 864e5 < 7), pwk = S.filter(x => (T - x.d) / 864e5 >= 7 && (T - x.d) / 864e5 < 14);
  const cats = {}; for (const x of thisM) cats[x.cat] = (cats[x.cat] || 0) + x.amt; const top = Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c, v]) => `${c} $${Math.round(v)}`);
  const bills = (D.Bills || []).slice(1).filter(real); const billsTotal = bills.reduce((s, r) => s + (num(r[1]) || 0), 0);
  const due = []; bills.forEach(r => { const n = parseInt(r[2]); if (!n || yes(r[5])) return; let d = new Date(T.getFullYear(), T.getMonth(), n); if (d < T) d = new Date(T.getFullYear(), T.getMonth() + 1, n); if ((d - T) / 864e5 < 7) due.push(`${r[0]} ${r[1] || ''} due ${nice(d)}${yes(r[4]) ? ' (autopay)' : ' (MANUAL)'}`) });
  return `MONEY${own('Bills')}: ${S.length ? `spending this month $${sum(thisM)} over ${T.getDate()} days, on pace for about $${Math.round(sum(thisM) / Math.max(1, T.getDate()) * dim)}; last month $${sum(lastM)}; last 7 days $${sum(wk)} vs the 7 days before $${sum(pwk)}; impulse buys this month ${thisM.filter(x => /impulse/i.test(x.kind)).length}; top categories ${top.join(', ') || 'none'}.` : 'NO SPENDING LOGGED on the Spending tab, so there are no trajectories to see.'} Bills due in 7 days: ${due.join('; ') || 'none'}. Monthly bills listed total about $${Math.round(billsTotal)}${bills.length ? '' : ' (the Bills tab is EMPTY)'}.`
}
export function foodBrief() {
  const rows = meals(); const wk7 = rows.filter(x => x.date < T && (T - x.date) / 864e5 <= 7); const missed = wk7.filter(x => !x.cooked), cooked = wk7.filter(x => x.cooked);
  const mon = monOf(T), thisW = rows.filter(x => x.date >= mon && x.date < addD(mon, 7)); const tgt = weekTarget(mon), unapp = thisW.filter(x => x.status !== 'Approved'), ahead = rows.filter(x => x.date >= T && (x.date - T) / 864e5 < 3);
  const S = spending().filter(x => (T - x.d) / 864e5 <= 7); const out = S.filter(x => FOOD.test(x.cat + ' ' + x.where + ' ' + x.note) && !GROC.test(x.cat + ' ' + x.where)), groc = S.filter(x => GROC.test(x.cat + ' ' + x.where));
  const reasons = []; if (missed.length) reasons.push(`${missed.length} planned meal(s) in the last 7 days never marked cooked (${missed.map(x => x.date.toLocaleDateString(undefined, { weekday: 'short' }) + ' ' + x.dish).join('; ')})`);
  if (thisW.length < tgt) reasons.push(`only ${thisW.length} of ${tgt} meals planned this week`); if (unapp.length) reasons.push(`${unapp.length} of this week's meals not approved`); if (!ahead.length) reasons.push('nothing planned for the next 3 days');
  const fb = foodBudget();
  return { late: reasons.length > 0, txt: `FOOD${own('Meals')}: ${reasons.length ? 'THE FOOD PLANNING WINDOW HAS PASSED: ' + reasons.join('; ') + '.' : 'on track.'} Cooked in the last 7 days: ${cooked.length} of ${wk7.length} planned. This week: ${thisW.map(x => `${nice(x.date)} ${x.dish}${x.cooked ? ' (cooked)' : ''}`).join('; ') || 'no plan yet'}. Leftovers waiting: ${rows.filter(x => x.cooked && x.left > x.placed.length && x.by >= T).map(x => x.dish).join(', ') || 'none'}. Food spending last 7 days: ${S.length ? `eating out ${out.length} entries $${sum(out)}; groceries ${groc.length} entries $${sum(groc)}` : 'NOTHING LOGGED'}. Food budget: ${fb.bud == null ? 'NOT SET' : `$${fb.bud} a week, $${fb.spent} spent since Monday, $${fb.left} left for ${fb.daysLeft} days`}.` }
}
export function healthBrief() {
  const L = logRows().filter(x => (T - x.d) / 864e5 < 7); const st = n => { const b = base(n); return `${n}: 7 days ${b.a7 ?? 'no data'}, 30 days ${b.a30 ?? 'no data'}, target ${b.targetTxt || 'none'}` };
  const bd = bodyRows().filter(x => num(x.r[1])).slice(-5);
  return `HEALTH${own('Daily Log')}: check-ins logged ${L.length} of the last 7 days${L.length < 7 ? ` (missed ${7 - L.length})` : ''}. ${baseNames().slice(0, 14).map(st).join('; ')}.${bd.length ? ` Latest weight ${bd[bd.length - 1].r[1]} lb on ${nice(bd[bd.length - 1].d)}.` : ''}${L.filter(x => x.r[15]).length ? ' Highlights: ' + L.filter(x => x.r[15]).map(x => x.r[15]).join(' | ') : ''}`
}
export function peopleBrief() {
  const P = people(); const H = (D.People || [])[0] || []; const ix = re => H.findIndex(h => re.test(h || ''));
  const bi = ix(/birthday/i), ni = ix(/next check-in/i); const wk = addD(T, 7);
  const bd = bi < 0 ? [] : P.filter(p => { const d = pd(p.r[bi]); if (!d) return false; const n = new Date(T.getFullYear(), d.getMonth(), d.getDate()); const m = n < T ? new Date(T.getFullYear() + 1, d.getMonth(), d.getDate()) : n; return (m - T) / 864e5 <= 30 }).map(p => `${p.r[0]} (${p.r[bi]})`);
  const ci = ni < 0 ? [] : P.filter(p => pd(p.r[ni]) && pd(p.r[ni]) <= wk).map(p => `${p.r[0]} (check-in due ${p.r[ni]})`);
  const cv = conversations().filter(c => pd(c.r[1]) && (T - pd(c.r[1])) / 864e5 < 8).map(c => `${c.r[4] || 'Conversation'} with ${c.r[6] || '?'}${c.r[13] ? ': to do ' + c.r[13] : ''}`);
  return `PEOPLE${own('People')}: ${P.length} people. Birthdays in 30 days: ${bd.join('; ') || 'none'}. Check-ins due: ${ci.slice(0, 10).join('; ') || 'none'}. Conversations this week: ${cv.slice(0, 8).join(' | ') || 'none recorded'}.`
}
export function tasksBrief() {
  const lim = addD(T, 14); const tk = tasks.filter(t => t.due_on && pd(t.due_on) <= lim).sort((a, b) => a.due_on < b.due_on ? -1 : 1).map(t => `${t.name} (due ${nice(pd(t.due_on))}${pd(t.due_on) < T ? ', OVERDUE ' + Math.round((T - pd(t.due_on)) / 864e5) + ' days' : ''})`);
  const c = cal.events ? `CALENDAR next 7 days: ${cal.events.slice(0, 30).map(e => { const s = e.start && (e.start.dateTime || e.start.date); return `${e.summary || 'Busy'} ${s ? nice(new Date(s)) + (e.start.dateTime ? ' ' + new Date(s).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '') : ''}` }).join('; ') || 'nothing scheduled'}.` : '';
  return `TO-DOS (Asana) due in 2 weeks: ${tk.join('; ') || 'none'}. Open to-dos without dates: ${tasks.filter(t => !t.due_on).length}. Total open: ${tasks.length}. ${c}`
}
export function goalsBrief() { const G = rowsOf('Goals').filter(x => real(x.r)).map(x => `${x.r[0]} (${x.r[1] || 'area?'}; target ${x.r[3] || '?'}; progress ${x.r[7] || 'none'}; deadline ${x.r[6] || 'none'})`); return `GOALS${own('Goals')}: ${G.join('; ') || 'NONE SET (only the example rows exist)'}.` }
export function outingsBrief() { const O = (D.Outings || []).slice(5).filter(r => r[1] && (!pd(r[3]) || pd(r[3]) >= T)).slice(0, 8).map(r => `${r[1]}${r[3] ? ' on ' + r[3] : ''}${r[4] ? ' at ' + r[4] : ''}${r[5] ? ' (' + r[5] + ')' : ''}`); return `FUN${own('Outings')}: event picks coming up: ${O.join('; ') || 'none yet'}.` }
/** Every other tab: what is due or overdue, so nothing is invisible to the Elders. */
export function dueBrief() {
  const tabs = ['Errands', 'Routines', 'Renewals', 'Health', 'Move', 'Taxes', 'Insurance', 'Documents', 'Car', 'Travel', 'Digital', 'Work', 'Savings'];
  return tabs.map(t => { const d = dueScan(t, 30); const n = fill(t); return `${t.toUpperCase()}${own(t)}: ${n} real rows${d.length ? '; due or overdue: ' + d.slice(0, 8).map(lateTxt).join('; ') : n ? '; nothing due in 30 days' : ' (EMPTY: nothing filled in yet)'}.` }).join('\n')
}
export function lastMeetingBrief() { const m = (D.Meetings || []).slice(1).filter(r => r[0]).slice(-1)[0]; if (!m || !m[4]) return ''; const open = String(m[4]).split('\n').filter(Boolean).map(a => { const n = a.replace(/ \(due.*$/, '').toLowerCase(); return a + (tasks.some(t => t.name.toLowerCase() === n) ? ' [still open in to-dos]' : '') }); return `LAST MEETING (${m[0]}) action items: ${open.join('; ')}` }

/** The full picture, labelled with the Elder who owns each area. */
export function digest() { return [lastMeetingBrief(), healthBrief(), tasksBrief(), foodBrief().txt, moneyBrief(), peopleBrief(), goalsBrief(), outingsBrief(), dueBrief()].filter(Boolean).join('\n').slice(0, 14000) }

/** For the Iteration counsel: how full every tab is, plus usage. */
export function systemSnapshot() {
  const out = [];
  for (const tab of Object.keys(D)) {
    const rows = D[tab]; if (!Array.isArray(rows)) continue; const h = rows[hdrRow(tab)] || []; const body = rowsOf(tab).map(x => x.r);
    const f = h.map((x, c) => x ? `${x}: ${body.length ? Math.round(body.filter(r => String(r[c] ?? '').trim() !== '').length / body.length * 100) : 0}%` : '').filter(Boolean);
    out.push(`TAB ${tab}${own(tab)}: ${body.length} rows. Column fill: ${f.slice(0, 30).join('; ')}`)
  }
  out.push(`ASANA: ${tasks.length} open to-dos, ${tasks.filter(t => t.due_on && pd(t.due_on) < T).length} overdue, ${tasks.filter(t => !t.due_on).length} undated.`);
  out.push(`IMPROVEMENTS already proposed: ${(D.Improvements || []).slice(1).filter(r => r[4]).map(r => `${r[4]} [${r[7] || 'Proposed'}]`).slice(-30).join('; ') || 'none'}`);
  return out.join('\n').slice(0, 16000)
}
export function foodCallContext() {
  const tm = addD(T, 1), rows = meals(); const tmr = rows.filter(x => +x.date === +tm), wk = rows.filter(x => x.date >= T && x.date < addD(T, 7));
  const lo = rows.filter(x => x.cooked && x.left > 0 && x.by >= T).map(x => `${x.dish} (${x.left} portions, eat by ${nice(x.by)})`);
  const pan = rowsOf('Pantry').map(x => x.r.filter(Boolean).slice(0, 3).join(' ')).slice(0, 40); const fb = foodBudget();
  return `TOMORROW (${nice(tm)}): ${tmr.length ? tmr.map(x => `${x.dish} (${x.status || 'not approved'})`).join('; ') : 'NOTHING PLANNED'}.
NEXT 7 DAYS: ${wk.map(x => `${nice(x.date)} ${x.dish}`).join('; ') || 'none'}.
LEFTOVERS: ${lo.join('; ') || 'none'}.
PANTRY: ${pan.join('; ') || 'not recorded'}.
FOOD BUDGET: ${fb.bud == null ? 'NOT SET (Glen has not entered a weekly food budget)' : `$${fb.bud} a week; spent $${fb.spent} since Monday; $${fb.left} left for ${fb.daysLeft} days, about $${fb.perDay} a day. HARD limit.`}
PROFILE: preferred store ${prof(/preferred grocery store/i).v || 'not set'}; allergies ${prof(/allerg/i).v || 'none recorded'}; dislikes ${rowsOf('Dislikes').map(x => x.r[0]).filter(Boolean).slice(0, 30).join(', ') || 'none recorded'}.
${foodBrief().txt}
${moneyBrief()}`
}
