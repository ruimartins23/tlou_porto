// CINZA — who is who. Casts the people of the city, and grows on them what grew.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Body, loadPeople } from './engine/people.js';
import { surface } from './engine/materials.js';

export const loadCast = () => loadPeople(['man1', 'man2', 'man3', 'man4', 'man5', 'man6', 'woman1', 'woman2', 'amelia', 'amparo', 'beatriz', 'ines']);

// Whoever is near looks at this one, as people do.
export function eyesOn(body) { Body.hero = body; (Body.seen ||= new THREE.Vector3()).setFromMatrixPosition(body.bones.head.matrixWorld); Body.seen.y += 0.07; }

// Per-body variation is drawn from where a body stands, never from Math.random, so the
// same street holds the same dead every time.
export function bodyRng(seed) {
  let a = (seed | 0) || 1;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function person(cast, look = {}) {
  const b = new Body(cast, { dirt: 0.35, ...look });
  b.group.userData.body = b;
  return b;
}

// ---------------------------------------------------------------- the growth
let shelfMat = null;
const RIM = new THREE.Color(0xcdbb98), FLESH = new THREE.Color(0x8a5c38), ROOT = new THREE.Color(0x2a1d17);

// One bracket of fungus: a ragged fan, thick at the root, thin and pale at the lip.
function shelf(rnd, size) {
  const A = 9, Rn = 4, pos = [], col = [], ind = [], c = new THREE.Color();
  const wave = rnd() * 6, k = 2 + Math.floor(rnd() * 3), sweep = 1.9 + rnd() * 0.9;
  for (const side of [1, -1]) for (let r = 0; r <= Rn; r++) for (let a = 0; a <= A; a++) {
    const t = r / Rn, th = (a / A - 0.5) * sweep;
    const rag = 1 + Math.sin(th * k * 2 + wave) * 0.12 * t + (rnd() - 0.5) * 0.05 * t;
    const d = t * size * rag, curl = Math.sin(th * k + wave) * 0.16 * t * size + t * t * size * 0.22;
    pos.push(Math.sin(th) * d, curl + side * (1 - t * 0.86) * size * 0.13, Math.cos(th) * d);
    const ring = 0.5 + 0.5 * Math.sin(t * 17 + wave);
    c.copy(ROOT).lerp(FLESH, Math.min(1, t * 1.5)).lerp(RIM, Math.max(0, t - 0.55) * 1.9 * (side > 0 ? 1 : 0.6)).multiplyScalar(0.82 + ring * 0.22);
    col.push(c.r, c.g, c.b);
  }
  const W = A + 1, half = (Rn + 1) * W;
  for (let s = 0; s < 2; s++) for (let r = 0; r < Rn; r++) for (let a = 0; a < A; a++) {
    const i = s * half + r * W + a, q = [i, i + W, i + 1, i + 1, i + W, i + W + 1];
    ind.push(...(s ? [q[0], q[2], q[1], q[3], q[5], q[4]] : q));
  }
  for (let a = 0; a < A; a++) { const i = Rn * W + a, j = half + i; ind.push(i, j, i + 1, i + 1, j, j + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(ind); g.computeVertexNormals();
  return g;
}

// spots: [x, y, z, outward x, y, z, size] in the body's modelled space
function growth(rnd, spots, sunk = 0.2, parts = []) {
  shelfMat ??= surface({ scan: 'mossy_rock', name: 'fungus', size: 0.45, painted: true, gray: 1, gain: 1.75, vary: 0.2, bump: 0.9, local: 1, side: THREE.DoubleSide });
  const m = new THREE.Matrix4(), Zp = new THREE.Vector3(0, 0, 1), n = new THREE.Vector3(), q = new THREE.Quaternion(), roll = new THREE.Quaternion();
  for (const [x, y, z, nx, ny, nz, size] of spots) {
    n.set(nx, ny, nz).normalize();
    q.setFromUnitVectors(Zp, n).multiply(roll.setFromAxisAngle(Zp, (rnd() - 0.5) * 0.9));
    parts.push(shelf(rnd, size).applyMatrix4(m.compose(new THREE.Vector3(x, y, z).addScaledVector(n, -size * sunk), q, new THREE.Vector3(1, 1, 1))));
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts), shelfMat);
  parts.forEach((p) => p.dispose());
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

// Where it has had a building to itself: brackets up the foot of a wall and out over the floor,
// thickest in the corner between the two. Its wall is behind it, at z = 0.
export function nest(seed, wide = 1.6) {
  const rnd = bodyRng(seed * 7919 + 3), spots = [], lumps = [], c = new THREE.Color(), w0 = rnd() * 9, set = [];
  // how high it stands along the wall, and how far it has come out
  const high = (x) => Math.max(0, 1 - (x / wide) ** 2) ** 0.6 * (0.62 + 0.34 * Math.sin(x * 2.3 + w0) + 0.2 * Math.sin(x * 5.9 - w0)) * wide * 0.72 + 0.08;
  const out = (x, y) => Math.max(0, 1 - (x / wide) ** 2) * Math.max(0, 1 - (y / (high(x) + 0.1)) ** 1.4) * 0.52;
  // the mass it grows out of, pressed into the corner
  for (let i = 0, n = Math.round(wide * 17); i < n; i++) {
    const x = (rnd() * 2 - 1) * wide * 0.84, y = rnd() ** 1.5 * high(x) * 0.8, r = 0.07 + rnd() * 0.09 + out(x, y) * 0.12, g = new THREE.IcosahedronGeometry(1, 4), P = g.attributes.position, col = [], w = rnd() * 9;
    for (let q = 0; q < P.count; q++) {
      const a = P.getX(q), b = P.getY(q), d = P.getZ(q), f = 1 + 0.13 * Math.sin(a * 5 + w) * Math.sin(b * 4 - w) + 0.07 * Math.sin(d * 11 + b * 9 + w) + 0.035 * Math.sin(a * 23 + d * 19);
      P.setXYZ(q, x + a * f * r * 1.2, y + b * f * r, out(x, y) * 0.55 + d * f * r * 0.7); c.copy(ROOT).lerp(FLESH, THREE.MathUtils.clamp((f - 0.86) * 3, 0, 1)); col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.deleteAttribute('uv'); g.deleteAttribute('normal'); const m = mergeVertices(g, 1e-4); m.computeVertexNormals(); lumps.push(m);
  }
  // brackets all over it, no two in line: big ones low, buttons round the edge, some of them out on the floor
  for (let i = 0; i < wide * 260 && set.length < wide * 62; i++) {
    const x = (rnd() * 2 - 1) * wide, up = rnd() ** 1.25, y = up * high(x), r = (0.11 + rnd() ** 2 * 0.25) * (1.12 - up * 0.45) * (1.1 - Math.abs(x) / wide * 0.5);
    if (set.some((o) => Math.hypot((o[0] - x) * 0.8, (o[1] - y) * 1.9) < (o[2] + r) * 0.36)) continue;
    set.push([x, y, r]); spots.push([x, y, out(x, y) * 0.55 + 0.1, x / wide * 0.7 + (rnd() - 0.5) * 0.5, -0.14 - rnd() * 0.22, 1, r]);
  }
  for (let i = 0; i < wide * 9; i++) { const x = (rnd() * 2 - 1) * wide * 0.95; spots.push([x, 0.02, out(x, 0) + rnd() ** 2 * 0.55, (rnd() - 0.5) * 1.4, 0.3 + rnd() * 0.4, 1, 0.05 + rnd() * 0.09]); }
  return growth(rnd, spots, 0.25, lumps);
}

const DEAD = ['man1', 'man2', 'man3', 'man4', 'man6', 'woman1', 'woman2'];
const FADED = ['#a59c8b', '#8d9184', '#a08f7d', '#7f8488', '#968a7c', '#b0a794'];

export function infected(type, seed) {
  const rnd = bodyRng(seed * 2654435761), pick = (a) => a[Math.floor(rnd() * a.length)];
  const eco = type === 'eco', stage = eco ? 1 : rnd();
  const cast = pick(DEAD);
  const b = person(cast, {
    kind: eco ? 'eco' : 'infected', rot: eco ? 1 : 0.8 + rnd() * 0.2, dirt: 0.72 + rnd() * 0.28, blood: rnd() * 0.9,
    tint: pick(FADED), seed: rnd() * 20,
    quirk: { lean: (rnd() - 0.5) * 0.2, limp: rnd() < 0.4 ? rnd() : 0, head: (rnd() - 0.5) * 0.5, fall: rnd() < 0.62 ? 1 : -1 },
  });
  b.group.scale.setScalar(0.96 + rnd() * 0.08);
  const at = Object.fromEntries(b.meta.bones.map((k) => [k.name, k.at]));
  const H = [at.head[0], (at.head[1] + b.meta.tall) / 2 + 0.015, at.head[2] + 0.025];       // middle of the skull
  const spots = [];
  const on = (yaw, el, size, r = 0.085) => {
    const x = Math.sin(yaw) * Math.cos(el), y = Math.sin(el), z = Math.cos(yaw) * Math.cos(el);
    spots.push([H[0] + x * r * 0.86, H[1] - (eco ? 0.05 : 0.035) + y * r * 1.32, H[2] + z * r, x, y + 0.12, z, size]);
  };
  if (eco) {
    // the skull has opened along the brow: plates in rows from the cheekbones back over the
    // crown, laid like slates, and nothing left between them to see with. The jaw is spared.
    [[-0.22, 5, 0.75], [0.12, 7, 1.15], [0.46, 8, 1.6], [0.8, 8, 2.6], [1.15, 5, 3.0]].forEach(([el, n, wide], ring) => { for (let i = 0; i < n; i++) { const yaw = ((i + 0.5) / n - 0.5) * 2 * wide + (rnd() - 0.5) * 0.16; on(yaw, el + (rnd() - 0.5) * 0.16, 0.058 + rnd() * 0.034 + (ring === 2 ? 0.016 : 0) + Math.abs(yaw) * 0.006, 0.09); } });
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) on(s * (1.0 + i * 0.28), 0.15 + i * 0.26, 0.10 + rnd() * 0.03, 0.09);
  } else {
    const s = rnd() < 0.5 ? 1 : -1;                    // out of one eye, and back over that side
    for (let i = 0, n = 3 + Math.round(stage * 9); i < n; i++) on(s * (0.32 + (i / n) * 1.7 + rnd() * 0.25), -0.12 + rnd() * 0.85, 0.036 + rnd() * 0.03 + stage * 0.018, 0.09);
  }
  b.attach('head', growth(rnd, spots, 0.42));
  if (stage > 0.45) {                                   // and on, down one shoulder
    const S = rnd() < 0.5 ? 'L' : 'R', a = at[`arm.${S}`], o = Math.sign(a[0]), more = [];
    for (let i = 0; i < 4 + stage * 5; i++) more.push([a[0] - o * rnd() * 0.11, a[1] + 0.055 - rnd() * 0.03, a[2] + (rnd() - 0.5) * 0.13, o * (rnd() * 0.6), 0.9, (rnd() - 0.5) * 1.6, 0.06 + rnd() * 0.05]);
    b.attach('chest', growth(rnd, more));
  }
  return b;
}

// ---------------------------------------------------------------- the Corvos
let gunMat = null, bandMat = null;
function pistol() {
  gunMat ??= new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.42, metalness: 0.75 });
  const box = (w, h, d, x, y, z, r = 0) => new THREE.BoxGeometry(w, h, d).rotateX(r).translate(x, y, z);
  const m = new THREE.Mesh(mergeGeometries([box(0.026, 0.034, 0.18, 0, 0.03, 0.06), box(0.024, 0.02, 0.15, 0, 0.004, 0.05), box(0.026, 0.1, 0.042, 0, -0.04, -0.012, 0.22), box(0.006, 0.02, 0.045, 0, -0.018, 0.035)]), gunMat);
  m.castShadow = true;
  return m;
}

// No two of them dressed alike: what each has kept out of the rain with, and what each carries.
let KIT = null;
function gear(b, at, rnd) {
  const K = KIT ??= { wool: ['#23262b', '#3a2320', '#2b3327', '#4a4238'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1, side: THREE.DoubleSide })), rag: ['#6d1712', '#3b3f38', '#53483a'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1, side: THREE.DoubleSide })), pack: ['#3d4231', '#4b3c2b', '#2f343a'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 })), mask: new THREE.MeshStandardMaterial({ color: 0x17191a, roughness: 0.5 }), eye: new THREE.MeshStandardMaterial({ color: 0x2c3a34, roughness: 0.1, metalness: 0.5 }) };
  const pick = (a) => a[Math.floor(rnd() * a.length)], top = b.meta.tall, H = [at.head[0], (at.head[1] + top) / 2 + 0.012, at.head[2] + 0.022], on = (g, m, bone, x, y, z) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; b.attach(bone, o, x, y, z); return o; };
  const hat = rnd(), face = rnd();
  if (hat < 0.4) { const g = new THREE.SphereGeometry(0.104, 20, 10, 0, 6.2832, 0, 1.52).scale(0.93, 1.16, 1.12), roll = new THREE.TorusGeometry(0.1, 0.014, 8, 22).rotateX(Math.PI / 2).scale(0.95, 1.6, 1.13), m = pick(K.wool); on(g, m, 'head', H[0], H[1] + 0.03, H[2] - 0.012); on(roll, m, 'head', H[0], H[1] + 0.04, H[2] - 0.012); }
  else if (hat < 0.68) { const m = pick(K.wool); on(new THREE.SphereGeometry(0.105, 18, 9, 0, 6.2832, 0, 1.5).scale(0.94, 1.0, 1.12), m, 'head', H[0], H[1] + 0.04, H[2] - 0.012); on(new THREE.CylinderGeometry(0.098, 0.102, 0.008, 16, 1, false, -0.95, 1.9).scale(1, 1, 1.05), m, 'head', H[0], H[1] + 0.05, H[2] + 0.075).rotation.x = 0.16; }
  else if (hat < 0.86) { const m = pick(K.rag); for (const [r, y, t] of [[0.07, 0.035, 0.026], [0.084, 0.004, 0.032]]) on(new THREE.TorusGeometry(r, t, 8, 20).rotateX(Math.PI / 2 + 0.16).scale(1, 0.95, 1.05), m, 'head', at.head[0], at.head[1] - 0.115 + y, at.head[2] - 0.004); }
  if (face < 0.5) on(new THREE.SphereGeometry(0.1, 20, 8, 0, 6.2832, 1.5, 1.05).scale(0.94, 1.28, 1.26), pick(K.rag), 'head', H[0], H[1] - 0.078, H[2] - 0.004);
  else if (face < 0.68) { on(new THREE.SphereGeometry(0.088, 18, 12).scale(0.92, 1.12, 0.86), K.mask, 'head', H[0], H[1] - 0.08, H[2] + 0.028); on(new THREE.CylinderGeometry(0.036, 0.04, 0.055, 14).rotateX(Math.PI / 2), K.mask, 'head', H[0], H[1] - 0.128, H[2] + 0.115); for (const s of [-1, 1]) on(new THREE.CylinderGeometry(0.027, 0.027, 0.02, 16).rotateX(Math.PI / 2), K.eye, 'head', H[0] + s * 0.034, H[1] - 0.05, H[2] + 0.098); }
  if (rnd() < 0.62) { const m = pick(K.pack), c = at.chest || at.spine, g = new THREE.BoxGeometry(0.3, 0.4, 0.15, 6, 8, 4), P = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const n = v.clone().divide(new THREE.Vector3(0.15, 0.2, 0.075)), L = Math.pow(Math.pow(Math.abs(n.x), 5) + Math.pow(Math.abs(n.y), 5) + Math.pow(Math.abs(n.z), 5), 0.2); v.divideScalar(Math.max(1, L)); P.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); const y = c[1] + 0.02; on(g, m, 'chest', c[0], y, c[2] - 0.2); on(new THREE.BoxGeometry(0.2, 0.15, 0.06), m, 'chest', c[0], y - 0.07, c[2] - 0.29); if (rnd() < 0.6) on(new THREE.CylinderGeometry(0.06, 0.06, 0.34, 12).rotateZ(Math.PI / 2), pick(K.wool), 'chest', c[0], y + 0.24, c[2] - 0.19); }
}

