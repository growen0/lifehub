// Elder Manuscript: who each Elder is. The single place to edit an Elder.
import { $, D, esc, write, call, SID, toast, alog, colL } from '../core.js';
import { elders, elder, avatar, IIOO_NAME } from '../elders.js';
import { openWin, getWin } from '../ui.js';

export const id = 'manuscript', label = 'Elder Manuscript';
const HB = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
// [label, column, key, rows]
const F = {
  codex: [['Character codex', 'O', 'codex', 12]],
  core: [['Life responsibility', 'B', 'role', 2], ['Looks after (sheet tabs)', 'C', 'areas', 2], ['How they advocate for their area', 'K', 'adv', 4]],
  pers: [['Personality', 'D', 'persona', 6], ['Pet peeves about your habits', 'I', 'peeves', 4], ['ADHD-friendly techniques', 'J', 'tech', 5]],
  adv: [['Standing instructions (added to every conversation)', 'M', 'special', 4]]
};
const HEAD = { O: 'Character codex (locked core)', M: 'Standing instructions' };

export function mount(el) {
  el.innerHTML = `<section class="card"><h2>Elder Manuscript</h2><p class="rule">All reasoning, wording, ideas, plans and communications of any kind, inside and outside this system, are documented.</p><div id="memList"></div></section>`;
  el.addEventListener('click', e => { const b = e.target.closest('[data-mem]'); if (b) openMem(b.dataset.mem) })
}
export function render() {
  const box = $('memList'); if (!box) return; const E = elders();
  const tbl = (L, t) => `<div class="memg"><h3>${esc(t)}</h3><table class="memt"><thead><tr><th>Agent name</th><th>Agent title</th><th>Agent life responsibility</th><th><span class="sr">Details</span></th></tr></thead><tbody>${L.map(a => `<tr><td><span class="nm">${avatar(a, 34)}<b>${esc(a.name)}</b></span></td><td class="ttl">${esc(a.title)}</td><td>${esc(a.role)}</td><td><button type="button" class="hb" data-mem="${esc(a.name)}" aria-label="Open ${esc(a.name)}’s manuscript">${HB}</button></td></tr>`).join('')}</tbody></table></div>`;
  box.innerHTML = E.length ? tbl(E.filter(a => a.counsel === 'Survivalist'), 'The Survivalist Counsel') + tbl(E.filter(a => a.counsel === 'Iteration'), IIOO_NAME) : '<p class="hint">The Elders load from the Agents tab of your sheet.</p>';
  for (const a of E) if (getWin('mem_' + a.name)) draw(a.name)
}
function openMem(name) { const a = elder(name); if (!a) return; const w = openWin({ id: 'mem_' + name, title: a.name, sub: a.title, width: 880, height: 760 }); if (!w.body.dataset.ready) { w.body.dataset.ready = '1'; w.body.addEventListener('change', e => onChange(name, e)); w.body.addEventListener('click', e => { const p = e.target.closest('[data-pair]'); if (p) { w.body.querySelectorAll('[data-pair]').forEach(x => x.classList.toggle('on', x === p)); w.body.querySelector('.relx').innerHTML = relHtml(name, p.dataset.pair) } }) } draw(name) }
function draw(name) {
  const a = elder(name), w = getWin('mem_' + name); if (!a || !w) return;
  const fld = L => L.map(([l, c, k, r]) => `<label for="mf_${esc(name)}_${c}">${esc(l)}</label><textarea id="mf_${esc(name)}_${c}" data-col="${c}" rows="${r}">${esc(a[k] || '')}</textarea>`).join('');
  w.body.innerHTML = `<div class="memhd" style="--ac:${esc(a.color)}">${avatar(a, 56)}<div><b>${esc(a.name)}</b><small>${esc(a.title)}</small></div></div>
  <details class="sec" open><summary>Character codex (locked core)</summary><div class="memf">${fld(F.codex)}</div><p class="s">Read before anything else in every conversation and ranked above every other instruction about who ${esc(a.name)} is, so their character never drifts.</p></details>
  <details class="sec" open><summary>Conversations with other members</summary>${relPick(name)}<div class="relx"></div></details>
  <details class="sec" open><summary>Core direction</summary><div class="memf">${fld(F.core)}</div></details>
  <details class="sec"><summary>Personality</summary><div class="memf">${fld(F.pers)}</div></details>
  <details class="sec"><summary>Settings</summary><div class="memf"><label for="mf_${esc(name)}_H">Title</label><input id="mf_${esc(name)}_H" data-col="H" value="${esc(a.title)}"><label for="mf_${esc(name)}_G">Colour</label><input id="mf_${esc(name)}_G" data-col="G" type="color" value="${esc(a.color)}"><label for="mf_${esc(name)}_L">Counsel</label><select id="mf_${esc(name)}_L" data-col="L">${['Survivalist', 'Iteration'].map(v => `<option${a.counsel === v ? ' selected' : ''}>${v}</option>`).join('')}</select></div></details>
  <details class="sec"><summary>Advanced</summary><div class="memf">${fld(F.adv)}</div></details>
  <p class="s memmsg" role="status"></p>`
}
async function onChange(name, e) {
  const t = e.target.closest('[data-col]'); if (!t) return; const a = elder(name); if (!a) return; const col = t.dataset.col; const m = getWin('mem_' + name).body.querySelector('.memmsg');
  m.textContent = 'Saving…';
  try {
    if (HEAD[col] && !((D.Agents || [])[0] || [])[col.charCodeAt(0) - 65]) await call('Google Sheets', 'update_values', { spreadsheetId: SID, range: `'Agents'!${col}1`, values: [[HEAD[col]]] });
    await write(`'Agents'!${col}${a.row}`, [[t.value]], `Updated ${a.name}: ${t.labels?.[0]?.textContent || col}`);
    alog(a.name, 'Profile changed by Glen', `${t.labels?.[0]?.textContent || col}: ${String(t.value).slice(0, 300)}`, null, 'Saved', 'Elder Manuscript'); m.textContent = 'Saved.'
  } catch (er) { m.textContent = 'Couldn’t save: ' + (er.message || er) }
}

