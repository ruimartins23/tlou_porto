// Builds the game's people from the MakeHuman base mesh and its CC0 clothes, hair and skins.
//   node tools/people.mjs <folder with base.obj, default.mhskel, ... and assets/> [ids...]
// Each person becomes one skinned mesh (public/people/<id>.bin), one colour atlas and one
// normal atlas, so a body on screen is a single draw call however it is dressed.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const [SRC, ...only] = process.argv.slice(2);
const OUT = path.resolve('public/people');
const A = path.join(SRC, 'assets');

// body: targets and their weights. tall: metres. Everything else is a folder in assets/.
export const CAST = {
  man1:    { body: { 'male-young': 1 }, tall: 1.77, skin: 'young_caucasian_male', wear: ['male_casualsuit01', 'shoes04'], hair: 'short02', brow: 'eyebrow001', dye: '#8a7460' },
  man2:    { body: { 'male-young': 0.5, 'male-old': 0.5 }, tall: 1.73, skin: 'middleage_caucasian_male', wear: ['male_worksuit01', 'shoes03'], hair: 'short04', brow: 'eyebrow006' },
  man3:    { body: { 'male-young': 0.8, 'male-old': 0.2 }, tall: 1.80, skin: 'middleage_caucasian_male', wear: ['male_elegantsuit01', 'shoes02'], hair: 'short03', brow: 'eyebrow008', dye: '#6b5a50' },
  man4:    { body: { 'male-old': 1 }, tall: 1.70, skin: 'old_caucasian_male', wear: ['male_casualsuit06', 'shoes05'], hair: 'short01', brow: 'eyebrow009', plain: { color: '#8c8472', boxes: [[0, 0, 1024, 435]] } },
  man5:    { body: { 'male-young': 0.9, 'male-old': 0.1 }, tall: 1.79, skin: 'young_caucasian_male', wear: ['male_casualsuit05', 'shoes03'], hair: 'short01', brow: 'eyebrow010' },
  man6:    { body: { 'male-young': 0.7, 'male-old': 0.3 }, tall: 1.76, skin: 'middleage_caucasian_male', wear: ['male_casualsuit03', 'shoes04'], hair: 'short04', brow: 'eyebrow006' },
  woman1:  { body: { 'female-young': 1 }, tall: 1.66, skin: 'young_caucasian_female', wear: ['female_casualsuit01', 'shoes01'], hair: 'ponytail01', brow: 'eyebrow001', dye: '#8d7a6a',
    // the sportswear print goes: plain cloth over the badge, then one faded wool colour
    patch: [[813, 235, 96, 625, 235]], plain: { color: '#6a6254', boxes: [[0, 0, 1024, 440], [720, 560, 1024, 900]] } },
  woman2:  { body: { 'female-young': 0.6, 'female-old': 0.4 }, tall: 1.63, skin: 'middleage_caucasian_female', wear: ['male_casualsuit03', 'shoes03'], hair: 'bob01', brow: 'eyebrow001' },
  amelia:  { body: { 'female-old': 0.9, 'female-young': 0.1 }, tall: 1.62, skin: 'old_caucasian_female', wear: ['male_casualsuit06', 'shoes02'], hair: 'short02', brow: 'eyebrow001', dye: '#dcd7ce', lift: 3, plain: { color: '#5d6a63', boxes: [[0, 0, 1024, 435]] } },
  amparo:  { body: { 'female-old': 1 }, tall: 1.55, skin: 'old_caucasian_female', wear: ['male_casualsuit03', 'shoes02'], hair: 'braid01', brow: 'eyebrow001', dye: '#d6d1c8', lift: 5.5 },
  beatriz: { body: { 'female-child': 0.75, 'female-young': 0.25 }, tall: 1.42, skin: 'young_caucasian_female', wear: ['male_casualsuit05', 'shoes04'], hair: 'braid01', brow: 'eyebrow001', dye: '#8b6a50', lift: 3.4 },
};

