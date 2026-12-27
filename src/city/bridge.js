// CINZA — Ponte Luís I at its true size: a hundred and seventy-two metres of iron arch, one
// road down by the water and one up in the sky. Its drawing board runs along z from the
// Ribeira bank (0) to the Gaia bank (179). The lower deck is down in the river.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BODY, SHOT, ALL } from '../engine/physics.js';
import { DECK } from './places.js';

const iron = (w) => ({ addBox: (...a) => w.physics.made('metal', () => w.physics.addBox(...a)), addCylinder: (...a) => w.physics.made('metal', () => w.physics.addCylinder(...a)) });

export const SPAN = 178.8, UP = DECK, LOW = 9.4, NORTH = -148, SOUTH = 236, BREAK = [58, 126];
// what is left of the lower road: each end lies level with the square it comes out on, as the upper one does
const LOWER = [[6.8, BREAK[0], 8.67], [BREAK[1], 163.4, 9.25]];
const HALF = 4.1;                                          // half the width of a deck

export function buildBridge(world, land, at) {
  const M = world.mats, parts = [], box = new THREE.BoxGeometry(1, 1, 1), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), d = new THREE.Vector3(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const beam = (x0, y0, z0, x1, y1, z1, w, h = w, out = parts) => { d.set(x1 - x0, y1 - y0, z1 - z0); const L = d.length(); q.setFromUnitVectors(Z, d.normalize()); m4.compose(v.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), q, s.set(w, h, L)); out.push(box.clone().applyMatrix4(m4)); };
  const block = (x, y, z, w, h, l, out = parts) => { m4.makeScale(w, h, l).setPosition(x, y, z); out.push(box.clone().applyMatrix4(m4)); };
  const put = (list, mat, cast = true) => { if (!list.length) return null; const o = new THREE.Mesh(mergeGeometries(list), mat); o.castShadow = cast; o.receiveShadow = true; world.scene.add(o); return o; };
  const ground = (x, z) => { const p = at(x, 0, z); return land.shore(p.x, p.z) > 0 ? land.at(p.x, p.z) : -2; };

  // ---- the arch: two ribs leaning together, each a pair of curved chords laced with iron
  const hump = (t) => 1 - (2 * t - 1) ** 2, lo = (t) => 5 + 43 * hump(t), hi = (t) => 21 + 36.4 * hump(t), lean = (t) => 8.4 - 3.9 * hump(t), N = 34;
  for (const e of [-1, 1]) for (let i = 0; i < N; i++) {
    const a = i / N, b = (i + 1) / N, za = a * SPAN, zb = b * SPAN, xa = e * lean(a), xb = e * lean(b);
    beam(xa, lo(a), za, xb, lo(b), zb, 0.72, 0.62); beam(xa, hi(a), za, xb, hi(b), zb, 0.72, 0.62);
    beam(xa, lo(a), za, xb, hi(b), zb, 0.30); beam(xa, hi(a), za, xb, lo(b), zb, 0.30);
    if (i) beam(xa, lo(a), za, xa, hi(a), za, 0.42);
    // between the ribs, but not where the lower road goes through
    if (e > 0) { for (const f of [lo, hi]) { if (f(a) > 14) beam(-xa, f(a), za, xa, f(a), za, 0.26); if (Math.min(f(a), f(b)) > 14) beam(-xa, f(a), za, xb, f(b), zb, 0.17); if (Math.min(f(a), f(b)) > 14) beam(xa, f(a), za, -xb, f(b), zb, 0.17); } }
  }
  // where the iron comes down to the quays it stops whoever walks into it
  const stop = (x0, y0, z0, x1, y1, z1, r) => { const L = Math.hypot(x1 - x0, y1 - y0, z1 - z0), n = Math.ceil(L / 0.45); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, z = z0 + (z1 - z0) * t, p = at(x, 0, z), g = land.shore(p.x, p.z) > -0.5 ? land.at(p.x, p.z) : 1e9, h = r + Math.abs(y1 - y0) / n / 2; if (y + h > g + 0.1 && y - h < g + 1.95) iron(world).addCylinder(x, z, r, y - h, y + h, BODY | SHOT); } };
  for (const e of [-1, 1]) for (const i of [0, 1, 2, N - 3, N - 2, N - 1]) { const a = i / N, b = (i + 1) / N, za = a * SPAN, zb = b * SPAN, xa = e * lean(a), xb = e * lean(b); stop(xa, lo(a), za, xb, lo(b), zb, 0.38); stop(xa, lo(a), za, xb, hi(b), zb, 0.17); stop(xa, hi(a), za, xb, lo(b), zb, 0.17); if (i) stop(xa, lo(a), za, xa, hi(a), za, 0.23); }
  // ---- a deck: two lattice girders, cross-beams, a railing each side
  const girder = (z0, z1, y, deep, step, bend = null) => {
    const n = Math.max(1, Math.round((z1 - z0) / step)), Y = (z) => y + (bend ? bend(z) : 0);
    for (const e of [-1, 1]) for (let i = 0; i < n; i++) {
      const a = z0 + ((z1 - z0) * i) / n, b = z0 + ((z1 - z0) * (i + 1)) / n, x = e * (HALF - 0.35), ya = Y(a), yb = Y(b);
      beam(x, ya - 0.42, a, x, yb - 0.42, b, 0.34, 0.24); beam(x, ya - deep, a, x, yb - deep, b, 0.34, 0.24);
      beam(x, ya - 0.42, a, x, yb - deep, b, 0.15); beam(x, ya - deep, a, x, yb - 0.42, b, 0.15); beam(x, ya - 0.42, a, x, ya - deep, a, 0.2);
      if (e > 0) { beam(-HALF, ya - 0.42, a, HALF, ya - 0.42, a, 0.2, 0.34); beam(-x, ya - deep, a, x, yb - deep, b, 0.12); }
      const rx = e * HALF; beam(rx, ya + 1.1, a, rx, yb + 1.1, b, 0.09, 0.07); beam(rx, ya + 0.1, a, rx, yb + 0.1, b, 0.06); beam(rx, ya, a, rx, ya + 1.15, a, 0.1);
      const bars = Math.max(2, Math.round((b - a) / 0.42)); for (let k = 1; k < bars; k++) { const t = k / bars, z = a + (b - a) * t, yy = ya + (yb - ya) * t; block(rx, yy + 0.58, z, 0.028, 1.0, 0.028, rail); }
    }
  }, rail = [];
  girder(NORTH, SOUTH, UP, 3.4, 4.4);
  for (const [a, b, y] of LOWER) girder(a, b, y, 2.1, 4);
  // what is left of the middle hangs from the arch or has gone into the river
  for (const [z, y, rx, rz, l] of [[66, 7.2, 0.52, 0.10, 17], [113, 4.4, -0.62, -0.2, 21], [89, -0.6, 0.12, 0.42, 14]]) { const g = new THREE.Group(); g.position.set(rz * 4, y, z); g.rotation.set(rx, 0.08, rz); const deck = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2, 0.35, l), M.rust), a = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.9, l), M.iron), b = a.clone(); a.position.set(3.7, -1, 0); b.position.set(-3.7, -1, 0); for (const o of [deck, a, b]) { o.castShadow = o.receiveShadow = true; g.add(o); } world.scene.add(g); }
  // hangers from the arch to the lower road, columns from the arch to the upper one
  for (let i = 1; i < N; i++) {
    const t = i / N, z = t * SPAN; if (i % 2 === 0) for (const e of [-1, 1]) {
      if (lo(t) > LOW + 2 && (z < BREAK[0] + 1 || z > BREAK[1] - 1)) { const D = LOWER[z < BREAK[0] + 1 ? 0 : 1][2]; beam(e * lean(t), lo(t), z, e * HALF, D - 0.4, z, 0.2); const p = at(e * HALF, 0, z); iron(world).addCylinder(e * HALF, z, 0.16, D, D + 4, BODY | SHOT); }
      else if (lo(t) > LOW + 2) beam(e * lean(t), lo(t), z, e * (lean(t) - 0.5), lo(t) - 3 - ((i * 7) % 5) * 2.4, z + 0.8, 0.13);
      if (UP - 3.4 - hi(t) > 1.4) { beam(e * lean(t), hi(t), z, e * (HALF - 0.35), UP - 3.4, z, 0.42); if (e > 0) { const y1 = hi(t), y2 = UP - 3.4; beam(-lean(t), y1, z, HALF - 0.35, y2, z, 0.16); beam(lean(t), y1, z, -HALF + 0.35, y2, z, 0.16); } }
    }
  }
  // ---- iron piers under the approaches, and stone where the arch comes to ground
  for (const z of [-32, -66, -101, 208]) { const g = ground(0, z); if (UP - 3.4 - g < 4) continue; const top = UP - 3.4, w = Math.min(z > 200 ? 1.7 : 9, 1 + (top - g) * 0.05); for (const e of [-1, 1]) for (const f of [-1, 1]) beam(e * 3.5 * w, g - 1, z + f * 1.7 * w, e * 3.5, top, z + f * 1.5, 0.34); const n = Math.max(2, Math.round((top - g) / 5)); for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, K = (t) => w + (1 - w) * t, Y = (t) => g + (top - g) * t; for (const f of [-1, 1]) { beam(-3.5 * K(a), Y(a), z + f * 1.6, 3.5 * K(b), Y(b), z + f * 1.6, 0.14); beam(3.5 * K(a), Y(a), z + f * 1.6, -3.5 * K(b), Y(b), z + f * 1.6, 0.14); beam(-3.5 * K(b), Y(b), z + f * 1.6, 3.5 * K(b), Y(b), z + f * 1.6, 0.2); } } world.solid(-4.6, 4.6, g - 1, g + 6, z - 2, z + 2); }
  const stone = [], trim = [];
  for (const z of [-6.5, SPAN + 6.5]) for (const e of [-1, 1]) {
    const x = e * 9.2, g = Math.min(ground(x, z), LOW) - 3, h = UP - 3.6 - g; block(x, g + h * 0.5, z, 6.4, h, 8.6, stone); for (const y of [LOW + 5.4, UP - 14, UP - 4.2]) block(x, y, z, 7.2, 0.7, 9.4, trim); block(x, UP - 3.3, z, 6.9, 0.7, 9.1, trim); world.solid(x - 3.2, x + 3.2, g, UP - 3.3, z - 4.3, z + 4.3); block(e * 4.9, UP - 7, z, 3, 7.4, 6, stone);
  }
  put(stone, M.graniteBig); put(trim, M.granite);
  // ---- what you walk on
  const floor = (z0, z1, y, mat, w = HALF * 2) => { const g = new THREE.BoxGeometry(w, 0.3, z1 - z0), o = new THREE.Mesh(g, mat); o.position.set(0, y - 0.15, (z0 + z1) / 2); o.castShadow = o.receiveShadow = true; world.scene.add(o); world.walkable(o); iron(world).addBox(0, (z0 + z1) / 2, w / 2, (z1 - z0) / 2, y - 0.5, y - 0.02, 0, SHOT); };
  floor(NORTH, SOUTH, UP, M.stoneFloor); for (const [a, b, y] of LOWER) floor(a, b, y, M.cobbleSmall);
  for (const [z0, z1, y] of [[NORTH, SOUTH, UP], ...LOWER]) for (const e of [-1, 1]) world.solid(e * HALF - 0.07, e * HALF + 0.07, y - 0.4, y + 1.12, z0, z1, BODY);
  for (const [i, z] of BREAK.entries()) world.solid(-HALF, HALF, LOWER[i][2], LOWER[i][2] + 1.1, z - 0.1, z + 0.1, BODY);
  // the metro ran up here: two tracks let into the slabs, and the wires that fed it
  const steel = []; for (const x of [-2.55, -1.12, 1.12, 2.55]) block(x, UP + 0.012, (NORTH + SOUTH) / 2, 0.07, 0.03, SOUTH - NORTH, steel); put(steel, M.rust, false);
  // one pair of poles in five has lost its arms: a wire strung to those is down, off the last arm that still
  // has it and away along the deck
  const arm = (i) => i >= 0 && i % 5 !== 2 && NORTH + 12 + i * 27 < SOUTH;
  for (let z = NORTH + 12, i = 0; z < SOUTH; z += 27, i++) for (const e of [-1, 1]) {
    const px = e * (HALF - 0.12); beam(px, UP, z, px, UP + 6.6, z, 0.13); iron(world).addCylinder(px, z, 0.1, UP, UP + 6, ALL); if (!arm(i)) continue;
    beam(px, UP + 6.2, z, e * 1.7, UP + 6.35, z, 0.05); beam(e * 1.8, UP + 6.35, z, e * 1.8, UP + 6.08, z, 0.03);
    const sag = (t) => UP + 6.1 - 4 * t * (1 - t) * 0.35; if (arm(i + 1) && (i * 3 + e) % 4 !== 1) for (let k = 0; k < 6; k++) beam(e * 1.8, sag(k / 6), z + 4.5 * k, e * 1.8, sag((k + 1) / 6), z + 4.5 * (k + 1), 0.02);
    for (const d of [-1, 1]) if (!arm(i + d) && i + d >= 0 && z + d * 27 < SOUTH && (i + e) % 2) {
      let p = [e * 1.8, UP + 6.08, z]; const to = (x, y, zz) => { beam(...p, x, y, zz, 0.02); p = [x, y, zz]; };
      for (let k = 1; k <= 9; k++) { const t = k / 9; to(e * (1.8 + 0.12 * Math.sin(t * 5)), UP + 6.08 * (1 - t) ** 0.92 + 0.03, z + d * (0.9 * t ** 3)); }
      for (let k = 1; k <= 22; k++) to(e * (1.8 + 0.95 * (1 - Math.exp(-k / 9)) + 0.22 * Math.sin(k * 0.9 + i)), UP + 0.03, z + d * (0.9 + k * 0.6));
    }
  }
  put(rail, M.iron, false); put(parts, M.iron);
}
