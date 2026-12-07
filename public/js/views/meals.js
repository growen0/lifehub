// Meal Plan: this week plus four, approvals, drag or tap to move, leftovers tray,
// per-week targets, suggestions from the food Elders, calendar, and the evening routine.
import { $, D, T, esc, iso, nice, pd, addD, call, ask, parseJSON, alog, write, firstEmpty, addEvent, loc, toast, cap, confirmBox } from '../core.js';
import { meals, monOf, mealDate, weekTarget, weekTargetRow, foodBudget, prof } from '../data.js';
import { elder } from '../elders.js';
import { openSession } from '../session.js';

export const id = 'meals', label = 'Meal Plan';
const MPH = ['Plan status', 'Expected leftovers', 'Leftovers eaten on', 'On calendar', 'How it’s obtained', 'Estimated cost'];
let pick = null, busy = false, root = null;
const msg = (t, bad) => { const m = $('mpMsg'); if (m) { m.textContent = t || ''; m.classList.toggle('bad', !!bad) } };
const row = r => meals().find(x => x.row === +r);
const wd = d => d.toLocaleDateString('en-US', { weekday: 'short' });
const dateCells = d => [mealDate(monOf(d)), mealDate(d), wd(d)];
const md = d => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

async function hdr() { const h = (D.Meals || [])[1] || []; if (h[14] !== MPH[0] || h[18] !== MPH[4]) await write("'Meals'!O2:T2", [MPH], 'Labelled the meal plan columns') }
async function save(range, vals, what) {
  if (busy) return false; busy = true; msg('Saving…');
  try { await hdr(); await write(range, vals, what); msg(what + '.'); render(); return true }
  catch (e) { msg('Couldn’t save: ' + (e.message || e), true); return false }
  finally { busy = false }
}

export function mount(el) {
  root = el;
  el.innerHTML = `
  <section class="card" id="eveCard"></section>
  <section class="card">
   <div class="mp-top"><h2>Meal plan</h2><div class="mp-tools">
    <button type="button" id="mpSuggest" class="go">Suggest meals for empty days</button>
    <button type="button" id="mpCal">Put approved meals on my calendar</button>
   </div></div>
   <p class="s">Drag a meal to another day, or tap it and then tap the day. Dropping on a day that has a meal swaps them. Use + and − to set how many meals to plan each week.</p>
   <div id="mpMsg" class="mp-msg" role="status" aria-live="polite"></div>
   <h3>Leftovers to place</h3><div id="mpTray" class="mp-tray"></div>
   <div id="mpNow"></div><div id="mpMonth"></div>
  </section>`;
  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  el.addEventListener('keydown', onKey);
  el.addEventListener('dragstart', e => { const c = e.target.closest?.('[data-mpd],[data-mpl]'); if (!c) return; e.dataTransfer.setData('text/plain', c.dataset.mpd ? 'd' + c.dataset.mpd : 'l' + c.dataset.mpl); e.dataTransfer.effectAllowed = 'move' });
  el.addEventListener('dragover', e => { const d = e.target.closest?.('[data-mpday]'); if (!d) return; e.preventDefault(); el.querySelectorAll('.mp-day.over').forEach(x => x !== d && x.classList.remove('over')); d.classList.add('over') });
  el.addEventListener('dragleave', e => { const d = e.target.closest?.('[data-mpday]'); if (d && !d.contains(e.relatedTarget)) d.classList.remove('over') });
  el.addEventListener('drop', e => { const d = e.target.closest?.('[data-mpday]'); if (!d) return; e.preventDefault(); d.classList.remove('over'); const v = e.dataTransfer.getData('text/plain'); if (!v) return; pick = null; v[0] === 'd' ? move(v.slice(1), d.dataset.mpday) : place(v.slice(1), d.dataset.mpday) });
  $('mpSuggest').onclick = suggest; $('mpCal').onclick = toCalendar;
  setInterval(() => { if (!el.hidden && !el.closest('[hidden]')) drawEve() }, 60000)
}

export function render() { if (!root) return; drawEve(); drawPlan() }