export function corvo(seed) {
  const rnd = bodyRng(seed * 2246822519), pick = (a) => a[Math.floor(rnd() * a.length)];
  const b = person(pick(['man5', 'man5', 'man6', 'man2']), {
    kind: 'corvo', dirt: 0.4 + rnd() * 0.3, seed: rnd() * 20, tint: pick(['#6f6a62', '#5b6068', '#756a5c', '#5a5a58']),
    quirk: { lean: 0, limp: 0, head: 0, fall: rnd() < 0.5 ? 1 : -1 },
  });
  b.group.scale.setScalar(0.98 + rnd() * 0.06);
  const at = Object.fromEntries(b.meta.bones.map((k) => [k.name, k.at]));
  // the red rag they all wear, tied round the left arm
  bandMat ??= new THREE.MeshStandardMaterial({ color: 0x6d1712, roughness: 0.95 });
  const p = at['arm.L'], q = at['fore.L'], dir = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.071, 0.067, 0.085, 14, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir)), bandMat);
  bandMat.side = THREE.DoubleSide; band.castShadow = true;
  b.attach('arm.L', band, p[0] + dir.x * 0.17, p[1] + dir.y * 0.17, p[2] + dir.z * 0.17);
  gear(b, at, rnd);
  // the pistol sits in the fist, pointing the way the hand does
  const h = at['hand.R'], g = at['grip.R'], hd = new THREE.Vector3(g[0] - h[0], g[1] - h[1], g[2] - h[2]).normalize();
  const gun = pistol();
  gun.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), hd.clone().negate(), new THREE.Vector3(0, 0, 1).addScaledVector(hd, -hd.z)));
  b.attach('hand.R', gun, h[0] + hd.x * 0.09, h[1] + hd.y * 0.09, h[2] + hd.z * 0.09 + 0.02);
  return b;
}