// the bones the game animates, each with the MakeHuman bone whose head it takes
const BONES = [['hips', null, 'root'], ['spine', 'hips', 'spine04'], ['chest', 'spine', 'spine02'], ['neck', 'chest', 'neck01'], ['head', 'neck', 'head'], ['jaw', 'head', 'jaw']];
for (const s of ['L', 'R']) BONES.push([`clav.${s}`, 'chest', `clavicle.${s}`], [`arm.${s}`, `clav.${s}`, `upperarm01.${s}`], [`fore.${s}`, `arm.${s}`, `lowerarm01.${s}`], [`hand.${s}`, `fore.${s}`, `wrist.${s}`],
  [`grip.${s}`, `hand.${s}`, `finger3-1.${s}`], [`tips.${s}`, `grip.${s}`, `finger3-2.${s}`], [`thumb.${s}`, `hand.${s}`, `finger1-1.${s}`],
  [`thigh.${s}`, 'hips', `upperleg01.${s}`], [`shin.${s}`, `thigh.${s}`, `lowerleg01.${s}`], [`foot.${s}`, `shin.${s}`, `foot.${s}`], [`toe.${s}`, `foot.${s}`, `toe1-1.${s}`]);
const idx = Object.fromEntries(BONES.map(([n], i) => [n, i]));

const lines = (f) => fs.readFileSync(f, 'utf8').split('\n');
function obj(file, group) {
  const v = [], t = [], f = []; let on = !group;
  for (const l of lines(file)) {
    if (l.startsWith('v ')) v.push(l.trim().split(/\s+/).slice(1, 4).map(Number));
    else if (l.startsWith('vt ')) t.push(l.trim().split(/\s+/).slice(1, 3).map(Number));
    else if (l.startsWith('g ') && group) on = l.slice(2).trim() === group;
    else if (l.startsWith('f ') && on) f.push(l.trim().split(/\s+/).slice(1).map((c) => c.split('/').slice(0, 2).map((n) => (n ? +n - 1 : 0))));
  }
  return { v, t, f };
}
const BASE = obj(path.join(SRC, 'base.obj'), 'body');
const TARGETS = {};
const target = (n) => (TARGETS[n] ??= lines(path.join(SRC, `caucasian-${n}.target`)).filter((l) => l && l[0] !== '#').map((l) => l.trim().split(/\s+/).map(Number)));

const skel = JSON.parse(fs.readFileSync(path.join(SRC, 'default.mhskel'), 'utf8'));
const weights = JSON.parse(fs.readFileSync(path.join(SRC, 'default_weights.mhw'), 'utf8')).weights;
const owner = (bone) => {
  const s = bone.endsWith('.R') ? 'R' : 'L';
  if (/^finger1-/.test(bone)) return idx[`thumb.${s}`];
  if (/^finger[2-5]-1/.test(bone)) return idx[`grip.${s}`];
  if (/^finger[2-5]-/.test(bone)) return idx[`tips.${s}`];
  if (/^toe/.test(bone)) return idx[`toe.${s}`];
  if (/^spine0[1-3]$/.test(bone)) return idx.chest;
  for (let b = bone; b; b = skel.bones[b]?.parent) { const i = BONES.findIndex((k) => k[2] === b); if (i >= 0) return i; }
  return 0;
};
const W = Array.from({ length: BASE.v.length }, () => new Map());
for (const [bone, list] of Object.entries(weights)) { const o = owner(bone); for (const [v, w] of list) W[v].set(o, (W[v].get(o) || 0) + w); }

