// Dashboard: today at a glance. The ask box is answered by the chief of staff, in character.
import { $, D, T, esc, iso, nice, pd, addD, whenTxt, tasks, call, ask, askJSON, alog, write, append, addTask, finishTask, SID, PROJ, EVENTS_TRIGGER, toast, cap, setActor, loadAll, real } from '../core.js';
import { elders, chief, elder, elderBlock, avatar, TEAM_RULES } from '../elders.js';
import { digest, meals, monOf, cal, loadCal, dueScan, people, reviewQueue, prof } from '../data.js';
import { guide } from '../guide.js';
import { voice, micButton } from '../ui.js';

export const id = 'home', label = 'Dashboard';
export function mount(el) {
  el.innerHTML = `
  <section class="askbox card"><form id="askF" class="row"><input id="askQ" placeholder="Speak your will, Majesty…" aria-label="Ask your chief of staff" autocomplete="off"><button type="button" id="askMic" aria-label="Speak">🎤</button><button class="go" type="submit">Command</button></form><div id="askLog" class="asklog" aria-live="polite"></div><label class="s"><input type="checkbox" id="askSpeak" checked> Read answers aloud</label></section>
  <div id="focusBox" class="focus card" hidden></div>
  <section id="asks" class="card"></section>
  <div class="grid2">
   <section class="card"><h2>Coming up</h2><div id="upList"></div></section>
   <section class="card"><h2>Meals this week</h2><div id="homeMeals"></div></section>
  </div>
  <section class="card"><h2>Your week, day by day</h2><div id="wk" class="wk"></div></section>
  <div class="grid2">
   <section class="card"><h2>To review from your conversations</h2><div id="homeRq"></div></section>
   <section class="card"><div class="row between"><h2>Things to do nearby</h2><button type="button" id="evGo">Find events now</button></div><div id="evList"></div></section>
  </div>`;
  $('askF').addEventListener('submit', e => { e.preventDefault(); askChief($('askQ').value) });
  micButton($('askMic'), $('askQ'), t => askChief(t));
  try { $('askSpeak').checked = localStorage.getItem('lh2-askspeak') !== '0' } catch { }
  $('askSpeak').onchange = e => { try { localStorage.setItem('lh2-askspeak', e.target.checked ? '1' : '0') } catch { } if (!e.target.checked) voice.stop() };
  $('evGo').onclick = async () => { try { await call('Claude Code Remote', 'fire_trigger', { trigger_id: EVENTS_TRIGGER }); toast('The events scout is searching. New picks appear here in a few minutes.') } catch (e) { toast('Couldn’t start the scout: ' + (e.message || e), true) } };
  el.addEventListener('click', onClick);
  loadCal().then(() => drawWeek()).catch(() => { })
}
export function render() { drawAsks(); drawUp(); drawMeals(); drawWeek(); drawRq(); drawEvents() }

