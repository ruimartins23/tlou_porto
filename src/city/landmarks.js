// CINZA — the towers that tell you where you are in Porto, from anywhere in Porto.
import { dyes, slopes } from './bytes.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const box = new THREE.BoxGeometry(1, 1, 1), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
class Pile {
  constructor() { this.l = []; }
  block(x, y, z, w, h, d, ry = 0) { m.compose(new THREE.Vector3(x, y + h / 2, z), q.setFromEuler(e.set(0, ry, 0)), new THREE.Vector3(w, h, d)); this.l.push(box.clone().applyMatrix4(m)); return this; }
  add(g, x, y, z) { const o = g.index ? g : g; o.translate(x, y, z); this.l.push(o); return this; }
  up(scene, mat, at, yaw = 0) { if (!this.l.length) return; const o = new THREE.Mesh(mergeGeometries(this.l), mat); o.position.set(...at); o.rotation.y = yaw; o.castShadow = o.receiveShadow = true; scene.add(o); return o; }
}

// One storey of a baroque tower: walls, corner pilasters, a cornice, and an opening on each
// side that is a window, a niche or a bell.
function storey(P, y, w, h, { hole = 'window', urns = false, rail = false } = {}) {
  P.stone.block(0, y, 0, w, h, w);
  for (const a of [-1, 1]) for (const b of [-1, 1]) { P.trim.block(a * (w / 2 - 0.3), y, b * (w / 2 - 0.3), 1.0, h - 0.5, 1.0); if (urns) { P.trim.block(a * (w / 2 - 0.1), y + h + 0.6, b * (w / 2 - 0.1), 0.6, 1.0, 0.6); P.trim.add(new THREE.SphereGeometry(0.42, 8, 6), a * (w / 2 - 0.1), y + h + 2.0, b * (w / 2 - 0.1)); } }
  P.trim.block(0, y + h - 0.55, 0, w + 0.7, 0.35, w + 0.7).block(0, y + h - 0.2, 0, w + 1.5, 0.55, w + 1.5).block(0, y, 0, w + 0.5, 0.6, w + 0.5);
  if (rail) for (const s of [-1, 1]) { P.trim.block(0, y + h + 1.15, s * (w / 2 + 0.5), w + 1.2, 0.16, 0.22).block(s * (w / 2 + 0.5), y + h + 1.15, 0, 0.22, 0.16, w + 1.2); for (let i = 0, n = Math.round(w / 0.55); i <= n; i++) { const u = -w / 2 - 0.4 + ((w + 0.8) * i) / n; P.trim.block(u, y + h + 0.3, s * (w / 2 + 0.5), 0.17, 0.9, 0.17).block(s * (w / 2 + 0.5), y + h + 0.3, u, 0.17, 0.9, 0.17); } }
  const hw = hole === 'bell' ? w * 0.36 : Math.min(1.9, w * 0.26), hh = hole === 'bell' ? h * 0.62 : h * 0.4, y0 = y + (hole === 'bell' ? h * 0.12 : h * 0.3);
  for (let k = 0; k < 4; k++) {
    const t = (k * Math.PI) / 2, c = Math.cos(t), s = Math.sin(t), at = (u, d) => [u * c + d * s, -u * s + d * c], [x, z] = at(0, w / 2 - 0.02);
    P.dark.block(x, y0, z, hw, hh, 0.12, t); const arch = new THREE.CylinderGeometry(hw / 2, hw / 2, 0.12, 14, 1, false, -Math.PI / 2, Math.PI); arch.rotateX(Math.PI / 2); arch.rotateZ(Math.PI); arch.rotateY(t); P.dark.add(arch, x, y0 + hh, z);
    for (const a of [-1, 1]) { const [u, v] = at(a * (hw / 2 + 0.16), w / 2 + 0.05); P.trim.block(u, y0 - 0.2, v, 0.32, hh + 0.3, 0.3, t); } { const [u, v] = at(0, w / 2 + 0.1); P.trim.block(u, y0 - 0.45, v, hw + 0.9, 0.28, 0.5, t).block(u, y0 + hh + hw / 2 + 0.1, v, hw * 0.9 + 0.5, 0.34, 0.45, t); }
  }
}
const piles = () => ({ stone: new Pile(), trim: new Pile(), dark: new Pile() });
const raise = (world, P, at, yaw, tall, r) => { P.stone.up(world.scene, world.mats.graniteBig, at, yaw); P.trim.up(world.scene, world.mats.granite, at, yaw); P.dark.up(world.scene, world.mats.dark, at, yaw); world.physics.addBox(at[0], at[2], r, r, at[1] - 2, at[1] + tall, yaw); };

