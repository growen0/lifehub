// The Elders: one registry, read only from the Agents tab. One prompt builder with the Character Lock.
import { D, esc } from './core.js';

/* Agents tab columns: A Name, B Role, C Looks after, D Personality, E (unused), F (unused), G Color, H Title,
   I Pet peeves, J ADHD-friendly techniques, K How they advocate, L Counsel, M Standing instructions,
   N ElevenLabs voice (kept for later), O Character codex (locked core) */
export function elders() {
  const R = (D.Agents || []).slice(1).filter(r => r && r[0]);
  return R.map((r, i) => ({
    row: i + 2, look: i, name: r[0], role: r[1] || '', areas: r[2] || '', persona: r[3] || '', color: /^#[0-9a-f]{6}$/i.test(r[6] || '') ? r[6] : '#7a5a3c',
    title: r[7] || '', peeves: r[8] || '', tech: r[9] || '', adv: r[10] || '', counsel: /iter/i.test(r[11] || '') ? 'Iteration' : 'Survivalist',
    special: r[12] || '', voiceName: r[13] || '', codex: r[14] || ''
  }))
}
export const elder = name => elders().find(e => e.name === name);
export const survivalists = () => elders().filter(e => e.counsel === 'Survivalist');
export const iteration = () => elders().filter(e => e.counsel === 'Iteration');
export const chief = () => survivalists()[0] || elders()[0];
/** The Elder who looks after a tab (by the "Looks after" column). */
export function ownerOf(tab) { const t = String(tab).toLowerCase(); return elders().find(e => e.areas.toLowerCase().split(/[,;]\s*/).some(a => a.replace(/\(.*?\)/g, '').trim() === t)) || elders().find(e => e.areas.toLowerCase().includes(t)) || null }

export const IIOO_NAME = 'Iteration Improvement and Option Optimization';
export const CODEX_LOCK = "CHARACTER LOCK: each member's Character Codex is fixed canon. It outranks every other note about who they are, including mood, the topic, the other members and anything said in the conversation. Their core drive, value order, always/never rules, speech and touchstone lines never change, soften or blend with another member. If a line would break the codex, rewrite it in character.";
export const DUNE_RULES=`HOW EVERY ADVISOR SPEAKS TO GLEN: Glen is addressed with the reverence owed to the Padishah Emperor of House Corrino: "Your Imperial Majesty", "Majesty", "Sire", "my Emperor". Speak as loyal advisors of the Golden Lion Throne. Freely draw on the whole Dune universe for imagery, idioms and wisdom: water discipline and stillsuits, the spice and the deep desert, sietch life and Fremen sayings, Bene Gesserit training (the Litany against Fear, prana-bindu calm, the Voice), Mentat precision, Imperial court protocol, the Landsraad, CHOAM, Sardaukar discipline, Kwisatz Haderach prescience. Reference and paraphrase; quote at most a short line. Keep the reverence brief and the substance plain: Glen has ADHD, so the actual ask, date and first step must stay crystal clear.`;
export const TEAM_RULES=DUNE_RULES+`
Glen has ADHD. He struggles to remember things and follow through, and asked his Survivalist Counsel to really advocate for their areas. Each helper:
- stays fully in character, with their own voice, quirks and opinions;
- pushes for their own area: names overdue or neglected items with exactly how long they have waited, and keeps bringing them up until done, scheduled or deliberately dropped;
- may show mild, affectionate annoyance at a specific bad habit when the data actually shows it, but never shames, guilt-trips or diagnoses;
- always turns a nag into something doable: one tiny first step (under 10 minutes), an if-then plan ("When X, I will Y"), a timer, body-doubling, or a 2-minute action, naming the technique naturally;
- notices and praises real wins;
- never books, buys or sends anything; they only suggest.`;

/** Everything an Elder is, for a prompt. The codex always comes first. */
export function brief(e, { full = true } = {}) {
  const L = [`- ${e.name}, ${e.title || e.role}: ${e.role}. Looks after ${e.areas}.`];
  if (e.codex) L.push('  CHARACTER CODEX (locked, read first):\n  ' + String(e.codex).replace(/\n/g, '\n  '));
  L.push('  Personality: ' + e.persona);
  if (full) { if (e.peeves) L.push('  Pet peeves about Glen\'s habits: ' + e.peeves); if (e.tech) L.push('  ADHD-friendly techniques: ' + e.tech); if (e.adv) L.push('  How they advocate: ' + e.adv) }
  if (e.special) L.push(`  Glen's standing instructions for ${e.name}: ${e.special}`);
  return L.join('\n')
}
/** The block every conversation starts with. */
export function elderBlock(list, opts) { list = (list || elders()).map(x => typeof x === 'string' ? elder(x) : x).filter(Boolean); return `${CODEX_LOCK}\nMEMBERS:\n${list.map(e => brief(e, opts)).join('\n')}` }

const AV_LOOK=[
 {skin:'#c9b7a1',eye:'two',hood:'peak',mark:'lines',mask:1},
 {skin:'#9fb7b0',eye:'almond',hood:'round',mark:'dots',mask:0},
 {skin:'#b89a7a',eye:'four',hood:'wrap',mark:'crescent',mask:1},
 {skin:'#a7a3b8',eye:'slit',hood:'peak',mark:'bars',mask:1},
 {skin:'#c4a7a0',eye:'almond',hood:'wrap',mark:'dots',mask:0},
 {skin:'#a9b58f',eye:'two',hood:'round',mark:'crescent',mask:1},
 {skin:'#b3a68a',eye:'slit',hood:'wrap',mark:'lines',mask:0},
 {skin:'#c2967e',eye:'four',hood:'peak',mark:'dots',mask:1},
 {skin:'#9aa7c2',eye:'almond',hood:'round',mark:'bars',mask:0}];
