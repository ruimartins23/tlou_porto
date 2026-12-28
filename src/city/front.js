// CINZA — one street front of an old Porto house, drawn on a wall. Shared by the houses the
// game places by hand and by the worker that raises the rest of the city.

export const lin = (hex, k = 1) => [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * k; });
export const WALLS = ['#cf9a3c', '#a9442b', '#5f8db0', '#dfc566', '#7f9a62', '#e2d8c0', '#cf7a58', '#c2a26a', '#a88aa0', '#ebe5d6', '#9dbcc0', '#8c3f35', '#d9b98a'].map((c) => lin(c));
export const WOODS = ['#e6e0d2', '#2f4a3a', '#5a2620', '#e6e0d2', '#27384a', '#6b5334', '#d8d2c2'].map((c) => lin(c, 0.9));

export function rng(seed) {
  let a = (Math.round(seed * 97.3) * 2654435761) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// how many floors of a height fit over a doorstep, leaving so much for the ground floor
export const fitted = (h, fh, ground) => Math.max(0, Math.floor((h - ground) / fh + 0.02));

// One street front. `wallAt` says which material and colour the wall is.
export function facade(m, F, W, H, o) {
  const r = o.r, S = o.stone;
  const wall = o.tiles >= 0 ? m.tiles[o.tiles] : m.wall, wc = { color: o.color };
  const bays = o.bays ?? Math.max(1, Math.min(6, Math.round(W / 1.85)));
  const pitch = W / bays;
  let v = o.base;
  if (v > 0.02) F.rect(m.plinth, 0, -0.6, W, v, 0);
  // `fh`: the floors of the whole house are level, hung from its eaves; what the street takes away or adds is the ground floor's
  const floors = o.fh ? fitted(H - v, o.fh, o.street ? 2.75 : 0) : Math.max(0, Math.round((H - v - (o.street ? Math.min(3.5, H - v) : 0)) / 3.0));
  const ground = o.fh ? H - v - floors * o.fh : o.street ? Math.min(3.5, H - v) : 0, shop = o.street && ground > 4.4 ? 3.0 : ground;
  const fh = o.fh || (floors ? (H - v - ground) / floors : 0);
  const rows = [];
  if (o.street && ground > 2.4) rows.push({ v, h: shop, kind: 'ground' }); else if (ground > 0.01) rows.push({ v, h: ground, kind: 'blank' });
  if (ground > shop) rows.push({ v: v + shop, h: ground - shop, kind: 'loft' });
  for (let f = 0; f < floors; f++) rows.push({ v: v + ground + f * fh, h: fh, kind: f === floors - 1 && (o.floors ?? floors) > 2 ? 'top' : 'floor', f });
  const doorBay = Math.floor(r() * bays);
  for (const row of rows) {
    const wm = (row.kind === 'ground' || row.kind === 'loft') && o.stoneGround ? m.slabs : wall;
    const wo = wm === m.slabs ? {} : wc;
    if (row.kind === 'blank') { F.rect(wm, 0, row.v, W, row.v + row.h, 0, wo); continue; }
    const balconies = !o.plain && row.kind === 'floor' && row.v > 0.5 && (o.iron ? o.iron[floors - 1 - row.f] : r() < (row.f === 0 ? 0.75 : 0.5));
    const long = balconies && bays > 1 && r() < 0.3;
    for (let b = 0; b < bays; b++) {
      const u0 = b * pitch, u1 = u0 + pitch, c = (u0 + u1) / 2;
      let w = Math.min(1.08, pitch - 0.62), lo, hi, door = false;
      if (row.kind === 'ground') {
        door = b === doorBay && !o.plain; w = door ? Math.min(1.16, pitch - 0.5) : Math.min(1.5, pitch - 0.5);
        lo = door ? 0.03 : (r() < 0.4 ? 0.03 : 0.85); hi = Math.min(2.75 + Math.max(0, row.h - 3.5) * 0.45, row.h - 0.45);
      } else if (row.kind === 'loft') { lo = 0.32; hi = Math.min(1.3, row.h - 0.32); } else if (balconies) { lo = 0.06; hi = Math.min(2.4, row.h - 0.42); }
      else { lo = 0.78; hi = Math.min(row.kind === 'top' ? 2.1 : 2.4, row.h - 0.42); }
      const a = c - w / 2, z = c + w / 2, V0 = row.v + lo, V1 = row.v + hi, top = row.v + row.h;
      F.rect(wm, u0, row.v, a, top, 0, wo); F.rect(wm, z, row.v, u1, top, 0, wo);
      F.rect(wm, a, V1, z, top, 0, wo); if (lo > 0) F.rect(wm, a, row.v, z, V0, 0, wo);
      if (o.sills && lo > 0.5 && row.kind !== 'ground') o.sills.push([F, a, z, V0]);
      opening(m, F, a, V0, z, V1, { r, door, wood: o.wood, ground: row.kind === 'ground', S, gutted: o.gutted, floor: row.v });
      { // the rain under a sill, the soot over a burnt-out window, and what was painted below the shop windows
        const q = chance(F, a, V0, 1), p = chance(F, a, V0, 2), f = 0.7 + p * 0.3;
        if (o.gutted && q < 0.5) mark(m, F, MARK.soot, c, V1 + 0.62, w + 1.1, 1.9, 0.014, 1);
        else if (row.kind !== 'ground' && lo > 0.5 && q < 0.7) mark(m, F, MARK.rain, c, V0 - 0.62 * f, w * (0.9 + p * 0.5), 1.24 * f, 0.011, 1);
        else if (row.kind === 'ground' && lo > 0.5 && q < 0.32) mark(m, F, pick([MARK.tags, MARK.tags, MARK.river, MARK.scraps, MARK.shots], p), c + (p - 0.5) * 0.2, row.v + 0.40, 0.74, 0.74, 0.012, 1, (q - 0.16) * 0.3);
      }
      if (balconies && !long && !o.gutted) balcony(m, F, Math.max(0.05, a - 0.3), Math.min(W - 0.05, z + 0.3), V0 - 0.06, r);
    }
    // between the doors of a side street there is room for a big one
    if (o.plain && row.kind === 'ground') { const gap = pitch - Math.min(1.5, pitch - 0.5) - 0.5; if (gap > 0.95) for (let b = 1; b < bays; b++) { const u = b * pitch, q = chance(F, u, row.v, 5), p = chance(F, u, row.v, 6), k = Math.min(gap, 1.9) * (0.8 + p * 0.2); if (q < 0.34) mark(m, F, pick([MARK.piece, MARK.tags, MARK.crow, MARK.theyHear, MARK.mother, MARK.scraps, MARK.scraps, MARK.shots], p), u, row.v + 0.55 + k / 2 + p * 0.3, k, k, 0.013, 1, (q - 0.17) * 0.4); } }
    if (long && !o.gutted) { const e = Math.max(0.05, (pitch - Math.min(1.08, pitch - 0.62)) / 2 - 0.29); balcony(m, F, e, W - e, row.v, r); }
    if (!o.plain && row.kind !== 'top' && row.v + row.h < H - 0.5 && r() < 0.7) F.block(S, 0, row.v + row.h - 0.17, W, row.v + row.h - 0.02, 0, 0.07);
  }
  if (o.plain) return;
  // corner stones and the pipe that drains the roof
  F.block(S, 0.01, v, 0.24, H, 0, 0.035); F.block(S, W - 0.24, v, W - 0.01, H, 0, 0.035);
  if (!o.gutted && r() < 0.8) { const u = r() < 0.5 ? 0.02 : W - 0.09; F.block(m.iron, u, v + 0.15, u + 0.07, H - 0.02, 0.036, 0.11); }
}

// What people stuck or painted on a wall, and what the rain and the fire left there: one picture off a sheet of
// sixteen (tools/marks.mjs), w metres out from the wall. It chooses for itself, so that nothing else on the house changes.
export const MARK = { curfew: 0, missing: 1, health: 2, feast: 3, searched: 4, keepOut: 5, theyHear: 6, crow: 7, piece: 8, tags: 9, river: 10, mother: 11, rain: 12, shots: 13, soot: 14, scraps: 15 };
export function mark(m, F, k, u, v, w, h, out = 0.012, tint = 1, lean = 0) {
  if (!m.mark) return; const X = (k % 4) / 4, Y = 1 - Math.floor(k / 4) / 4, e = 0.003, c = Math.cos(lean), s = Math.sin(lean), at = (a, b) => F.at(u + a * c - b * s, v + b * c + a * s, out);
  F.m.quad(m.mark, at(-w / 2, -h / 2), at(w / 2, -h / 2), at(w / 2, h / 2), at(-w / 2, h / 2), { cast: false, color: [tint, tint, tint], uv: [X + e, Y - 0.25 + e, X + 0.25 - e, Y - 0.25 + e, X + 0.25 - e, Y - e, X + e, Y - e] });
}
const chance = (F, u, v, k) => { const [x, y, z] = F.at(u, v), s = Math.sin(x * 12.99 + y * 47.3 + z * 78.23 + k * 37.7) * 43758.5453; return s - Math.floor(s); };
const pick = (list, q) => list[Math.min(list.length - 1, Math.floor(q * list.length))];

// a notice at eye level on a shut door, or what the army sprayed after they had been through the house
function notices(m, F, a, lo, z, hi, out, pair) {
  const w = z - a, q = chance(F, a, lo, 3), p = chance(F, a, lo, 4), y = Math.max(lo + 0.5, Math.min(hi - 0.42, lo + 1.42));
  if (q < 0.27) mark(m, F, pick([MARK.curfew, MARK.missing, MARK.health, MARK.feast, MARK.curfew, MARK.scraps], p), (a + z) / 2 + (pair ? w * 0.24 * (p < 0.5 ? -1 : 1) : 0), y, 0.54, 0.54, out, 0.9, (chance(F, z, lo, 5) - 0.5) * 0.12);
  else if (q < 0.44) { const k = Math.min(1.02, w - 0.05, hi - lo - 0.1); mark(m, F, pick([MARK.searched, MARK.searched, MARK.keepOut, MARK.theyHear, MARK.tags], p), (a + z) / 2, Math.min(hi - k / 2, y - 0.08), k, k, out); }
}

// What was drying under a window the day everybody left: two iron arms, a cord, and what is still pegged to it.
const DYES = ['#e9e4d8', '#e9e4d8', '#d9dcdc', '#7f97ad', '#a8574c', '#c9a65f', '#6f8a74', '#4e5a70', '#b98d92'].map((c) => lin(c));
export function washing(m, F, a, z, sill, r) {
  const v = sill - 0.24, w = 0.40, u1 = a - 0.30, u2 = z + 0.30; for (const u of [u1, u2]) { F.block(m.iron, u - 0.012, v - 0.012, u + 0.012, v + 0.012, 0, w + 0.05); F.m.quad(m.iron, F.at(u, v - 0.30, 0.01), F.at(u, v - 0.27, 0.01), F.at(u, v, w * 0.8), F.at(u, v - 0.03, w * 0.8), { cast: false }); }
  F.block(m.iron, u1, v - 0.005, u2, v + 0.005, w - 0.005, w + 0.005, { cast: false });
  // [which picture, how wide, how long, how much of the width is empty on each side]
  const KIND = [[0, 1.10, 1.05, 0.03], [1, 0.98, 0.98, 0.15], [2, 0.98, 1.08, 0.26], [3, 0.58, 0.72, 0.10]], N = F.n; let on = u1 + 0.05 + r() * 0.15;
  while (on < u2 - 0.5) {
    if (r() < 0.12) { on += 0.45; continue; }              // one that blew away
    const [k, W0, H0, e] = KIND[Math.floor(r() * 4)], W = W0 * (0.92 + r() * 0.14), H = H0 * (0.92 + r() * 0.16), u = on - e * W, end = on + W * (1 - 2 * e); if (end > u2 - 0.03) { on += 0.06; continue; }
    const dye = DYES[Math.floor(r() * DYES.length)], pale = 0.75 + r() * 0.3, sag = 0.015 + r() * 0.03, nx = 4, ny = 5, X = (k % 2) * 0.5, Y = k < 2 ? 0.5 : 0, slip = r() < 0.2 ? r() * 0.16 : 0;
    const at = (i, j) => { const s = i / nx, t = j / ny, c = s * 2 - 1; return { p: F.at(u + s * W, v - t * H - sag * (1 - c * c) - slip * s, w), n: N.map((e) => e * (1 - (t * H + 0.001) * 0.4)), uv: [X + 0.004 + s * 0.492, Y + 0.498 - t * 0.494], c: dye.map((e) => e * pale) }; };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = [at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j)]; F.m.quad(m.wash, ...q.map((e) => e.p), { round: q.map((e) => e.n), uv: q.flatMap((e) => e.uv), color: q[0].c }); }
    on = end + 0.03 + r() * 0.12;
  }
}