// ---------- relational view: who talks with whom, from every saved session ----------
function transcripts() { return (D['Counsel Sessions'] || []).slice(1).filter(r => r && r[8]).map(r => ({ when: r[1], counsel: r[3], lines: String(r[8]).split('\n').map(l => { const m = l.match(/^([A-Z][a-z]+)(?: \[[^\]]*\])?:\s*(.*)$/); return m ? { who: m[1], text: m[2] } : null }).filter(Boolean) })) }
function pairs(name) {
  const out = {};
  for (const t of transcripts()) for (let i = 1; i < t.lines.length; i++) { const a = t.lines[i - 1], b = t.lines[i]; let other = null; if (a.who === name && b.who !== name && b.who !== 'Glen') other = b.who; else if (b.who === name && a.who !== name && a.who !== 'Glen') other = a.who; if (!other) continue; (out[other] = out[other] || []).push({ when: t.when, counsel: t.counsel, a, b }) }
  return out
}
function relPick(name) { const P = pairs(name); const E = elders().filter(e => e.name !== name); return `<p class="s">Who ${esc(name)} talks with, how often, and exactly what was said, from every saved session. Tap a member.</p><div class="relp">${E.map(e => `<button type="button" class="relb${P[e.name] ? '' : ' none'}" data-pair="${esc(e.name)}" style="--ac:${esc(e.color)}">${avatar(e, 26)}<b>${esc(e.name)}</b><small>${(P[e.name] || []).length} exchange${(P[e.name] || []).length === 1 ? '' : 's'}</small></button>`).join('')}</div>` }
function relHtml(name, other) { const L = (pairs(name)[other] || []).slice(-30).reverse(); return L.length ? L.map(x => `<div class="relx1"><small>${esc(x.counsel)} · ${esc(x.when)}</small><div><b>${esc(x.a.who)}</b>: ${esc(x.a.text)}</div><div><b>${esc(x.b.who)}</b>: ${esc(x.b.text)}</div></div>`).join('') : `<p class="hint">${esc(name)} and ${esc(other)} haven’t spoken directly yet.</p>` }
