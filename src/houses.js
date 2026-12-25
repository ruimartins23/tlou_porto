// CINZA — the houses of Porto.
//
// Built the way the real ones are: four to six metres wide, granite at street level, tall
// windows in cut-stone frames, iron balconies, tiled or limewashed fronts, a clay roof over
// a stone cornice. On a slope the ground floor stands on a plinth and the doors meet the
// street. Then thirty years of nobody: panes out, boards up, plaster off the wall.
import * as THREE from 'three';
import { Face } from './engine/mesher.js';
import { surface, tiled, glazing } from './engine/materials.js';

const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k).toArray();
const WALLS = ['#c99b45', '#b3563a', '#5e7f98', '#d8c479', '#8c9a68', '#d9cfb6', '#c98263', '#b08a55', '#a08c9c', '#e0d8c6', '#9fb0ac'].map((c) => lin(c));
const WOODS = ['#e6e0d2', '#2f4a3a', '#5a2620', '#e6e0d2', '#27384a', '#6b5334', '#d8d2c2'].map((c) => lin(c, 0.9));

function rng(seed) {
  let a = (Math.round(seed * 97.3) * 2654435761) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

// Wrought iron: plain bars with a band of scrolls, one repeat every 0.6m.
const railing = () => canvas(256, 384, (x, w, h) => {
  x.strokeStyle = x.fillStyle = '#fff'; x.lineCap = 'round';
  x.lineWidth = 9;
  for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo((i + 0.5) * w / 5, 0); x.lineTo((i + 0.5) * w / 5, h); x.stroke(); }
  x.fillRect(0, h * 0.2, w, 11); x.fillRect(0, h * 0.46, w, 11); x.fillRect(0, h - 22, w, 22);
  x.lineWidth = 8;
  for (let i = 0; i < 2; i++) {
    const cx = (i + 0.5) * w / 2, cy = h * 0.335;
    for (const s of [-1, 1]) { x.beginPath(); for (let a = 0; a < 5.2; a += 0.15) { const r = 5 + a * 5.4; x.lineTo(cx + s * (8 + Math.cos(a) * r * 0.62), cy + Math.sin(a) * r * 0.8); } x.stroke(); }
  }
});

// Azulejo patterns, four tiles by four.
const PATTERNS = [
  ['#eef0ee', '#2c4f86', '#7d9cc4', 0], ['#e9e6d8', '#3d6b52', '#c2a24a', 1], ['#e8e4d8', '#274a7c', '#c79a3c', 2], ['#dfe6ea', '#3f6d94', '#9db9cf', 3],
].map(([bg, a, b, kind]) => () => canvas(512, 512, (x) => {
  x.fillStyle = bg; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    x.save(); x.translate(i * 128 + 64, j * 128 + 64);
    if (kind === 0) {
      x.fillStyle = a; for (let k = 0; k < 4; k++) { x.rotate(Math.PI / 2); x.beginPath(); x.moveTo(0, -10); x.bezierCurveTo(26, -34, 22, -58, 0, -62); x.bezierCurveTo(-22, -58, -26, -34, 0, -10); x.fill(); }
      x.fillStyle = b; for (let k = 0; k < 4; k++) { x.rotate(Math.PI / 2); x.beginPath(); x.arc(64, 64, 30, 0, 7); x.fill(); }
    } else if (kind === 1) {
      x.fillStyle = a; x.rotate(Math.PI / 4); x.fillRect(-34, -34, 68, 68); x.fillStyle = b; x.fillRect(-18, -18, 36, 36); x.rotate(-Math.PI / 4);
      x.strokeStyle = a; x.lineWidth = 6; for (let k = 0; k < 4; k++) { x.rotate(Math.PI / 2); x.beginPath(); x.arc(64, 64, 26, Math.PI, Math.PI * 1.5); x.stroke(); }
    } else if (kind === 2) {
      x.fillStyle = a; for (let k = 0; k < 8; k++) { x.rotate(Math.PI / 4); x.beginPath(); x.moveTo(0, 0); x.lineTo(12, -28); x.lineTo(0, -56); x.lineTo(-12, -28); x.fill(); }
      x.fillStyle = b; x.beginPath(); x.arc(0, 0, 12, 0, 7); x.fill();
    } else {
      x.fillStyle = a; for (let k = 0; k < 4; k++) { x.rotate(Math.PI / 2); x.beginPath(); x.moveTo(-64, -64); x.lineTo(0, -64); x.lineTo(-64, 0); x.fill(); }
      x.fillStyle = b; x.beginPath(); x.arc(0, 0, 22, 0, 7); x.fill();
    }
    x.restore();
  }
}));

