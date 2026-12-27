// the streets as a network, two maps against each other: what has come loose, and where the way has grown long
//   node artifacts/netcheck.mjs old.bin new.bin
import fs from 'fs'; import zlib from 'zlib'; import { Ways } from '../src/city/ways.js';
const load = (f) => JSON.parse(zlib.gunzipSync(fs.readFileSync(f))), A = load(process.argv[2]), B = load(process.argv[3]), a = new Ways(A), b = new Ways(B);
const inBox = (x, z) => x > -560 && x < 810 && z > -1220 && z < 660, main = (w) => w.x.map((_, i) => i).filter((i) => w.ok(i) && inBox(w.x[i], w.z[i]));
const ma = main(a), mb = main(b); console.log('corners on the main network', ma.length, '→', mb.length);
const group = (list, r = 25) => { const g = []; for (const p of list) { const c = g.find((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < r); if (c) { c[2]++; if (p[2] > c[3]) { c[3] = p[2]; c[0] = p[0]; c[1] = p[1]; } } else g.push([p[0], p[1], 1, p[2]]); } return g.sort((p, q) => q[3] - p[3]); };
// places that were on the network and now have nothing of it within 12 m
const lost = ma.filter((i) => ![...b.around(a.x[i], a.z[i], 12)].some((j) => b.ok(j))).map((i) => [a.x[i], a.z[i], 0]);
console.log('off the network now:', group(lost).map((g) => `${g[0].toFixed(0)},${g[1].toFixed(0)} (${g[2]})`).join(' | '));
// loose bits of the new map
const loose = b.x.map((_, i) => i).filter((i) => !b.ok(i) && inBox(b.x[i], b.z[i])).map((i) => [b.x[i], b.z[i], 0]), looseA = a.x.map((_, i) => i).filter((i) => !a.ok(i) && inBox(a.x[i], a.z[i])).length; console.log('loose corners', looseA, '→', loose.length, group(loose).map((g) => `${g[0].toFixed(0)},${g[1].toFixed(0)} (${g[2]})`).join(' | '));
// neighbours that were a short walk apart and no longer are
const worse = []; for (const i of ma) { if ((a.x[i] * 7 + a.z[i] * 13 | 0) % 2) continue; const j0 = [...b.around(a.x[i], a.z[i], 8)].filter((j) => b.ok(j)); if (!j0.length) continue; const walk = (w, s, max) => { const D = new Map([[s, 0]]), q = [[0, s]]; while (q.length) { q.sort((p, r) => p[0] - r[0]); const [d, n] = q.shift(); if (d > D.get(n) || d > max) continue; for (const [m, c] of w.l[n]) { const e = d + c; if (e < (D.get(m) ?? 1e9) && e <= max) { D.set(m, e); q.push([e, m]); } } } return D; };
  const near = j0.reduce((p, j) => (Math.hypot(b.x[j] - a.x[i], b.z[j] - a.z[i]) < Math.hypot(b.x[p] - a.x[i], b.z[p] - a.z[i]) ? j : p)); const da = walk(a, i, 45), db = walk(b, near, 130); for (const [k, d] of da) { if (d < 15) continue; const to = [...b.around(a.x[k], a.z[k], 8)].filter((j) => b.ok(j)); if (!to.length) continue; const e = Math.min(...to.map((j) => db.get(j) ?? 999)); if (e > d + 40) worse.push([a.x[i], a.z[i], e - d, a.x[k], a.z[k]]); } }
const gw = []; for (const w of worse.sort((p, q) => q[2] - p[2])) if (!gw.some((q) => Math.hypot(q[0] - w[0], q[1] - w[1]) < 30 || Math.hypot(q[0] - w[3], q[1] - w[4]) < 30)) gw.push(w); console.log('longer by 40 m or more:', worse.length, gw.map((w) => `${w[0].toFixed(0)},${w[1].toFixed(0)}→${w[3].toFixed(0)},${w[4].toFixed(0)} +${w[2] > 800 ? 'far' : w[2].toFixed(0)}`).join(' | '));