// What stands behind an opening is worked out where it is drawn (engine/interior.js). Each corner says how far it is
// from the middle and how high above the floor inside; the third number is the size of the hole, and which room it is.
const step = (v, from, by, n) => Math.max(0, Math.min(n - 1, Math.round((v - from) / by)));
function behind(F, a, lo, z, hi, floor, hung) {
  const [x, y, e] = F.at((a + z) / 2, lo), s = Math.sin(x * 12.9898 + y * 37.719 + e * 78.233) * 43758.5453, c = (a + z) / 2;
  const code = step(z - a, 0.5, 0.08, 16) + step(lo - floor, 0, 0.15, 8) * 16 + step(hi - lo, 0.7, 0.16, 16) * 128 + Math.floor((s - Math.floor(s)) * 127) * 2048 + (hung ? 262144 : 0);
  return (u1, v1, u2, v2) => [[u1 - c, v1 - floor, code], [u2 - c, v1 - floor, code], [u2 - c, v2 - floor, code], [u1 - c, v2 - floor, code]];
}

export function opening(m, F, a, lo, z, hi, { r, door, wood, ground, S, gutted, floor = lo }) {
  const D = 0.26, t = 0.17, room = behind(F, a, lo, z, hi, floor, false), hung = behind(F, a, lo, z, hi, floor, true);
  // cut-stone frame, a hand's breadth proud of the wall
  F.block(S, a - t, lo, a, hi + t, 0, 0.06); F.block(S, z, lo, z + t, hi + t, 0, 0.06);
  F.block(S, a, hi, z, hi + t, 0, 0.06);
  if (!door && lo > 0.2) F.block(S, a - t - 0.05, lo - 0.13, z + t + 0.05, lo, 0, 0.13);
  F.reveal(S, a, lo, z, hi, D);
  const c = { color: wood }, w = z - a, state = r(), h = hi - lo;
  if (gutted || state < 0.13) {                               // nothing left but the hole
    F.rect(m.dark, a, lo, z, hi, -D, { cast: false, colors: room(a, lo, z, hi) });
    if (!gutted && r() < 0.6) F.block(m.paint, a, lo, a + 0.07, hi, -D, -D + 0.06, c);
    return;
  }
  if (door || (ground && r() < 0.35)) {                       // panelled leaves under a fanlight
    const f = hi - Math.min(0.55, h * 0.2);
    F.rect(m.glass, a, f, z, hi, -D + 0.02, { cast: false, colors: room(a, f, z, hi) });
    F.block(m.paint, a, f - 0.05, z, f + 0.05, -D, -D + 0.09, c);
    F.rect(m.paint, a, lo, z, f, -D + 0.04, { ...c, cast: false });
    const n = w > 1 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const x1 = a + (w / n) * i + 0.09, x2 = a + (w / n) * (i + 1) - 0.09;
      for (const [p, q] of [[0.08, 0.36], [0.42, 0.94]]) F.block(m.paint, x1, lo + (f - lo) * p, x2, lo + (f - lo) * q, -D + 0.04, -D + 0.075, c);
    }
    // a notice at eye level, or what the army sprayed after they had been through the house
    notices(m, F, a, lo, z, f, -D + 0.083, n > 1);
    return;
  }
  if (state < 0.25) {                                          // boarded from outside
    F.rect(m.dark, a, lo, z, hi, -D, { cast: false, colors: room(a, lo, z, hi) });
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
    if (ground) notices(m, F, a, lo, z, hi, -D + 0.083, true);
    return;
  }
  // a pair of casements with small panes, some of them out
  const e = 0.06, g = -D + 0.03, fr = -D + 0.075, light = hi - Math.min(0.5, h * 0.22);
  F.rect(m.dark, a, lo, z, hi, -D - 0.05, { cast: false, colors: hung(a, lo, z, hi) });
  const cols = 2, rowsN = h > 1.9 ? 3 : 2;
  for (let i = 0; i < cols; i++) {
    const x1 = a + (w / 2) * i, x2 = a + (w / 2) * (i + 1);
    if (r() < 0.93) F.rect(m.glass, x1, light, x2, hi, g, { cast: false, colors: hung(x1, light, x2, hi) });
    for (let j = 0; j < rowsN; j++) if (r() < 0.86) { const y1 = lo + ((light - lo) * j) / rowsN, y2 = lo + ((light - lo) * (j + 1)) / rowsN; F.rect(m.glass, x1, y1, x2, y2, g, { cast: false, colors: hung(x1, y1, x2, y2) }); }
    for (let j = 1; j < rowsN; j++) { const y = lo + ((light - lo) * j) / rowsN; F.rect(m.paint, x1, y - 0.016, x2, y + 0.016, fr - 0.01, { ...c, cast: false }); }
  }
  const bar = (u1, v1, u2, v2) => F.block(m.paint, u1, v1, u2, v2, g, fr, { ...c, cast: false });
  bar(a, lo, a + e, hi); bar(z - e, lo, z, hi); bar(a, lo, z, lo + e * 1.6); bar(a, hi - e, z, hi);
  bar((a + z) / 2 - 0.05, lo, (a + z) / 2 + 0.05, hi); bar(a, light - 0.04, z, light + 0.04);
}