// ---------- ask box: the chief of staff answers, with tools ----------
const hist = []; let busy = false;
const bubble = (cls, t) => { const d = document.createElement('div'); d.className = 'msg ' + cls; d.textContent = t; $('askLog').append(d); $('askLog').scrollTop = 1e9; return d };
const TOOLS = [
  { name: 'read_range', description: 'Read cells from the Life Hub sheet. range like "Meals!A1:N60".', inputSchema: { type: 'object', properties: { range: { type: 'string' } }, required: ['range'] }, execute: async ({ range }) => { const r = await call('Google Sheets', 'get_values', { spreadsheetId: SID, range }); return { range: r.range, values: (r.values || []).slice(0, 150) } } },
  { name: 'write_cells', description: 'Overwrite cells. values is a 2D array matching the range. Formula cells are skipped.', inputSchema: { type: 'object', properties: { range: { type: 'string' }, values: { type: 'array', items: { type: 'array', items: {} } }, summary: { type: 'string' } }, required: ['range', 'values', 'summary'] }, execute: async ({ range, values, summary }) => { if (!/^'?[A-Za-z ]+'?!\$?[A-Z]+\$?\d+(:\$?[A-Z]+\$?\d+)?$/.test(range)) throw new Error('Use a range like Tab!A5:C5'); return write(range, values, summary) } },
  { name: 'add_row', description: 'Add a row at the end of a tab. Leave formula columns as "".', inputSchema: { type: 'object', properties: { tab: { type: 'string' }, values: { type: 'array', items: {} }, summary: { type: 'string' } }, required: ['tab', 'values', 'summary'] }, execute: async ({ tab, values, summary }) => { await append(tab, [values], summary); return { ok: true } } },
  { name: 'list_todos', description: 'List open to-dos with due dates and ids.', inputSchema: { type: 'object', properties: {} }, execute: async () => tasks.map(t => ({ id: t.gid, name: t.name, due: t.due_on })).sort((a, b) => (a.due || '9') < (b.due || '9') ? -1 : 1).slice(0, 80) },
  { name: 'add_todo', description: 'Add a to-do. due_on is YYYY-MM-DD.', inputSchema: { type: 'object', properties: { name: { type: 'string' }, due_on: { type: 'string' }, notes: { type: 'string' } }, required: ['name'] }, execute: async ({ name, due_on, notes }) => { await addTask(name, pd(due_on), notes, chief()?.name); return { ok: true } } },
  { name: 'complete_todo', description: 'Tick off an open to-do by id.', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] }, execute: async ({ id }) => { const t = tasks.find(x => x.gid === id); await finishTask(id, t && t.name); return { ok: true } } }
];
async function askChief(text) {
  text = String(text || '').trim(); if (!text || busy) return; const c = chief();
  if (!cap.sample) { bubble('note', 'Answers need this page open in Claude.'); return }
  busy = true; $('askQ').value = ''; bubble('me', text); const b = bubble('bot', `${c ? c.name : 'Your chief of staff'} is thinking…`);
  hist.push({ role: 'user', content: text }); let wrote = false;
  const who = c ? `You are ${c.name}, Glen's ${c.title || c.role}. Answer in character.\n${elderBlock([c])}\n${TEAM_RULES}\n` : '';
  const msgs = hist.slice(-12).map((m, i, a) => i === a.length - 1 ? { role: 'user', content: who + guide() + '\n\nDATA:\n' + digest() + '\n\nGlen says: ' + m.content } : m);
  const tools = TOOLS.map(t => ({ ...t, execute: async inp => { if (/write|add|complete/.test(t.name)) wrote = true; try { setActor(`${c ? c.name : 'Assistant'}, at your request`); return await t.execute(inp) } catch (e) { return { error: String(e.message || e.code || e) } } finally { setActor(null) } } }));
  try {
    const r = await cap.sample(msgs, { tools, cache: false, onText: ({ text }) => { b.textContent = text } }); b.textContent = r.text; hist.push({ role: 'assistant', content: r.text });
    if (c) alog(c.name, 'Answered Glen', `Q: ${text}\nA: ${r.text}`, null, wrote ? 'Changed the sheet or to-dos' : '', 'Dashboard ask box');
    if ($('askSpeak').checked) voice.say({ who: c?.name, text: r.text });
    if (wrote) await loadAll()
  } catch (e) { b.textContent = e.code === 'rate_limited' ? 'Too many requests just now. Try again in a minute.' : 'Something went wrong: ' + (e.message || e.code); hist.pop() }
  busy = false
}

