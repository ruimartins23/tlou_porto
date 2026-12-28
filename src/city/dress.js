// CINZA — what was left lying in the streets: by the army in the first weeks, by the people
// after them, and by nobody at all in the years since.
import * as THREE from 'three';
import { prop, partSize } from '../engine/props.js';
import { surface } from '../engine/materials.js';
import { hatchback, bus, tram, metro, Kit } from './vehicles.js';
import { building } from './shape.js';
import { PLACES, place, DECK } from './places.js';
import { BODY, SHOT, SIGHT, ALL } from '../engine/physics.js';

const rng = (s) => { s = (Math.abs(Math.floor(s)) % 2147483646) + 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const PAINTS = ['#a9a79c', '#7d8a94', '#8f4a3c', '#3f5a52', '#b7a98a', '#55616d', '#c4c2b8', '#6f3f36', '#2f3b46', '#94875f'];

// the way the story goes, for deciding how much a street deserves
export const ROUTE = [[-51, 45], [-10, 30], [-20, -20], [-45, -90], [-100, -200], [-165, -238], [-60, -330], [60, -420], [165, -500], [175, -590], [140, -700], [139, -850], [260, -905], [380, -905], [467, -880], [330, -700], [170, -600], [20, -590], [-120, -575], [-40, -470], [60, -410], [120, -340], [110, -240], [200, -215], [246, -150], [300, 100], [340, 260], [330, 380], [200, 440], [150, 390], [60, 350], [-54, 420]];
export const nearRoute = (x, z) => { let b = 1e9; for (let i = 0; i + 1 < ROUTE.length; i++) { const [ax, az] = ROUTE[i], [bx, bz] = ROUTE[i + 1], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); b = Math.min(b, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return b; };

export class Dresser {
  constructor(world, land) { this.w = world; this.land = land; this.P = world.physics; this.walls = null; }
  y(x, z) { return this.P.floorAt(x, z, this.land.at(x, z) + 1.2) ?? this.land.at(x, z); }

  // room for a thing: nothing solid within r, dry, and not on a cliff
  room(x, z, r, slope = 0.22) {
    const L = this.land; if (!L.within(x, z) || L.shore(x, z) < r + 0.3) return false; const y = L.at(x, z);
    for (let k = 0; k < 8; k++) { const a = k * 0.785, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (Math.abs(L.at(px, pz) - y) > slope * r + 0.12 || this.P.inside(px, y + 0.7, pz)) return false; }
    return !this.P.inside(x, y + 0.7, z);
  }
  // whether somebody can still get by a thing against a wall: a clear metre on the side away from it, all along
  // nothing runs through a car standing here: a railing is thinner than any gap between the points `room` asks about
  whole(x, z, yaw, L = 2.25, W = 0.98) {
    const c = Math.cos(yaw), s = Math.sin(yaw), y = this.land.at(x, z), hit = (a, b, u, v) => { const X = x + a * c + b * s, Z = z - a * s + b * c, dx = u * c + v * s, dz = v * c - u * s, l = Math.hypot(dx, dz); return !!this.P.raycast(X, Math.max(y, this.land.at(X, Z)) + 0.55, Z, dx / l, 0, dz / l, l, BODY); };
    for (let v = -W; v <= W + 0.01; v += W / 3) if (hit(-L, v, 2 * L, 0)) return false; for (let u = -L; u <= L + 0.01; u += L / 5) if (hit(u, -W, 0, 2 * W)) return false; return true;
  }
  by(x, z, nx, nz, r) { for (const s of [-r, -r / 2, 0, r / 2, r]) for (const d of [0.12, 0.5, 0.95]) { const X = x + nx * (r + d) - nz * s, Z = z + nz * (r + d) + nx * s; if (this.P.inside(X, this.land.at(X, Z) + 0.7, Z)) return false; } return true; }
  tilt(x, z, yaw, l = 1.4) { const c = Math.cos(yaw), s = Math.sin(yaw), h = (a, b) => this.land.at(x + a * c + b * s, z - a * s + b * c); return { pitch: Math.atan2(h(l, 0) - h(-l, 0), 2 * l), roll: -Math.atan2(h(0, 0.8) - h(0, -0.8), 1.6) }; }

  // One scanned thing. `solid`: true, false, or a height.
  put(id, x, z, yaw = 0, { y = null, k = 1, part = 'all', solid = true, lie = null, lean = 0, paint = null, dust = 0.4, sink = 0.01, tilt = false } = {}) {
    const s = partSize(id, part), o = prop(id, part, { dust, paint }), g = new THREE.Group(), cx = (s.min[0] + s.max[0]) / 2, cz = (s.min[2] + s.max[2]) / 2; y ??= this.y(x, z);
    o.position.set(-cx * k, -s.min[1] * k, -cz * k); o.scale.setScalar(k); g.add(o); g.position.set(x, y - sink, z); const T = tilt ? this.tilt(x, z, yaw, 0.5) : { pitch: 0, roll: 0 };
    if (lie) { const q = new THREE.Group(); o.position.y = (-(s.min[1] + s.max[1]) / 2) * k; q.add(o); g.add(q); if (lie === 'x') { q.rotation.x = Math.PI / 2; q.position.y = ((s.max[2] - s.min[2]) / 2) * k; } else { q.rotation.z = Math.PI / 2; q.position.y = ((s.max[0] - s.min[0]) / 2) * k; } }
    g.rotation.set(T.roll + lean, yaw, T.pitch, 'YZX'); this.w.scene.add(g);
    if (solid) { let hx = ((s.max[0] - s.min[0]) / 2) * k, hz = ((s.max[2] - s.min[2]) / 2) * k, h = (s.max[1] - s.min[1]) * k; if (lie === 'x') [hz, h] = [h / 2, hz * 2]; else if (lie === 'z') [hx, h] = [h / 2, hx * 2]; if (typeof solid === 'number') h = solid; this.P.addBox(x, z, hx, hz, y - 0.2, y + h, yaw); }
    return g;
  }

  // the nearest house front to a point: where on it, and which way it looks
  front(x, z, max = 14) {
    this.walls ||= (() => { const g = new Map(); this.land.map.buildings.forEach((raw, i) => { const b = building(raw, i, this.land); if (b.lift) return; b.p.forEach((a, j) => { if (b.edges[j] !== '2') return; const c = b.p[(j + 1) % b.p.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 2.2) return; const e = { a, c, L, nx: (c[1] - a[1]) / L, nz: -(c[0] - a[0]) / L, H: b.H, y: b.y }, k = `${Math.floor((a[0] + c[0]) / 48)}|${Math.floor((a[1] + c[1]) / 48)}`; if (!g.has(k)) g.set(k, []); g.get(k).push(e); }); }); return g; })();
    let best = null; const I = Math.floor(x / 24), J = Math.floor(z / 24); for (let i = I - 1; i <= I + 1; i++) for (let j = J - 1; j <= J + 1; j++) for (const e of this.walls.get(`${i}|${j}`) || []) { const dx = e.c[0] - e.a[0], dz = e.c[1] - e.a[1], t = Math.max(0.12, Math.min(0.88, ((x - e.a[0]) * dx + (z - e.a[1]) * dz) / (e.L * e.L))), px = e.a[0] + dx * t, pz = e.a[1] + dz * t, d = Math.hypot(x - px, z - pz); if (d < max && (x - px) * e.nx + (z - pz) * e.nz > -0.2 && (!best || d < best.d)) best = { ...e, d, x: px, z: pz, yaw: Math.atan2(e.nx, e.nz) }; }
    return best;
  }

  // something painted on or nailed to a wall near a point
  onWall(x, z, tex, w, h, up = 1.7, { board = false, lean = 0 } = {}) {
    const f = this.front(x, z); if (!f) return null; const y = this.y(f.x + f.nx * 0.6, f.z + f.nz * 0.6), m = new THREE.MeshStandardMaterial({ map: tex, transparent: !board, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); m.name = 'painted sign';
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(f.x + f.nx * 0.13, y + up, f.z + f.nz * 0.13); o.rotation.set(0, f.yaw, lean, 'YXZ'); o.receiveShadow = true; this.w.scene.add(o);
    if (board) { const b = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, h + 0.06, 0.05), this.w.mats.woodDark); b.position.set(f.x + f.nx * 0.10, y + up, f.z + f.nz * 0.10); b.rotation.copy(o.rotation); b.castShadow = true; this.w.scene.add(b); } return f;
  }

  barriers(x1, z1, x2, z2, gap = null) { const L = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(L / 1.75)), yaw = -Math.atan2(z2 - z1, x2 - x1); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; if (gap && t > gap[0] && t < gap[1]) continue; const x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t, r = rng(x * 91 + z * 7); if (this.P.inside(x, this.y(x, z) + 0.6, z)) continue; this.put('concrete_road_barrier_02', x, z, yaw + (r() - 0.5) * 0.12, { tilt: true, sink: 0.05 }); } }
  sandbags(x, z, yaw, n = 5, rows = 3) {
    this.bag ||= (() => { const g = new THREE.SphereGeometry(1, 9, 6), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const f = (v, k) => Math.sign(v) * Math.pow(Math.abs(v), k); P.setXYZ(i, f(P.getX(i), 0.62) * 0.34, f(P.getY(i), 0.8) * 0.115, f(P.getZ(i), 0.7) * 0.2); } g.computeVertexNormals(); return g; })(); this.sack ||= surface({ scan: 'white_plaster_02', name: 'sacking', size: 0.9, tint: '#8a7b5c', bump: 1.6, vary: 0.4, moss: 0.3 });
    const y = this.y(x, z), c = Math.cos(yaw), s = Math.sin(yaw), r = rng(x * 13 + z * 31); for (let j = 0; j < rows; j++) for (let i = 0; i < n - (j % 2); i++) { const u = (i - (n - 1 - (j % 2)) / 2) * 0.6, o = new THREE.Mesh(this.bag, this.sack); o.position.set(x + u * c, y + 0.1 + j * 0.19, z - u * s); o.rotation.set(0, yaw + (r() - 0.5) * 0.3, (r() - 0.5) * 0.12); o.castShadow = o.receiveShadow = true; this.w.scene.add(o); } this.P.addBox(x, z, n * 0.31, 0.24, y - 0.3, y + rows * 0.19 + 0.05, yaw); this.w.coverPoints?.push?.({ pos: new THREE.Vector3(x - s * 0.9, y, z - c * 0.9), taken: false });
  }

  // army canvas: a ridge tent you can walk through, open at both ends
  tent(x, z, yaw, { L = 7.6, W = 4.8, beds = 3 } = {}) {
    this.canvas ||= surface({ scan: 'white_plaster_02', name: 'canvas', size: 1.4, tint: '#7f7d5e', bump: 0.9, vary: 0.45, grime: 0.5, rough: 1.05 });
    const y = this.y(x, z), g = new THREE.Group(), H = 1.65, R = 2.75, box = (w, h, d, a, b, c, rx = 0, mat = this.canvas, rz = 0) => { const o = new THREE.Mesh(this.w.unitBox(), mat); o.scale.set(w, h, d); o.position.set(a, b, c); o.rotation.set(rx, 0, rz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    const run = Math.hypot(W / 2 + 0.25, R - H + 0.1), a = Math.atan2(R - H + 0.1, W / 2 + 0.25); for (const s of [-1, 1]) { box(L + 0.3, 0.03, run, 0, (R + H) / 2 - 0.02, s * (W / 4 + 0.06), s * a); box(L, H, 0.03, 0, H / 2, s * W / 2, s * -0.03); for (const e of [-1, 0, 1]) box(0.05, H + 0.1, 0.05, e * (L / 2 - 0.05), H / 2, s * (W / 2 - 0.06), 0, this.w.mats.wood); for (const e of [-1, 1]) box(0.03, H * 1.02, W * 0.2, e * L / 2, H / 2, s * W * 0.4); }
    box(L, 0.06, 0.06, 0, R - 0.04, 0, 0, this.w.mats.wood); for (const e of [-1, 1]) box(0.06, R, 0.06, e * (L / 2 - 0.08), R / 2, 0, 0, this.w.mats.wood); g.position.set(x, y - 0.03, z); g.rotation.y = yaw; this.w.scene.add(g);
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (u, v) => [x + u * c + v * s, z - u * s + v * c]; for (const q of [-1, 1]) { const [px, pz] = at(0, q * W / 2); this.P.addBox(px, pz, L / 2, 0.06, y - 0.3, y + H, yaw); } { this.P.addBox(x, z, L / 2, W / 2, y + H + 0.3, y + R, yaw, SHOT | SIGHT); } for (const e of [-1, 1]) this.P.addCylinder(...at(e * (L / 2 - 0.08), 0), 0.07, y, y + R, BODY);
    const r = rng(x * 3 + z); for (let i = 0; i < beds; i++) { const [px, pz] = at(-L / 2 + 1.3 + i * ((L - 2.4) / Math.max(1, beds - 1)), W / 2 - 1.15); this.put('old_bed_frame', px, pz, yaw + (r() < 0.25 ? 0.4 : 0) + Math.PI, { y, solid: 0.6 }); } { const [px, pz] = at(L * 0.22, -W / 2 + 0.6); this.put('medical_box', px, pz, yaw + 0.4, { y, solid: false }); const [qx, qz] = at(-L * 0.28, -W / 2 + 0.55); this.put('old_military_crate', qx, qz, yaw, { y }); }
  }

  // sheets of corrugated iron on posts: what the Corvos build with
  ironWall(x1, z1, x2, z2, h = 2.9, { gap = null, y = null } = {}) { const L = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(L / 1.1)), yaw = -Math.atan2(z2 - z1, x2 - x1), M = this.w.mats; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; if (gap && t > gap[0] && t < gap[1]) continue; const x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t, g = y ?? this.y(x, z), r = rng(x * 57 + z * 11), k = h * (0.86 + r() * 0.2), o = new THREE.Mesh(new THREE.BoxGeometry(L / n + 0.08, k, 0.05), M.metal), p = new THREE.Mesh(new THREE.BoxGeometry(0.1, h, 0.1), M.woodDark); o.position.set(x + Math.sin(yaw) * (r() - 0.5) * 0.08, g + k / 2 - 0.1, z + Math.cos(yaw) * (r() - 0.5) * 0.08); o.rotation.set((r() - 0.5) * 0.05, yaw, (r() - 0.5) * 0.05); p.position.set(x + Math.cos(yaw) * L / n / 2 - Math.sin(yaw) * 0.09, g + h / 2 - 0.1, z - Math.sin(yaw) * L / n / 2 - Math.cos(yaw) * 0.09); p.rotation.y = yaw; for (const q of [o, p]) { q.castShadow = q.receiveShadow = true; this.w.scene.add(q); } this.P.addBox(x, z, L / n / 2 + 0.04, 0.09, g - 0.4, g + k - 0.1, yaw); } }
}

