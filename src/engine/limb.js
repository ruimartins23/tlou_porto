// CINZA engine — an arm that bends the way arms bend.
//
// Where the hand has to be decides the rest. The elbow folds to the right length about the one axis
// an elbow has, towards the side it is told to, and half of what the hand turns about the forearm is
// taken by the forearm, as it is in an arm. A pose is kept as four turns, each measured from the bone
// before it, so whatever lies between two good poses is a good pose too, and all of it goes with the
// chest it hangs from.
import * as THREE from 'three';

const v3 = () => new THREE.Vector3(), q4 = () => new THREE.Quaternion(), _m = new THREE.Matrix4();
const _x = v3(), _y = v3(), _z = v3(), _u = v3(), _p = v3(), _e = v3(), _d = v3(), _f = v3(), _n = v3(), _v = v3(), _q = q4(), _r = q4(), _s = q4(), _h = q4();
// the turn that lays x along `dir` with y towards `side`
const lie = (out, dir, side) => { _x.copy(dir).normalize(); _y.copy(side).addScaledVector(_x, -side.dot(_x)).normalize(); _z.crossVectors(_x, _y); return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); };

export const pose = () => ({ c: q4(), a: q4(), f: q4(), h: q4() });
const PART = ['c', 'a', 'f', 'h'];
export const copy = (out, p) => { for (const k of PART) out[k].copy(p[k]); return out; };

// From the first of some poses to the last in one sweep, drawn towards those between as it goes by.
// Which way round an arm turns from each to the next is settled as it sets out and kept: asked again
// on the way, one that is half turned about could change its mind and be somewhere else a frame later.
const _even = pose();
export class Sweep {
  constructor(most = 6) { this.was = Array.from({ length: most }, pose); this.known = 0; }
  begin() { this.known = 0; this.table = null; return this; }
  // How far along the sweep the hand is when it has gone `u` of its way: at an even speed, whatever the poses between do to it.
  even(keys, u, arm) {
    if (!this.table) { const t = this.table = [0], last = v3(), now = v3(); for (let i = 0; i <= 16; i++) { arm.along(now, this.to(_even, keys, i / 16)); if (i) t.push(t[i - 1] + now.distanceTo(last)); last.copy(now); } const all = t[16] || 1; for (let i = 0; i <= 16; i++) t[i] /= all; }
    const t = this.table; let i = 1; while (i < 16 && t[i] < u) i++; return Math.max(0, Math.min(1, (i - 1 + (u - t[i - 1]) / (t[i] - t[i - 1] || 1)) / 16));
  }
  to(out, keys, k) {
    const n = keys.length - 1, W = this.was, new_ = this.known !== keys.length;
    for (const p of PART) {
      let x = 0, y = 0, z = 0, w = 0, c = 1;
      for (let i = 0; i <= n; i++) {
        const q = keys[i][p], r = W[i][p], near = new_ ? (i ? W[i - 1][p] : q) : r, s = q.x * near.x + q.y * near.y + q.z * near.z + q.w * near.w < 0 ? -1 : 1; r.set(q.x * s, q.y * s, q.z * s, q.w * s);
        const m = c * Math.pow(1 - k, n - i) * Math.pow(k, i); c = (c * (n - i)) / (i + 1); x += r.x * m; y += r.y * m; z += r.z * m; w += r.w * m;
      }
      out[p].set(x, y, z, w).normalize();
    }
    this.known = keys.length; return out;
  }
}

// The whole of the back turned by `q`, with both arms on it; the head goes on looking where it was.
const LEANING = ['chest', ...['L', 'R'].flatMap((S) => ['clav', 'arm', 'fore', 'hand', 'grip', 'tips', 'thumb'].map((n) => `${n}.${S}`))], STILL = q4();
export function lean(body, q) { const T = body.turn; T.spine.premultiply(_q.copy(STILL).slerp(q, 0.45)); T.neck.premultiply(_q.copy(STILL).slerp(q, 0.5)); for (const b of LEANING) T[b].premultiply(q); }