function garment(dir, name, P) {
  const file = path.join(dir, name + '.mhclo'), o = { ref: [], gone: new Set(), scale: [1, 1, 1] };
  let mode = '';
  const dist = (l, ax) => { const [, a, b, d] = l.split(/\s+/); return Math.abs(P[+a][ax] - P[+b][ax]) / +d; };
  for (let l of lines(file)) {
    l = l.trim(); if (!l || l[0] === '#') continue;
    if (l.startsWith('x_scale')) o.scale[0] = dist(l, 0); else if (l.startsWith('y_scale')) o.scale[1] = dist(l, 1); else if (l.startsWith('z_scale')) o.scale[2] = dist(l, 2);
    else if (l.startsWith('obj_file')) o.obj = l.split(/\s+/)[1];
    else if (l.startsWith('verts')) mode = 'verts'; else if (l.startsWith('delete_verts')) mode = 'gone';
    else if (/^[a-z]/i.test(l)) continue;                 // some files carry a material line mid-list
    else if (mode === 'verts') o.ref.push(l.split(/\s+/).map(Number));
    else if (mode === 'gone') {
      const k = l.split(/\s+/);
      for (let i = 0; i < k.length; i++) { if (k[i + 1] === '-') { for (let v = +k[i]; v <= +k[i + 2]; v++) o.gone.add(v); i += 2; } else o.gone.add(+k[i]); }
    }
  }
  const m = obj(path.join(dir, o.obj)), v = [], w = [];
  for (const r of o.ref) {
    if (r.length < 6) { v.push([...P[r[0]]]); w.push(W[r[0]]); continue; }
    const [a, b, c, x, y, z, dx, dy, dz] = r;
    v.push([0, 1, 2].map((k) => P[a][k] * x + P[b][k] * y + P[c][k] * z + [dx, dy, dz][k] * o.scale[k]));
    const mix = new Map(); for (const [i, q] of [[a, x], [b, y], [c, z]]) for (const [bn, k] of W[i]) mix.set(bn, (mix.get(bn) || 0) + k * Math.max(0, q));
    w.push(mix);
  }
  return { v, w, t: m.t, f: m.f, gone: o.gone };
}
const png = (d, re, not = /_normal|_ao|spec|bump|thumb/) => { const f = fs.readdirSync(d).find((x) => re.test(x) && !not.test(x)); return f ? path.join(d, f) : null; };

// where each layer sits in the atlas, in 1/2048ths from the top left: x, y, size
const SLOT = { skin: [0, 0, 1024], wear: [1024, 0, 1024], hair: [0, 1024, 1024], shoes: [1024, 1024, 512], hat: [1536, 1024, 512], eyes: [1024, 1536, 256], brow: [1280, 1536, 256] };

// A braid modelled on a bare back goes through a jacket: push each row of it out until it lies on the cloth.
function drape(hair, cloth) {
  const ROW = 0.15, top = Math.max(...cloth.map((v) => v[1])) + 0.3, rows = [];
  for (const v of hair) if (v[1] < top) { const r = Math.floor((top - v[1]) / ROW); (rows[r] ||= []).push(v); }
  const need = Array.from(rows, (row) => {
    if (!row) return 0;
    const back = row.filter((v) => v[2] < 0 && Math.abs(v[0]) < 0.45); if (!back.length) return 0;
    const y = back[0][1], near = cloth.filter((v) => v[2] < 0 && Math.abs(v[0]) < 0.6 && Math.abs(v[1] - y) < 0.35); if (!near.length) return 0;
    return Math.max(0, Math.max(...back.map((v) => v[2])) - Math.min(...near.map((v) => v[2])) + 0.03);
  });
  const soft = need.map((_, i) => { let k = 0, w = 0; for (let j = -3; j <= 3; j++) if (need[i + j] !== undefined) { const q = 4 - Math.abs(j); k += need[i + j] * q; w += q; } return Math.max(need[i], k / w); });
  for (const v of hair) if (v[1] < top && v[2] < 0 && Math.abs(v[0]) < 0.45) { const r = (top - v[1]) / ROW, i = Math.floor(r), f = r - i; v[2] -= soft[i] * (1 - f) + (soft[i + 1] ?? soft[i]) * f; }
  console.log('   braid pushed out by up to', (Math.max(...soft) * 10).toFixed(1), 'cm');
}

