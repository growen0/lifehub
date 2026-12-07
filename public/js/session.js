// The one conversation engine. Every live conversation with the Elders is a Session:
// the weekly Survivalist meeting, the Iteration review, Speak with the Elders, and the bedtime food call.
// One prompt shape, one turn loop, one save path, one voice path, one archive.
import { D, T, esc, stamp, us, iso, addD, pd, call, ask, askJSON, alog, clog, append, write, addTask, firstEmpty, SID, emit, toast, confirmBox, cap } from './core.js';
import { elders, elder, survivalists, iteration, chief, ownerOf, elderBlock, avatar, IIOO_NAME, DUNE_RULES, TEAM_RULES } from './elders.js';
import { digest, systemSnapshot, foodCallContext, foodBudget, meals, mealDate } from './data.js';
import { openWin, getWin, voice, micButton } from './ui.js';

const TURN_RULES = `TURN-TAKING: members speak one at a time and never talk over each other. Each line is one member's whole turn: 1 to 3 short spoken sentences, plain words, no lists, no markdown, no emoji. A member speaks only when they have something real for their own area, or to back up a teammate. Address Glen directly. Use only facts from the DATA; never invent numbers, dates, events or people. Nothing is ever booked, bought or sent: members only propose, and Glen approves.`;

const FOOD_RULES = `Imhara speaks to Glen on a short phone-style call while he lies in bed. Calm, warm, brief. The goal: by the end of 15 minutes, decide exactly what Glen eats tomorrow (at least dinner; lunch too if there is nothing) and exactly how the food is obtained: cooked from what is home, leftovers, picked up at a store (which store and when), or grocery pickup or delivery. STRICT BUDGET: never suggest anything that does not fit the money left in the food budget; prefer leftovers and pantry food first; eating out is a last resort and must be named as over budget if it is. If the budget is not set, ask Glen for the number. Nothing is bought or ordered from this call. Say "about" for prices. Oruna (health) and Qadrel (money) confer privately with Imhara first; that huddle is the deliberation. Only Imhara speaks to Glen.`;

export const KINDS = {
  meeting: {
    label: 'Survivalist Counsel meeting', counsel: 'Survivalist Counsel', members: () => survivalists(), chair: () => chief(), context: () => digest(), outputs: 'actions',
    goal: `This is Glen's weekly Survivalist Counsel meeting. RUNNING ORDER: the chair opens with anything that slipped since the last meeting, without blame. Then each member in turn reports on their own area from the DATA: what is overdue or neglected and for how long, one real win if there is one, and one doable step (under 10 minutes, or an if-then plan). Glen may answer at any point; respond to what he says before moving on. When every member has spoken, the chair closes with exactly three priorities for the week and one decision for Glen. Propose action items as you go.`
  },
  iteration: {
    label: IIOO_NAME, counsel: IIOO_NAME, members: () => iteration(), chair: () => iteration().find(e => /strateg/i.test(e.role)) || iteration()[0], context: () => systemSnapshot(), outputs: 'proposals',
    goal: `The ${IIOO_NAME} counsel inspects Glen's whole life system (the sheet tabs, the dashboard, the to-dos) and proposes improvements. The auditor speaks in findings with tab, column and counts. The flow engineer proposes concrete step cuts with taps saved. The strategist frames options and recommends one with a two-week experiment and a measure. Every proposal goes into "proposals"; Glen approves or rejects each one. Never propose deleting data; propose a backup first if anything would be removed. Do not repeat proposals already listed in the snapshot.`
  },
  elders: {
    label: 'Elder Council', counsel: 'Elder Council', members: () => elders(), chair: () => chief(), context: () => digest(), outputs: 'actions',
    goal: `Glen is speaking with all of his Elders at once, the Survivalist Counsel and the ${IIOO_NAME} counsel together. First the members deliberate among themselves about what Glen said (this is shown to Glen as the deliberation; every member with something relevant weighs in, in character, briefly). Then the members who should answer him do so, in turn. Propose action items when something concrete is agreed.`
  },
  food: {
    label: 'Bedtime food call', counsel: 'Bedtime food call', members: () => ['Imhara', 'Oruna', 'Qadrel'].map(elder).filter(Boolean), chair: () => elder('Imhara') || chief(), context: () => foodCallContext(), outputs: 'lockin', minutes: 15,
    goal: FOOD_RULES + ` When Glen agrees on a choice, fill "lockin" with the meal, how it is obtained, the estimated cost in dollars and the date (tomorrow unless he says otherwise).`
  }
};