// ---------- the plan ----------
function card(x) {
  const ok = x.status === 'Approved';
  const lo = x.left ? `<span class="mp-stp" title="Leftover portions you expect">Leftovers <button type="button" data-mplo="${x.row}" data-d="-1" aria-label="Fewer leftovers">−</button><b>${x.left}</b><button type="button" data-mplo="${x.row}" data-d="1" aria-label="More leftovers">+</button></span>` : `<button type="button" class="lnk" data-mplo="${x.row}" data-d="1">+ leftovers</button>`;
  const meta = [x.prep ? x.prep + ' min' : '', x.veg === 'Yes' ? 'vegetarian' : '', x.how || '', x.cost != null ? '$' + x.cost : '', ok ? 'approved' : x.status === 'Proposed' ? 'suggested' : 'not approved yet', x.cooked ? 'cooked' : ''].filter(Boolean).join(' · ');
  return `<div class="mp-card${ok ? ' ok' : ' prop'}${pick && pick.k === 'd' && pick.row === x.row ? ' sel' : ''}" draggable="true" data-mpd="${x.row}" title="Drag to another day"><div class="n">${esc(x.dish)}</div><div class="m">${esc(meta)}</div><div class="mp-acts">${ok ? '' : `<button type="button" class="go" data-mpok="${x.row}">Approve</button><button type="button" class="lnk" data-mpno="${x.row}">Reject</button>`}${lo}</div></div>`
}
function day(d, rows, los) {
  const t = +d === +T, past = d < T; const din = rows.filter(x => +x.date === +d); const ls = los.filter(l => +l.d === +d);
  return `<div class="mp-day${t ? ' today' : ''}${past ? ' past' : ''}" data-mpday="${iso(d)}"><div class="mp-dh"><b>${esc(d.toLocaleDateString(undefined, { weekday: 'short' }))}</b><span>${esc(md(d))}</span></div>${din.map(card).join('')}${ls.map(l => `<div class="mp-lo${+d > +l.x.by ? ' late' : ''}" data-mplu="${l.x.row}" data-mpld="${iso(d)}" title="${+d > +l.x.by ? 'Past its eat-by date (' + esc(nice(l.x.by)) + '): freeze it instead' : 'Tap to send back to the tray'}">🥡 Lunch: ${esc(l.x.dish)}<span aria-hidden="true">×</span></div>`).join('')}${din.length || past ? '' : `<div class="mp-add"><input type="text" data-mpnew="${iso(d)}" placeholder="+ add a meal" aria-label="Add a meal for ${esc(nice(d))}"></div>`}</div>`
}
function week(mon, rows, los, big) {
  const days = [...Array(7)].map((_, i) => addD(mon, i)); const wk = rows.filter(x => x.date >= mon && x.date < addD(mon, 7)); const need = wk.filter(x => x.status !== 'Approved').length;
  return `<div class="mp-wk${big ? ' mp-big' : ''}"><div class="mp-wkh"><h3>${big ? 'This week · ' : ''}Week of ${esc(md(mon))}</h3><span class="s mp-cnt"><button type="button" class="mp-pm plus" data-mpt="${iso(mon)}" data-d="1" aria-label="Plan one more meal that week">+</button>${wk.length} of ${weekTarget(mon)} meals<button type="button" class="mp-pm minus" data-mpt="${iso(mon)}" data-d="-1" aria-label="Plan one fewer meal that week">−</button>${need ? ` · ${need} waiting for approval` : wk.length ? ' · all approved' : ''}</span>${need ? `<button type="button" class="go" data-mpokw="${iso(mon)}">Approve this week</button>` : ''}</div><div class="mp-grid">${days.map(d => day(d, rows, los)).join('')}</div></div>`
}
function drawPlan() {
  const rows = meals(), los = []; rows.forEach(x => x.placed.forEach(d => los.push({ x, d })));
  const mon = monOf(T); $('mpNow').innerHTML = week(mon, rows, los, true); $('mpMonth').innerHTML = [1, 2, 3, 4].map(k => week(addD(mon, 7 * k), rows, los, false)).join('');
  const tray = rows.filter(x => x.left > x.placed.length && x.by >= T).map(x => [...Array(x.left - x.placed.length)].map(() => `<span class="mp-chip${pick && pick.k === 'l' && pick.row === x.row ? ' sel' : ''}" draggable="true" data-mpl="${x.row}" title="Eat by ${esc(nice(x.by))}">🥡 ${esc(x.dish)} · by ${esc(md(x.by))}</span>`).join('')).join('');
  $('mpTray').innerHTML = tray || '<i class="s">No leftovers waiting. Tap “+ leftovers” on a meal to plan some.</i>'
}