function build(id, c) {
  const P = BASE.v.map((v) => [...v]);
  for (const [t, k] of Object.entries(c.body)) for (const [i, x, y, z] of target(t)) { P[i][0] += x * k; P[i][1] += y * k; P[i][2] += z * k; }
  const layers = [], tex = {};
  const gone = new Set();
  for (const w of c.wear) {
    const d = path.join(A, 'clothes', w), g = garment(d, w, P);
    for (const v of g.gone) gone.add(v);
    const slot = w.startsWith('shoes') ? 'shoes' : w.startsWith('fedora') ? 'hat' : 'wear';
    layers.push({ slot, ...g }); tex[slot] = [png(d, /diffuse.*\.png$/), png(d, /normal.*\.png$/, /ao/), png(d, /_ao\.png$/, /normal/)];
  }
  if (c.hair) { const d = path.join(A, 'hair', c.hair); layers.push({ slot: 'hair', ...garment(d, c.hair, P) }); tex.hair = [png(d, /diffuse.*\.png$/)]; }
  if (c.hair?.startsWith('braid')) drape(layers.at(-1).v, layers.filter((l) => l.slot === 'wear').flatMap((l) => l.v));
  { const d = path.join(A, 'eyes'); layers.push({ slot: 'eyes', ...garment(path.join(d, 'low-poly'), 'low-poly', P) }); tex.eyes = [png(path.join(d, 'materials'), /^brown_eye\.png$/) || png(path.join(d, 'materials'), /\.png$/)]; }
  { const d = path.join(A, 'eyebrows', c.brow); layers.push({ slot: 'brow', ...garment(d, c.brow, P) }); tex.brow = [png(d, /\.png$/)]; }
  tex.skin = [png(path.join(A, 'skins', c.skin), /diffuse.*\.png$/)];
  // skin that is never seen is not drawn
  layers.unshift({ slot: 'skin', v: P, w: W, t: BASE.t, f: BASE.f.filter((f) => f.some(([v]) => !gone.has(v))) });

  let lo = Infinity, hi = -Infinity;
  for (const f of layers[0].f) for (const [v] of f) { lo = Math.min(lo, P[v][1]); hi = Math.max(hi, P[v][1]); }
  for (const l of layers) if (l.slot === 'shoes') for (const v of l.v) lo = Math.min(lo, v[1]);
  const k = c.tall / (hi - lo), fit = (p) => [p[0] * k, (p[1] - lo) * k, p[2] * k];

  const joint = (n) => { const l = skel.joints[n]; return fit([0, 1, 2].map((a) => l.reduce((s, i) => s + P[i][a], 0) / l.length)); };
  const bones = BONES.map(([name, parent, from]) => ({ name, parent: parent ? idx[parent] : -1, at: joint(skel.bones[from].head).map((x) => +x.toFixed(5)) }));

  const pos = [], nor = [], uv = [], si = [], sw = [], ind = [];
  for (const l of layers) {
    const N = l.v.map(() => [0, 0, 0]), v = l.v.map(fit), [sx, sy, ss] = SLOT[l.slot];
    for (const f of l.f) {
      const [a, b, c3, d] = [v[f[0][0]], v[f[1][0]], v[f[2][0]], v[(f[3] || f[2])[0]]];
      const e = [0, 1, 2].map((i) => c3[i] - a[i]), g = [0, 1, 2].map((i) => (f[3] ? d[i] - b[i] : c3[i] - b[i]));
      const n = f[3] ? [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]] : (() => { const q = [0, 1, 2].map((i) => b[i] - a[i]); return [q[1] * e[2] - q[2] * e[1], q[2] * e[0] - q[0] * e[2], q[0] * e[1] - q[1] * e[0]]; })();
      for (const [i] of f) { N[i][0] += n[0]; N[i][1] += n[1]; N[i][2] += n[2]; }
    }
    const seen = new Map();
    const vert = ([i, t]) => {
      const key = i * 131072 + t; let n = seen.get(key); if (n !== undefined) return n;
      n = pos.length / 3; seen.set(key, n);
      pos.push(...v[i]); const m = Math.hypot(...N[i]) || 1; nor.push(N[i][0] / m, N[i][1] / m, N[i][2] / m);
      let [tu, tv] = l.t[t] || [0, 0]; tu -= Math.floor(tu - 1e-6); tv -= Math.floor(tv - 1e-6);
      const pad = 2 / ss; tu = Math.min(1 - pad, Math.max(pad, tu)); tv = Math.min(1 - pad, Math.max(pad, tv));
      uv.push((sx + tu * ss) / 2048, (sy + (1 - tv) * ss) / 2048);
      const top = [...l.w[i]].sort((p, q) => q[1] - p[1]).slice(0, 4), s = top.reduce((p, q) => p + q[1], 0) || 1;
      const q = [0, 1, 2, 3].map((j) => (top[j] ? Math.round((top[j][1] / s) * 255) : 0)); q[0] += 255 - q.reduce((p, r) => p + r, 0);
      for (let j = 0; j < 4; j++) { si.push(top[j] ? top[j][0] : 0); sw.push(q[j]); }
      return n;
    };
    for (const f of l.f) { const q = f.map(vert); ind.push(q[0], q[1], q[2]); if (q[3] !== undefined) ind.push(q[0], q[2], q[3]); }
  }
  const n = pos.length / 3; if (n > 65535) throw new Error(id + ' has too many vertices');
  const R = 1.3;                                       // positions are stored in +-1.3m, 0..2.6m up
  const bin = Buffer.alloc(n * 24 + ind.length * 2); let o = 0;
  const q16 = (x) => Math.max(-32767, Math.min(32767, Math.round(x * 32767)));
  for (let i = 0; i < n; i++) { bin.writeInt16LE(q16(pos[i * 3] / R), o); bin.writeInt16LE(q16((pos[i * 3 + 1] - R) / R), o + 2); bin.writeInt16LE(q16(pos[i * 3 + 2] / R), o + 4); o += 8; }
  for (let i = 0; i < n; i++) { for (let a = 0; a < 3; a++) bin.writeInt8(Math.round(nor[i * 3 + a] * 127), o + a); o += 4; }
  for (let i = 0; i < n * 2; i++) { bin.writeUInt16LE(Math.round(uv[i] * 65535), o); o += 2; }
  for (let i = 0; i < n * 4; i++) bin.writeUInt8(si[i], o++);
  for (let i = 0; i < n * 4; i++) bin.writeUInt8(sw[i], o++);
  for (const i of ind) { bin.writeUInt16LE(i, o); o += 2; }
  fs.writeFileSync(path.join(OUT, id + '.bin'), bin);
  return { meta: { verts: n, indices: ind.length, tall: c.tall, bones }, tex };
}

