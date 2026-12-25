// Everything anybody says, as a list for make.py.   node tools/voices/lines.mjs > lines.json
import * as S from '../../src/script.js';
import { NOTES } from '../../src/notes.js';
import { CORVO, ERRANTE, HER, VOICES, voiceId } from '../../src/barks.js';

const out = new Map(), seen = new Set();
const add = (lang, who, text, cast = who, style = '') => { if (typeof text !== 'string' || !/\p{L}/u.test(text.replace(/\([^)]*\)/g, '')) || typeof who !== 'string') return; const id = voiceId(lang, who, text); if (!out.has(id)) out.set(id, { id, lang, who, cast, style, text }); };
const name = (w) => (typeof w === 'string' ? w : w.en), both = (v) => (typeof v === 'string' ? { en: v, pt: v } : v);
function walk(o, read, depth = 0) {
  if (!o || typeof o !== 'object' || seen.has(o) || depth > 8) return; seen.add(o);
  if (o.speaker && o.text) { const t = both(o.text); for (const l of ['en', 'pt']) add(l, name(o.speaker), t[l], read ? 'read' : name(o.speaker)); }
  for (const v of Object.values(o)) walk(v, read, depth + 1);
}
// lines that depend on what you did are asked for in every state they can be in
const STATES = [{}, { page: 'given' }, { page: 'kept' }, { rings: true, amparo: 'rings' }, { amparo: 'promise' }];
for (const v of Object.values(S)) if (typeof v === 'function') for (const s of STATES) { try { walk(v(s)); } catch { /* not that kind */ } } else walk(v);
for (const n of NOTES) for (const t of n.lines) for (const l of ['en', 'pt']) add(l, name(n.src), t[l], 'read');
for (const [kind, lines] of Object.entries(CORVO)) for (const t of lines) for (const l of ['en', 'pt']) for (let v = 0; v < VOICES.corvo; v++) add(l, `corvo${v}`, t[l], `corvo${v}`, kind);
for (const t of ERRANTE) for (let v = 0; v < VOICES.errante; v++) add('pt', `errante${v}`, t.pt, `errante${v}`, 'errante');
for (const [kind, lines] of Object.entries(HER)) for (const t of lines) for (const l of ['en', 'pt']) add(l, 'Beatriz', t[l], 'Beatriz', kind === 'behind' ? 'fight' : kind === 'hush' || kind === 'blind' || kind === 'men' ? 'idle' : 'her');
console.log(JSON.stringify([...out.values()], null, 1));