async function move(r, dIso) {
  const x = row(r), d = pd(dIso); if (!x || !d || +x.date === +d) return; const other = meals().find(y => +y.date === +d && y.row !== x.row);
  if (busy) return; busy = true; msg('Moving…');
  try { await write(`Meals!A${x.row}:C${x.row}`, [dateCells(d)], `Moved ${x.dish} to ${nice(d)}`); if (other) await write(`Meals!A${other.row}:C${other.row}`, [dateCells(x.date)], `Moved ${other.dish} to ${nice(x.date)}`); msg(other ? `Swapped ${x.dish} and ${other.dish}.` : `Moved ${x.dish} to ${nice(d)}.`) }
  catch (e) { msg('Couldn’t move: ' + (e.message || e), true) }
  busy = false; render()
}
async function place(r, dIso) {
  const x = row(r), d = pd(dIso); if (!x || !d) return; if (d < x.date) return msg('Leftovers can’t be eaten before the meal is cooked.', true);
  const list = [...x.placed.map(iso), iso(d)].sort(); await save(`Meals!Q${x.row}`, [[list.join(', ')]], `Planned leftover ${x.dish} for lunch ${nice(d)}${d > x.by ? ' (past its eat-by date)' : ''}`)
}

async function onClick(e) {
  const t = e.target; let b;
  if (t.closest('#eveCard')) return eveClick(e);
  if (b = t.closest('[data-mpok]')) { const r = b.dataset.mpok; return save(`Meals!O${r}`, [['Approved']], 'Approved ' + (row(r)?.dish || 'meal')) }
  if (b = t.closest('[data-mpno]')) { const r = b.dataset.mpno; return save(`Meals!O${r}`, [['Rejected']], 'Rejected ' + (row(r)?.dish || 'meal')) }
  if (b = t.closest('[data-mpokw]')) {
    const m = pd(b.dataset.mpokw), wk = meals().filter(x => x.date >= m && x.date < addD(m, 7) && x.status !== 'Approved'); if (busy || !wk.length) return; busy = true; msg('Approving…');
    try { await hdr(); for (const x of wk) await write(`Meals!O${x.row}`, [['Approved']], 'Approved ' + x.dish); msg(`Approved ${wk.length} meals for the week of ${nice(m)}.`) } catch (er) { msg('Couldn’t approve: ' + (er.message || er), true) }
    busy = false; return render()
  }
  if (b = t.closest('[data-mpt]')) {
    const mon = pd(b.dataset.mpt), cur = weekTarget(mon), n = Math.max(0, Math.min(7, cur + (+b.dataset.d))); if (n === cur) return msg(n === 7 ? 'Seven is the most for one week.' : 'Already at zero for that week.');
    const W = D['Meal Plan Weeks'] || []; if (!W.length) await write("'Meal Plan Weeks'!A1:B1", [['Week of', 'Meals to plan']], 'Labelled the Meal Plan Weeks tab');
    const r = weekTargetRow(mon) || Math.max((D['Meal Plan Weeks'] || []).length, 1) + 1;
    return save(`'Meal Plan Weeks'!A${r}:B${r}`, [[mealDate(mon), n]], `Planning ${n} meals for the week of ${nice(mon)}`)
  }
  if (b = t.closest('[data-mplo]')) { const x = row(b.dataset.mplo); if (!x) return; const n = Math.max(x.placed.length, Math.min(4, x.left + (+b.dataset.d))); if (n === x.left) return msg(+b.dataset.d > 0 ? 'Four portions is the most.' : 'Take a planned lunch off a day first.'); return x.cooked ? save(`Meals!M${x.row}`, [[n]], `Set ${x.dish} leftovers to ${n}`) : save(`Meals!P${x.row}`, [[n]], `Expect ${n} leftover ${x.dish}`) }
  if (b = t.closest('[data-mplu]')) { const x = row(b.dataset.mplu); if (!x) return; const k = b.dataset.mpld, arr = x.placed.map(iso), i = arr.indexOf(k); if (i >= 0) arr.splice(i, 1); return save(`Meals!Q${x.row}`, [[arr.join(', ')]], `Took leftover ${x.dish} off ${nice(pd(k))}`) }
  if (t.closest('input,button,a,select')) return;
  if (b = t.closest('[data-mpd]')) { const r = +b.dataset.mpd; pick = pick && pick.k === 'd' && pick.row === r ? null : { k: 'd', row: r }; drawPlan(); return msg(pick ? 'Now tap the day to move it to.' : '') }
  if (b = t.closest('[data-mpl]')) { const r = +b.dataset.mpl; pick = pick && pick.k === 'l' && pick.row === r ? null : { k: 'l', row: r }; drawPlan(); return msg(pick ? 'Now tap the day you’ll eat it.' : '') }
  if ((b = t.closest('[data-mpday]')) && pick) { const p = pick; pick = null; p.k === 'd' ? move(p.row, b.dataset.mpday) : place(p.row, b.dataset.mpday) }
}
async function onKey(e) {
  const i = e.target.closest?.('[data-mpnew]'); if (!i || e.key !== 'Enter' || !i.value.trim()) return;
  const d = pd(i.dataset.mpnew), n = firstEmpty('Meals'), dish = i.value.trim(); i.disabled = true;
  await save(`Meals!A${n}:O${n}`, [[...dateCells(d), dish, '', '', '', '', '', '', '', false, '', '', 'Approved']], `Added ${dish} for ${nice(d)}`)
}