// ---------------------------------------------------------------- the player's own hands
// Both forearms and hands with every finger joint, in the field jacket's sleeves, and their
// textures cropped out of the full-size originals: they are always half a metre away.
function hands(c) {
  const P = BASE.v.map((v) => [...v]);
  for (const [t, k] of Object.entries(c.body)) for (const [i, x, y, z] of target(t)) { P[i][0] += x * k; P[i][1] += y * k; P[i][2] += z * k; }
  const names = []; for (const s of ['L', 'R']) { names.push([`fore.${s}`, null, `lowerarm01.${s}`], [`hand.${s}`, `fore.${s}`, `wrist.${s}`]); for (let f = 1; f <= 5; f++) for (let j = 1; j <= 3; j++) names.push([`f${f}${j}.${s}`, j === 1 ? `hand.${s}` : `f${f}${j - 1}.${s}`, `finger${f}-${j}.${s}`]); }
  const id2 = Object.fromEntries(names.map(([n], i) => [n, i]));
  const own = (bone) => { for (let b = bone; b; b = skel.bones[b]?.parent) { const i = names.findIndex((k) => k[2] === b); if (i >= 0) return i; } return -1; };
  const W2 = Array.from({ length: P.length }, () => new Map());
  for (const [bone, list] of Object.entries(weights)) { const o = own(bone); for (const [v, w] of list) W2[v].set(o, (W2[v].get(o) || 0) + w); }
  const keepW = W.splice(0, W.length, ...W2), d = path.join(A, 'clothes', 'male_casualsuit05'), g = garment(d, 'male_casualsuit05', P); W.splice(0, W.length, ...keepW);
  const mine = (m) => (m.get(-1) || 0) < 0.35;
  const layers = [{ v: P, w: W2, t: BASE.t, f: BASE.f.filter((f) => f.every(([v]) => mine(W2[v])) && f.some(([v]) => !g.gone.has(v))) }, { ...g, f: g.f.filter((f) => f.every(([v]) => mine(g.w[v]))) }];
  const joint = (n) => { const l = skel.joints[n]; return [0, 1, 2].map((a) => l.reduce((s, i) => s + P[i][a], 0) / l.length * 0.1); };
  const bones = names.map(([name, parent, from]) => ({ name, parent: parent ? id2[parent] : -1, at: joint(skel.bones[from].head).map((x) => +x.toFixed(5)) }));
  const pos = [], nor = [], uv = [], si = [], sw = [], ind = [], crops = [];
  layers.forEach((l, li) => {
    const box = [1, 1, 0, 0]; for (const f of l.f) for (const [, t] of f) { const [u, v] = l.t[t]; box[0] = Math.min(box[0], u); box[1] = Math.min(box[1], v); box[2] = Math.max(box[2], u); box[3] = Math.max(box[3], v); }
    const m = 0.004; box[0] -= m; box[1] -= m; box[2] += m; box[3] += m; crops.push(box);
    const N = l.v.map(() => [0, 0, 0]);
    for (const f of l.f) { const q = f.map(([i]) => l.v[i]), e = [0, 1, 2].map((i) => q[2][i] - q[0][i]), h = [0, 1, 2].map((i) => (q[3] || q[1])[i] - q[1][i]), k = q[3] ? h : [0, 1, 2].map((i) => q[2][i] - q[1][i]); const n = [e[1] * k[2] - e[2] * k[1], e[2] * k[0] - e[0] * k[2], e[0] * k[1] - e[1] * k[0]]; for (const [i] of f) for (let a = 0; a < 3; a++) N[i][a] += n[a]; }
    const seen = new Map();
    const vert = ([i, t]) => { const key = i * 131072 + t; let n = seen.get(key); if (n !== undefined) return n; n = pos.length / 3; seen.set(key, n);
      pos.push(...l.v[i].map((x) => x * 0.1)); const k = Math.hypot(...N[i]) || 1; nor.push(...N[i].map((x) => x / k));
      const [u, v] = l.t[t]; uv.push((li + (u - box[0]) / (box[2] - box[0])) / 2, 1 - (v - box[1]) / (box[3] - box[1]));
      const top = [...l.w[i]].filter(([b]) => b >= 0).sort((p, q) => q[1] - p[1]).slice(0, 4), s = top.reduce((p, q) => p + q[1], 0) || 1;
      for (let j = 0; j < 4; j++) { si.push(top[j]?.[0] ?? 0); sw.push((top[j]?.[1] ?? 0) / s); } return n; };
    for (const f of l.f) { const q = f.map(vert); ind.push(q[0], q[1], q[2]); if (q[3] !== undefined) ind.push(q[0], q[2], q[3]); }
  });
  const n = pos.length / 3; fs.writeFileSync(path.join(OUT, 'hands.bin'), Buffer.concat([Buffer.from(new Float32Array([...pos, ...nor, ...uv, ...sw]).buffer), Buffer.from(new Uint16Array(ind).buffer), Buffer.from(new Uint8Array(si).buffer)]));
  const skin = png(path.join(A, 'skins', c.skin), /diffuse.*\.png$/), wd = png(d, /diffuse.*\.png$/), wn = png(d, /normal.*\.png$/, /ao/);
  return { meta: { verts: n, indices: ind.length, bones }, crops, skin, wd, wn };
}