const live = new Map(); // id -> session
export const liveSessions = () => [...live.values()];

function sessionId() { return 'S' + Date.now().toString(36).toUpperCase() }
const tr = s => s.lines.map(l => `${l.who}: ${l.text}`).join('\n');

/** Start (or return to) a session of a kind. */
export function openSession(kind, opts = {}) {
  const existing = [...live.values()].find(s => s.kind === kind); if (existing) { showSession(existing); return existing }
  const K = KINDS[kind]; const mem = K.members(); const s = { id: sessionId(), kind, K, members: mem.map(e => e.name), chair: (K.chair() || mem[0] || {}).name, lines: [], delib: [], proposals: [], actions: [], lockin: null, row: 0, started: new Date(), busy: false, ended: false, timer: null, opts };
  live.set(s.id, s); showSession(s); begin(s); return s
}
async function begin(s) {
  try { await append('Counsel Sessions', [[s.id, stamp(s.started), '', s.K.counsel, s.members.concat('Glen').join(', '), '', '', '', '', 'In progress', '']], `Started ${s.K.label}`); const R = D['Counsel Sessions'] || []; s.row = R.findIndex(r => r && r[0] === s.id) + 1 } catch (e) { note(s, 'Couldn’t start the record in the sheet: ' + (e.message || e), true) }
  if (s.K.minutes) { const end = Date.now() + s.K.minutes * 6e4; s.timer = setInterval(() => { const left = Math.max(0, end - Date.now()); const el = getWin(s.id)?.el.querySelector('.ses-timer'); if (el) el.textContent = `${Math.floor(left / 6e4)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')} left`; if (!left) clearInterval(s.timer) }, 1000) }
  turn(s, '')
}

function prompt(s, glen) {
  const K = s.K; const last = s.lines.slice(-40).map(l => `${l.who}: ${l.text}`).join('\n');
  const extra = K.outputs === 'proposals' ? `,"proposals":[{"who":"member name","area":"tab or screen","found":"what they found, with counts","proposal":"the change, 1 to 3 sentences, in their voice","impact":"High|Medium|Low","effort":"High|Medium|Low","measure":"how to tell it worked in two weeks","options":["only for the strategist: 2 or 3 options, recommended one first"]}]`
    : K.outputs === 'lockin' ? `,"lockin":null or {"meal":"what he eats","how":"exactly how it is obtained","cost":number,"date":"YYYY-MM-DD"}`
      : `,"actions":[{"text":"a concrete action item for Glen, with a tiny first step","due":"YYYY-MM-DD or empty","owner":"member name"}]`;
  return `${TEAM_RULES}
Today is ${T.toDateString()}, ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.
SESSION: ${K.label}. Chair: ${s.chair}.
${K.goal}
${TURN_RULES}
${elderBlock(s.members)}
DATA:
${K.context()}
CONVERSATION SO FAR:
${last || '(the session is just opening)'}
${glen ? `GLEN JUST SAID: "${glen}"` : s.lines.length ? 'Glen said nothing new; continue the running order.' : 'Open the session.'}
Reply with JSON only: {"deliberation":[{"who":"member name","text":"what they say to the other members before answering, 1 sentence"}],"lines":[{"who":"member name","text":"spoken to Glen"}]${extra},"close":false}
"close" is true only when the chair has closed the session. Keep "lines" to at most ${s.kind === 'food' ? 1 : 6} turns this round.`
}

async function turn(s, glen) {
  if (s.busy || s.ended) return; s.busy = true; draw(s); note(s, glen ? 'The Elders are deliberating…' : 'The Elders are gathering…');
  if (glen) { s.lines.push({ who: 'Glen', text: glen, at: new Date() }); draw(s) }
  try {
    const j = await askJSON(prompt(s, glen));
    const ok = w => s.members.includes(w);
    const dl = (j.deliberation || []).filter(l => l && ok(l.who) && l.text).map(l => ({ who: l.who, text: String(l.text), at: new Date() }));
    const ls = (j.lines || []).filter(l => l && ok(l.who) && l.text).map(l => ({ who: l.who, text: String(l.text), at: new Date() }));
    s.delib.push(...dl); s.lines.push(...ls);
    dl.forEach(l => alog(l.who, 'Deliberated', l.text, null, '', s.K.label));
    ls.forEach(l => alog(l.who, 'Spoke to Glen', l.text, null, '', s.K.label));
    for (const p of (j.proposals || [])) if (p && p.proposal && ok(p.who)) await propose(s, p);
    for (const a of (j.actions || [])) if (a && a.text && !s.actions.some(x => x.text === a.text)) s.actions.push({ text: a.text, due: a.due || '', owner: a.owner || '', state: 'new' });
    if (j.lockin && j.lockin.meal) s.lockin = Object.assign({ state: 'new' }, j.lockin);
    note(s, ''); draw(s); save(s);
    if (s.speak !== false) voice.say(ls.map(l => ({ who: l.who, text: l.text })));
    if (j.close) await end(s, true)
  } catch (e) { note(s, 'The Elders couldn’t answer: ' + (e.message || e.code || e), true) }
  s.busy = false; draw(s)
}

