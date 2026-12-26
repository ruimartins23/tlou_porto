// Puts recorded runs of real people in place of the ones in public/people/motion.bin.
//   node tools/runs.mjs <folder of BVH files> [jog=09_09] [sprint=78_12]
//
// The recordings are from the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu), in
// Bruce Hahne's BVH conversion. They are a second or so long: somebody crossing a room at a run.
// The best single step is found in each, the one whose end is most nearly the mirror of its
// beginning, and the stride is that step and its reflection, so it goes round without a seam and
// without a limp. Everything else in motion.bin is left exactly as it was.
import fs from 'node:fs';
import * as THREE from 'three';
import { BVHLoader } from 'three/examples/jsm/loaders/BVHLoader.js';

const SRC = process.argv[2], WANT = { jog: '09_09', sprint: '78_12', ...Object.fromEntries(process.argv.slice(3).map((a) => a.split('='))) }, FILE = 'public/people/motion.bin', KEEP = 36;
const V3 = (a) => new THREE.Vector3(...a), Q = () => new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);

// ---- what is there
const raw = fs.readFileSync(FILE), hl = raw.readUInt32LE(0), head = JSON.parse(raw.subarray(4, 4 + hl).toString()), data = new Int16Array(raw.buffer.slice(raw.byteOffset + 4 + hl, raw.byteOffset + raw.length)), BONES = head.bones, SIZE = 3 + BONES.length * 4;
const stored = (name, i, b) => { const o = head.clips[name].at + i * SIZE + 3 + BONES.indexOf(b) * 4; return new THREE.Quaternion(data[o], data[o + 1], data[o + 2], data[o + 3]).normalize(); };

const MAP = { hips: 'Hips', spine: 'Spine', chest: 'Spine1', neck: 'Neck1', head: 'Head' }; for (const [s, S] of [['L', 'Left'], ['R', 'Right']]) for (const [g, n] of Object.entries({ clav: 'Shoulder', arm: 'Arm', fore: 'ForeArm', hand: 'Hand', thigh: 'UpLeg', shin: 'Leg', foot: 'Foot', toe: 'ToeBase' })) MAP[`${g}.${s}`] = S + n;
const _m = new THREE.Matrix4(), frame = (dir, side) => { const y = dir.clone().normalize(), x = new THREE.Vector3().crossVectors(y, side).normalize(), z = new THREE.Vector3().crossVectors(x, y); return Q().setFromRotationMatrix(_m.makeBasis(x, y, z)); };
const other = (b) => (b.endsWith('.L') ? b.replace('.L', '.R') : b.replace('.R', '.L')), flip = (q) => new THREE.Quaternion(q.x, -q.y, -q.z, q.w);

function convert(id) {
  const { skeleton: K, clip } = new BVHLoader().parse(fs.readFileSync(`${SRC}/${id}.bvh`, 'utf8')), root = K.bones[0], B = Object.fromEntries(K.bones.map((b) => [b.name, b])), dt = 1 / 120, n = Math.floor(clip.duration / dt + 0.5);
  const off = (b) => B[MAP[b]].position.clone(), rest = {}; root.updateMatrixWorld(true);
  const mixer = new THREE.AnimationMixer(root); mixer.clipAction(clip).play(); const F = [];
  for (let i = 1; i < n; i++) { mixer.setTime(i * dt); root.updateMatrixWorld(true); const f = {}; for (const [g, name] of Object.entries(MAP)) { const p = new THREE.Vector3(), q = Q(); B[name].matrixWorld.decompose(p, q, new THREE.Vector3()); f[g] = { p, q }; } F.push(f); }
  // everybody runs towards +z
  const go = F.at(-1).hips.p.clone().sub(F[0].hips.p).setY(0).normalize(), turn = Q().setFromUnitVectors(go, new THREE.Vector3(0, 0, 1)); for (const f of F) for (const g in f) { f[g].p.applyQuaternion(turn); f[g].q.premultiply(turn); }
  // The skeleton as it was built stands with its legs apart. For every limb: from the way ours
  // lies in a T-pose to the way theirs does, with elbows and knees folding about the same line.
  for (const s of ['L', 'R']) {
    const T = head.rest[s], bend = (a, b, c) => { const m = new THREE.Vector3(); for (const f of F) { const u = f[b].p.clone().sub(f[a].p).normalize(), v = f[c].p.clone().sub(f[b].p).normalize(); m.add(u.cross(v).applyQuaternion(f[a].q.clone().invert())); } return m.normalize(); };
    const elbow = bend(`arm.${s}`, `fore.${s}`, `hand.${s}`), knee = bend(`thigh.${s}`, `shin.${s}`, `foot.${s}`), to = (o, side, t, tside) => frame(o, side).multiply(frame(t, tside).invert());
    rest[`arm.${s}`] = to(off(`fore.${s}`), elbow, V3(T.arm), V3(T.elbow)); rest[`fore.${s}`] = to(off(`hand.${s}`), elbow, V3(T.fore), V3(T.elbow));
    rest[`thigh.${s}`] = to(off(`shin.${s}`), knee, V3(T.thigh), X); rest[`shin.${s}`] = to(off(`foot.${s}`), knee, V3(T.shin), X);
  }
  const leg = off('shin.L').length() + off('foot.L').length(), low = Math.min(...F.flatMap((f) => [f['foot.L'].p.y, f['foot.R'].p.y]));
  const P = F.map((f) => { const o = { at: [f.hips.p.x / leg, ((f['thigh.L'].p.y + f['thigh.R'].p.y) / 2 - low - leg) / leg, f.hips.p.z / leg], leg: [f['foot.L'].p.z - f.hips.p.z, f['foot.R'].p.z - f.hips.p.z].map((v) => v / leg) }; for (const g in f) o[g] = rest[g] ? f[g].q.clone().multiply(rest[g]) : f[g].q.clone(); return o; });
  // hands: loosely closed, as they already were
  for (const o of P) for (const s of ['L', 'R']) for (const b of ['hand', 'grip', 'tips', 'thumb']) o[`${b}.${s}`] = o[`fore.${s}`].clone().multiply(stored('walk', 0, `fore.${s}`).invert()).multiply(stored('walk', 0, `${b}.${s}`));
  return { P, dt, leg };
}
const mirror = (o) => { const m = { at: [-o.at[0], o.at[1], o.at[2]], leg: [o.leg[1], o.leg[0]] }; for (const b of BONES) m[b] = flip(o[other(b)] ?? o[b]); return m; };
const WEIGH = { hips: 3, spine: 2, chest: 2, head: 1, 'thigh.L': 3, 'thigh.R': 3, 'shin.L': 2, 'shin.R': 2, 'arm.L': 1, 'arm.R': 1, 'fore.L': 0.6, 'fore.R': 0.6, 'foot.L': 1, 'foot.R': 1 };
const apart = (a, b) => { let d = 0; for (const [k, w] of Object.entries(WEIGH)) d += w * a[k].angleTo(b[k]) ** 2; return d + 30 * (a.at[1] - b.at[1]) ** 2; };
const between = (P, t) => { const i = Math.min(P.length - 2, Math.floor(t)), k = t - i, a = P[i], b = P[i + 1], o = { at: a.at.map((v, q) => v + (b.at[q] - v) * k), leg: a.leg.map((v, q) => v + (b.leg[q] - v) * k) }; for (const g of BONES) o[g] = a[g].clone().slerp(b[g], k); return o; };