let M = null;
function mats(world) {
  if (M) return M;
  const rail = new THREE.MeshStandardMaterial({ color: 0x23272a, roughness: 0.55, metalness: 0.5, alphaMap: railing(), alphaTest: 0.35, side: THREE.DoubleSide });
  M = {
    wall: surface({ scan: 'white_plaster_02', name: 'limewash', size: 2.8, painted: true, gain: 1.05, vary: 0.34, grime: 0.95, bump: 1.3, under: { scan: 'stone_wall_04', size: 2.7, tint: '#d8cdbd', amount: 0.34 } }),
    tiles: PATTERNS.map((p, i) => tiled({ map: p(), size: 0.62 + (i % 2) * 0.06 })),
    slabs: surface({ scan: 'medieval_blocks_03', name: 'ground floor', size: 2.9, tint: '#cfc8bb', grime: 0.7, moss: 0.3, bump: 1.1 }),
    stone: world.mats.granite, plinth: world.mats.retaining, roof: world.mats.roof, iron: world.mats.iron, planks: world.mats.wood,
    zinc: world.mats.metalWide,
    paint: surface({ scan: 'weathered_planks', name: 'joinery', size: 1.3, painted: true, gray: 1, gain: 2.1, vary: 0.2, bump: 0.7 }),
    glass: glazing(),
    dark: world.mats.dark, rail,
  };
  return M;
}

