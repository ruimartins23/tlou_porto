// Takes the movements of Quaternius' Universal Animation Library 1 and 2 (CC0) off their
// mannequin and writes them down so that any body in the game can wear them.
//   node tools/motion.mjs <folder with ual1.glb and ual2.glb>
//
// What is kept of a bone is how far it has turned from a T-pose, in the body's own space.
// A body in the game turns its own modelled pose into that T-pose once, and from then on every
// movement is one multiplication a bone, whoever it was recorded on.
import fs from 'node:fs';
import * as THREE from 'three';

const SRC = process.argv[2];
// name in the game: [file, clip, loop?, frames a second to keep, from, to]
const CLIPS = {
  idle: [1, 'Idle_Loop', 1], walk: [1, 'Walk_Loop', 1], jog: [1, 'Jog_Fwd_Loop', 1], sprint: [1, 'Sprint_Loop', 1],
  crouch: [1, 'Crouch_Idle_Loop', 1], creep: [1, 'Crouch_Fwd_Loop', 1], carry: [2, 'Walk_Carry_Loop', 1], stroll: [1, 'Walk_Formal_Loop', 1],
  ready: [1, 'Pistol_Idle_Loop', 1], aim: [1, 'Pistol_Aim_Neutral', 0], aimUp: [1, 'Pistol_Aim_Up', 0], aimDown: [1, 'Pistol_Aim_Down', 0], shoot: [1, 'Pistol_Shoot', 0], reload: [1, 'Pistol_Reload', 0],
  guard: [1, 'Sword_Idle', 1], swingA: [2, 'Sword_Regular_A', 0], swingARec: [2, 'Sword_Regular_A_Rec', 0], swingB: [2, 'Sword_Regular_B', 0], swingBRec: [2, 'Sword_Regular_B_Rec', 0], chop: [2, 'TreeChopping_Loop', 1], hook: [2, 'Melee_Hook', 0],
  throw: [2, 'OverhandThrow', 0], climb: [2, 'ClimbUp_1m_RM', 0], jump: [1, 'Jump_Start', 0], air: [1, 'Jump_Loop', 1], land: [1, 'Jump_Land', 0], pick: [1, 'PickUp_Table', 0], use: [1, 'Interact', 0], drink: [2, 'Consume', 0],
  hitChest: [1, 'Hit_Chest', 0], hitHead: [1, 'Hit_Head', 0], knock: [2, 'Hit_Knockback', 0], death: [1, 'Death01', 0], rise: [2, 'LayToIdle', 0],
  talk: [1, 'Idle_Talking_Loop', 1], arms: [2, 'Idle_FoldArms_Loop', 1], sit: [1, 'Sitting_Idle_Loop', 1], kneel: [1, 'Fixing_Kneeling', 1],
  zidle: [2, 'Zombie_Idle_Loop', 1], zwalk: [2, 'Zombie_Walk_Fwd_Loop', 1], zclaw: [2, 'Zombie_Scratch', 0],
};
const R = (s) => (n) => n.replace('.S', `.${s}`);
const NAMES = {
  1: { hips: 'DEF-hips', spine: 'DEF-spine.001', chest: 'DEF-spine.003', neck: 'DEF-neck', head: 'DEF-head', 'clav.S': 'DEF-shoulder.S', 'arm.S': 'DEF-upper_arm.S', 'fore.S': 'DEF-forearm.S', 'hand.S': 'DEF-hand.S', 'grip.S': 'DEF-f_middle.01.S', 'tips.S': 'DEF-f_middle.02.S', 'thumb.S': 'DEF-thumb.01.S', 'thigh.S': 'DEF-thigh.S', 'shin.S': 'DEF-shin.S', 'foot.S': 'DEF-foot.S', 'toe.S': 'DEF-toe.S' },
  2: { hips: 'pelvis', spine: 'spine_01', chest: 'spine_03', neck: 'neck_01', head: 'Head', 'clav.S': 'clavicle_s', 'arm.S': 'upperarm_s', 'fore.S': 'lowerarm_s', 'hand.S': 'hand_s', 'grip.S': 'middle_01_s', 'tips.S': 'middle_02_s', 'thumb.S': 'thumb_01_s', 'thigh.S': 'thigh_s', 'shin.S': 'calf_s', 'foot.S': 'foot_s', 'toe.S': 'ball_s' },
};
const BONES = ['hips', 'spine', 'chest', 'neck', 'head']; for (const s of ['L', 'R']) for (const b of ['clav', 'arm', 'fore', 'hand', 'grip', 'tips', 'thumb', 'thigh', 'shin', 'foot', 'toe']) BONES.push(`${b}.${s}`);