// Torre dos Clérigos: Nasoni's, 1763. Seventy-five metres.
export function clerigos(world, land) {
  const x = -138.6, z = -549, y = land.at(x, z) - 0.3, P = piles(); let h = 0;
  for (const [w, t, o] of [[7.6, 11, {}], [7.4, 9.5, {}], [7.2, 10.5, {}], [7.0, 11.5, { hole: 'bell', rail: true, urns: true }]]) { storey(P, h, w, t, o); h += t; }
  storey(P, h, 4.9, 9, { hole: 'bell', rail: true, urns: true }); h += 9;
  storey(P, h, 3.3, 6.2, { hole: 'bell', urns: true }); h += 6.2;
  P.stone.add(new THREE.CylinderGeometry(1.1, 1.7, 5.2, 8), 0, h + 2.6, 0); P.trim.add(new THREE.SphereGeometry(1.35, 12, 8), 0, h + 6.0, 0).add(new THREE.ConeGeometry(0.8, 3.4, 8), 0, h + 8.6, 0).add(new THREE.SphereGeometry(0.42, 10, 8), 0, h + 10.6, 0);
  P.dark.block(0, h + 10.8, 0, 0.14, 2.6, 0.14).block(0, h + 12.2, 0, 1.2, 0.14, 0.14);
  raise(world, P, [x, y, z], -0.19, 60, 3.9); world.locations.clerigos = new THREE.Vector3(x + 7, y, z + 6);
}

// Câmara Municipal: the town hall at the top of Aliados, with its seventy-metre clock tower.
export function camara(world, land) {
  const x = 193.6, z = -1041, y = land.at(x, z) + 26, P = piles(); let h = 0;
  for (const [w, t, o] of [[9, 9, {}], [8, 13, { rail: true, urns: true }], [6.6, 9, { hole: 'bell', rail: true }]]) { storey(P, h, w, t, o); h += t; }
  P.stone.add(new THREE.CylinderGeometry(2.2, 3.0, 4.5, 8), 0, h + 2.2, 0).add(new THREE.ConeGeometry(2.5, 7.5, 8), 0, h + 8.2, 0); P.dark.block(0, h + 11.5, 0, 0.14, 3, 0.14);
  for (let k = 0; k < 4; k++) { const t = (k * Math.PI) / 2, c = new THREE.CylinderGeometry(1.5, 1.5, 0.3, 24); c.rotateX(Math.PI / 2); c.rotateY(t); P.trim.add(c, Math.sin(t) * 4.05, 19.4, Math.cos(t) * 4.05); }
  raise(world, P, [x, y, z], -0.15, 42, 4.5);
}

// The hills past the edge of the map, as the satellite saw them.
export function beyond(world, land, material) {
  const { n, step, x0, z0, h } = land.map.outer, b = land.box, P = [], I = [], at = (i, j) => h[j * n + i] / 10;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) P.push(x0 + i * step, at(i, j), z0 + j * step);
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const x = x0 + i * step, z = z0 + j * step; if (x >= b.x1 - 1 && x + step <= b.x2 + 1 && z >= b.z1 - 1 && z + step <= b.z2 + 1) continue; const a = j * n + i; if (Math.max(at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)) < -1) continue; I.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); g.computeVertexNormals();
  const o = new THREE.Mesh(g, material); o.castShadow = false; o.receiveShadow = false; o.userData.own = o.userData.baked = o.userData.city = true; o.layers.enable(4); world.scene.add(o);
}