// One street front. `wallAt` says which material and colour the wall is.
function facade(world, F, W, H, o) {
  const m = mats(world), r = o.r, S = o.stone;
  const wall = o.tiles >= 0 ? m.tiles[o.tiles] : m.wall, wc = { color: o.color };
  const bays = o.bays ?? Math.max(1, Math.min(6, Math.round(W / 1.85)));
  const pitch = W / bays;
  let v = o.base;
  if (v > 0.02) F.rect(m.plinth, 0, -0.6, W, v, 0);
  const ground = o.street ? Math.min(3.5, H - v) : 0;
  let floors = Math.max(0, Math.round((H - v - ground) / 3.0));
  const fh = floors ? (H - v - ground) / floors : 0;
  const rows = [];
  if (ground > 2.4) rows.push({ v, h: ground, kind: 'ground' }); else if (ground > 0) rows.push({ v, h: ground, kind: 'blank' });
  for (let f = 0; f < floors; f++) rows.push({ v: v + ground + f * fh, h: fh, kind: f === floors - 1 && floors > 2 ? 'top' : 'floor', f });
  const doorBay = Math.floor(r() * bays);
  for (const row of rows) {
    const wm = row.kind === 'ground' && o.stoneGround ? m.slabs : wall;
    const wo = wm === m.slabs ? {} : wc;
    if (row.kind === 'blank') { F.rect(wm, 0, row.v, W, row.v + row.h, 0, wo); continue; }
    const balconies = row.kind === 'floor' && row.v > 0.5 && r() < (row.f === 0 ? 0.75 : 0.5);
    const long = balconies && bays > 1 && r() < 0.3;
    for (let b = 0; b < bays; b++) {
      const u0 = b * pitch, u1 = u0 + pitch, c = (u0 + u1) / 2;
      let w = Math.min(1.08, pitch - 0.62), lo, hi, door = false;
      if (row.kind === 'ground') {
        door = b === doorBay; w = door ? Math.min(1.16, pitch - 0.5) : Math.min(1.5, pitch - 0.5);
        lo = door ? 0.03 : (r() < 0.4 ? 0.03 : 0.85); hi = Math.min(2.75, row.h - 0.45);
      } else if (balconies) { lo = 0.06; hi = Math.min(2.4, row.h - 0.42); }
      else { lo = 0.78; hi = Math.min(row.kind === 'top' ? 2.1 : 2.4, row.h - 0.42); }
      const a = c - w / 2, z = c + w / 2, V0 = row.v + lo, V1 = row.v + hi, top = row.v + row.h;
      F.rect(wm, u0, row.v, a, top, 0, wo); F.rect(wm, z, row.v, u1, top, 0, wo);
      F.rect(wm, a, V1, z, top, 0, wo); if (lo > 0) F.rect(wm, a, row.v, z, V0, 0, wo);
      opening(world, F, a, V0, z, V1, { r, door, wood: o.wood, ground: row.kind === 'ground', S, gutted: o.gutted });
      if (balconies && !long && !o.gutted) balcony(F, a - 0.3, z + 0.3, V0 - 0.06, r);
    }
    if (long && !o.gutted) balcony(F, 0.22, W - 0.22, row.v, r);
    if (row.kind !== 'top' && row.v + row.h < H - 0.5 && r() < 0.7) F.block(S, 0, row.v + row.h - 0.16, W, row.v + row.h, 0, 0.07);
  }
  // corner stones and the pipe that drains the roof
  F.block(S, 0, v, 0.24, H, 0, 0.035); F.block(S, W - 0.24, v, W, H, 0, 0.035);
  if (!o.gutted && r() < 0.8) { const u = r() < 0.5 ? 0.33 : W - 0.42; F.block(m.iron, u, v + 0.15, u + 0.09, H, 0.03, 0.12); }
}