async function propose(s, p) {
  if (s.proposals.some(x => x.proposal === p.proposal)) return;
  const x = Object.assign({ state: 'Proposed' }, p); s.proposals.push(x);
  const notes = (p.options || []).length ? 'Options: ' + p.options.join(' / ') : '';
  try { await append('Improvements', [[us(T), p.who, p.area || '', p.found || '', p.proposal, p.impact || '', p.effort || '', 'Proposed', p.measure || '', notes]], `${p.who} proposed an improvement`); const R = D.Improvements || []; x.row = R.findIndex(r => r && r[4] === p.proposal) + 1 } catch { }
  alog(p.who, 'Proposed an improvement', p.proposal, { noticed: p.found, concluded: p.measure }, 'Waiting on you', s.K.label)
}
/** Approve or reject a proposal row on the Improvements tab. */
export async function decideProposal(row, accept) {
  const r = (D.Improvements || [])[row - 1] || []; await write(`'Improvements'!H${row}`, [[accept ? 'Accepted' : 'Rejected']], `${accept ? 'Accepted' : 'Rejected'} ${r[1] || 'a'}’s proposal`);
  alog(r[1] || 'Elder', accept ? 'Proposal accepted by Glen' : 'Proposal rejected by Glen', r[4] || '', null, accept ? 'Accepted' : 'Rejected', 'Improvements'); emit('changed', { tab: 'Improvements' })
}

let saveT = {};
function save(s) {
  clearTimeout(saveT[s.id]); saveT[s.id] = setTimeout(async () => {
    if (!s.row || !cap.mcp) return;
    try { await call('Google Sheets', 'update_values', { spreadsheetId: SID, range: `'Counsel Sessions'!I${s.row}:J${s.row}`, values: [[tr(s) + (s.delib.length ? '\n\nDELIBERATION:\n' + s.delib.map(l => `${l.who}: ${l.text}`).join('\n') : ''), s.ended ? 'Ended' : 'In progress']] }) } catch { }
  }, 1500)
}

