// CINZA — what the city used to move in: hatchbacks, buses, the yellow trams, the metro.
// Modelled from their side elevations; nobody has washed or driven one for eight years.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surface } from '../engine/materials.js';
import { BODY, SHOT, SIGHT, ALL } from '../engine/physics.js';

let MATS = null;
const metal = (w) => ({ addBox: (...a) => w.physics.made('metal', () => w.physics.addBox(...a)) });

export function coachwork(world) {
  return MATS || (MATS = {
    paint: surface({ scan: 'white_plaster_02', name: 'coachwork', size: 1.7, painted: true, gain: 1.0, rough: 0.55, bump: 0.35, vary: 0.35, grime: 0.7, under: { scan: 'rusty_metal_04', size: 1.3, amount: 0.34 } }),
    burnt: surface({ scan: 'rusty_metal_04', name: 'burnt', size: 1.6, metal: 0.25, tint: '#8d6f5c', vary: 0.5, bump: 1.4 }),
    glass: Object.assign(new THREE.MeshStandardMaterial({ color: 0x0b0e10, roughness: 0.16, metalness: 0.1 }), { name: 'old glass' }),
    dark: world.mats.dark, rubber: Object.assign(new THREE.MeshStandardMaterial({ color: 0x141312, roughness: 0.92 }), { name: 'rubber' }), iron: world.mats.iron,
  });
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _c = new THREE.Color();

// Parts gathered by material and set down as one object.
export class Kit {
  constructor(world) { this.w = world; this.M = coachwork(world); this.l = new Map(); }
  add(mat, g, color = null) {
    if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); const n = g.attributes.position.count;
    if (mat === 'paint') { _c.set(color || '#ffffff'); const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) _c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); if (!this.l.has(mat)) this.l.set(mat, []); this.l.get(mat).push(g); return this;
  }
  box(mat, x, y, z, w, h, d, color, rx = 0, ry = 0, rz = 0) { return this.add(mat, new THREE.BoxGeometry(w, h, d).applyMatrix4(_m.compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), new THREE.Vector3(1, 1, 1))), color); }
  // a slab with its long edges rounded off, lying along x
  loaf(mat, x, y, z, L, H, W, r, color) {
    const s = new THREE.Shape(), a = W / 2, b = H / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b);
    return this.add(mat, new THREE.ExtrudeGeometry(s, { depth: L, bevelEnabled: false, curveSegments: 4 }).translate(0, 0, -L / 2).rotateY(Math.PI / 2).translate(x, y, z), color);
  }
  wheel(x, y, z, r, w, flat = 0.06) { const t = new THREE.CylinderGeometry(r, r, w, 18).rotateX(Math.PI / 2), P = t.attributes.position; for (let i = 0; i < P.count; i++) if (P.getY(i) < -r + flat) P.setY(i, -r + flat); this.add('rubber', t.translate(x, y - flat, z)); return this.add('iron', new THREE.CylinderGeometry(r * 0.58, r * 0.58, w + 0.02, 12).rotateX(Math.PI / 2).translate(x, y - flat, z)); }
  put(x, y, z, yaw, { pitch = 0, roll = 0 } = {}) {
    const g = new THREE.Group(); for (const [k, l] of this.l) { const o = new THREE.Mesh(mergeGeometries(l), this.M[k] || this.w.mats[k]); o.castShadow = o.receiveShadow = true; g.add(o); }
    g.position.set(x, y, z); g.rotation.set(roll, yaw, pitch, 'YZX'); this.w.scene.add(g); return g;
  }
}