export class Arm {
  constructor(body, side) {
    const at = body.at, d = (a, b) => v3().set(at[b][0] - at[a][0], at[b][1] - at[a][1], at[b][2] - at[a][2]), n = (b) => `${b}.${side}`;
    this.body = body; this.side = side; this.name = { c: n('clav'), a: n('arm'), f: n('fore'), h: n('hand') };
    this.toClav = d('chest', n('clav')); this.toArm = d(n('clav'), n('arm')); this.upper = d(n('arm'), n('fore')); this.lower = d(n('fore'), n('hand')); this.l1 = this.upper.length(); this.l2 = this.lower.length();
    this.axis = this.lower.clone().normalize(); const hinge = v3().crossVectors(this.upper, this.lower).normalize();      // modelled with the elbow a little bent, so it says itself which way that is
    this.unA = lie(q4(), this.upper, hinge).invert(); this.unF = lie(q4(), this.lower, hinge).invert(); this.chest = v3();
  }
  // where the chest is this frame; before anything else is asked
  begin() { const B = this.body; B._joint(_v, B.bones.hips.position, 'hips', 'spine'); B._joint(this.chest, _v, 'spine', 'chest'); return this; }
  shoulder(out, c) { const C = this.body.turn.chest; out.copy(this.toClav).applyQuaternion(C).add(this.chest); return out.add(_v.copy(this.toArm).applyQuaternion(_q.copy(C).multiply(c))); }
  // the pose the body has, and a pose put on the body
  read(out) { const T = this.body.turn, N = this.name; out.c.copy(T.chest).invert().multiply(T[N.c]); out.a.copy(T.chest).invert().multiply(T[N.a]); out.f.copy(T[N.a]).invert().multiply(T[N.f]); out.h.copy(T[N.f]).invert().multiply(T[N.h]); return out; }
  write(p) { const T = this.body.turn, N = this.name; T[N.c].copy(T.chest).multiply(p.c); T[N.a].copy(T.chest).multiply(p.a); T[N.f].copy(T[N.a]).multiply(p.f); T[N.h].copy(T[N.f]).multiply(p.h); }
  // where a pose has the wrist, about the chest and turned as it is
  along(out, p) { out.copy(this.toArm).applyQuaternion(p.c).add(this.toClav).add(_v.copy(this.upper).applyQuaternion(p.a)); return out.add(_v.copy(this.lower).applyQuaternion(_q.copy(p.a).multiply(p.f))); }
  wrist(out) { const T = this.body.turn, N = this.name; this.shoulder(out, _r.copy(T.chest).invert().multiply(T[N.c])); return out.add(_v.copy(this.upper).applyQuaternion(T[N.a])).add(_v.copy(this.lower).applyQuaternion(T[N.f])); }

  // how far the hand is turned about the forearm
  get round() { const T = this.body.turn, a = this.axis; _s.copy(T[this.name.f]).invert().multiply(T[this.name.h]); const r = 2 * Math.atan2(a.x * _s.x + a.y * _s.y + a.z * _s.z, _s.w); return r > Math.PI ? r - 2 * Math.PI : r < -Math.PI ? r + 2 * Math.PI : r; }
  // The hand turned by `q` where it is, the forearm going half of the way round with it.
  turn(q) { const was = this.round; this.body.turn[this.name.h].premultiply(q); let by = this.round - was; if (by > Math.PI) by -= 2 * Math.PI; else if (by < -Math.PI) by += 2 * Math.PI; this._roll(by * 0.55); }
  // The hand has been put somewhere: the forearm takes its part of the turn that took.
  share(k = 0.5) { this._roll(this.round * k); }
  _roll(r) { this.body.turn[this.name.f].multiply(_q.setFromAxisAngle(this.axis, Math.max(-0.95, Math.min(0.95, r)))); }

  // The pose that has the wrist at `at` with the hand turned like `hand`, both in the body's space, the elbow towards
  // `pole` and the shoulder raised by `c`, those two in the chest's. No `hand`: straight on from the forearm, rolled by `roll`.
  reach(out, at, hand, pole, c, roll = 0) {
    const C = this.body.turn.chest, l1 = this.l1, l2 = this.l2, S = this.shoulder(_e, c); _u.copy(at).sub(S); const far = _u.length(), d = Math.max(0.09, Math.min((l1 + l2) * 0.998, far)); this.short = far - d; _u.multiplyScalar(1 / (far || 1));
    _p.copy(pole).applyQuaternion(C); _p.addScaledVector(_u, -_p.dot(_u)).normalize(); const k = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
    _d.copy(_u).multiplyScalar(k).addScaledVector(_p, Math.sqrt(Math.max(0, 1 - k * k))); _f.copy(_u).multiplyScalar(d).addScaledVector(_d, -l1).multiplyScalar(1 / l2); _n.crossVectors(_d, _f).normalize();
    lie(_r, _d, _n).multiply(this.unA); lie(_s, _f, _n).multiply(this.unF);                                  // the upper arm, and a forearm with no turn in it
    if (hand) { _q.copy(_s).invert().multiply(hand); const a = this.axis; roll = 2 * Math.atan2(a.x * _q.x + a.y * _q.y + a.z * _q.z, _q.w); if (roll > Math.PI) roll -= 2 * Math.PI; else if (roll < -Math.PI) roll += 2 * Math.PI; _h.copy(hand); } else _h.copy(_s).multiply(_q.setFromAxisAngle(this.axis, roll));
    _s.multiply(_q.setFromAxisAngle(this.axis, Math.max(-0.8, Math.min(0.8, roll * 0.5))));
    out.c.copy(c); out.a.copy(C).invert().multiply(_r); out.f.copy(_r).invert().multiply(_s); out.h.copy(_s).invert().multiply(_h); return out;
  }
}