// ---------- Elder asks for today ----------
const ASKK = 'lh2-asks-'; let asks = null, asksBusy = false, focusT = null;
function saveAsks() { try { localStorage.setItem(ASKK + iso(T), JSON.stringify(asks)) } catch { } drawAsks() }
async function loadAsks() {
  if (asksBusy || !cap.sample || !(D.Agents || []).length) return; asksBusy = true; drawAsks();
  try {
    const A = elders().filter(e => e.counsel === 'Survivalist');
    const j = await askJSON(`Today is ${T.toDateString()}. Each member of Glen's Survivalist Counsel gets ONE ask for him today: the single most useful thing in their own area right now. Skip a member only if their area truly has nothing.\n${TEAM_RULES}\n${elderBlock(A)}\nDATA:\n${digest()}\nReply with JSON only: {"items":[{"who":"Name","text":"the ask in their own voice, max 35 words","step":"one tiny first step under 10 minutes","plan":"an if-then plan for when","days":number waiting or 0,"why":{"noticed":["2 to 4 facts from the data"],"weighed":"1 sentence","concluded":"1 sentence"}}]}`);
    const names = new Set(A.map(a => a.name)); asks = { items: (j.items || []).filter(x => x && names.has(x.who) && x.text).slice(0, 8) };
    asks.items.forEach(x => alog(x.who, 'Asked', x.text, { ...(x.why || {}), decided: [x.step && 'First step: ' + x.step, x.plan].filter(Boolean).join('. ') }, 'Waiting on you', 'Dashboard, daily asks'));
    saveAsks()
  } catch (e) { asks = { err: e.message || String(e), items: [] } }
  asksBusy = false; drawAsks()
}
function drawAsks() {
  const box = $('asks'); if (!box) return;
  if (asks === null) { try { asks = JSON.parse(localStorage.getItem(ASKK + iso(T)) || 'null') } catch { } }
  if (!asks && !asksBusy && cap.sample && (D.Agents || []).length) { loadAsks(); return }
  const head = r => `<div class="row between"><div><div class="kick">The Survivalist Counsel</div><h2>Today’s asks</h2></div><div class="s">${r}</div></div>`;
  if (!asks || asksBusy) { box.innerHTML = head('') + `<p class="hint">${cap.sample ? 'The Counsel is gathering…' : 'The daily asks need this page open in Claude.'}</p>`; return }
  if (asks.err) { box.innerHTML = head('') + `<p class="hint">The Counsel couldn’t gather today’s asks: ${esc(asks.err)}. <button type="button" class="lnk" data-asknew>Try again</button></p>`; return }
  const open = asks.items.filter(x => !x.done);
  box.innerHTML = head(`${open.length ? open.length + ' open' : 'All handled'} <button type="button" class="lnk" data-asknew>Refresh</button>`) + `<div class="askgrid">${asks.items.map((x, i) => { const a = elder(x.who) || chief(); return `<article class="askc${x.done ? ' done' : ''}" style="--ac:${esc(a.color)}"><header>${avatar(a, 44)}<div><b>${esc(a.name)}</b><small>${esc(a.title)}</small></div>${x.days ? `<span class="wait">${esc(x.days)}d</span>` : ''}</header><p>${esc(x.text)}</p>${x.step ? `<div class="step"><span>First step</span>${esc(x.step)}</div>` : ''}${x.plan ? `<p class="s">${esc(x.plan)}</p>` : ''}<footer>${x.done ? `<span class="done">${x.done === 'done' ? 'Done' : 'Set aside'}</span>` : `<button type="button" class="go" data-askok="${i}">Done</button><button type="button" data-askdo="${i}">Do it with me (10 min)</button><button type="button" class="lnk" data-asknot="${i}">Not today</button><button type="button" class="lnk" data-askhear="${i}">🔊</button>`}</footer></article>` }).join('')}</div>`
}
function focusRun(a, x) {
  clearInterval(focusT); const end = Date.now() + 600e3; voice.say({ who: a.name, text: `Sire, I stand at your side for ten minutes. Only this: ${x.step || x.text}. Begin.` }); let half = false;
  const draw = () => {
    const box = $('focusBox'); if (!box) return; box.hidden = false; const left = Math.max(0, Math.round((end - Date.now()) / 1000));
    box.innerHTML = `${avatar(a, 46)}<div><b>${esc(a.name)} is working alongside you</b><div class="s">${esc(x.step || x.text)}</div></div><div class="ft">${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</div><button type="button" data-focusstop>Stop</button>`;
    if (left <= 300 && !half) { half = true; voice.say({ who: a.name, text: 'Halfway, Majesty. Keep going.' }) }
    if (!left) { clearInterval(focusT); voice.say({ who: a.name, text: 'Time, Sire. Is it finished?' }); box.innerHTML += `<div class="row"><button type="button" class="go" data-askok="${asks.items.indexOf(x)}">It’s done</button><button type="button" data-askdo="${asks.items.indexOf(x)}">Another 10 minutes</button></div>` }
  }; draw(); focusT = setInterval(draw, 1000)
}