// ---- a small hatchback of the eighties. Nose towards +x.
const LOWER = [[-1.78, 0.36], [-1.83, 0.62], [-1.74, 0.90], [-1.60, 0.97], [0.72, 0.93], [1.55, 0.80], [1.80, 0.70], [1.84, 0.42], [1.78, 0.26], [-1.70, 0.24]], CAB = [[-1.62, 0.95], [-1.36, 1.40], [-1.20, 1.45], [0.02, 1.43], [0.22, 1.38], [0.92, 0.91]];
export function hatchback(world, x, y, z, yaw, { color = '#8a8f86', burnt = false, pitch = 0, roll = 0 } = {}) {
  const K = new Kit(world), mat = burnt ? 'burnt' : 'paint', W = 1.5, WX = [-1.08, 1.14], R = 0.275;
  const s = new THREE.Shape(); LOWER.forEach(([a, b], i) => (i ? s.lineTo(a, b) : s.moveTo(a, b)));
  // the wheel arches bite into the sill, front first as the outline comes back along the bottom
  const o = new THREE.Shape(); LOWER.slice(0, 9).forEach(([a, b], i) => (i ? o.lineTo(a, b) : o.moveTo(a, b))); for (const wx of [...WX].reverse()) { o.lineTo(wx + 0.36, 0.25); o.absarc(wx, 0.27, 0.36, 0, Math.PI, false); } o.lineTo(-1.70, 0.24);
  const body = new THREE.ExtrudeGeometry(o, { depth: W - 0.12, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2, curveSegments: 8 }).translate(0, 0, -(W - 0.12) / 2); K.add(mat, body, color);
  K.box('dark', 0.03, 0.42, 0, 3.3, 0.34, W - 0.34);
  const c = new THREE.Shape(); CAB.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); const cab = new THREE.ExtrudeGeometry(c, { depth: W - 0.16, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 }).translate(0, 0, -(W - 0.16) / 2), P = cab.attributes.position;
  const lean = (yy) => 1 - Math.max(0, yy - 0.93) * 0.34; for (let i = 0; i < P.count; i++) P.setZ(i, P.getZ(i) * lean(P.getY(i))); cab.computeVertexNormals(); K.add(mat, cab, color);
  // glass, or the hole where it was
  const G = burnt ? 'dark' : 'glass', half = (W - 0.16) / 2 + 0.036;
  const pane = (pts, sd) => { const v = []; const q = pts.map(([a, b]) => [a, b, sd * half * lean(b)]); for (let i = 1; i < q.length - 1; i++) v.push(...q[0], ...(sd > 0 ? [...q[i], ...q[i + 1]] : [...q[i + 1], ...q[i]])); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); K.add(G, g); };
  for (const sd of [-1, 1]) { pane([[-0.36, 0.99], [0.70, 0.97], [0.16, 1.33], [-0.36, 1.36]], sd); pane([[-1.42, 1.00], [-0.45, 0.99], [-0.45, 1.36], [-1.20, 1.37]], sd); K.box(mat, 0.62, 1.02, sd * (half + 0.09), 0.10, 0.10, 0.16, '#26251f'); K.box('dark', -0.05, 0.60, sd * (W / 2 + 0.006), 0.012, 0.52, 0.012); K.box('iron', 0.25, 0.80, sd * (W / 2 + 0.012), 0.14, 0.025, 0.02); }
  const slope = (x1, y1, x2, y2, w, off) => { const a = Math.atan2(y2 - y1, x2 - x1), L = Math.hypot(x2 - x1, y2 - y1); K.box(G, (x1 + x2) / 2 + off, (y1 + y2) / 2 + 0.03, 0, L * 0.86, 0.02, w, null, 0, 0, a); }; slope(0.92, 0.91, 0.22, 1.38, W * 0.80, 0.03); slope(-1.62, 0.95, -1.36, 1.40, W * 0.78, -0.03);
  for (const e of [-1, 1]) { K.box(mat, e * 1.84, 0.42, 0, 0.12, 0.17, W + 0.06, '#2d2c28'); for (const sd of [-1, 1]) K.box(burnt ? 'dark' : 'glass', e * (e > 0 ? 1.775 : 1.805), 0.66, sd * 0.55, 0.06, 0.15, 0.26); }
  WX.forEach((wx, i) => { for (const sd of [-1, 1]) if (!burnt || (i + (sd > 0 ? 1 : 0)) % 3) K.wheel(wx, R, sd * (W / 2 - 0.09), R, 0.17, burnt ? 0.12 : 0.05); });
  K.put(x, y, z, yaw, { pitch, roll }); metal(world).addBox(x, z, 1.86, 0.80, y - 0.4, y + 0.93, yaw); metal(world).addBox(x - 0.33 * Math.cos(yaw), z + 0.33 * Math.sin(yaw), 1.12, 0.68, y + 0.9, y + 1.42, yaw);
}

