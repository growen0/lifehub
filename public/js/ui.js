// Windows (floating, movable, resizable, several at once, pop-out), voice, small UI pieces.
import { $, esc, toast, cap } from './core.js';

// ---------- floating windows ----------
const GEO = 'lh2-win'; let z = 100, n = 0; const wins = new Map();
const geo = () => { try { return JSON.parse(localStorage.getItem(GEO) || '{}') } catch { return {} } };
function keep(id, w) { const g = geo(); g[id] = { x: w.offsetLeft, y: w.offsetTop, w: w.offsetWidth, h: w.offsetHeight }; try { localStorage.setItem(GEO, JSON.stringify(g)) } catch { } }
function front(w) { w.style.zIndex = ++z; document.querySelectorAll('.win.front').forEach(x => x !== w && x.classList.remove('front')); w.classList.add('front') }
function place(id, w, W0, H0) {
  const g = geo()[id], vw = innerWidth, vh = innerHeight;
  let W = Math.min(g?.w || W0 || 900, vw - 16), H = Math.min(g?.h || H0 || 680, vh - 16);
  const off = (n++ % 6) * 28; let x = g?.x ?? Math.round((vw - W) / 2) + off, y = g?.y ?? Math.round((vh - H) / 2) + off;
  x = Math.max(8, Math.min(vw - W - 8, x)); y = Math.max(8, Math.min(vh - H - 8, y));
  Object.assign(w.style, { width: W + 'px', height: H + 'px', left: x + 'px', top: y + 'px' })
}
/** Open (or bring forward) a window. Returns {el, body, close, setTitle}. */
export function openWin({ id, title, sub = '', width, height, onClose, actions = '' }) {
  if (wins.has(id)) { const o = wins.get(id); o.el.hidden = false; front(o.el); return o }
  const w = document.createElement('section'); w.className = 'win'; w.id = 'win_' + id; w.setAttribute('role', 'dialog'); w.setAttribute('aria-label', title);
  w.innerHTML = `<header class="win-bar"><div class="win-t"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div><div class="win-a">${actions}<button type="button" class="win-min" title="Minimise">–</button><button type="button" class="win-out" title="Open in its own window">⧉</button><button type="button" class="win-x" aria-label="Close">×</button></div></header><div class="win-b"></div>`;
  document.body.append(w); place(id, w, width, height); front(w);
  const bar = w.querySelector('.win-bar'); let drag = null;
  bar.addEventListener('pointerdown', e => { if (e.target.closest('button,input,select,textarea,a,label')) return; drag = { dx: e.clientX - w.offsetLeft, dy: e.clientY - w.offsetTop }; bar.setPointerCapture(e.pointerId); e.preventDefault() });
  bar.addEventListener('pointermove', e => { if (!drag) return; w.style.left = Math.max(100 - w.offsetWidth, Math.min(innerWidth - 100, e.clientX - drag.dx)) + 'px'; w.style.top = Math.max(0, Math.min(innerHeight - 44, e.clientY - drag.dy)) + 'px' });
  bar.addEventListener('pointerup', () => { if (drag) { drag = null; keep(id, w) } });
  w.addEventListener('pointerdown', () => front(w), true);
  if (window.ResizeObserver) { let t; new ResizeObserver(() => { clearTimeout(t); t = setTimeout(() => keep(id, w), 300) }).observe(w) }
  const o = { id, el: w, body: w.querySelector('.win-b'), setTitle: (t, s) => { w.querySelector('.win-t').innerHTML = `<b>${esc(t)}</b>${s ? `<small>${esc(s)}</small>` : ''}` }, close: () => { w.remove(); wins.delete(id); onClose && onClose() } };
  w.querySelector('.win-x').onclick = o.close;
  w.querySelector('.win-min').onclick = () => { w.classList.toggle('mini'); };
  w.querySelector('.win-out').onclick = () => popOut(o, title);
  wins.set(id, o); return o
}
export const winOpen = id => wins.has(id);
export const getWin = id => wins.get(id);
function popOut(o, title) {
  let win = null; try { win = window.open('', 'lh2_' + o.id, `popup=yes,width=${o.el.offsetWidth},height=${o.el.offsetHeight}`) } catch { }
  if (!win) { toast('Claude’s viewer blocked a separate window here, so this stays inside the dashboard. You can still move and resize it.', true); return }
  const css = [...document.querySelectorAll('style')].map(x => x.textContent).join('\n');
  win.document.open(); win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style></head><body class="popped"></body></html>`); win.document.close();
  const ph = document.createElement('div'); ph.hidden = true; o.el.before(ph); win.document.body.append(win.document.adoptNode(o.el));
  const back = () => { try { const node = document.adoptNode(o.el); ph.replaceWith(node) } catch { } };
  win.addEventListener('pagehide', back)
}

// ---------- voice ----------
const V_MSG = {
  none: 'Reading aloud isn’t available in this view. It works in Chrome or Edge on claude.ai, not in Safari, Firefox, the phone apps or a popped-out window.',
  not_granted: 'Reading aloud is turned off for this page. Turn it back on in the page’s Permissions menu, then tap Try again.',
  no_gesture: 'Tap anywhere on the page so the Elders can speak.', busy: 'Waiting for the microphone to finish…',
  rate_limited: 'Too much speech for now. Try again in a minute.', unavailable: 'Reading aloud isn’t available right now. Try again shortly.',
  upstream_error: 'The speech service failed on that line. Tap Try again.', invalid_argument: 'That line could not be read aloud.'
};
function chip(state, msg, retry) {
  let c = $('vChip'); if (!c) { c = document.createElement('div'); c.id = 'vChip'; c.setAttribute('role', 'status'); document.body.append(c) }
  if (state === 'idle' && !msg) { c.hidden = true; return } c.hidden = false; c.className = 'vchip' + (msg ? ' warn' : '');
  c.innerHTML = msg ? `<span>🔈 ${esc(msg)}</span>${retry ? '<button type="button" data-vretry>Try again</button>' : ''}<button type="button" data-vx aria-label="Dismiss">×</button>` : `<span>🔊 Speaking…</span><button type="button" data-vstop>Stop</button>`
}
const clean = x => String(x ?? '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_`#>|~]+/g, '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 1990);
export const voice = (() => {
  let active = false, pending = null, last = '', hooked = false;
  const t = () => cap.tts;
  const hook = () => { if (hooked || !t()) return; hooked = true; try { t().onState(({ state, reason }) => { active = state !== 'idle'; if (active) chip(state); else if (reason && V_MSG[reason] && reason !== 'replaced') chip('idle', V_MSG[reason], true); else if (!pending) chip('idle') }) } catch { } };
  const isActive = () => { try { return t().active ? t().active() : active } catch { return active } };
  async function run(lines) {
    lines = lines.filter(l => l.text).slice(0, 100); if (!lines.length) return;
    if (!t()) { last = 'none'; chip('idle', V_MSG.none, false); return } hook();
    for (let k = 0; k < 8; k++) {
      try { const r = await ((isActive() && t().add) ? t().add(lines) : t().speak(lines)); pending = null; return r }
      catch (e) {
        const c = e && e.code;
        if (c === 'busy') { chip('idle', V_MSG.busy, false); await new Promise(r => setTimeout(r, 1200)); continue }
        if (c === 'rate_limited' && k < 3) { await new Promise(r => setTimeout(r, Math.min(8000, e.retryAfterMs || 2500))); continue }
        if (c === 'stopped') return;
        last = c || String(e && e.message || e);
        if (V_MSG[c]) { pending = lines; chip('idle', V_MSG[c], c !== 'no_gesture') } else chip('idle', 'Couldn’t read aloud: ' + (e && e.message || c), true);
        return
      }
    }
  }
  const replay = () => { if (!pending) return; const L = pending; pending = null; chip('idle'); run(L) };
  document.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('#vChip')) return; if (pending && last === 'no_gesture') replay() }, true);
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('#vChip button'); if (!b) return;
    if (b.hasAttribute('data-vstop')) { try { t() && t().stop() } catch { } pending = null; chip('idle') } else if (b.hasAttribute('data-vretry')) replay(); else { pending = null; chip('idle') }
  });
  return {
    /** Speak one text or a list of {who?, text}. Queues behind anything already speaking. */
    say: x => run((Array.isArray(x) ? x : [x]).map(l => typeof l === 'string' ? { text: clean(l), language: 'en' } : { text: clean(l.text), language: 'en' })),
    stop: () => { pending = null; chip('idle'); try { t() && t().stop().catch(() => { }) } catch { } },
    get available() { return !!t() }
  }
})();