// lettering: stencilled, daubed, or on a board
export function letters(lines, { ink = '#d9cfb4', bg = null, w = 512, h = 256, font = '700 64px "Arial Narrow", Arial, sans-serif', drip = false, border = false, worn = 0.25 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }), r = rng(lines.join('').length * 97 + w); if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); } if (border) { x.strokeStyle = ink; x.lineWidth = 10; x.strokeRect(12, 12, w - 24, h - 24); }
  x.fillStyle = ink; x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; lines.forEach((t, i) => { const yy = (h * (i + 0.5)) / lines.length + (lines.length > 1 ? (0.5 - (i + 0.5) / lines.length) * h * 0.12 : 0); x.save(); if (drip) x.rotate((r() - 0.5) * 0.03); x.fillText(t, w / 2, yy, w - 44); x.restore(); if (drip) for (let k = 0; k < t.length * 0.5; k++) { const px = w * 0.1 + r() * w * 0.8; if (x.getImageData(px, yy, 1, 1).data[3] > 100) x.fillRect(px, yy, 2 + r() * 3, 14 + r() * 60); } });
  x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 260 * worn * 4; i++) { x.globalAlpha = r() * 0.6; x.fillRect(r() * w, r() * h, 2 + r() * 16, 1 + r() * 5); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const daub = (...l) => letters(l, { ink: '#8d1f16', font: '700 74px "Marker Felt", "Comic Sans MS", cursive', drip: true, w: 768, h: 128 * l.length + 40, worn: 0.12 }), chalk = (...l) => letters(l, { ink: '#dcd6c4', font: '400 60px "Marker Felt", cursive', w: 768, h: 100 * l.length + 30, worn: 0.4 }), army = (...l) => letters(l, { ink: '#e6dfc8', bg: '#4a4f36', border: true, w: 640, h: 90 * l.length + 60, font: '700 58px "Arial Narrow", Arial, sans-serif' });

export function dress(world, land) {
  const D = new Dresser(world, land), P = world.physics, R = rng(8128); world.coverPoints ||= [];
  const car = (x, z, yaw, o = {}) => { const t = D.tilt(x, z, yaw); hatchback(world, x, land.at(x, z), z, yaw, { ...t, ...o }); }, cloth = (x, z, yaw) => world.carWreck(x, z, land.at(x, z), yaw);

  // ================================================================ Ribeira
  const F = [6, 34], fy = land.at(...F), M = world.mats, basin = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 0.75, 16), M.graniteBig), cube = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.75, 1.75), M.granite); basin.position.set(F[0], fy + 0.3, F[1]); cube.position.set(F[0], fy + 2.05, F[1]); cube.rotation.set(Math.atan(Math.SQRT1_2), 0, Math.PI / 4); for (const o of [basin, cube]) { o.castShadow = o.receiveShadow = true; world.scene.add(o); } P.addCylinder(...F, 2.75, fy - 1, fy + 0.75); P.addCylinder(...F, 0.9, fy, fy + 3.3);
  for (const [x, z, a] of [[-14, 33, 0.4], [-13, 35.4, 2.8], [-15.6, 36, 4.4], [18, 27, 1.1], [20, 28.6, 3.6]]) if (D.room(x, z, 0.5)) D.put('plastic_monobloc_chair_01', x, z, a, { lie: (x * 7) % 3 > 1 ? 'x' : null, solid: false });
  D.onWall(-8, 14, daub('NÃO BEBAS DO RIO'), 4.6, 1.0, 2.1); D.onWall(-70, 34, chalk('DIA 40', 'fecharam as pontes'), 3.2, 1.0, 1.7);
  // ================================================================ the squares
  D.onWall(-150, -222, army('RECOLHER OBRIGATÓRIO', '18H00 — 07H00'), 2.2, 0.95, 2.2, { board: true }); D.onWall(-60, -335, daub('OS SINOS CHAMAM-NOS'), 5.2, 1.0, 2.2); D.onWall(40, -425, chalk('ELES OUVEM', 'NÓS TAMBÉM'), 3.0, 1.0, 1.8);
  tram(world, 158, land.at(158, -606), -606, 0.10, D.tilt(158, -606, 0.10, 3)); bus(world, 205, land.at(205, -607), -607, 0.35, D.tilt(205, -607, 0.35, 4));
  D.barriers(176, -560, 192, -556, [0.35, 0.6]); D.sandbags(181, -563, -0.2, 6, 3); D.onWall(150, -560, army('ZONA DE QUARENTENA', 'EXÉRCITO PORTUGUÊS'), 2.6, 1.1, 2.4, { board: true });
  // ---- Praça da Liberdade: the king on their horse, green with eight wet winters
  { const x = 143, z = -668, y = land.at(x, z); for (const [w, h, d, up] of [[7.4, 0.5, 9.6, 0], [6.0, 0.5, 8.2, 0.5], [2.9, 4.4, 5.0, 1.0], [3.4, 0.4, 5.6, 5.3]]) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), up === 1.0 ? M.graniteBig : M.granite); o.position.set(x, y + up + h / 2 - 0.15, z); o.castShadow = o.receiveShadow = true; world.scene.add(o); } P.addBox(x, z, 3.7, 4.8, y - 1, y + 0.35); P.addBox(x, z, 3.0, 4.1, y, y + 0.85); P.addBox(x, z, 1.7, 2.8, y, y + 9); D.put('horse_statue_01', x, z, Math.PI, { y: y + 5.55, k: 20, solid: false, paint: '#6f8f7a', dust: 0.1 }); }
  // ---- Avenida dos Aliados: field hospital number three
  for (let i = 0; i < 6; i++) { const z = -752 - i * 21, x = 139 + (i % 2 ? 6.5 : -6.5); if (D.room(x, z, 4.2, 0.12)) D.tent(x, z, Math.PI / 2 + (i % 2 ? 0.04 : -0.05), { beds: 3 }); if (D.room(139 - (i % 2 ? 6 : -6), z + 6, 1.2)) D.put('flood_lights', 139 - (i % 2 ? 6 : -6), z + 6, i * 1.3, { k: 1.25 }); }
  for (const [id, x, z, a] of [['portable_generator', 131, -741, 0.4], ['wheelchair_01', 143, -748, 2.2], ['wheelchair_01', 133, -794, 4.1], ['old_military_crate', 146, -768, 0.2], ['old_military_crate', 146.4, -770, 1.4], ['ammo_box', 145, -769, 0.7], ['metal_office_desk', 139, -738, 0.1], ['folding_wooden_stool', 138, -736.4, 1.2], ['vintage_suitcase', 135, -760, 0.4], ['vintage_suitcase', 141, -812, 1.9]]) if (D.room(x, z, 0.6)) D.put(id, x, z, a, { solid: !['vintage_suitcase', 'ammo_box'].includes(id) });
  D.barriers(120, -728, 158, -724, [0.4, 0.56]); bus(world, 116, land.at(116, -800), -800, 1.62, D.tilt(116, -800, 1.62, 4)); bus(world, 163, land.at(163, -850), -850, 1.45, D.tilt(163, -850, 1.45, 4)); D.onWall(108, -735, army('HOSPITAL DE CAMPANHA 3', 'TRIAGEM ←'), 2.8, 1.1, 2.4, { board: true }); D.onWall(110, -870, daub('A MARIANA TENTOU'), 4.4, 1.0, 2.2);
  // ---- up to the market
  D.onWall(420, -880, letters(['MERCADO DO BOLHÃO', 'SÓ TROCA · ARMAS À PORTA'], { ink: '#e8dcae', bg: '#5a2f1c', border: true, w: 768, h: 220 }), 3.6, 1.05, 2.5, { board: true });
  // ---- Clérigos: a tram that lost its brakes
  tram(world, -30, land.at(-30, -585), -585, 0.02, D.tilt(-30, -585, 0.02, 3)); D.onWall(-70, -575, daub('NÃO TOQUEM NOS SINOS'), 5.4, 1.0, 2.3);
  D.onWall(100, -355, daub('CORVOS', 'VOLTA PARA TRÁS'), 4.0, 1.7, 2.3);

  // ================================================================ the top road of the bridge
  const B = world.onBridge; if (B) {
    const at = (x, z) => B(x, DECK, z), y = DECK, wall = (za, gap) => { const a = at(-4, za), b = at(4, za); D.ironWall(a.x, a.z, b.x, b.z, 3.0, { gap, y }); };
    wall(-120, [0.36, 0.64]); for (const [x, z, a] of [[-1.85, 24, 0], [-1.85, 38.2, 0], [1.85, 96, 0]]) { const p = at(x, z); metro(world, p.x, y + 0.02, p.z, 0.2325 + Math.PI / 2 + a); } { const p = at(1.5, 62); metro(world, p.x, y + 0.02, p.z, 0.2325 + Math.PI / 2 + 0.16); }
    for (const [id, x, z, a] of [['barrel_03', -2.8, -116, 0], ['barrel_03', 2.9, -112, 1], ['old_tyre', 2.2, -110, 0.4], ['wooden_crate_02', -3, -108, 0.3], ['vintage_suitcase', 2.9, 6, 0.6], ['wheelchair_01', -2.6, 78, 2.6], ['vintage_suitcase', 2.6, 121, 1.1], ['concrete_road_barrier_02', -2.2, 132, 0.2], ['concrete_road_barrier_02', 1.6, 146, -0.1], ['barrel_03', -3, 168, 0.4]]) { const p = at(x, z); D.put(id, p.x, p.z, 0.2325 + a, { y, solid: id !== 'vintage_suitcase' }); }
    for (const z of [-114, -100]) { const p = at(z < -110 ? -1.2 : 1.4, z); const s0 = D.y; D.y = () => y; D.sandbags(p.x, p.z, 0.2325, 5, 3); D.y = s0; }
  }

  // ================================================================ everywhere else, by rule
  const S = land.map.streets, off = [], story = Object.values(PLACES).map((p) => place(world, p)), clear = (x, z, r) => story.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 > r * r);
  S.forEach(([pts, kind, w10, name, up, steps], si) => {
    if (steps || kind === 'steps' || up) return; const w = w10 / 10, r = rng(land.seat(si) * 7 + 41); let L = 8 + r() * 20;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const ax = pts[i] / 20, az = pts[i + 1] / 20, dx = pts[i + 2] / 20 - ax, dz = pts[i + 3] / 20 - az, l = Math.hypot(dx, dz); if (l < 0.5) continue; let t = L; while (t < l) {
        const x = ax + (dx * t) / l, z = az + (dz * t) / l, d = nearRoute(x, z), side = r() < 0.5 ? -1 : 1, nx = -dz / l, nz = dx / l, yaw = -Math.atan2(dz, dx) + (r() < 0.5 ? Math.PI : 0) + (r() - 0.5) * 0.18, q = r(), keep = d < 40 ? 0.62 : d < 120 ? 0.4 : 0.2, o = Math.max(0, w / 2 - 1.15), px = x + nx * side * o, pz = z + nz * side * o;
        if (q < keep && w >= 5 && clear(px, pz, 5.5) && D.room(px, pz, 2.1, 0.2)) { const kindOf = r(), paint = PAINTS[Math.floor(r() * PAINTS.length)]; const turn = kindOf < 0.62 || kindOf >= 0.8 ? 0 : (r() - 0.5) * 0.8;
          // nobody parks where nobody could get by, with a clear metre along the other side, nor through a railing: a little further out, then, or not at all
          const at = (k) => [px - nx * side * k, pz - nz * side * k], open = ([cx, cz]) => { if (!D.whole(cx, cz, yaw + (kindOf >= 0.62 && kindOf < 0.8 ? turn : 0))) return false; for (let a = -2.4; a <= 2.4; a += 0.8) for (const u of [1.2, 1.55, 1.9]) { const X = cx + (dx * a) / l - nx * side * u, Z = cz + (dz * a) / l - nz * side * u; if (world.physics.inside(X, land.at(X, Z) + 0.7, Z)) return false; } return true; };
          const spot = [0, 0.6, 1.2].map(at).find(open), by = !!spot, [cx, cz] = spot || [];
          if (!by) { /* left empty */ } else if (kindOf < 0.62) car(cx, cz, yaw, { color: paint }); else if (kindOf < 0.8) car(cx, cz, yaw + turn, { burnt: true }); else cloth(cx, cz, yaw); }
        t += 15 + r() * 34;
      } L = Math.max(0, t - l);
    }
  });
  // against the walls: rubbish, boxes, a chair somebody sat on to wait
  const LITTER = [['bags', 5], ['metal_trash_can', 2], ['wooden_crate_02', 3], ['cardboard_box_01', 3], ['old_tyre', 2], ['barrel_03', 2], ['plastic_monobloc_chair_01', 2], ['utility_box_02', 2], ['vintage_suitcase', 1], ['wicker_basket_01', 1], ['painted_wooden_bench', 1]], sum = LITTER.reduce((s, a) => s + a[1], 0), SOFT = new Set(['cardboard_box_01', 'wicker_basket_01', 'vintage_suitcase', 'old_tyre']);
  D.front(0, 0); for (const l of D.walls.values()) for (const e of l) {
    const r = rng(e.a[0] * 37 + e.a[1] * 91), t = 0.15 + r() * 0.7, bx = e.a[0] + (e.c[0] - e.a[0]) * t, bz = e.a[1] + (e.c[1] - e.a[1]) * t, d = nearRoute(bx, bz); if (r() > (d < 45 ? 0.34 : d < 120 ? 0.12 : 0.03)) continue; const o = 0.55 + r() * 0.2, x = bx + e.nx * o, z = bz + e.nz * o; if (!land.within(x, z) || land.shore(x, z) < 1 || P.inside(x, land.at(x, z) + 0.6, z)) continue;
    let k = r() * sum, id = LITTER[0][0]; for (const [n, w] of LITTER) { if ((k -= w) <= 0) { id = n; break; } } if (!SOFT.has(id) && !D.by(x, z, e.nx, e.nz, id === 'bags' ? 0.78 : 0.62)) continue; const yaw = Math.atan2(e.nx, e.nz) + (r() - 0.5) * 0.5; if (id === 'bags') world.bags(x + e.nx * 0.1, z + e.nz * 0.1, D.y(x, z), 2 + Math.floor(r() * 4)); else { D.put(id, x, z, yaw, { solid: !SOFT.has(id), lie: id === 'old_tyre' || (id === 'metal_trash_can' && r() < 0.5) || (id === 'plastic_monobloc_chair_01' && r() < 0.4) ? 'x' : null, tilt: true }); if (id === 'cardboard_box_01' && r() < 0.6) D.put(id, x + e.nz * 0.5, z - e.nx * 0.5, yaw + 0.7, { solid: false, tilt: true }); }
  }
  // the lamps the map remembers
  const LP = land.map.lamps; for (let i = 0; i < LP.length; i += 2) { const x = LP[i] / 20, z = LP[i + 1] / 20, d = nearRoute(x, z); if (d > 170 && i % 6) continue; if (!P.inside(x, land.at(x, z) + 1, z) && land.shore(x, z) > 0.6) world.lamp(x, z, land.at(x, z), { broken: (i * 7) % 11 === 0 }); }
  return D;
}