// ---- anything long with a row of windows: bus, tram, metro. Nose towards +x.
export function coach(world, x, y, z, yaw, o) {
  const K = new Kit(world), { L, W, H, base = 0.32, low, high, trim, bays, wheels, sill = 0.95, head = 2.15, r = 0.16, doors = [], side = 1, pitch = 0, roll = 0, roof = null, front = true, fill = null } = o, T = 0.06;
  K.loaf('paint', 0, (base + sill) / 2, 0, L, sill - base, W, 0.05, low); K.loaf('paint', 0, (head + H) / 2, 0, L, H - head, W, r, high); if (roof) K.loaf('paint', 0, H + 0.02, 0, L - 0.3, 0.12, W * 0.8, 0.05, roof);
  K.box('dark', 0, base - 0.08, 0, L * 0.86, 0.24, W * 0.7); K.box('paint', 0, sill + 0.03, 0, L + 0.02, 0.06, W + 0.03, trim);
  const w = (L - 0.5) / bays; for (const sd of [-1, 1]) for (let i = 0; i <= bays; i++) { const px = -L / 2 + 0.25 + i * w; K.box('paint', px, (sill + head) / 2, sd * (W / 2 - T / 2), 0.11, head - sill, T, high); if (i === bays) continue; const n = (i * 7 + (sd > 0 ? 3 : 0) + Math.round(Math.abs(x))) % 5; if (doors.includes(i) && sd === side) { K.box('dark', px + w / 2, (base + head) / 2 + 0.05, sd * (W / 2 - 0.02), w - 0.16, head - base, 0.08); K.box('glass', px + w * 0.28, (base + head) / 2 + 0.05, sd * (W / 2 - 0.12), 0.05, head - base - 0.1, 0.5); } else if (n === 1) K.box('paint', px + w / 2, (sill + head) / 2, sd * (W / 2 - 0.05), w - 0.14, head - sill - 0.08, 0.03, '#7a6a52'); else if (n !== 3) K.box('glass', px + w / 2, (sill + head) / 2, sd * (W / 2 - 0.05), w - 0.12, head - sill, 0.02); }
  for (const e of [-1, 1]) { K.box('glass', e * (L / 2 - 0.04), (sill + head) / 2, 0, 0.03, head - sill, W - 0.3); for (const sd of [-1, 1]) { K.box('paint', e * (L / 2 - 0.05), (sill + head) / 2, sd * (W / 2 - 0.09), 0.1, head - sill, 0.18, high); K.box('glass', e * (L / 2 + 0.005), base + 0.32, sd * W * 0.32, 0.03, 0.17, 0.26); } K.box('paint', e * (L / 2), (sill + head) / 2, 0, 0.05, head - sill, 0.06, high); if (front) K.box('dark', e * (L / 2 + 0.005), head + 0.18, 0, 0.03, 0.24, W * 0.5); K.box('iron', e * (L / 2 + 0.05), base + 0.04, 0, 0.12, 0.2, W * 0.92); }
  K.box('dark', 0, sill - 0.28, 0, L - 0.4, 0.04, W - 0.2);                                         // the floor inside
  for (let i = 0; i < bays; i++) if ((i * 5) % 3) for (const sd of [-1, 1]) K.box('paint', -L / 2 + 0.6 + i * w, sill + 0.1, sd * (W / 2 - 0.42), 0.1, 0.72, 0.62, '#4d3a2a');
  for (const [wx, rr] of wheels) for (const sd of [-1, 1]) K.wheel(wx, rr, sd * (W / 2 - 0.16), rr, 0.26, 0.04);
  fill?.(K); const g = K.put(x, y, z, yaw, { pitch, roll });
  metal(world).addBox(x, z, L / 2 + 0.06, W / 2 + 0.03, y - 0.6, y + sill + 0.05, yaw); metal(world).addBox(x, z, L / 2, W / 2, y + sill, y + H, yaw, BODY); metal(world).addBox(x, z, L / 2, W / 2, y + head, y + H, yaw, SHOT | SIGHT); for (const e of [-1, 1]) metal(world).addBox(x + e * Math.cos(yaw) * L * 0.25, z - e * Math.sin(yaw) * L * 0.25, 0.1, W / 2, y + sill, y + head, yaw, SIGHT); return g;
}
export const bus = (world, x, y, z, yaw, o = {}) => coach(world, x, y, z, yaw, { L: 11.6, W: 2.5, H: 3.0, base: 0.34, sill: 1.12, head: 2.32, low: '#d9d6cc', high: '#e2dfd5', trim: '#2f5f95', bays: 8, doors: [0, 4, 7], wheels: [[-3.4, 0.48], [3.7, 0.48]], r: 0.22, fill: (K) => { for (const sd of [-1, 1]) K.box('paint', 0, 0.62, sd * 1.256, 11.0, 0.34, 0.012, '#2f5f95'); K.box('iron', -2, 3.05, 0, 2.2, 0.22, 1.5); }, ...o });
export const tram = (world, x, y, z, yaw, o = {}) => coach(world, x, y, z, yaw, { L: 8.6, W: 2.25, H: 3.12, base: 0.46, sill: 1.32, head: 2.42, low: '#c9942c', high: '#e0d3ae', trim: '#5b2f1c', bays: 7, doors: [0, 6], wheels: [[-1.1, 0.36], [1.1, 0.36]], r: 0.3, roof: '#8b8676', fill: (K) => {
  for (const sd of [-1, 1]) { K.box('paint', 0, 2.36, sd * 1.13, 8.4, 0.09, 0.02, '#5b2f1c'); K.box('paint', 0, 0.55, sd * 1.13, 8.4, 0.06, 0.02, '#5b2f1c'); } for (const e of [-1, 1]) { K.box('iron', e * 4.42, 0.40, 0, 0.5, 0.05, 1.9); K.box('glass', e * 4.33, 1.18, 0, 0.08, 0.26, 0.26); } K.box('paint', 0, 3.28, 0, 5.4, 0.22, 1.1, '#c8bea0'); K.box('iron', -1.6, 3.9, 0.1, 3.4, 0.05, 0.05, null, 0, 0.05, -0.32); }, ...o });
export const metro = (world, x, y, z, yaw, o = {}) => coach(world, x, y, z, yaw, { L: 13.4, W: 2.45, H: 3.35, base: 0.28, sill: 1.12, head: 2.55, low: '#c9a62e', high: '#d8d8d4', trim: '#33363a', bays: 7, doors: [1, 5], wheels: [[-4.6, 0.3], [4.6, 0.3]], r: 0.3, roof: '#9a9c9c', fill: (K) => { for (const e of [-1, 1]) K.box('iron', e * 3.4, 3.5, 0, 3.2, 0.26, 1.5); }, ...o });
