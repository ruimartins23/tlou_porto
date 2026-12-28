// CINZA engine — movement.
//
// Recorded movements (Quaternius' Universal Animation Library, CC0, boiled down by
// tools/motion.mjs), as how far each bone has turned from a T-pose. Nothing here plays a clip
// from beginning to end: a stride is looked up by where the body is in its step, two strides are
// mixed according to the pace, people's own cadence at that pace says how often to step, and the
// stride is made as long or as short as the ground really covered needs it to be. Feet that are on
// the ground stay where they were put.
import * as THREE from 'three';
import { track, BASE } from './assets.js';

let HEAD = null, DATA = null;
export const BONES = ['hips', 'spine', 'chest', 'neck', 'head']; for (const s of ['L', 'R']) for (const b of ['clav', 'arm', 'fore', 'hand', 'grip', 'tips', 'thumb', 'thigh', 'shin', 'foot', 'toe']) BONES.push(`${b}.${s}`);
const N = BONES.length, SIZE = 3 + N * 4;
export const AT = Object.fromEntries(BONES.map((b, i) => [b, 3 + i * 4]));

export async function loadMotion() {
  if (HEAD) return;
  const b = await track(fetch(`${BASE}people/motion.bin`).then((r) => r.arrayBuffer())), n = new DataView(b).getUint32(0, true);
  HEAD = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); DATA = new Int16Array(b, 4 + n);
  if (HEAD.bones.join() !== BONES.join()) throw new Error('motion.bin was made for other bones: run tools/motion.mjs');
}
export const clip = (name) => HEAD.clips[name];
export const poseBuffer = () => { const p = new Float32Array(SIZE); for (let i = 0; i < N; i++) p[3 + i * 4 + 3] = 1; return p; };

// The body at `u` of the way through a clip. Loops wrap; anything else holds its last frame.
export function sample(out, name, u) {
  const c = HEAD.clips[name], n = c.n; let f = c.loop ? (u - Math.floor(u)) * n : Math.max(0, Math.min(1, u)) * (n - 1);
  const i = Math.min(n - 1, Math.floor(f)), j = c.loop ? (i + 1) % n : Math.min(n - 1, i + 1), k = f - i, a = c.at + i * SIZE, b = c.at + j * SIZE;
  for (let q = 0; q < 3; q++) out[q] = (DATA[a + q] * (1 - k) + DATA[b + q] * k) / 16384;
  for (let q = 3; q < SIZE; q += 4) {
    const x = DATA[a + q], y = DATA[a + q + 1], z = DATA[a + q + 2], w = DATA[a + q + 3], X = DATA[b + q], Y = DATA[b + q + 1], Z = DATA[b + q + 2], W = DATA[b + q + 3];
    const s = x * X + y * Y + z * Z + w * W < 0 ? -k : k, h = 1 - k, ax = x * h + X * s, ay = y * h + Y * s, az = z * h + Z * s, aw = w * h + W * s, l = 1 / Math.sqrt(ax * ax + ay * ay + az * az + aw * aw);
    out[q] = ax * l; out[q + 1] = ay * l; out[q + 2] = az * l; out[q + 3] = aw * l;
  }
  return out;
}

// a towards b by k: one number for the whole body, or a list with one for each bone
export function mix(a, b, k, only = null) {
  if (!only) { if (k <= 0) return a; for (let q = 0; q < 3; q++) a[q] += (b[q] - a[q]) * k; }
  for (let i = 0, q = 3; i < N; i++, q += 4) {
    const t = only ? only[i] * k : k; if (t <= 0) continue;
    const s = a[q] * b[q] + a[q + 1] * b[q + 1] + a[q + 2] * b[q + 2] + a[q + 3] * b[q + 3] < 0 ? -t : t, h = 1 - t, x = a[q] * h + b[q] * s, y = a[q + 1] * h + b[q + 1] * s, z = a[q + 2] * h + b[q + 2] * s, w = a[q + 3] * h + b[q + 3] * s, l = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1);
    a[q] = x * l; a[q + 1] = y * l; a[q + 2] = z * l; a[q + 3] = w * l;
  }
  return a;
}