// ---------- Coming up ----------
function upItems() {
  const lim = addD(T, 14), out = [];
  for (const t of tasks) { const d = pd(t.due_on); if (d && d <= lim) out.push({ d, what: t.name, src: 'To-do', gid: t.gid }) }
  for (const tab of ['Errands', 'Routines', 'Renewals', 'Health', 'Move', 'Taxes', 'Insurance', 'Documents', 'Car', 'Travel', 'Digital']) for (const x of dueScan(tab, 14)) out.push({ d: x.d, what: x.what, src: tab })
  const bills = (D.Bills || []).slice(1).filter(real); bills.forEach(r => { const n = parseInt(r[2]); if (!n || /true/i.test(r[5])) return; let d = new Date(T.getFullYear(), T.getMonth(), n); if (d < T) d = new Date(T.getFullYear(), T.getMonth() + 1, n); if (d <= lim) out.push({ d, what: `${r[0]} ${r[1] || ''}`, src: 'Bill' }) });
  const H = (D.People || [])[0] || []; const bi = H.findIndex(h => /^birthday/i.test(h || ''));
  if (bi >= 0) for (const p of people()) { const b = pd(p.r[bi]); if (!b) continue; let n = new Date(T.getFullYear(), b.getMonth(), b.getDate()); if (n < T) n = new Date(T.getFullYear() + 1, b.getMonth(), b.getDate()); if (n <= lim) out.push({ d: n, what: `${p.r[0]}’s birthday`, src: 'People' }) }
  return out.sort((a, b) => a.d - b.d)
}
function drawUp() {
  const box = $('upList'); if (!box) return; const L = upItems();
  box.innerHTML = L.length ? `<ul class="up">${L.slice(0, 30).map(x => `<li class="${x.d < T ? 'late' : +x.d === +T ? 'today' : ''}"><span class="w">${esc(whenTxt(x.d))}</span><span>${esc(x.what)}</span><small>${esc(x.src)}</small>${x.gid ? `<button type="button" class="lnk" data-done="${esc(x.gid)}" title="Mark done">✓</button>` : ''}</li>`).join('')}</ul>` : '<p class="hint">Nothing due in the next two weeks.</p>'
}
// ---------- Meals this week ----------
function drawMeals() {
  const box = $('homeMeals'); if (!box) return; const mon = monOf(T); const W = meals().filter(x => x.date >= mon && x.date < addD(mon, 7));
  box.innerHTML = W.length ? `<ul class="up">${W.map(x => `<li class="${+x.date === +T ? 'today' : ''}"><span class="w">${esc(x.date.toLocaleDateString(undefined, { weekday: 'short' }))}</span><span>${esc(x.dish)}</span><small>${x.cooked ? 'cooked' : x.status === 'Approved' ? 'approved' : 'not approved'}</small></li>`).join('')}</ul>` : '<p class="hint">No meals planned this week yet.</p>'
}
// ---------- Week by day (Google Calendar) ----------
function drawWeek() {
  const box = $('wk'); if (!box) return; if (cal.events === null) { box.innerHTML = '<p class="hint">Loading your calendar…</p>'; return }
  if (cal.err && !cal.events.length) { box.innerHTML = `<p class="hint">${esc(cal.err)}</p>`; return }
  const days = [...Array(7)].map((_, i) => addD(T, i));
  box.innerHTML = days.map(d => { const ev = cal.events.filter(e => { const s = e.start && (e.start.dateTime || e.start.date); if (!s) return false; const x = e.start.date ? pd(e.start.date) : new Date(s); const y = new Date(x); y.setHours(0, 0, 0, 0); return +y === +d }); return `<div class="wkd${+d === +T ? ' today' : ''}"><b>${esc(d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' }))}</b>${ev.map(e => `<div class="ev"><small>${e.start.dateTime ? esc(new Date(e.start.dateTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })) : 'All day'}</small> ${esc(e.summary || 'Busy')}</div>`).join('') || '<div class="s">Free</div>'}</div>` }).join('')
}
// ---------- Review queue summary ----------
function drawRq() { const box = $('homeRq'); if (!box) return; const P = reviewQueue().filter(x => /pending/i.test(x.r[13] || '')); box.innerHTML = P.length ? `<p>${P.length} suggestion${P.length > 1 ? 's' : ''} from your recorded conversations wait for your yes.</p><ul class="up">${P.slice(0, 6).map(x => `<li><span class="w">${esc(x.r[3])}</span><span>${esc(x.r[4])}</span></li>`).join('')}</ul><p class="s">Approve them on the Conversations tab.</p>` : '<p class="hint">Nothing waiting from your conversations.</p>' }
// ---------- Events nearby ----------
function drawEvents() {
  const box = $('evList'); if (!box) return; const R = (D.Outings || []).map((r, i) => ({ r, row: i + 1 })).slice(5).filter(x => x.r[1] && (!pd(x.r[3]) || pd(x.r[3]) >= T)).slice(0, 10);
  box.innerHTML = R.length ? R.map(x => `<div class="evc"><div><b>${x.r[6] && /^https:/.test(x.r[6]) ? `<a href="${esc(x.r[6])}" target="_blank" rel="noopener">${esc(x.r[1])}</a>` : esc(x.r[1])}</b><div class="s">${esc([x.r[2], x.r[3], x.r[4]].filter(Boolean).join(' · '))}</div>${x.r[7] ? `<div class="s">${esc(x.r[7])}</div>` : ''}</div><select data-react="${x.row}" aria-label="Your reaction"><option value="">Your reaction…</option>${['Interested', 'Not for me', 'Went - loved it', 'Went - meh'].map(o => `<option${x.r[5] === o ? ' selected' : ''}>${o}</option>`).join('')}</select></div>`).join('') : '<p class="hint">No picks yet. Tap “Find events now”, or wait for Wednesday’s scout.</p>'
}