async function suggest() {
  if (!cap.sample) return msg('Suggestions need this page open in Claude.', true); if (busy) return;
  const rows = meals(), mon = monOf(T), empty = [];
  for (let w = 0; w < 5; w++) { const wm = addD(mon, 7 * w); let room = weekTarget(wm) - rows.filter(x => x.date >= wm && x.date < addD(wm, 7)).length; for (let i = 0; i < 7 && room > 0; i++) { const d = addD(wm, i); if (d >= T && !rows.some(x => +x.date === +d)) { empty.push(d); room-- } } }
  if (!empty.length) return msg('Every week already has as many meals as you set with + and −.');
  const R = D['Meal Rules'] || []; const on = R.slice(6).filter(r => r[2] && /^(true|yes)$/i.test(String(r[0]))).map(r => `${r[1] || 'Other'}: ${r[2]}`);
  const dis = (D.Dislikes || []).slice(1).filter(r => r[0]).map(r => `${r[0]} (${r[1] || 'dislike'})`); const recent = (D['Recipe Log'] || []).slice(1).map(r => r[1]).filter(Boolean).slice(-30); const planned = rows.map(x => `${iso(x.date)}: ${x.dish}`);
  const fb = foodBudget(); const who = elder('Baskar') ? 'Baskar' : (elder('Imhara') ? 'Imhara' : 'the food Elder');
  busy = true; $('mpSuggest').disabled = true; msg(`Asking ${who} for ${empty.length} meals…`);
  try {
    const r = await ask(`Plan one dinner for each of these dates for Glen (cooking for 1, at most 4 portions each). Dates: ${empty.map(iso).join(', ')}.
Meal rules that are on: ${on.join('; ') || 'none'}
Foods he won't eat or is allergic to: ${dis.join('; ') || 'none'}. Allergies on his profile: ${prof(/allerg/i).v || 'none recorded'}.
Weekly food budget: ${fb.bud == null ? 'not set' : '$' + fb.bud + ', $' + fb.left + ' left this week'}.
Already planned (don't repeat these or anything made recently): ${planned.join('; ') || 'nothing'}. Recently made: ${recent.join('; ') || 'nothing'}.
Vary proteins and cuisines. Reply with ONLY a JSON array, one object per date: {"date":"YYYY-MM-DD","dish":"…","prep":minutes,"veg":"Yes" or "No","protein":"…","veggies":"…","starch":"…","leftovers":0-3,"cost":estimated dollars,"why":"one short reason"}.`);
    const arr = parseJSON(r.text); const plan = (Array.isArray(arr) ? arr : []).filter(p => p && p.dish && pd(p.date) && empty.some(d => +d === +pd(p.date)));
    if (!plan.length) throw new Error('no usable meals came back');
    await hdr(); const n = firstEmpty('Meals');
    const vals = plan.map(p => { const d = pd(p.date); return [...dateCells(d), String(p.dish), p.prep ? String(p.prep) : '', p.veg === 'Yes' ? 'Yes' : 'No', '', p.protein || '', p.veggies || '', p.starch || '', '', false, '', '', 'Proposed', Math.max(0, Math.min(3, +p.leftovers || 0)), '', '', 'Cook at home', p.cost != null ? +p.cost || '' : ''] });
    await write(`Meals!A${n}:T${n + vals.length - 1}`, vals, `Suggested ${vals.length} meals for review`);
    alog(who, 'Suggested meals', `${vals.length} meals from ${nice(pd(plan[0].date))}: ${plan.map(p => p.dish).join(', ')}`.slice(0, 400), { noticed: `${empty.length} empty days against the weekly targets`, weighed: `${on.length} meal rules, ${dis.length} dislikes, recent dishes, the food budget`, concluded: plan.map(p => p.why).filter(Boolean).slice(0, 6), decided: 'Added them as suggestions for Glen to approve' }, 'Waiting on Glen', 'Meals');
    msg(`Added ${vals.length} suggested meals. Approve or reject each, or approve a whole week.`)
  } catch (e) { msg('Couldn’t get suggestions: ' + (e.message || e), true) }
  busy = false; $('mpSuggest').disabled = false; render()
}