// ---------- microphone ----------
/** Attach dictation to a button: fills `input` while listening, calls onDone(text) when finished. */
export function micButton(btn, input, onDone) {
  let heard = '', mine = false;
  const d = () => cap.dict;
  btn.addEventListener('click', async () => {
    if (!d()) { toast('Speaking needs this page open in Chrome or Edge on claude.ai.', true); return }
    if (btn.classList.contains('live')) { d().stop().catch(() => { }); return }
    voice.stop(); heard = ''; mine = true; activeMic = { partial: ({ text }) => input.value = (heard + ' ' + text).trim(), final: ({ text }) => { heard = (heard + ' ' + text).trim(); input.value = heard }, state: ({ state }) => { const on = state === 'listening'; btn.classList.toggle('live', on); if (!on && mine) { mine = false; activeMic = null; const t = heard.trim(); heard = ''; if (t) onDone(t) } } };
    try { await d().start() } catch (e) { activeMic = null; toast('The microphone didn’t start: ' + (e.message || e.code || e), true) }
  })
}
let activeMic = null, micHooked = false;
export function hookMic() { if (micHooked || !cap.dict) return; micHooked = true; cap.dict.onPartial(e => activeMic && activeMic.partial(e)); cap.dict.onFinal(e => activeMic && activeMic.final(e)); cap.dict.onState(e => activeMic && activeMic.state(e)) }

// ---------- small pieces ----------
export const pill = (txt, kind = '') => `<span class="pill ${kind}">${esc(txt)}</span>`;
export const empty = txt => `<p class="hint">${esc(txt)}</p>`;