async function onClick(e) {
  const t = e.target;
  if (t.closest('[data-asknew]')) { asks = null; try { localStorage.removeItem(ASKK + iso(T)) } catch { } loadAsks(); return }
  if (t.closest('[data-focusstop]')) { clearInterval(focusT); $('focusBox').hidden = true; return }
  const b = t.closest('[data-askok],[data-askdo],[data-asknot],[data-askhear]');
  if (b && asks) {
    const d = b.dataset, i = +(d.askok ?? d.askdo ?? d.asknot ?? d.askhear), x = asks.items[i]; if (!x) return; const a = elder(x.who) || chief();
    if (d.askhear != null) { voice.say({ who: a.name, text: x.text + (x.step ? ' Tiny first step: ' + x.step : '') }); return }
    if (d.askdo != null) { alog(a.name, 'Started a 10-minute focus with Glen', x.step || x.text, null, 'In progress', 'Dashboard'); focusRun(a, x); return }
    if (d.askok != null) { x.done = 'done'; clearInterval(focusT); $('focusBox').hidden = true; alog(a.name, 'Outcome', x.text, null, 'Done by Glen', 'Dashboard, daily asks'); voice.say({ who: a.name, text: 'It is done, Majesty. One fewer burden.' }); saveAsks(); return }
    if (d.asknot != null) { x.done = 'not'; alog(a.name, 'Outcome', x.text, null, 'Set aside by Glen', 'Dashboard, daily asks'); saveAsks(); return }
  }
  const dn = t.closest('[data-done]'); if (dn) { const tk = tasks.find(x => x.gid === dn.dataset.done); try { await finishTask(dn.dataset.done, tk && tk.name); drawUp() } catch (er) { toast('Couldn’t mark it done: ' + (er.message || er), true) } }
}
document.addEventListener('change', async e => { const s = e.target.closest && e.target.closest('[data-react]'); if (!s) return; try { await write(`'Outings'!F${s.dataset.react}`, [[s.value]], 'Reacted to an event pick') } catch (er) { toast('Couldn’t save: ' + (er.message || er), true) } });