/** End: summarise, save the full record, run the kind's outputs. */
export async function end(s, auto) {
  if (s.ended) return; if (!auto && s.busy) return; s.ended = true; s.busy = true; clearInterval(s.timer); draw(s); note(s, 'Writing the summary…');
  let K = { summary: '', subjects: [] };
  if (s.lines.length) try {
    K = await askJSON(`Summarise this ${s.K.label} with Glen (${T.toDateString()}). Be factual and complete; keep names, numbers and dates exactly.\nTRANSCRIPT:\n${tr(s)}\nDELIBERATION:\n${s.delib.map(l => `${l.who}: ${l.text}`).join('\n') || 'none'}\nReply with JSON only: {"summary":"3 to 5 sentences","subjects":[{"title":"","led_by":"","focus":"one sentence","details":["facts"],"glen":"what Glen said or decided","agreed":["…"],"open":["…"]}]}`)
  } catch (e) { K = { summary: 'Summary could not be written: ' + (e.message || e), subjects: [] } }
  const subj = (K.subjects || []).map(x => x.title).join('; ');
  const det = [K.summary, ...(K.subjects || []).map((x, i) => `${i + 1}. ${x.title} (led by ${x.led_by})\nFocus: ${x.focus}\nDetails: ${(x.details || []).join('; ')}${x.glen ? `\nYou said: ${x.glen}` : ''}${(x.agreed || []).length ? `\nAgreed: ${x.agreed.join('; ')}` : ''}${(x.open || []).length ? `\nStill open: ${x.open.join('; ')}` : ''}`)].join('\n\n');
  const agreed = (K.subjects || []).flatMap(x => x.agreed || []).join('\n');
  try { if (s.row) await call('Google Sheets', 'update_values', { spreadsheetId: SID, range: `'Counsel Sessions'!C${s.row}:K${s.row}`, values: [[stamp(), s.K.counsel, s.members.concat('Glen').join(', '), subj, det, agreed, tr(s) + (s.delib.length ? '\n\nDELIBERATION:\n' + s.delib.map(l => `${l.who}: ${l.text}`).join('\n') : ''), 'Ended', JSON.stringify(K)]] }); const R = D['Counsel Sessions'][s.row - 1]; if (R) Object.assign(R, { 2: stamp(), 5: subj, 6: det, 7: agreed, 9: 'Ended', 10: JSON.stringify(K) }) } catch (e) { note(s, 'Couldn’t save the summary: ' + (e.message || e), true) }
  clog(`Saved the ${s.K.label} summary`, 'Counsel Sessions', '', K.summary);
  alog(s.chair, 'Recorded the session summary', K.summary, null, 'Saved', 'Counsel Sessions');
  if (s.kind === 'meeting' && s.lines.length) { try { await append('Meetings', [[us(T), s.members.join(', '), K.summary, agreed, s.actions.map(a => a.text + (a.due ? ` (due ${a.due})` : '')).join('\n'), tr(s), new Date().toLocaleString()]], 'Saved the meeting minutes') } catch { } }
  s.summary = K; s.busy = false; note(s, 'Saved to the Session archive.'); draw(s); emit('changed', { tab: 'Counsel Sessions' })
}

async function addAction(s, i) { const a = s.actions[i]; if (!a || a.state !== 'new') return; a.state = 'adding'; draw(s); try { await addTask(a.text, pd(a.due), `From the ${s.K.label} on ${us(T)}${a.owner ? ', proposed by ' + a.owner : ''}`, a.owner || s.chair); a.state = 'added' } catch (e) { a.state = 'new'; note(s, 'Couldn’t add it: ' + (e.message || e), true) } draw(s) }

async function lockIn(s) {
  const L = s.lockin; if (!L || L.state !== 'new') return; L.state = 'saving'; draw(s);
  try {
    const d = pd(L.date) || addD(T, 1); const R = D.Meals || []; let row = 0;
    for (let i = 2; i < R.length; i++) { const x = R[i] || []; if (pd(x[1]) && +pd(x[1]) === +d && x[3] && x[14] !== 'Rejected') { row = i + 1; break } }
    if (row) await write(`'Meals'!D${row}`, [[L.meal]], `Food call: set ${mealDate(d)} to ${L.meal}`);
    else { row = firstEmpty('Meals'); const mon = addD(d, -((d.getDay() + 6) % 7)); await write(`'Meals'!A${row}:D${row}`, [[mealDate(mon), mealDate(d), '', L.meal]], `Food call: added ${L.meal} on ${mealDate(d)}`) }
    await write(`'Meals'!O${row}`, [['Approved']], 'Food call: approved');
    await write(`'Meals'!S${row}:T${row}`, [[L.how || '', L.cost ?? '']], `Food call: how it’s obtained and cost for ${L.meal}`);
    if (L.how && !/home|leftover|pantry|already/i.test(L.how)) await addTask(`Get food for ${L.meal}: ${L.how}`, addD(d, 0), `Locked in on the bedtime food call (${us(T)}). About $${L.cost ?? '?'}.`, s.chair);
    alog(s.chair, 'Locked in tomorrow’s food', `${L.meal}: ${L.how} (about $${L.cost ?? '?'})`, null, 'Saved to the Meal Plan', 'Bedtime food call');
    L.state = 'saved'; note(s, 'Locked in. It’s on your Meal Plan' + (L.how && !/home|leftover|pantry|already/i.test(L.how) ? ' and your to-dos.' : '.'))
  } catch (e) { L.state = 'new'; note(s, 'Couldn’t lock it in: ' + (e.message || e), true) } draw(s)
}

