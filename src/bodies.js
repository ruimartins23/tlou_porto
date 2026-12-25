// CINZA — who is who. Casts the people of the city, and grows on them what grew.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Body, loadPeople } from './engine/people.js';
import { surface } from './engine/materials.js';

export const loadCast = () => loadPeople(['man1', 'man2', 'man3', 'man4', 'man5', 'man6', 'woman1', 'woman2', 'amelia', 'beatriz']);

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
const RIM = new THREE.Color(0xd9c7a0), FLESH = new THREE.Color(0xa06a3c), ROOT = new THREE.Color(0x3c2a20);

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
function growth(rnd, spots) {
  shelfMat ??= surface({ scan: 'mossy_rock', name: 'fungus', size: 0.45, painted: true, gray: 1, gain: 2.3, vary: 0.2, bump: 0.7, local: 1, side: THREE.DoubleSide });
  const parts = [], m = new THREE.Matrix4(), Zp = new THREE.Vector3(0, 0, 1), n = new THREE.Vector3(), q = new THREE.Quaternion(), roll = new THREE.Quaternion();
  for (const [x, y, z, nx, ny, nz, size] of spots) {
    n.set(nx, ny, nz).normalize();
    q.setFromUnitVectors(Zp, n).multiply(roll.setFromAxisAngle(Zp, (rnd() - 0.5) * 0.9));
    parts.push(shelf(rnd, size).applyMatrix4(m.compose(new THREE.Vector3(x, y, z).addScaledVector(n, -size * 0.2), q, new THREE.Vector3(1, 1, 1))));
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts), shelfMat);
  parts.forEach((p) => p.dispose());
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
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
    spots.push([H[0] + x * r * 0.86, H[1] + y * r * 1.2, H[2] + z * r, x, y + 0.12, z, size]);
  };
  if (eco) {
    // the skull has opened along the brow and the face is gone behind the plates
    for (let ring = 0; ring < 4; ring++) for (let i = 0, n = 5 + ring; i < n; i++) {
      const yaw = ((i + 0.5) / n - 0.5) * (2.2 + ring * 0.9) + (rnd() - 0.5) * 0.2;
      on(yaw, -0.25 + ring * 0.42 + (rnd() - 0.5) * 0.14, 0.085 + rnd() * 0.05 + ring * 0.012);
    }
  } else {
    const s = rnd() < 0.5 ? 1 : -1;
    for (let i = 0, n = 2 + Math.round(stage * 7); i < n; i++) on(s * (0.5 + rnd() * 1.5), -0.1 + rnd() * 1.1, 0.045 + rnd() * 0.045 + stage * 0.02);
  }
  b.attach('head', growth(rnd, spots));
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
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.062, 0.05, 14, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir)), bandMat);
  bandMat.side = THREE.DoubleSide; band.castShadow = true;
  b.attach('arm.L', band, p[0] + dir.x * 0.17, p[1] + dir.y * 0.17, p[2] + dir.z * 0.17);
  // the pistol sits in the fist, pointing the way the hand does
  const h = at['hand.R'], g = at['grip.R'], hd = new THREE.Vector3(g[0] - h[0], g[1] - h[1], g[2] - h[2]).normalize();
  const gun = pistol();
  gun.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), hd.clone().negate(), new THREE.Vector3(0, 0, 1).addScaledVector(hd, -hd.z)));
  b.attach('hand.R', gun, h[0] + hd.x * 0.09, h[1] + hd.y * 0.09, h[2] + hd.z * 0.09 + 0.02);
  return b;
}