function open(k) {
  const b = fs.readFileSync(`${SRC}/ual${k}.glb`), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()), bin = b.subarray(28 + n);
  const read = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], c = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type], at = bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0); if (a.componentType !== 5126) throw new Error('not floats'); return new Float32Array(bin.buffer.slice(at, at + a.count * c * 4)); };
  const parent = new Int32Array(j.nodes.length).fill(-1); j.nodes.forEach((q, i) => (q.children || []).forEach((c) => { parent[c] = i; }));
  const find = (name) => { const i = j.nodes.findIndex((q) => q.name === name); if (i < 0) throw new Error(`ual${k}: no bone ${name}: ${j.nodes.map((q) => q.name).join(' ')}`); return i; };
  const map = {}; for (const [g, l] of Object.entries(NAMES[k])) if (g.includes('.S')) for (const s of ['L', 'R']) map[g.replace('.S', `.${s}`)] = find(k === 1 ? l.replace('.S', `.${s}`) : l.replace(/_s$/, `_${s.toLowerCase()}`)); else map[g] = find(l);
  const tracks = {}; for (const a of j.animations) { const T = {}; for (const c of a.channels) { const s = a.samplers[c.sampler]; (T[c.target.node] ||= {})[c.target.path] = { t: read(s.input), v: read(s.output), how: s.interpolation || 'LINEAR' }; } tracks[a.name] = { T, len: Math.max(...a.samplers.map((s) => j.accessors[s.input].max[0])) }; }
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  const sample = (tr, t, size, base) => { if (!tr) return base; const { t: K, v, how } = tr; let i = 0; while (i < K.length - 2 && K[i + 1] <= t) i++; const step = how === 'CUBICSPLINE' ? 3 : 1, off = step === 3 ? 1 : 0, A = (i * step + off) * size, B = (Math.min(K.length - 1, i + 1) * step + off) * size; const f = K.length < 2 || how === 'STEP' ? 0 : Math.max(0, Math.min(1, (t - K[i]) / (K[i + 1] - K[i] || 1)));
    if (size === 4) { qa.fromArray(v, A); qb.fromArray(v, B); return qa.slerp(qb, f).toArray(); } return [0, 1, 2].map((a) => v[A + a] + (v[B + a] - v[A + a]) * f); };
  // where every bone is and how it is turned at a moment of a clip
  const at = (clip, t) => { const { T } = tracks[clip], M = new Array(j.nodes.length); const world = (i) => { if (M[i]) return M[i]; const q = j.nodes[i], m = new THREE.Matrix4().compose(new THREE.Vector3(...sample(T[i]?.translation, t, 3, q.translation || [0, 0, 0])), new THREE.Quaternion(...sample(T[i]?.rotation, t, 4, q.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(q.scale || [1, 1, 1]))); if (parent[i] >= 0) m.premultiply(world(parent[i])); return (M[i] = m); };
    const out = {}; for (const [g, i] of Object.entries(map)) { const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); world(i).decompose(p, q, s); out[g] = { p, q }; } return out; };
  return { at, tracks };
}
const LIB = { 1: open(1), 2: open(2) }, V = (a, b) => b.p.clone().sub(a.p).normalize(), round = (v) => v.toArray().map((x) => +x.toFixed(4));

// ---- the T-pose, and which way each limb lies in it
const rest = { 1: LIB[1].at('A_TPose', 0), 2: LIB[2].at('A_TPose', 0) };
const head = { bones: BONES, clips: {}, rest: {} };
for (const k of [1, 2]) {
  const T = rest[k]; console.log(`ual${k}: hips ${T.hips.p.y.toFixed(3)} m up, arm points`, round(V(T['arm.L'], T['fore.L'])).join(' '), '| thigh', round(V(T['thigh.L'], T['shin.L'])).join(' '), '| foot', round(V(T['foot.L'], T['toe.L'])).join(' '));
}
{
  const T = rest[1];
  // the way an elbow folds, seen from the T-pose: measured, not assumed
  const J = LIB[1], axis = { L: new THREE.Vector3(), R: new THREE.Vector3() };
  for (let i = 0; i < 24; i++) { const F = J.at('Jog_Fwd_Loop', (i / 24) * J.tracks.Jog_Fwd_Loop.len); for (const s of ['L', 'R']) { const a = V(F[`arm.${s}`], F[`fore.${s}`]), b = V(F[`fore.${s}`], F[`hand.${s}`]), D = F[`arm.${s}`].q.clone().multiply(T[`arm.${s}`].q.clone().invert()); axis[s].add(a.cross(b).normalize().applyQuaternion(D.invert())); } }
  for (const s of ['L', 'R']) { const e = axis[s].normalize(); head.rest[s] = { arm: round(V(T[`arm.${s}`], T[`fore.${s}`])), fore: round(V(T[`fore.${s}`], T[`hand.${s}`])), elbow: round(e), hand: round(V(T[`hand.${s}`], T[`grip.${s}`])), thumb: round(V(T[`hand.${s}`], T[`thumb.${s}`])), grip: round(V(T[`grip.${s}`], T[`tips.${s}`])), thigh: round(V(T[`thigh.${s}`], T[`shin.${s}`])), shin: round(V(T[`shin.${s}`], T[`foot.${s}`])) }; }
  console.log(JSON.stringify(head.rest));
}