// ---------- window ----------
function note(s, t, bad) { const w = getWin(s.id); const m = w && w.el.querySelector('.ses-msg'); if (m) { m.textContent = t; m.classList.toggle('bad', !!bad) } }
export function showSession(s) {
  const w = openWin({ id: s.id, title: s.K.label, sub: `${s.members.join(', ')} · started ${s.started.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`, width: 1100, height: 760, onClose: () => { if (!s.ended && s.lines.length) toast('The session is still open. Return to it from the Counsel tab.') } });
  if (w.body.dataset.ready) { draw(s); return }
  w.body.dataset.ready = '1';
  w.body.innerHTML = `<div class="ses">
   <div class="ses-top"><div class="ses-seats"></div><div class="ses-ctl">${s.K.minutes ? '<span class="ses-timer pill"></span>' : ''}<label class="s"><input type="checkbox" class="ses-speak" checked> Speak aloud</label><button type="button" class="ses-stop">Stop talking</button><button type="button" class="ses-end go">End and summarise</button></div></div>
   <div class="ses-cols"><section class="ses-delib"><h3>Deliberation</h3><div class="ses-dl"></div></section><section class="ses-main"><h3>Said to you</h3><div class="ses-log" aria-live="polite"></div></section></div>
   <div class="ses-out"></div>
   <form class="ses-talk"><input type="text" class="ses-in" placeholder="Speak your will, Majesty…" aria-label="Your words"><button type="button" class="ses-mic" aria-label="Speak">🎤</button><button class="go" type="submit">Send</button><button type="button" class="ses-cont">Continue ▸</button></form>
   <p class="ses-msg s" role="status"></p></div>`;
  const B = w.body;
  B.querySelector('.ses-talk').addEventListener('submit', e => { e.preventDefault(); const i = B.querySelector('.ses-in'); const t = i.value.trim(); if (!t) return; i.value = ''; turn(s, t) });
  micButton(B.querySelector('.ses-mic'), B.querySelector('.ses-in'), t => { B.querySelector('.ses-in').value = ''; turn(s, t) });
  B.querySelector('.ses-cont').onclick = () => turn(s, '');
  B.querySelector('.ses-stop').onclick = () => voice.stop();
  B.querySelector('.ses-speak').onchange = e => { s.speak = e.target.checked; if (!s.speak) voice.stop() };
  B.querySelector('.ses-end').onclick = async () => { if (s.ended) { w.close(); live.delete(s.id); emit('sessions'); return } if (await confirmBox('End the session and write the summary? Everything said is kept in the Session archive.', 'End and summarise')) { await end(s); live.delete(s.id); emit('sessions') } };
  B.addEventListener('click', e => { const a = e.target.closest('[data-act]'); if (a) addAction(s, +a.dataset.act); const p = e.target.closest('[data-prop]'); if (p) { const x = s.proposals[+p.dataset.prop]; if (x && x.row) decideProposal(x.row, p.dataset.ok === '1').then(() => { x.state = p.dataset.ok === '1' ? 'Accepted' : 'Rejected'; draw(s) }) } if (e.target.closest('.ses-lock')) lockIn(s) });
  draw(s); emit('sessions')
}
function draw(s) {
  const w = getWin(s.id); if (!w) return; const B = w.body; const M = s.members.map(elder).filter(Boolean);
  const lastSpk = [...s.lines].reverse().find(l => l.who !== 'Glen')?.who;
  B.querySelector('.ses-seats').innerHTML = M.map(e => `<span class="seat${e.name === lastSpk ? ' on' : ''}" title="${esc(e.name)}, ${esc(e.title)}" style="--ac:${esc(e.color)}">${avatar(e, 40)}<small>${esc(e.name)}</small></span>`).join('');
  const line = l => { const e = elder(l.who); return `<div class="ln${l.who === 'Glen' ? ' me' : ''}" style="--ac:${esc(e ? e.color : '#e0a04a')}"><b>${esc(l.who)}</b> ${esc(l.text)}</div>` };
  B.querySelector('.ses-dl').innerHTML = s.delib.map(line).join('') || '<p class="hint">What the members say to each other appears here.</p>';
  const log = B.querySelector('.ses-log'); log.innerHTML = s.lines.map(line).join('') + (s.busy ? '<div class="ln typing">…</div>' : ''); log.scrollTop = log.scrollHeight;
  const dlb = B.querySelector('.ses-dl'); dlb.scrollTop = dlb.scrollHeight;
  let out = '';
  if (s.actions.length) out += `<div class="ses-box"><h3>Action items</h3>${s.actions.map((a, i) => `<div class="ses-it"><span>${esc(a.text)}${a.due ? ` <small>due ${esc(a.due)}</small>` : ''}${a.owner ? ` <small>· ${esc(a.owner)}</small>` : ''}</span>${a.state === 'added' ? '<span class="done">Added to your to-dos</span>' : `<button type="button" data-act="${i}"${a.state === 'adding' ? ' disabled' : ''}>Add to to-dos</button>`}</div>`).join('')}</div>`;
  if (s.proposals.length) out += `<div class="ses-box"><h3>Proposals waiting for you</h3>${s.proposals.map((p, i) => `<div class="ses-it"><span><b>${esc(p.who)}</b> · ${esc(p.area || '')}<br>${esc(p.proposal)}${p.measure ? `<br><small>Measure: ${esc(p.measure)}</small>` : ''}</span>${p.state === 'Proposed' ? `<span class="row"><button type="button" class="go" data-prop="${i}" data-ok="1">Approve</button><button type="button" data-prop="${i}" data-ok="0">Reject</button></span>` : `<span class="done">${esc(p.state)}</span>`}</div>`).join('')}</div>`;
  if (s.lockin) { const L = s.lockin, fb = foodBudget(); out += `<div class="ses-box lock"><h3>Tomorrow’s food</h3><p><b>${esc(L.meal)}</b>. ${esc(L.how || '')}. About $${esc(L.cost ?? '?')}${fb.left != null ? ` (you have $${fb.left} left this week)` : ''}.</p>${L.state === 'saved' ? '<span class="done">Locked in</span>' : `<button type="button" class="go ses-lock"${L.state === 'saving' ? ' disabled' : ''}>Lock it in</button>`}</div>` }
  if (s.summary) out += `<div class="ses-box"><h3>Summary</h3><p>${esc(s.summary.summary)}</p></div>`;
  B.querySelector('.ses-out').innerHTML = out;
  B.querySelector('.ses-end').textContent = s.ended ? 'Close' : 'End and summarise';
  B.querySelectorAll('.ses-talk button, .ses-in').forEach(x => x.disabled = s.ended || (s.busy && !x.classList.contains('ses-mic')))
}

