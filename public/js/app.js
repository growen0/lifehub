// Life Hub v2: start-up, tabs, header, refresh.
import { $, T, esc, cap, initCaps, loadAll, sync, conn, on, flushLogs, toast } from './core.js';
import { hookMic } from './ui.js';
import * as home from './views/home.js';
import * as counsel from './views/counsel.js';
import * as manuscript from './views/manuscript.js';

const OLD = 'https://claude.ai/artifact/3NtV3UEL7yJwAovHDEQfqH';
const later = (id, label, phase) => ({ id, label, mount: el => { el.innerHTML = `<section class="card"><h2>${esc(label)}</h2><p>This tab is being rebuilt (phase ${phase}). Until then, use it on your <a href="${OLD}" target="_blank" rel="noopener">current dashboard</a>, which keeps working.</p></section>` }, render() { } });
const VIEWS = [home, later('meals', 'Meal Plan', 2), later('people', 'People', 3), later('checkin', 'Check-in', 2), counsel, later('life', 'My life', 2), later('conv', 'Conversations', 3), later('log', 'Log', 3), later('settings', 'Settings', 3), manuscript];
const mounted = new Set(); let cur = null;

function shell() {
  $('today').textContent = T.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const h = new Date().getHours(); $('hello').textContent = (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + ', Glen';
  $('tabs').innerHTML = VIEWS.map(v => `<a href="#${v.id}" data-tab="${v.id}">${esc(v.label)}<span class="badge" data-badge="${v.id}" hidden></span></a>`).join('');
  $('views').innerHTML = VIEWS.map(v => `<div id="v_${v.id}" class="view" hidden></div>`).join('');
  addEventListener('hashchange', route);
  $('refresh').onclick = () => refresh(true)
}
function route() {
  const id = (location.hash || '#home').slice(1); const v = VIEWS.find(x => x.id === id) || VIEWS[0]; cur = v;
  for (const x of VIEWS) { $('v_' + x.id).hidden = x !== v; document.querySelector(`[data-tab="${x.id}"]`).toggleAttribute('aria-current', x === v) }
  if (!mounted.has(v.id)) { mounted.add(v.id); v.mount($('v_' + v.id)) }
  try { v.render() } catch (e) { console.error(v.id, e) }
}
function renderAll() { for (const v of VIEWS) if (mounted.has(v.id) && !$('v_' + v.id).hidden) { try { v.render() } catch (e) { console.error(v.id, e) } } badges() }
function badges() { const n = counsel.badge ? counsel.badge() : 0; const b = document.querySelector('[data-badge="counsel"]'); if (b) { b.hidden = !n; b.textContent = n } }

const SERVERS = ['Google Sheets', 'Asana', 'Google Calendar', 'Claude Code Remote'];
function drawConn() { $('conn').innerHTML = SERVERS.map(s => { const c = conn[s]; return `<span class="pill" title="${esc(c ? (c.ok ? 'Working' : c.err) : 'Not checked yet')}"><span class="dot ${c ? (c.ok ? 'ok' : 'bad') : ''}"></span>${esc(s.replace('Google ', ''))}</span>` }).join('') }

const REFRESH = 5 * 6e4; let next = 0;
async function refresh(manual) { if (!cap.mcp) return; $('syncTxt').textContent = 'Syncing…'; await loadAll(); next = Date.now() + REFRESH; if (manual && sync.err) toast('Couldn’t refresh: ' + sync.err, true) }
function tick() { if (!cap.mcp) return; const left = Math.max(0, next - Date.now()); $('syncTxt').innerHTML = sync.busy ? 'Syncing…' : `${sync.at ? 'Up to date as of ' + sync.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'Not synced yet'} · next in <b>${Math.floor(left / 6e4)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}</b>`; if (!left && !sync.busy && document.visibilityState === 'visible') refresh() }

(async () => {
  shell(); route();
  on('data', renderAll); on('changed', () => { badges() }); on('conn', drawConn); on('sync', tick); drawConn();
  await initCaps(); hookMic();
  if (!cap.mcp) { $('syncTxt').textContent = 'Open this page in Claude (signed in, with Google Sheets and Asana connected) to see your data.'; renderAll(); return }
  await refresh(); setInterval(tick, 1000); setInterval(flushLogs, 30000)
})();