async function toCalendar() {
  if (busy) return; const rows = meals().filter(x => x.status === 'Approved' && x.date >= T); const at = (d, h, m) => { const x = new Date(d); x.setHours(h, m, 0, 0); return loc(x) };
  const jobs = [];
  for (const x of rows) {
    const have = x.cal.split(/,\s*/).filter(Boolean);
    if (!have.includes('dinner')) jobs.push({ x, k: 'dinner', ev: { summary: 'Meal: ' + x.dish, startTime: at(x.date, 18, 0), endTime: at(x.date, 19, 0), description: `From your Life Hub meal plan.${x.prep ? ' Prep about ' + x.prep + ' min.' : ''}${x.how ? ' ' + x.how + '.' : ''}` } });
    for (const d of x.placed) { const k = 'L' + iso(d); if (!have.includes(k)) jobs.push({ x, k, ev: { summary: 'Lunch: leftover ' + x.dish, startTime: at(d, 12, 0), endTime: at(d, 12, 30), description: `Leftovers from ${nice(x.date)}. Eat or freeze by ${nice(x.by)}.` } }) }
  }
  if (!jobs.length) return msg('Every approved meal and planned leftover is already on your calendar.');
  if (!await confirmBox(`Add ${jobs.length} events to your Google Calendar? Dinners go at 6 PM and leftover lunches at noon.`, 'Add them')) return;
  busy = true; msg(`Adding ${jobs.length} events…`); let done = 0; const by = {};
  try { for (const j of jobs) { await addEvent(j.ev, 'Imhara'); done++; (by[j.x.row] = by[j.x.row] || { x: j.x, ks: [] }).ks.push(j.k) } } catch (e) { msg(`Added ${done}, then the calendar refused: ` + (e.message || e), true) }
  try { for (const { x, ks } of Object.values(by)) await write(`Meals!R${x.row}`, [[[...x.cal.split(/,\s*/).filter(Boolean), ...ks].join(', ')]], `Marked ${x.dish} as on Google Calendar`) } catch { }
  busy = false; if (done === jobs.length) msg(`Added ${done} events: dinners at 6 PM, leftover lunches at noon.`); render()
}