addEventListener('pagehide', () => { for (const s of live.values()) if (!s.ended && s.row && s.lines.length) { try { call('Google Sheets', 'update_values', { spreadsheetId: SID, range: `'Counsel Sessions'!C${s.row}:J${s.row}`, values: [[stamp(), s.K.counsel, s.members.concat('Glen').join(', '), '', '', '', tr(s), 'Left open']] }) } catch { } } });

// ---------- archive ----------
export function archive(filter = '') {
  return (D['Counsel Sessions'] || []).map((r, i) => ({ row: i + 1, r })).filter(x => x.row > 1 && x.r[0]).map(x => { let K = null; try { K = x.r[10] ? JSON.parse(x.r[10]) : null } catch { } return { ...x, id: x.r[0], started: x.r[1], ended: x.r[2], counsel: x.r[3], who: x.r[4], subjects: x.r[5], summary: K?.summary || String(x.r[6] || '').split('\n')[0], K, transcript: x.r[8] || '', status: x.r[9] || '' } })
    .filter(x => !filter || x.counsel.toLowerCase().includes(filter.toLowerCase())).sort((a, b) => (Date.parse(b.started) || 0) - (Date.parse(a.started) || 0))
}
export function openArchived(x) {
  const w = openWin({ id: 'arch_' + x.id, title: `${x.counsel} · ${x.started}`, sub: x.who, width: 820, height: 680 });
  const subj = (x.K?.subjects || []).map(s => `<details class="sec"><summary><b>${esc(s.title)}</b> <small>${esc(s.led_by || '')}</small></summary><p>${esc(s.focus || '')}</p>${(s.details || []).length ? `<ul>${s.details.map(d => `<li>${esc(d)}</li>`).join('')}</ul>` : ''}${s.glen ? `<p><b>You:</b> ${esc(s.glen)}</p>` : ''}${(s.agreed || []).length ? `<p><b>Agreed:</b> ${esc(s.agreed.join('; '))}</p>` : ''}${(s.open || []).length ? `<p><b>Still open:</b> ${esc(s.open.join('; '))}</p>` : ''}</details>`).join('');
  w.body.innerHTML = `<p>${esc(x.summary || 'No summary.')}</p>${subj}<details class="sec" open><summary><b>Full transcript</b></summary><div class="ses-log ro">${esc(x.transcript).replace(/\n/g, '<br>')}</div></details>`
}
