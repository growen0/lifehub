// Counsel: every live conversation with the Elders in one place, the approval queue, and the archive.
import { $, D, esc, toast, on } from '../core.js';
import { elders, survivalists, iteration, avatar, IIOO_NAME } from '../elders.js';
import { KINDS, openSession, liveSessions, showSession, decideProposal, archive, openArchived } from '../session.js';

export const id = 'counsel', label = 'Counsel';
let filt = '';
export function mount(el) {
  el.innerHTML = `
  <section class="card"><h2>Convene</h2><p class="s">Every conversation is saved word for word in the Session archive below, with a summary.</p>
   <div class="conv">
    ${[['meeting', 'Weekly meeting', 'The Survivalist Counsel reports on every area and sets three priorities.', () => survivalists()],
      ['elders', 'Speak with the Elders', 'All nine at once. You see their deliberation, then their answer.', () => elders()],
      ['iteration', 'Iteration review', `The ${IIOO_NAME} counsel inspects the system and proposes improvements for your approval.`, () => iteration()],
      ['food', 'Bedtime food call', 'Imhara confers with Oruna and Qadrel, then settles tomorrow’s food with you in 15 minutes.', () => ['Imhara', 'Oruna', 'Qadrel'].map(n => elders().find(e => e.name === n)).filter(Boolean)]]
      .map(([k, t, d, m]) => `<article class="convc" data-kind="${k}"><div class="faces">${m().map(e => avatar(e, 30)).join('')}</div><h3>${esc(t)}</h3><p class="s">${esc(d)}</p><button type="button" class="go" data-open="${k}">Begin</button></article>`).join('')}
   </div><div id="liveList"></div></section>
  <section class="card"><div class="row between"><h2>Waiting for your approval</h2><span class="s" id="apprN"></span></div><div id="apprList"></div></section>
  <section class="card"><div class="row between"><h2>Session archive</h2><label class="s">Show <select id="archF"><option value="">All sessions</option><option>Survivalist Counsel</option><option>Elder Council</option><option>${esc(IIOO_NAME)}</option><option>Bedtime food call</option></select></label></div><div id="archList"></div></section>`;
  el.addEventListener('click', async e => {
    const o = e.target.closest('[data-open]'); if (o) { if (!(D.Agents || []).length) { toast('The Elders load from your sheet. Open this page in Claude.', true); return } openSession(o.dataset.open); return }
    const r = e.target.closest('[data-return]'); if (r) { const s = liveSessions().find(x => x.id === r.dataset.return); if (s) showSession(s); return }
    const a = e.target.closest('[data-appr]'); if (a) { a.disabled = true; try { await decideProposal(+a.dataset.appr, a.dataset.ok === '1'); drawAppr() } catch (er) { toast('Couldn’t save: ' + (er.message || er), true); a.disabled = false } return }
    const h = e.target.closest('[data-arch]'); if (h) { const x = archive().find(y => y.id === h.dataset.arch); if (x) openArchived(x) }
  });
  $('archF').onchange = e => { filt = e.target.value; drawArch() };
  on('sessions', drawLive)
}
export function render() { drawLive(); drawAppr(); drawArch() }
export const badge = () => (D.Improvements || []).slice(1).filter(r => r[4] && /^proposed$/i.test(r[7] || '')).length;

function drawLive() { const box = $('liveList'); if (!box) return; const L = liveSessions(); box.innerHTML = L.length ? `<div class="live">${L.map(s => `<button type="button" class="go" data-return="${esc(s.id)}">Return to the ${esc(s.K.label)}${s.ended ? ' (ended)' : ''}</button>`).join('')}</div>` : '' }
function drawAppr() {
  const box = $('apprList'); if (!box) return; const P = (D.Improvements || []).map((r, i) => ({ r, row: i + 1 })).slice(1).filter(x => x.r[4] && /^proposed$/i.test(x.r[7] || ''));
  $('apprN').textContent = P.length ? `${P.length} waiting` : '';
  box.innerHTML = P.length ? P.map(x => { const e = elders().find(y => y.name === x.r[1]); return `<article class="appr" style="--ac:${esc(e ? e.color : '#e0a04a')}">${e ? avatar(e, 36) : ''}<div><b>${esc(x.r[1])}</b> · <span class="s">${esc(x.r[2])} · ${esc(x.r[0])} · impact ${esc(x.r[5] || '?')}, effort ${esc(x.r[6] || '?')}</span><p>${esc(x.r[4])}</p>${x.r[3] ? `<p class="s">Found: ${esc(x.r[3])}</p>` : ''}${x.r[8] ? `<p class="s">Measure: ${esc(x.r[8])}</p>` : ''}${x.r[9] ? `<p class="s">${esc(x.r[9])}</p>` : ''}</div><div class="col"><button type="button" class="go" data-appr="${x.row}" data-ok="1">Approve</button><button type="button" data-appr="${x.row}" data-ok="0">Reject</button></div></article>` }).join('') : '<p class="hint">Nothing is waiting for you.</p>'
}
function drawArch() {
  const box = $('archList'); if (!box) return; const A = archive(filt);
  box.innerHTML = A.length ? `<div class="arch">${A.slice(0, 60).map(x => `<button type="button" class="archc" data-arch="${esc(x.id)}"><span class="s">${esc(x.started)} · ${esc(x.counsel)} · ${esc(x.status)}</span><b>${esc(x.subjects ? String(x.subjects).split(';')[0] : 'No subjects recorded')}</b><span>${esc(String(x.summary || '').slice(0, 220))}</span></button>`).join('')}</div>` : '<p class="hint">No sessions yet.</p>'
}