// The same for two that have little to do with each other, a blow over a run. Strides can be mixed bone by
// bone; here, half way, that is an elbow bent the wrong way. So a forearm is mixed as it sits on the upper
// arm, a hand as it sits on the forearm, and a leg likewise, and what lies between two arms is an arm. And
// between two that are half a turn apart either way round is as short: asked afresh each frame it can be the
// one and then the other. `way`, kept with whatever is laid over the body, holds to the one it has for as long
// as there is something of both to be seen.
const ON = BONES.map((b) => { const [n, S] = b.split('.'), p = { fore: 'arm', hand: 'fore', grip: 'hand', tips: 'hand', thumb: 'hand', shin: 'thigh', foot: 'shin', toe: 'foot' }[n]; return n === 'clav' ? AT.chest : p ? AT[`${p}.${S}`] : 0; });
export const wayRound = () => ({ a: new Float32Array(SIZE), b: new Float32Array(SIZE), on: false });
const LA = new Float32Array(SIZE), LB = new Float32Array(SIZE);
const seat = (out, p, o, q) => { const X = p[q], Y = p[q + 1], Z = p[q + 2], W = p[q + 3]; if (!o) { out[q] = X; out[q + 1] = Y; out[q + 2] = Z; out[q + 3] = W; return; } const x = -p[o], y = -p[o + 1], z = -p[o + 2], w = p[o + 3]; out[q] = w * X + x * W + y * Z - z * Y; out[q + 1] = w * Y - x * Z + y * W + z * X; out[q + 2] = w * Z + x * Y - y * X + z * W; out[q + 3] = w * W - x * X - y * Y - z * Z; };
const held = (now, was, q) => { const s = now[q] * was[q] + now[q + 1] * was[q + 1] + now[q + 2] * was[q + 2] + now[q + 3] * was[q + 3] < 0 ? -1 : 1; for (let j = q; j < q + 4; j++) was[j] = now[j] * s; };
export function lay(a, b, k, only, way) {
  if (!only) { if (k <= 0) return a; for (let q = 0; q < 3; q++) a[q] += (b[q] - a[q]) * k; }
  for (let i = 0, q = 3; i < N; i++, q += 4) { seat(LA, a, ON[i], q); seat(LB, b, ON[i], q); }
  for (let i = 0, q = 3; i < N; i++, q += 4) {
    const t = Math.min(1, only ? only[i] * k : k), A = way.a, B = way.b; if (t <= 0) continue;
    if (way.on && t > 0.02 && t < 0.98) { held(LA, A, q); held(LB, B, q); } else { for (let j = q; j < q + 4; j++) A[j] = LA[j]; held(LB, (B.set(LA.subarray(q, q + 4), q), B), q); }
    let d = A[q] * B[q] + A[q + 1] * B[q + 1] + A[q + 2] * B[q + 2] + A[q + 3] * B[q + 3], g = 1; if (d < -0.985) { d = -d; g = -1; }
    let h = 1 - t, s = t; if (d < 0.9995) { const o = Math.acos(d), n = 1 / Math.sin(o); h = Math.sin(h * o) * n; s = Math.sin(t * o) * n; } s *= g;
    const x = A[q] * h + B[q] * s, y = A[q + 1] * h + B[q + 1] * s, z = A[q + 2] * h + B[q + 2] * s, w = A[q + 3] * h + B[q + 3] * s, l = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1), o = ON[i];
    if (!o) { a[q] = x * l; a[q + 1] = y * l; a[q + 2] = z * l; a[q + 3] = w * l; continue; }
    const X = a[o] * l, Y = a[o + 1] * l, Z = a[o + 2] * l, W = a[o + 3] * l; a[q] = W * x + X * w + Y * z - Z * y; a[q + 1] = W * y - X * z + Y * w + Z * x; a[q + 2] = W * z + X * y - Y * x + Z * w; a[q + 3] = W * w - X * x - Y * y - Z * z;
  }
  way.on = true; return a;
}
// A blow recorded on both feet takes the hips round with it, a hundred and twenty degrees and the chest further still.
// Over legs that go on running, a back can follow only so far: fifty degrees freely, and never more than eighty.
const ABOVE = BONES.map((b) => b.split('.')[0]).map((n) => !['hips', 'thigh', 'shin', 'foot', 'toe'].includes(n)), FREE = 0.87, MORE = 0.53;
export function follow(p) {
  const c = AT.chest; let y = 2 * Math.atan2(p[c + 1], p[c + 3]); if (y > Math.PI) y -= 2 * Math.PI; else if (y < -Math.PI) y += 2 * Math.PI; const far = Math.abs(y) - FREE; if (far <= 0) return p;
  const a = (Math.sign(y) * (MORE * Math.tanh(far / MORE) - far)) / 2, Y = Math.sin(a), W = Math.cos(a);
  for (let i = 0, q = 3; i < N; i++, q += 4) if (ABOVE[i]) { const x = p[q], v = p[q + 1], z = p[q + 2], w = p[q + 3]; p[q] = W * x + Y * z; p[q + 1] = W * v + Y * w; p[q + 2] = W * z - Y * x; p[q + 3] = W * w - Y * v; }
  return p;
}
// how much of a movement each bone takes when only part of the body makes it
const part = (f) => BONES.map((b) => f(b.split('.')[0], b.split('.')[1]));
export const UPPER = part((b) => ({ spine: 0.35, chest: 0.85, neck: 0.85, head: 0.8, clav: 1, arm: 1, fore: 1, hand: 1, grip: 1, tips: 1, thumb: 1 }[b] || 0));
export const ARMS = part((b) => ({ chest: 0.25, clav: 1, arm: 1, fore: 1, hand: 1, grip: 1, tips: 1, thumb: 1 }[b] || 0));
export const RIGHT = part((b, s) => (s === 'R' && ['clav', 'arm', 'fore', 'hand', 'grip', 'tips', 'thumb'].includes(b) ? 1 : 0));
export const LEGS = part((b) => (['thigh', 'shin', 'foot', 'toe'].includes(b) ? 1 : 0));
export const TRUNK = part((b) => ({ hips: 0.5, spine: 0.8, chest: 1, neck: 1, head: 1, clav: 0.8, arm: 0.7, fore: 0.7, hand: 0.7 }[b] || 0));