// ---------- evening routine ----------
const EVEK = 'lh-eve', EVED = { ci: '20:30', plan: '20:45', food: '22:00' };
const STEPS = [['ci', 'Check-in', 10, 'Your daily check-in with Oruna.'], ['plan', 'Planning with the Counsel', 30, 'Plan tomorrow and the week.'], ['food', 'Bedtime food call', 15, 'Imhara settles exactly what you eat tomorrow.']];
const eveT = () => { try { return { ...EVED, ...JSON.parse(localStorage.getItem(EVEK) || '{}') } } catch { return { ...EVED } } };
const eveDone = () => { try { const j = JSON.parse(localStorage.getItem(EVEK + '-done') || '{}'); return j.d === iso(T) ? j : { d: iso(T) } } catch { return { d: iso(T) } } };
const mark = k => { const j = eveDone(); j[k] = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); try { localStorage.setItem(EVEK + '-done', JSON.stringify(j)) } catch { } drawEve() };
const to12 = t => { const [h, m] = t.split(':').map(Number); return `${(h % 12) || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` };
function drawEve() {
  const box = $('eveCard'); if (!box) return; const t = eveT(), dn = eveDone(), now = new Date(), hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const fb = foodBudget(); const focus = document.activeElement && box.contains(document.activeElement) ? document.activeElement.id : null; if (focus) return;
  box.innerHTML = `<div class="eve-h"><h2>Evening routine</h2><button type="button" id="eveCal">Add nightly reminders to my calendar</button></div>
  <div class="eve-steps">${STEPS.map(([k, n, m, d]) => `<div class="eve-st${dn[k] ? ' done' : !dn[k] && hm >= t[k] ? ' now' : ''}"><b>${esc(n)} · ${m} min</b><small>${esc(d)}</small><label class="s">At <input type="time" id="eveT_${k}" value="${esc(t[k])}"></label><button type="button" class="go" data-eve="${k}">Start</button><span class="eve-ok">${dn[k] ? '✓ Done at ' + esc(dn[k]) : ''}</span></div>`).join('')}</div>
  <div class="eve-f"><label class="s">Weekly food budget $ <input type="number" min="0" step="5" id="eveBudget" value="${fb.bud ?? ''}" style="width:90px"></label><span class="s${fb.left != null && fb.left < 0 ? ' bad' : ''}">${fb.bud == null ? 'No weekly food budget set yet. Qadrel will insist on one.' : `This week: $${fb.spent.toFixed(2)} of $${fb.bud.toFixed(2)} spent, $${fb.left.toFixed(2)} left for ${fb.daysLeft} day${fb.daysLeft > 1 ? 's' : ''} (about $${fb.perDay.toFixed(2)} a day).`}</span></div>
  <div id="eveMsg" class="s" role="status"></div>`
}
function eveMsg(t) { const m = $('eveMsg'); if (m) m.textContent = t }
async function eveClick(e) {
  const b = e.target.closest('[data-eve],#eveCal'); if (!b) return;
  if (b.id === 'eveCal') return eveCalendar();
  const k = b.dataset.eve; mark(k);
  if (k === 'ci') location.hash = '#checkin'; else if (k === 'plan') openSession('meeting'); else openSession('food')
}
async function onChange(e) {
  const t = e.target;
  if (t.id && t.id.startsWith('eveT_')) { const k = t.id.slice(5), v = eveT(); v[k] = t.value || EVED[k]; try { localStorage.setItem(EVEK, JSON.stringify(v)) } catch { } t.blur(); drawEve(); return eveMsg('Saved. Use the calendar button to update your reminders.') }
  if (t.id === 'eveBudget') {
    const v = t.value.trim(); const b = prof(/weekly grocery budget/i); t.blur();
    try { if (b.row) await write(`Profile!B${b.row}`, [[v ? +v : '']], v ? `Set weekly food budget to $${v}` : 'Cleared weekly food budget'); else { const n = (D.Profile || []).length + 1; await write(`Profile!A${n}:B${n}`, [['Weekly grocery budget ($)', v ? +v : '']], `Set weekly food budget to $${v}`) } alog('Qadrel', 'Recorded the food budget', v ? '$' + v + ' a week' : 'cleared', null, 'Saved', 'Profile') }
    catch (er) { toast('Couldn’t save the budget: ' + (er.message || er), true) }
    drawEve()
  }
}
async function eveCalendar() {
  const t = eveT(); const first = h => { const [H, M] = h.split(':').map(Number); const d = new Date(T); d.setHours(H, M, 0, 0); if (d < new Date()) d.setDate(d.getDate() + 1); return d };
  if (!await confirmBox(`Add three nightly repeating reminders to your Google Calendar: check-in at ${to12(t.ci)}, planning at ${to12(t.plan)}, and the food call at ${to12(t.food)}?`, 'Add them')) return;
  const link = 'Open Life Hub: https://claude.ai/artifact/JH3mSK1JNhyU3e55X8vV4R';
  eveMsg('Adding…'); let n = 0;
  try { for (const [k, name, m] of STEPS) { const s0 = first(t[k]); await addEvent({ summary: `${name} (${m} min) · Life Hub`, description: link, startTime: loc(s0), endTime: loc(new Date(s0.getTime() + m * 6e4)), recurrenceData: ['RRULE:FREQ=DAILY'], overrideReminders: [{ method: 'popup', minutes: 0 }] }, 'Imhara'); n++ } eveMsg(`Added: every night at ${to12(t.ci)}, ${to12(t.plan)} and ${to12(t.food)}, each with a pop-up.`) }
  catch (er) { eveMsg(`Added ${n} of 3, then the calendar refused: ` + (er.message || er)) }
}