function opening(world, F, a, lo, z, hi, { r, door, wood, ground, S, gutted }) {
  const m = mats(world), D = 0.26, t = 0.17;
  // cut-stone frame, a hand's breadth proud of the wall
  F.block(S, a - t, lo, a, hi + t, 0, 0.06); F.block(S, z, lo, z + t, hi + t, 0, 0.06);
  F.block(S, a, hi, z, hi + t, 0, 0.06);
  if (!door && lo > 0.2) F.block(S, a - t - 0.05, lo - 0.13, z + t + 0.05, lo, 0, 0.13);
  F.reveal(S, a, lo, z, hi, D);
  const c = { color: wood }, w = z - a, state = r(), h = hi - lo;
  if (gutted || state < 0.13) {                               // nothing left but the hole
    F.rect(m.dark, a, lo, z, hi, -D, { cast: false });
    if (!gutted && r() < 0.6) F.block(m.paint, a, lo, a + 0.07, hi, -D, -D + 0.06, c);
    return;
  }
  if (door || (ground && r() < 0.35)) {                       // panelled leaves under a fanlight
    const f = hi - Math.min(0.55, h * 0.2);
    F.rect(m.glass, a, f, z, hi, -D + 0.02, { cast: false });
    F.block(m.paint, a, f - 0.05, z, f + 0.05, -D, -D + 0.09, c);
    F.rect(m.paint, a, lo, z, f, -D + 0.04, { ...c, cast: false });
    const n = w > 1 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const x1 = a + (w / n) * i + 0.09, x2 = a + (w / n) * (i + 1) - 0.09;
      for (const [p, q] of [[0.08, 0.36], [0.42, 0.94]]) F.block(m.paint, x1, lo + (f - lo) * p, x2, lo + (f - lo) * q, -D + 0.04, -D + 0.075, c);
    }
    return;
  }
  if (state < 0.25) {                                          // boarded from outside
    F.rect(m.dark, a, lo, z, hi, -D, { cast: false });
    const n = 4 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      if (r() < 0.18) continue;
      const y = lo + (h * (i + 0.15)) / n, k = 0.17 + r() * 0.06, s = (r() - 0.5) * 0.09;
      const A = F.at(a - 0.1, y - s, 0.09), B = F.at(z + 0.1, y + s, 0.09), C = F.at(z + 0.1, y + s + k, 0.09), E = F.at(a - 0.1, y - s + k, 0.09);
      F.m.quad(m.planks, A, B, C, E); F.m.quad(m.planks, E, C, F.at(z + 0.1, y + s + k, 0.06), F.at(a - 0.1, y - s + k, 0.06));
    }
    return;
  }
  if (state < 0.38) {                                          // shutters pulled to
    for (let i = 0; i < 2; i++) {
      const x1 = a + (w / 2) * i + 0.012, x2 = a + (w / 2) * (i + 1) - 0.012;
      F.rect(m.paint, x1, lo, x2, hi, -D + 0.05, { ...c, cast: false });
      for (const [p, q] of [[0.05, 0.3], [0.35, 0.62], [0.67, 0.95]]) F.block(m.paint, x1 + 0.07, lo + h * p, x2 - 0.07, lo + h * q, -D + 0.05, -D + 0.075, c);
    }
    return;
  }
  // a pair of casements with small panes, some of them out
  const e = 0.06, g = -D + 0.03, fr = -D + 0.075, light = hi - Math.min(0.5, h * 0.22);
  F.rect(m.dark, a, lo, z, hi, -D - 0.05, { cast: false });
  const cols = 2, rowsN = h > 1.9 ? 3 : 2;
  for (let i = 0; i < cols; i++) {
    const x1 = a + (w / 2) * i, x2 = a + (w / 2) * (i + 1);
    if (r() < 0.93) F.rect(m.glass, x1, light, x2, hi, g, { cast: false });
    for (let j = 0; j < rowsN; j++) if (r() < 0.86) F.rect(m.glass, x1, lo + ((light - lo) * j) / rowsN, x2, lo + ((light - lo) * (j + 1)) / rowsN, g, { cast: false });
    for (let j = 1; j < rowsN; j++) { const y = lo + ((light - lo) * j) / rowsN; F.rect(m.paint, x1, y - 0.016, x2, y + 0.016, fr - 0.01, { ...c, cast: false }); }
  }
  const bar = (u1, v1, u2, v2) => F.block(m.paint, u1, v1, u2, v2, g, fr, { ...c, cast: false });
  bar(a, lo, a + e, hi); bar(z - e, lo, z, hi); bar(a, lo, z, lo + e * 1.6); bar(a, hi - e, z, hi);
  bar((a + z) / 2 - 0.05, lo, (a + z) / 2 + 0.05, hi); bar(a, light - 0.04, z, light + 0.04);
}

function balcony(F, a, z, v, r) {
  const m = M, d = 0.52, h = 0.98;
  F.block(m.stone, a, v - 0.14, z, v, 0, d);
  for (let i = 0, n = Math.max(2, Math.round((z - a) / 0.9)); i <= n; i++) { const u = a + 0.1 + ((z - a - 0.36) * i) / n; F.block(m.stone, u, v - 0.36, u + 0.16, v - 0.14, 0, 0.3); }
  const us = (z - a) / 0.6, A = (u, y, w) => F.at(u, y, w);
  const p = r() < 0.12 ? 0.18 : 0;                              // some have come away from the wall
  F.m.quad(m.rail, A(a, v, d - 0.03), A(z, v - p, d - 0.03), A(z, v + h - p, d + p - 0.03), A(a, v + h, d - 0.03), { us, vs: 1 });
  F.m.quad(m.rail, A(a + 0.02, v, 0), A(a + 0.02, v, d - 0.03), A(a + 0.02, v + h, d - 0.03), A(a + 0.02, v + h, 0), { us: d / 0.6, vs: 1 });
  F.m.quad(m.rail, A(z - 0.02, v - p, d - 0.03), A(z - 0.02, v - p, 0), A(z - 0.02, v + h - p, 0), A(z - 0.02, v + h - p, d - 0.03), { us: d / 0.6, vs: 1 });
  F.block(m.iron, a, v + h - 0.02 - p * 0.5, z, v + h + 0.025 - p * 0.5, d - 0.06, d);
}