// ---- the steps a body knows, slowest first
const GAITS = { alive: ['walk', 'jog', 'sprint'], low: ['creep', 'jog'], dead: ['zwalk', 'jog', 'sprint'] };
const SHIFT = { alive: [[1.7, 2.7], [3.8, 5.8]], low: [[0.9, 1.7]], dead: [[1.6, 2.8], [3.8, 5.8]] };      // m/s at which one turns into the next
export const STILL = { alive: 'idle', low: 'crouch', dead: 'zidle' };

// How much ground a mixture of two strides covers is not the mixture of what each covers, so
// it is measured: the legs are walked through one cycle and the foot on the ground is timed.
const PACE = {}, STEPS = 10, _o = new THREE.Vector3(), _r = new THREE.Quaternion();
function pace(A, B, rig) {
  const key = `${A} ${B}`; if (PACE[key]) return PACE[key];
  const n = 48, a = HEAD.clips[A], b = HEAD.clips[B], p = poseBuffer(), q = poseBuffer(), out = [], { at, fit: F, leg } = rig, chain = ['hips', 'thigh', 'shin', 'foot', 'toe'];
  for (let w = 0; w <= STEPS; w++) {
    const k = w / STEPS, dt = (a.len + (b.len - a.len) * k) / n, y = { L: [], R: [] }, z = { L: [], R: [] }; let low = Infinity;
    for (let i = 0; i < n; i++) {
      sample(p, A, i / n); sample(q, B, i / n); mix(p, q, k);
      for (const s of ['L', 'R']) { let Y = p[1] * leg, Z = p[2] * leg; for (let c = 0; c < 4; c++) { const u = c ? `${chain[c]}.${s}` : 'hips', v = `${chain[c + 1]}.${s}`, o = AT[u]; _r.set(p[o], p[o + 1], p[o + 2], p[o + 3]).multiply(F[u]); _o.set(at[v][0] - at[u][0], at[v][1] - at[u][1], at[v][2] - at[u][2]).applyQuaternion(_r); Y += _o.y; Z += _o.z; } y[s].push(Y); z[s].push(Z); low = Math.min(low, Y); }
    }
    const v = []; for (const s of ['L', 'R']) for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (Math.max(y[s][i], y[s][j]) - low < 0.018) v.push((z[s][i] - z[s][j]) / dt); }
    v.sort((x, y) => x - y); out.push(v.length ? v[v.length >> 1] / leg : a.speed);
  }
  for (let i = 1; i <= STEPS; i++) out[i] = Math.max(out[i], out[i - 1] + 0.001); return (PACE[key] = out);
}