const made = {};
for (const [name, id] of Object.entries(WANT)) {
  const { P, dt } = convert(id); let best = { d: Infinity };
  for (let h = Math.round(0.27 / dt); h <= Math.round(0.42 / dt); h++) for (let i = 2; i + h + 2 < P.length; i++) { const v = (P[i + h].at[2] - P[i].at[2]) / (h * dt), d = apart(P[i + h], mirror(P[i])) + apart(P[i + h + 2], mirror(P[i + 2])) - v * 0.05; if (d < best.d) best = { d, i, h, v }; }
  // one step, bent so that it ends exactly as the mirror of how it began, and then the same again reflected
  const { i, h, v } = best, half = KEEP / 2, A = P[i], M = mirror(A), E = P[i + h], fix = Object.fromEntries(BONES.map((b) => [b, E[b].clone().invert().multiply(M[b])])), step = [];
  for (let q = 0; q < half; q++) { const w = q / half, o = between(P, i + w * h); for (const b of BONES) o[b].multiply(Q().slerp(fix[b], w)); o.at = [o.at[0] - A.at[0] - (E.at[0] - A.at[0]) * w, o.at[1] + (A.at[1] - E.at[1]) * w, o.at[2] - A.at[2] - (E.at[2] - A.at[2]) * w]; step.push(o); }
  const sway = step.reduce((s, o) => s + o.at[0], 0) / half, surge = step.reduce((s, o) => s + o.at[2], 0) / half; for (const o of step) { o.at[0] = (o.at[0] - sway) * 0.6; o.at[2] -= surge; }
  const all = [...step, ...step.map(mirror)]; let from = 0, near = Infinity;       // begins as the left foot passes back under the hips
  all.forEach((o, k) => { const nx = all[(k + 1) % KEEP]; if (nx.leg[0] < o.leg[0] && Math.abs(o.leg[0]) < near) { near = Math.abs(o.leg[0]); from = k; } });
  made[name] = { frames: all.map((_, k) => all[(k + from) % KEEP]), len: 2 * h * dt, speed: v }; const lean = all.reduce((s, o) => { const u = Y.clone().applyQuaternion(o.chest); return s + Math.atan2(u.z, u.y); }, 0) / KEEP * 57.3;
  console.log(`${name}: ${id}, step ${(h * dt).toFixed(2)} s, ${(v * 0.83).toFixed(2)} m/s on a leg of 0.83 m, off by ${best.d.toFixed(2)}, chest ${lean.toFixed(0)} deg, hips ${Math.min(...all.map((o) => o.at[1])).toFixed(3)} to ${Math.max(...all.map((o) => o.at[1])).toFixed(3)}`);
}

// ---- written back: the clips that stay, byte for byte, and the new ones
const chunks = []; let at = 0; const clips = {};
for (const [name, c] of Object.entries(head.clips)) {
  const m = made[name]; if (!m) { const part = data.slice(c.at, c.at + c.n * SIZE); clips[name] = { ...c, at }; chunks.push(part); at += part.length; continue; }
  const buf = new Int16Array(KEEP * SIZE); let o = 0; const prev = {}; for (const f of m.frames) { for (const v of f.at) buf[o++] = Math.round(Math.max(-1.99, Math.min(1.99, v)) * 16384); for (const b of BONES) { const q = f[b].clone().normalize(); if (prev[b] ? q.dot(prev[b]) < 0 : q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); prev[b] = q; for (const v of q.toArray()) buf[o++] = Math.round(v * 32767); } }
  clips[name] = { at, n: KEEP, len: +m.len.toFixed(3), loop: 1, speed: +m.speed.toFixed(3) }; chunks.push(buf); at += buf.length;
}
const js = Buffer.from(JSON.stringify({ ...head, clips })), pad = Buffer.alloc((4 - (js.length % 4)) % 4, 32), size = Buffer.alloc(4); size.writeUInt32LE(js.length + pad.length);
fs.writeFileSync(FILE, Buffer.concat([size, js, pad, ...chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength))])); console.log(FILE, Math.round(fs.statSync(FILE).size / 1024), 'KB');