const b = await chromium.launch({ channel: 'chromium' });
const page = await b.newPage();
const url = (f) => (f ? `data:image/png;base64,${fs.readFileSync(f).toString('base64')}` : null);
async function atlas(id, tex, c) {
  const jobs = Object.entries(tex).map(([slot, [d, n, a]]) => ({ at: SLOT[slot], slot, d: url(d), n: url(n), a: url(a) }));
  const out = await page.evaluate(async ({ jobs, c }) => {
    const load = (u) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('bad image')); i.src = u; });
    const make = (s, bg) => { const c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; if (bg) { x.fillStyle = bg; x.fillRect(0, 0, s, s); } return [c, x]; };
    const [cd, xd] = make(2048), [cn, xn] = make(1024, 'rgb(128,128,255)');
    for (const j of jobs) {
      const [x, y, s] = j.at;
      if (j.d) xd.drawImage(await load(j.d), x, y, s, s);
      if (j.slot === 'wear') {
        for (const [cx, cy, r, fx, fy] of c.patch || []) {
          const [t, q] = make(r * 2); q.drawImage(cd, x + fx - r, y + fy - r, r * 2, r * 2, 0, 0, r * 2, r * 2);
          const g = q.createRadialGradient(r, r, r * 0.8, r, r, r); g.addColorStop(0, '#000'); g.addColorStop(1, 'transparent');
          q.globalCompositeOperation = 'destination-in'; q.fillStyle = g; q.fillRect(0, 0, r * 2, r * 2); xd.drawImage(t, x + cx - r, y + cy - r);
        }
        for (const [x1, y1, x2, y2] of c.plain?.boxes || []) {
          const im = xd.getImageData(x + x1, y + y1, x2 - x1, y2 - y1), D = im.data, k = [1, 3, 5].map((i) => parseInt(c.plain.color.slice(i, i + 2), 16));
          let sum = 0; for (let i = 0; i < D.length; i += 4) sum += D[i + 2]; const mean = sum / (D.length / 4);
          for (let i = 0; i < D.length; i += 4) { const l = 0.72 + 0.28 * Math.min(1.12, Math.max(0.88, Math.max(D[i], D[i + 2]) / mean)); for (let a = 0; a < 3; a++) D[i + a] = k[a] * l; }
          xd.putImageData(im, x + x1, y + y1);
        }
      }
      if (j.slot === 'hair' && (c.dye || c.lift)) {
        const im = xd.getImageData(x, y, s, s), D = im.data, k = [1, 3, 5].map((i) => parseInt((c.dye || '#ffffff').slice(i, i + 2), 16) / 255), up = c.lift || 1.25;
        for (let i = 0; i < D.length; i += 4) { const l = Math.min(255, (D[i] * 0.4 + D[i + 1] * 0.45 + D[i + 2] * 0.15) * up + (c.lift ? 26 : 0)); for (let a = 0; a < 3; a++) D[i + a] = l * k[a]; }
        xd.putImageData(im, x, y);
      }
      if (j.a) { xd.globalCompositeOperation = 'multiply'; xd.globalAlpha = 0.8; xd.save(); xd.beginPath(); xd.rect(x, y, s, s); xd.clip(); xd.drawImage(await load(j.a), x, y, s, s); xd.restore(); xd.globalCompositeOperation = 'source-over'; xd.globalAlpha = 1; }
      if (j.n) xn.drawImage(await load(j.n), x / 2, y / 2, s / 2, s / 2);
    }
    return [cd.toDataURL('image/webp', 0.86), cn.toDataURL('image/webp', 0.84)];
  }, { jobs, c: { patch: c.patch, plain: c.plain, dye: c.dye, lift: c.lift } });
  out.forEach((u, i) => fs.writeFileSync(path.join(OUT, `${id}_${'dn'[i]}.webp`), Buffer.from(u.split(',')[1], 'base64')));
}
fs.mkdirSync(OUT, { recursive: true });
const list = path.join(OUT, 'people.json'), all = fs.existsSync(list) ? JSON.parse(fs.readFileSync(list, 'utf8')) : {};
for (const [id, c] of Object.entries(CAST)) {
  if (only.length && !only.includes(id)) continue;
  const { meta, tex } = build(id, c); all[id] = meta; await atlas(id, tex, c);
  const kb = ['.bin', '_d.webp', '_n.webp'].reduce((s, e) => s + fs.statSync(path.join(OUT, id + e)).size, 0) / 1024;
  console.log(id.padEnd(8), `${meta.verts} vertices`, `${meta.indices / 3} triangles`, `${kb.toFixed(0)} KB`);
}
if (!only.length || only.includes('hands')) {
  const h = hands(CAST.man5); all.hands = h.meta;
  const out = await page.evaluate(async ({ skin, wd, wn, crops }) => {
    const load = (u) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = u; });
    const [s, d, n] = await Promise.all([skin, wd, wn].map(load)); const res = [];
    for (const pair of [[s, d], [null, n]]) { const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.fillStyle = 'rgb(128,128,255)'; x.fillRect(0, 0, 2048, 1024);
      pair.forEach((im, i) => { if (!im) return; const [a, b0, a2, b2] = crops[i]; x.drawImage(im, a * im.width, (1 - b2) * im.height, (a2 - a) * im.width, (b2 - b0) * im.height, i * 1024, 0, 1024, 1024); }); res.push(c.toDataURL('image/webp', 0.9)); }
    return [...res, [s.width, d.width]];
  }, { skin: url(h.skin), wd: url(h.wd), wn: url(h.wn), crops: h.crops });
  ['d', 'n'].forEach((k, i) => fs.writeFileSync(path.join(OUT, `hands_${k}.webp`), Buffer.from(out[i].split(',')[1], 'base64')));
  console.log('hands', h.meta.verts, 'vertices', h.meta.indices / 3, 'triangles, originals', out[2].join(' and '), 'crops', JSON.stringify(h.crops.map((c) => c.map((x) => +x.toFixed(2)))));
}
fs.writeFileSync(list, JSON.stringify(all));
await b.close();