// ---- every clip, sampled
const chunks = []; let offset = 0;
for (const [name, [k, clip, loop]] of Object.entries(CLIPS)) {
  const L = LIB[k], T = rest[k], len = L.tracks[clip].len, n = loop ? Math.max(12, Math.min(48, Math.round(len * 24))) : Math.max(2, Math.round(len * 24) + 1), leg = T['thigh.L'].p.y - T['foot.L'].p.y;
  const frames = Array.from({ length: n }, (_, i) => L.at(clip, loop ? (i / n) * len : (i / (n - 1)) * len));
  // a stride: how fast the ground goes by under whichever foot is on it
  let speed = 0, turn0 = 0;
  if (loop) {
    // the ball of the foot, not the ankle: the heel is off the ground for half of every stride
    const foot = (F, s) => F[`toe.${s}`].p, low = Math.min(...frames.flatMap((F) => [foot(F, 'L').y, foot(F, 'R').y])), pace = [];
    frames.forEach((F, i) => { const G = frames[(i + 1) % n]; for (const s of ['L', 'R']) { const a = foot(F, s), b = foot(G, s); if (Math.max(a.y, b.y) - low < 0.02) pace.push(-(b.z - a.z) / (len / n)); } });
    pace.sort((a, b) => a - b); speed = pace.length ? pace[Math.floor(pace.length * 0.6)] : 0;
    // the cycle begins as the left foot comes through under the hips on its way back
    let best = Infinity; frames.forEach((F, i) => { const G = frames[(i + 1) % n], a = foot(F, 'L').z - F.hips.p.z, b = foot(G, 'L').z - G.hips.p.z; if (b < a && foot(F, 'L').y - low < 0.06 && Math.abs(a) < best) { best = Math.abs(a); turn0 = i; } });
    if (speed < 0.25) turn0 = 0;
  }
  const buf = new Int16Array(n * (BONES.length * 4 + 3)); let o = 0; const prev = BONES.map(() => new THREE.Quaternion());
  for (let i = 0; i < n; i++) {
    const F = frames[(i + turn0) % n];
    for (const a of ['x', 'y', 'z']) buf[o++] = Math.round(Math.max(-1.99, Math.min(1.99, (F.hips.p[a] - T.hips.p[a]) / leg)) * 16384);
    BONES.forEach((b, bi) => { const D = F[b].q.clone().multiply(T[b].q.clone().invert()).normalize(); if (i ? D.dot(prev[bi]) < 0 : D.w < 0) D.set(-D.x, -D.y, -D.z, -D.w); prev[bi].copy(D); for (const v of D.toArray()) buf[o++] = Math.round(v * 32767); });
  }
  head.clips[name] = { at: offset, n, len: +len.toFixed(3), loop: loop ? 1 : 0, ...(speed > 0.25 ? { speed: +(speed / leg).toFixed(3) } : {}) };
  chunks.push(Buffer.from(buf.buffer)); offset += buf.length;
  console.log(name.padEnd(10), String(n).padStart(3), 'frames', len.toFixed(2) + ' s', speed > 0.25 ? `goes ${speed.toFixed(2)} m/s on a leg of ${leg.toFixed(2)} m` : '');
}
const js = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - (js.length % 4)) % 4, 32), size = Buffer.alloc(4); size.writeUInt32LE(js.length + pad.length);
fs.writeFileSync('public/people/motion.bin', Buffer.concat([size, js, pad, ...chunks])); console.log('motion.bin', Math.round(fs.statSync('public/people/motion.bin').size / 1024), 'KB');
