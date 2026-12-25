// CINZA — the towers that tell you where you are in Porto, from anywhere in Porto.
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