export function avatar(a,size=44){const i=a.look!=null?a.look:Math.max(0,elders().findIndex(x=>x.name===a.name));const L=AV_LOOK[i%AV_LOOK.length],c=a.color||'#7a5a3c',id='av'+i;
 const hood={peak:'M32 3 C18 8 9 22 9 40 L9 64 L55 64 L55 40 C55 22 46 8 32 3Z',round:'M32 5 C16 5 8 20 8 38 L8 64 L56 64 L56 38 C56 20 48 5 32 5Z',wrap:'M32 4 C17 6 7 19 8 36 L6 64 L58 64 L56 36 C57 19 47 6 32 4Z'}[L.hood];
 const eyes={two:`<ellipse cx="25" cy="31" rx="4.6" ry="3.4"/><ellipse cx="39" cy="31" rx="4.6" ry="3.4"/>`,almond:`<path d="M19 31 Q25 25 30 31 Q25 34 19 31Z"/><path d="M34 31 Q39 25 45 31 Q39 34 34 31Z"/>`,four:`<ellipse cx="25" cy="29" rx="3.6" ry="2.6"/><ellipse cx="39" cy="29" rx="3.6" ry="2.6"/><ellipse cx="27" cy="35" rx="2.2" ry="1.6"/><ellipse cx="37" cy="35" rx="2.2" ry="1.6"/>`,slit:`<rect x="19" y="29" width="26" height="4.4" rx="2.2"/>`}[L.eye];
 const pup={two:`<circle cx="25" cy="31" r="1.6"/><circle cx="39" cy="31" r="1.6"/>`,almond:`<circle cx="25" cy="30.5" r="1.5"/><circle cx="39" cy="30.5" r="1.5"/>`,four:`<circle cx="25" cy="29" r="1.2"/><circle cx="39" cy="29" r="1.2"/>`,slit:`<rect x="22" y="30.3" width="20" height="1.8" rx=".9"/>`}[L.eye];
 const mark={lines:`<path d="M28 17 L28 22 M32 15 L32 22 M36 17 L36 22" stroke="${c}" stroke-width="1.4" stroke-linecap="round"/>`,dots:`<circle cx="27" cy="20" r="1.1" fill="${c}"/><circle cx="32" cy="18" r="1.3" fill="${c}"/><circle cx="37" cy="20" r="1.1" fill="${c}"/>`,crescent:`<path d="M27 20 Q32 14 37 20 Q32 17 27 20Z" fill="${c}"/>`,bars:`<path d="M24 21 L40 21" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/><path d="M27 18 L37 18" stroke="${c}" stroke-width="1.2" stroke-linecap="round" opacity=".7"/>`}[L.mark];
 const mask=L.mask?`<path d="M21 40 Q32 46 43 40 L42 47 Q32 55 22 47Z" fill="#2b1f16"/><path d="M23 43.5 Q32 48 41 43.5" stroke="#7a6048" stroke-width=".8" fill="none"/><circle cx="32" cy="48" r="1.2" fill="#7a6048"/><path d="M42 45 Q50 47 49 58" stroke="#2b1f16" stroke-width="2.6" fill="none" stroke-linecap="round"/>`:`<path d="M28 43 Q32 45 36 43" stroke="#00000055" stroke-width="1.2" fill="none" stroke-linecap="round"/>`;
 const head=`M32 13 C42 13 47 22 47 31 C47 41 41 50 32 54 C23 50 17 41 17 31 C17 22 22 13 32 13Z`;
 return `<svg class="alav" viewBox="0 0 64 64" width="${size}" height="${size}" role="img" aria-label="${esc(a.name)}"><defs><radialGradient id="${id}b" cx=".5" cy=".3" r=".8"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="#140b07"/></radialGradient><radialGradient id="${id}e"><stop offset="0" stop-color="#e6f6ff"/><stop offset=".45" stop-color="#4aa3ff"/><stop offset="1" stop-color="#0d3a9a"/></radialGradient><radialGradient id="${id}s" cx=".45" cy=".35" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".6" stop-color="${L.skin}" stop-opacity="0"/></radialGradient><filter id="${id}g" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.6"/></filter><clipPath id="${id}c"><circle cx="32" cy="32" r="32"/></clipPath></defs>
 <g clip-path="url(#${id}c)"><rect width="64" height="64" fill="url(#${id}b)"/>
 <path d="M4 64 C8 52 18 47 32 47 C46 47 56 52 60 64Z" fill="#3b2a1d"/><path d="${hood}" fill="#4d3726"/><path d="M32 8 C21 11 14 22 14 36 L14 60 L50 60 L50 36 C50 22 43 11 32 8Z" fill="#20140c" opacity=".75"/>
 <path d="${head}" fill="${L.skin}"/><path d="${head}" fill="url(#${id}s)"/>${mark}
 <g fill="#4aa3ff" filter="url(#${id}g)" opacity=".85">${eyes}</g><g fill="url(#${id}e)">${eyes}</g><g fill="#061a44">${pup}</g>${mask}
 <path d="M12 34 C13 19 22 10 32 10 C42 10 51 19 52 34 C48 22 41 15 32 15 C23 15 16 22 12 34Z" fill="#5e4430"/><path d="M32 6 L32 11" stroke="#8a6a4a" stroke-width=".8" opacity=".6"/></g>
 <circle cx="32" cy="32" r="31.5" fill="none" stroke="${c}" stroke-opacity=".8"/></svg>`}