// A whole house on the rectangle x1..x2, z1..z2, standing at y. `faces` names the sides that
// look onto a street: any of n (-z), s (+z), e (+x), w (-x).
export function house(world, x1, x2, z1, z2, y, floors, { faces = 's', gutted = false, seed = x1 * 3.1 + z1 * 7.7 + y, solid = true, azulejo = null, paint = null } = {}) {
  const m = mats(world), r = rng(seed), mesh = world.mesher;
  const H = gutted ? floors * 3.1 * 0.45 : floors * 3.1 + 0.4 + r() * 0.7;
  const color = [paint, WALLS[Math.floor(r() * WALLS.length)]].find(Boolean), wood = WOODS[Math.floor(r() * WOODS.length)];
  const tiles = !gutted && (azulejo ?? r() < 0.36) ? Math.floor(r() * m.tiles.length) : -1;
  const o = { r, color, wood, tiles, gutted, stone: m.stone, stoneGround: r() < 0.6 };
  const W = x2 - x1, D = z2 - z1;
  const sides = {
    s: [[x1, y, z2], [1, 0, 0], [0, 0, 1], W], n: [[x2, y, z1], [-1, 0, 0], [0, 0, -1], W],
    e: [[x2, y, z2], [0, 0, -1], [1, 0, 0], D], w: [[x1, y, z1], [0, 0, 1], [-1, 0, 0], D],
  };
  for (const k in sides) {
    const [org, u, n, len] = sides[k];
    const F = new Face(mesh, org, u, n);
    if (faces.includes(k)) {
      // where the street runs along this side, highest point first: that is the ground floor
      let g = null, all = true;
      for (let i = 0; i <= 6; i++) {
        const p = F.at((len * i) / 6 * 0.98 + 0.01, 0, 0.7), q = world.groundNear(p[0], p[2], y + 1.5, 2.5, 9);
        if (q === null || q > y + H - 2.2) all = false; else g = g === null ? q : Math.max(g, q);
      }
      facade(world, F, len, H, { ...o, base: g === null ? 0 : Math.max(0, g - y), street: g !== null && all });
    } else if (r() < 0.3 && !gutted) F.rect(m.zinc, 0, -0.6, len, H, 0);
    else F.rect(m.wall, 0, -0.6, len, H, 0, { color: color.map((c) => c * 0.86 + 0.06) });
  }
  if (gutted) {
    // open to the sky: broken wall heads and a black floor a storey down
    mesh.quad(m.dark, [x1, y + H * 0.55, z2], [x2, y + H * 0.55, z2], [x2, y + H * 0.55, z1], [x1, y + H * 0.55, z1]);
    for (const k in sides) {
      const [org, u, n, len] = sides[k], F = new Face(mesh, org, u, n), B = new Face(mesh, F.at(len, 0, -0.45), [-u[0], 0, -u[2]], [-n[0], 0, -n[2]]);
      for (let a = 0; a < len;) { const w = Math.min(len - a, 0.5 + r() * 1.1), h = r() * r() * 2.4; F.block(m.plinth, a, H, a + w, H + h, -0.45, 0); a += w; }
      B.rect(m.plinth, 0, H * 0.5, len, H, 0);
    }
  } else roof(world, x1, x2, z1, z2, y + H, r, W < D * 1.6);
  if (solid) world.solid(x1, x2, y - 0.6, y + H, z1, z2);
  return { H, color };
}