// Past the wall nobody goes, but the city did not stop there: rows of houses climb the hills
// on both banks, thinner the further they are, with trees where it is too steep to build.
export function suburbs(world, land, houses, green) {
  const { n, step, x0, z0, h } = land.map.outer, b = land.box, H = (i, j) => h[j * n + i] / 10, SLICES = 16, mx = (b.x1 + b.x2) / 2, mz = (b.z1 + b.z2) / 2;
  // cut like a cake round the middle of the map: only the slices in front of you are drawn
  const slices = Array.from({ length: SLICES }, () => ({ P: [], N: [], C: [], U: [], L: [], I: [], TP: [], TN: [], TI: [] })); let P, N, C, U, L, I, TP, TN, TI; const into = (x, z) => { ({ P, N, C, U, L, I, TP, TN, TI } = slices[Math.min(SLICES - 1, Math.floor(((Math.atan2(z - mz, x - mx) + Math.PI) / (Math.PI * 2)) * SLICES))]); };
  const at = (x, z) => { const u = (x - x0) / step, v = (z - z0) / step, i = Math.floor(u), j = Math.floor(v), p = u - i, q = v - j; if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return -99; return p + q < 1 ? H(i, j) + (H(i + 1, j) - H(i, j)) * p + (H(i, j + 1) - H(i, j)) * q : H(i + 1, j + 1) + (H(i, j + 1) - H(i + 1, j + 1)) * (1 - p) + (H(i + 1, j) - H(i + 1, j + 1)) * (1 - q); };
  let seed = 7; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const TONES = [[0.62, 0.58, 0.49], [0.70, 0.67, 0.60], [0.55, 0.44, 0.30], [0.50, 0.52, 0.52], [0.58, 0.36, 0.26], [0.42, 0.47, 0.50], [0.66, 0.56, 0.36], [0.46, 0.43, 0.38]];
  const quad = (A, B, D, E, kind, uv, c, s) => { const k = P.length / 3, ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = E[0] - A[0], vy = E[1] - A[1], vz = E[2] - A[2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; for (const v of [A, B, D, E]) { P.push(...v); N.push(x / l, y / l, z / l); C.push(...c); L.push(kind, s); } U.push(...uv); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  const over = land.map.buildings.filter(([q]) => { for (let i = 0; i < q.length; i += 2) { const x = q[i] / 20, z = q[i + 1] / 20; if (x < b.x1 || x > b.x2 || z < b.z1 || z > b.z2) return true; } return false; }).map(([q]) => [q[0] / 20, q[1] / 20]);
  const tree = (x, z, y, R) => { const k = TP.length / 3, A = 7, B = 4; for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { const a = ((i % A) / A) * 6.2832 + R, t = (j / B) * Math.PI, w = 1 + 0.22 * Math.sin((i % A) * 2.7 + j * 1.9 + R * 9), X = Math.sin(t) * Math.cos(a), Y = Math.cos(t), Z = Math.sin(t) * Math.sin(a); TP.push(x + X * R * w, y + R * 0.75 + Y * R * w, z + Z * R * w); TN.push(X, Y, Z); if (i < A && j < B) { const m = k + j * (A + 1) + i; TI.push(m, m + 1, m + A + 1, m + 1, m + A + 2, m + A + 1); } } };
  for (let gz = b.z1 - 1000; gz < b.z2 + 1000; gz += 30) for (let gx = b.x1 - 1000; gx < b.x2 + 1000; gx += 34) {
    const x = gx + (r() - 0.5) * 9, z = gz + (r() - 0.5) * 7, out = Math.max(b.x1 - x, x - b.x2, b.z1 - z, z - b.z2); if (out < 7 || r() < (out - 60) / 820) { r(); continue; } into(x, z);
    const y = at(x, z); if (y < 4) continue; const steep = Math.max(Math.abs(at(x + 9, z) - at(x - 9, z)), Math.abs(at(x, z + 9) - at(x, z - 9)));
    if (steep > 9 || r() < 0.16) { for (let k = 0; k < 3; k++) { const X = x + (r() - 0.5) * 22, Z = z + (r() - 0.5) * 20, Y = at(X, Z); if (Y > 3 && Math.max(b.x1 - X, X - b.x2, b.z1 - Z, Z - b.z2) > 45) tree(X, Z, Y, 2.6 + r() * 2.8); } continue; }
    if (out < 40 && over.some((o) => Math.hypot(o[0] - x, o[1] - z) < 26)) continue;
    // one row: two to four houses under roofs of different heights, along streets that turn with the hill
    const yaw = Math.sin(Math.floor(x / 230) * 3.1 + Math.floor(z / 260) * 5.7) * 0.7 + (r() < 0.25 ? Math.PI / 2 : 0), c = Math.cos(yaw), s = Math.sin(yaw), D = 4.6 + r() * 1.8, m = 2 + Math.floor(r() * 3), W = 5 + r() * 3.4; let u = (-m * W) / 2;
    for (let k = 0; k < m; k++) {
      const u1 = u, u2 = (u += W), pt = (a, e, v) => [x + c * a - s * e, v, z + s * a + c * e], corners = [[u1, -D], [u2, -D], [u2, D], [u1, D]].map(([a, e]) => { const q = pt(a, e, 0); return at(q[0], q[2]); }), lo = Math.min(...corners) - 0.5, hi = Math.max(...corners), F = 2 + Math.floor(r() * 3.2), top = hi + F * 3.05, tone = TONES[Math.floor(r() * TONES.length)].map((q) => q * (0.72 + r() * 0.3)), q = Math.floor(r() * 90), w = Math.max(2, Math.round(W / 2.1)), cells = (top - lo) / 3.05, rise = 1.7 + r() * 0.9;
      quad(pt(u1, D, lo), pt(u2, D, lo), pt(u2, D, top), pt(u1, D, top), 1, [0, -cells + F, w, -cells + F, w, F, 0, F], tone, q); quad(pt(u2, -D, lo), pt(u1, -D, lo), pt(u1, -D, top), pt(u2, -D, top), 1, [0, -cells + F, w, -cells + F, w, F, 0, F], tone, q + 1);
      for (const [a, e] of [[u1, 1], [u2, -1]]) { quad(pt(a, -D * e, lo), pt(a, D * e, lo), pt(a, D * e, top), pt(a, -D * e, top), 0, [0, 0, 0, 0, 0, 0, 0, 0], tone, q); quad(pt(a, -D * e, top), pt(a, D * e, top), pt(a, 0, top + rise), pt(a, 0, top + rise), 0, [0, 0, 0, 0, 0, 0, 0, 0], tone, q); }
      quad(pt(u1, D + 0.35, top - 0.1), pt(u2, D + 0.35, top - 0.1), pt(u2, 0, top + rise), pt(u1, 0, top + rise), 3, [0, 0, 0, 0, 0, 0, 0, 0], [1, 1, 1], q); quad(pt(u2, -D - 0.35, top - 0.1), pt(u1, -D - 0.35, top - 0.1), pt(u1, 0, top + rise), pt(u2, 0, top + rise), 3, [0, 0, 0, 0, 0, 0, 0, 0], [1, 1, 1], q);
    }
  }
  const mesh = (p, nr, i, m, more) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(slopes(nr), 4, true)); for (const [k, v, w] of more) g.setAttribute(k, k === 'color' ? new THREE.BufferAttribute(dyes(v), 4, true) : new THREE.Float32BufferAttribute(v, w)); g.setIndex(i); const o = new THREE.Mesh(g, m); o.name = 'suburbs'; o.castShadow = o.receiveShadow = false; o.matrixAutoUpdate = false; o.userData.own = o.userData.baked = o.userData.city = true; o.layers.enable(4); world.scene.add(o); };
  for (const q of slices) { if (q.P.length) mesh(q.P, q.N, q.I, houses, [['color', q.C, 3], ['uv', q.U, 2], ['look', q.L, 2]]); if (q.TP.length) mesh(q.TP, q.TN, q.TI, green, [['uv', new Array((q.TP.length / 3) * 2).fill(0), 2]]); }
}