// People do not go faster by taking the same step sooner, nor by taking a longer one as often:
// steps a second against metres a second, measured on people, for legs of ordinary length.
const CADENCE = [[0, 1.25], [0.7, 1.45], [1.13, 1.75], [1.6, 1.98], [2.3, 2.45], [3.0, 2.62], [3.9, 2.78], [5.5, 3.3], [7, 3.9], [9, 4.4]];
const along = (T, v) => { let i = 0; while (i < T.length - 2 && T[i + 1][0] < v) i++; const [a, p] = T[i], [b, q] = T[i + 1]; return p + (q - p) * Math.max(0, Math.min(1, (v - a) / (b - a))); };
const ramp = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// Which two strides, in what proportion, how many of them a second, and how much longer or
// shorter than they were recorded, for these legs to do this many metres a second.
export function gait(kind, v, rig, out) {
  const G = GAITS[kind], S = SHIFT[kind], u = v / rig.leg, y = u * 0.83, i = G.length > 2 && y > S[0][1] ? 1 : 0;
  const a = G[i], b = G[i + 1], P = pace(a, b, rig), w = ramp(...S[i], y), f = Math.min(STEPS - 1, Math.floor(w * STEPS)), own = P[f] + (P[f + 1] - P[f]) * (w * STEPS - f);
  const len = HEAD.clips[a].len + (HEAD.clips[b].len - HEAD.clips[a].len) * w, off = Math.max(0.05, u / own), long = Math.max(0.3, Math.min(1.4, off / (along(CADENCE, y) * (kind === 'low' ? 0.94 : 1) * 0.5 * len)));
  out.a = a; out.b = b; out.w = w; out.long = long; out.rate = off / long / len; return out;
}

// ---- putting a movement on a body
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();
const frame = (dir, side) => { _y.copy(dir).normalize(); _x.crossVectors(_y, side).normalize(); _z.crossVectors(_x, _y); return new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); };
const V = (a, b) => new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), A3 = (a) => new THREE.Vector3(...a);

// For each bone, the turn that takes it from the way this body was modelled to the T-pose.
export function fit(at) {
  const F = {}; for (const b of ['hips', 'spine', 'chest', 'neck', 'head', 'clav.L', 'clav.R', 'foot.L', 'foot.R', 'toe.L', 'toe.R']) F[b] = new THREE.Quaternion();
  for (const s of ['L', 'R']) {
    const T = HEAD.rest[s], g = (b) => at[`${b}.${s}`], to = (d0, s0, d1, s1) => frame(d1, s1).multiply(frame(d0, s0).invert());
    const arm = V(g('arm'), g('fore')), fore = V(g('fore'), g('hand')), hand = V(g('hand'), g('grip')), thumb = V(g('hand'), g('thumb')), fold = new THREE.Vector3().crossVectors(arm, fore), E = A3(T.elbow), X = new THREE.Vector3(1, 0, 0);
    F[`arm.${s}`] = to(arm, fold, A3(T.arm), E); F[`fore.${s}`] = to(fore, fold, A3(T.fore), E);
    F[`hand.${s}`] = to(hand, thumb, A3(T.hand), A3(T.thumb)); F[`thumb.${s}`] = F[`hand.${s}`].clone();
    F[`grip.${s}`] = to(V(g('grip'), g('tips')), thumb, A3(T.grip), A3(T.thumb)); F[`tips.${s}`] = F[`grip.${s}`].clone();
    F[`thigh.${s}`] = to(V(g('thigh'), g('shin')), X, A3(T.thigh), X); F[`shin.${s}`] = to(V(g('shin'), g('foot')), X, A3(T.shin), X);
  }
  return F;
}

// The same stride, longer or shorter: legs swing further from the middle of their own swing.
const MEAN = {}, SWING = ['thigh.L', 'shin.L', 'thigh.R', 'shin.R'];
function middle(name) {
  if (MEAN[name]) return MEAN[name]; const c = HEAD.clips[name], m = {}, p = poseBuffer();
  for (const b of SWING) m[b] = [0, 0, 0, 0];
  for (let i = 0; i < c.n; i++) { sample(p, name, i / c.n); for (const b of SWING) { const q = AT[b], s = p[q + 3] < 0 ? -1 : 1; for (let a = 0; a < 4; a++) m[b][a] += p[q + a] * s; } }
  for (const b of SWING) { const l = Math.hypot(...m[b]); for (let a = 0; a < 4; a++) m[b][a] /= l; } return (MEAN[name] = m);
}
export function stretch(p, A, B, w, k) {
  if (Math.abs(k - 1) < 0.01) return; const a = middle(A), b = middle(B);
  for (const n of SWING) { const q = AT[n], s = p[q + 3] < 0 ? -1 : 1; let l = 0; for (let i = 0; i < 4; i++) { const m = a[n][i] + (b[n][i] - a[n][i]) * w, v = m + (p[q + i] * s - m) * k; p[q + i] = v; l += v * v; } l = Math.sqrt(l); for (let i = 0; i < 4; i++) p[q + i] /= l; }
}