function roof(world, x1, x2, z1, z2, y, r, alongX = true) {
  const m = mats(world), q = (mat, ...p) => world.mesher.quad(mat, ...p), over = 0.5, th = 0.16;
  // stone cornice all round
  const c = 0.2, C = 0.34;
  for (const [a, b, u, n, len] of [[x1, z2, [1, 0, 0], [0, 0, 1], x2 - x1], [x2, z1, [-1, 0, 0], [0, 0, -1], x2 - x1]]) {
    new Face(world.mesher, [a, y, b], u, n).block(m.stone, 0, -C, len, 0, 0, c + 0.12);
  }
  const zc = (z1 + z2) / 2, half = (z2 - z1) / 2, rise = half * 0.48, k = rise / half, yo = y - over * k + 0.04;
  const X1 = x1 - 0.06, X2 = x2 + 0.06;
  const lost = r() < 0.2 ? (r() < 0.5 ? 1 : -1) : 0;
  for (const s of [1, -1]) {
    const ze = zc + s * (half + over), Z = (t) => ze + (zc - ze) * t, Y = (t) => yo + (rise + over * k) * t;
    const strip = (a, b, t0, t1) => {
      const p = [[a, Y(t0) + th, Z(t0)], [b, Y(t0) + th, Z(t0)], [b, Y(t1) + th, Z(t1)], [a, Y(t1) + th, Z(t1)]];
      if (s < 0) p.reverse();
      q(m.roof, ...p);
      const f = p.map((v) => [v[0], v[1] - th, v[2]]).reverse(); q(m.planks, ...f);
    };
    if (lost === s) {
      // the tiles have gone in and the rafters show
      const a = X1 + (X2 - X1) * (0.15 + r() * 0.2), b = X1 + (X2 - X1) * (0.65 + r() * 0.2);
      strip(X1, a, 0, 1); strip(b, X2, 0, 1); strip(a, b, 0, 0.18);
      for (let x = a + 0.2; x < b; x += 0.62) {
        if (r() < 0.25) continue;
        const L = 0.55 + r() * 0.45;
        const p = [[x, Y(0.15) + 0.1, Z(0.15)], [x + 0.11, Y(0.15) + 0.1, Z(0.15)], [x + 0.11, Y(L) + 0.1, Z(L)], [x, Y(L) + 0.1, Z(L)]];
        q(m.planks, ...(s < 0 ? [...p].reverse() : p)); const d = p.map((v) => [v[0], v[1] - 0.16, v[2]]);
        q(m.planks, d[0], p[0], p[3], d[3]); q(m.planks, p[1], d[1], d[2], p[2]);
      }
      q(m.dark, [a, y - 0.5, s > 0 ? zc + half : zc], [b, y - 0.5, s > 0 ? zc + half : zc], [b, y - 0.5, s > 0 ? zc : zc - half], [a, y - 0.5, s > 0 ? zc : zc - half]);
    } else strip(X1, X2, 0, 1);
    // the edge of the tiles
    const e = [[X1, Y(0), ze], [X2, Y(0), ze], [X2, Y(0) + th, ze], [X1, Y(0) + th, ze]];
    q(m.roof, ...(s > 0 ? e : [e[1], e[0], e[3], e[2]]));
  }
  // gable ends
  for (const [x, s] of [[x2, 1], [x1, -1]]) {
    const a = [x, y, z1], b = [x, y, z2], t = [x, y + rise + 0.05, zc];
    if (s > 0) world.mesher.quad(m.wall, b, a, t, t, { color: [0.5, 0.46, 0.4] }); else world.mesher.quad(m.wall, a, b, t, t, { color: [0.5, 0.46, 0.4] });
  }
  if (r() < 0.75) {                                             // a chimney with its cowl
    const cx = x1 + (x2 - x1) * (0.2 + r() * 0.6), cz = zc + (r() - 0.5) * half * 0.9, w = 0.32 + r() * 0.3, b = y + rise * 0.45, t = y + rise + 0.9 + r() * 0.6;
    const F = [[[cx - w, b, cz + 0.3], [1, 0, 0], [0, 0, 1], w * 2], [[cx + w, b, cz - 0.3], [-1, 0, 0], [0, 0, -1], w * 2], [[cx + w, b, cz + 0.3], [0, 0, -1], [1, 0, 0], 0.6], [[cx - w, b, cz - 0.3], [0, 0, 1], [-1, 0, 0], 0.6]];
    for (const [o, u, n, len] of F) { const f = new Face(world.mesher, o, u, n); f.rect(m.wall, 0, 0, len, t - b, 0, { color: [0.62, 0.57, 0.49] }); f.block(m.stone, -0.06, t - b, len + 0.06, t - b + 0.1, -0.3, 0.07); }
    q(m.dark, [cx - w, t + 0.02, cz + 0.3], [cx + w, t + 0.02, cz + 0.3], [cx + w, t + 0.02, cz - 0.3], [cx - w, t + 0.02, cz - 0.3]);
  }
}