function balcony(m, F, a, z, v, r) {
  const d = 0.52, h = 0.98;
  F.block(m.stone, a, v - 0.14, z, v, 0, d);
  for (let i = 0, n = Math.max(2, Math.round((z - a) / 0.9)); i <= n; i++) { const u = a + 0.1 + ((z - a - 0.36) * i) / n; F.block(m.stone, u, v - 0.36, u + 0.16, v - 0.14, 0, 0.3); }
  const us = (z - a) / 0.6, A = (u, y, w) => F.at(u, y, w);
  const p = r() < 0.12 ? 0.18 : 0;                              // some have come away from the wall
  F.m.quad(m.rail, A(a, v, d - 0.03), A(z, v - p, d - 0.03), A(z, v + h - p, d + p - 0.03), A(a, v + h, d - 0.03), { us, vs: 1 });
  F.m.quad(m.rail, A(a + 0.022, v, 0), A(a + 0.022, v, d - 0.03), A(a + 0.022, v + h, d - 0.03), A(a + 0.022, v + h, 0), { us: d / 0.6, vs: 1 });
  F.m.quad(m.rail, A(z - 0.022, v - p, d - 0.03), A(z - 0.022, v - p, 0), A(z - 0.022, v + h - p, 0), A(z - 0.022, v + h - p, d - 0.03), { us: d / 0.6, vs: 1 });
  F.block(m.iron, a, v + h - 0.02 - p * 0.5, z, v + h + 0.025 - p * 0.5, d - 0.06, d);
}