// Where a street runs into the wall, the board the army left on it.
export function warnings(world, land) {
  const e = land.map.sealed, at = [], c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#b9a14a'; g.fillRect(0, 0, 512, 256); g.strokeStyle = '#17140f'; g.lineWidth = 12; g.strokeRect(14, 14, 484, 228); g.fillStyle = '#17140f'; g.textAlign = 'center'; g.font = '700 74px "Arial Narrow", Arial, sans-serif'; g.fillText('QUARENTENA', 256, 112, 440); g.font = '600 38px "Arial Narrow", Arial, sans-serif'; g.fillText('PROIBIDA A PASSAGEM', 256, 168, 440); g.font = '500 24px "Arial Narrow", Arial, sans-serif'; g.fillText('EXÉRCITO PORTUGUÊS', 256, 212, 440);
  let s = 5; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; g.globalCompositeOperation = 'multiply'; for (let k = 0; k < 90; k++) { g.fillStyle = `rgba(${70 + r() * 60 | 0},${40 + r() * 25 | 0},${18 + r() * 14 | 0},${0.08 + r() * 0.3})`; const x = r() * 512, y = r() * 256; g.fillRect(x, y, 2 + r() * 5, 10 + r() * 90); g.beginPath(); g.arc(x, y, 2 + r() * 13, 0, 7); g.fill(); }
  for (const [p, kind, w10, , up] of land.map.streets) { if (up || kind === 'steps' || w10 < 35) continue; for (let i = 0; i + 3 < p.length; i += 2) { const a = [p[i] / 20, p[i + 1] / 20], b = [p[i + 2] / 20, p[i + 3] / 20]; for (const [k, v, n] of [[0, e.x1, 1], [0, e.x2, -1], [1, e.z1, 1], [1, e.z2, -1]]) { if ((a[k] - v) * (b[k] - v) >= 0) continue; const t = (v - a[k]) / (b[k] - a[k]), o = a[1 - k] + (b[1 - k] - a[1 - k]) * t; if (o < (k ? e.x1 : e.z1) || o > (k ? e.x2 : e.z2)) continue; at.push(k ? [o, v + n * 0.31, n > 0 ? 0 : Math.PI] : [v + n * 0.31, o, n > 0 ? Math.PI / 2 : -Math.PI / 2]); } } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, metalness: 0.25 }), o = new THREE.InstancedMesh(new THREE.BoxGeometry(2.1, 1.05, 0.03), m, at.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  at.forEach(([x, z, a], i) => o.setMatrixAt(i, M.compose(new THREE.Vector3(x, land.at(x, z) + 2.35, z), q.setFromAxisAngle(Y, a), new THREE.Vector3(1, 1, 1)))); o.name = 'warnings'; o.castShadow = false; o.receiveShadow = true; o.frustumCulled = false; world.scene.add(o); return at;
}