// Across the river and up the hill: the same houses with only what carries that far.
export function farHouse(world, x, z, w, d, y, h, seed, towards) {
  const m = mats(world), r = rng(seed), c = WALLS[Math.floor(r() * WALLS.length)].map((v) => v * 0.8 + 0.07), q = world.mesher;
  const x1 = x - w / 2, x2 = x + w / 2, z1 = z - d / 2, z2 = z + d / 2;
  const front = new Face(q, towards > 0 ? [x1, y, z2] : [x2, y, z1], [towards, 0, 0], [0, 0, towards]);
  front.rect(m.wall, 0, -6, w, h, 0, { color: c, cast: false });
  new Face(q, [x2, y, z2], [0, 0, -1], [1, 0, 0]).rect(m.wall, 0, -6, d, h, 0, { color: c, cast: false });
  new Face(q, [x1, y, z1], [0, 0, 1], [-1, 0, 0]).rect(m.wall, 0, -6, d, h, 0, { color: c, cast: false });
  const nb = Math.max(2, Math.round(w / 1.9)), nf = Math.max(1, Math.round(h / 3));
  for (let i = 0; i < nb; i++) for (let j = 0; j < nf; j++) {
    const u = ((i + 0.5) * w) / nb, v = ((j + 0.28) * h) / nf;
    front.rect(m.paint, u - 0.62, v - 0.14, u + 0.62, v + 1.72, 0.03, { color: [0.62, 0.6, 0.56], cast: false });
    front.rect(r() < 0.2 ? m.dark : m.glass, u - 0.46, v, u + 0.46, v + 1.56, 0.06, { cast: false });
  }
  const zc = z, k = d * 0.24;
  q.quad(m.roof, [x1 - 0.3, y + h - 0.1, z2 + 0.4], [x2 + 0.3, y + h - 0.1, z2 + 0.4], [x2 + 0.3, y + h + k, zc], [x1 - 0.3, y + h + k, zc], { cast: false });
  q.quad(m.roof, [x2 + 0.3, y + h - 0.1, z1 - 0.4], [x1 - 0.3, y + h - 0.1, z1 - 0.4], [x1 - 0.3, y + h + k, zc], [x2 + 0.3, y + h + k, zc], { cast: false });
  q.quad(m.wall, [x2, y + h, z2], [x2, y + h, z1], [x2, y + h + k, zc], [x2, y + h + k, zc], { color: c, cast: false });
  q.quad(m.wall, [x1, y + h, z1], [x1, y + h, z2], [x1, y + h + k, zc], [x1, y + h + k, zc], { color: c, cast: false });
}
