// CINZA — what her hands do that nobody recorded: a wound bound, something made, a stone thrown
// with the hand that is free. Like the changing of weapons (draw.js) it is written as places for
// the wrist and a side for the elbow, so an arm can only do what an arm does.
import * as THREE from 'three';
import { Arm, Sweep, pose, copy, lean } from './engine/limb.js';

const V = (...a) => new THREE.Vector3(...a), Q = () => new THREE.Quaternion(), turn = (x, y, z) => Q().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
const clamp = (v) => Math.max(0, Math.min(1, v)), soft = (t) => { t = clamp(t); return t * t * (3 - 2 * t); }, Y = V(0, 1, 0), NONE = Q();

// Wrists in metres from the shoulder, she facing +z with her left at +x, upright whatever her back is doing, or nearly;
// elbows and shoulders on the chest. The throw: up behind the ear, elbow first, over, and down across her.
const CAST = {
  up: 0.16, goes: 0.27, down: 0.38, dur: 0.86,
  wound: { w: V(0.25, 0.23, -0.12), pole: V(0.74, -0.67, 0.09), c: turn(0, 0.14, 0.20), back: turn(-0.10, 0.48, 0.09) },
  leads: { w: V(0.23, 0.27, 0.0), pole: V(0.55, -0.20, 0.80), c: turn(0, 0, 0.24) },
  over: { w: V(0.06, 0.24, 0.42), pole: V(0.85, -0.45, 0.10), c: turn(0, -0.22, 0.20) },
  after: { w: V(-0.17, -0.24, 0.33), pole: V(0.75, -0.55, -0.10), c: turn(0, -0.26, 0), back: turn(0.20, -0.36, -0.03) },
};
// The forearm of the hand that is full held across her, and the other hand round it and round, and pulled tight.
const HOLD = { w: V(0.12, -0.27, 0.25), pole: V(-0.72, -0.66, -0.12), c: turn(0, 0.12, 0), roll: -1.05 }, WIND = {
  bind: { dur: 1.35, in: 0.22, out: 0.32, from: 0.14, to: 0.92, turns: 2.25, r: 0.082, along: 0.52, off: V(0.088, 0.0, 0.022), tug: V(0.11, 0.075, 0.03), nod: 0.30 },
  make: { dur: 1.15, in: 0.20, out: 0.30, from: 0.12, to: 0.80, turns: 2.5, r: 0.046, along: 1.22, off: V(0.092, 0.0, 0.0), tug: V(0.05, -0.05, 0.02), nod: 0.34 },
}, OTHER = { pole: V(0.78, -0.60, -0.14), c: turn(0, -0.20, 0) }, STOOP = turn(0.09, -0.04, 0);

const _s = V(), _w = V(), _e = V(), _u = V(), _n = V(), _m = V(), _q = Q(), _f = Q(), LL = pose(), LR = pose(), A = pose(), B = pose(), C = pose(), D = pose(), H = pose(), REL = {}, FINGERS = ['grip', 'tips', 'thumb'];

export class Hands {
  constructor(body, curl) {
    this.body = body; this.L = new Arm(body, 'L'); this.R = new Arm(body, 'R'); this.wayL = new Sweep(); this.wayR = new Sweep(); this.endL = new Sweep(); this.endR = new Sweep(); this.now = null; this.busy = 0; this.look = 0; this.back = Q(); this.wasL = pose(); this.wasR = pose(); this.fromL = pose(); this.fromR = pose(); this.from = Q(); this.fade = 0;
    // the fist of the other hand, seen in a mirror
    this.curl = {}; for (const b of FINGERS) { const q = curl[b]; this.curl[b] = new THREE.Quaternion(q.x, -q.y, -q.z, q.w); REL[b] = Q(); }
    const at = body.at, down = V(0, -1, 0).applyQuaternion(body.fit['hand.L'].clone().invert()); this.palm = V(at['grip.L'][0] - at['hand.L'][0], at['grip.L'][1] - at['hand.L'][1], at['grip.L'][2] - at['hand.L'][2]).multiplyScalar(0.95).addScaledVector(down, 0.052);
  }

  _begin(n) { this.wayL.begin(); this.wayR.begin(); this.endL.begin(); this.endR.begin(); if (this.busy > 0) { copy(this.fromL, this.wasL); copy(this.fromR, this.wasR); this.from.copy(this.back); this.fade = 0.12; } this.now = n; return n; }
  // Something of a throw's size in the free hand, and how long it is there before it goes.
  cast(mesh) { mesh.position.copy(this.palm); this.body.bones['hand.L'].add(mesh); this._begin({ cast: true, t: 0, dur: CAST.dur, w: 1 }); return CAST.goes; }
  // out of it, and into the world where it is
  loose(mesh, scene) { mesh.updateWorldMatrix(true, false); mesh.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale); scene.add(mesh); }
  wind(kind, wait = 0) { this._begin({ ...WIND[kind], t: -wait, w: 1 }); }
  stop(fade = 0.12) { const n = this.now; if (n && !n.stop) n.stop = { t: 0, dur: fade }; }
  end() { this.now = null; this.busy = this.look = this.fade = 0; this.back.identity(); }

  // Upright as far as she is: the way her chest faces, with a third of its stoop.
  _upright() { _u.set(0, 0, 1).applyQuaternion(this.body.turn.chest); return _f.copy(turn(Math.atan2(-_u.y, Math.hypot(_u.x, _u.z)) * 0.35, Math.atan2(_u.x, _u.z), 0)); }
  _to(out, arm, g) { arm.shoulder(_s, g.c); return arm.reach(out, _w.copy(g.w).applyQuaternion(_f).add(_s), null, g.pole, g.c, g.roll || 0); }

  // Called with the rest of the body in place, before what she holds is closed on. `still`: how far the back is needed for aiming.
  pose(dt, still = 0) {
    const n = this.now, T = this.body.turn, L = this.L, R = this.R; this.fade = Math.max(0, this.fade - dt); if (!n) { this.busy = this.look = 0; return; }
    n.t += dt; if (n.t <= 0) return; if (n.stop) n.stop.t += dt; const w = n.stop ? 1 - soft(n.stop.t / n.stop.dur) : 1; if (n.t >= n.dur || w <= 0) return this.end();
    const t = n.t, k = n.cast ? w : Math.min(soft(t / n.in), soft((n.dur - t) / n.out)) * w, seen = this.fade > 0 ? soft(1 - this.fade / 0.12) : 1; let fist = 0;
    if (n.cast) {
      if (t < CAST.up) _q.copy(NONE).slerp(CAST.wound.back, soft(t / CAST.up)); else if (t < CAST.down) _q.copy(CAST.wound.back).slerp(CAST.after.back, soft((t - CAST.up) / (CAST.down - CAST.up) * 1.2)); else _q.copy(CAST.after.back).slerp(NONE, soft((t - CAST.down) / (n.dur - CAST.down)));
    } else _q.copy(NONE).slerp(STOOP, k);
    _q.slerp(NONE, 1 - (n.cast ? w : 1) * (1 - 0.75 * still)); if (seen < 1) _q.copy(this.from.clone().slerp(_q, seen)); this.back.copy(_q); L.begin().read(LL); R.begin().read(LR); lean(this.body, this.back); L.begin(); R.begin(); this._upright();
    for (const b of FINGERS) REL[b].copy(T['hand.L']).invert().multiply(T[`${b}.L`]);

    if (n.cast) {
      const part = t < CAST.up ? 1 : t < CAST.down ? 2 : 3; if (n.part !== part) { n.part = part; this.wayL.begin(); }
      if (part === 1) this.wayL.to(A, [LL, this._to(B, L, CAST.wound)], soft(t / CAST.up));
      else if (part === 2) this.wayL.to(A, [this._to(H, L, CAST.wound), this._to(B, L, CAST.leads), this._to(C, L, CAST.over), this._to(D, L, CAST.after)], soft((t - CAST.up) / (CAST.down - CAST.up)));
      else this.wayL.to(A, [this._to(D, L, CAST.after), LL], soft((t - CAST.down) / (n.dur - CAST.down)));
      if (w < 1) this.endR.to(A, [LL, copy(B, A)], w); fist = t < CAST.goes ? 0.62 : 0.62 * (1 - soft((t - CAST.goes) / 0.05)); this.look = 0;
    } else {
      this._to(H, R, HOLD); _e.copy(R.upper).applyQuaternion(_q.copy(T.chest).multiply(H.a)).add(_s);            // the elbow, and from it to the wrist
      _u.subVectors(_w, _e); const c = _m.copy(_e).addScaledVector(_u, n.along); _u.normalize(); _n.copy(Y).addScaledVector(_u, -_u.y).normalize(); _e.crossVectors(_u, _n);
      const a = (0.75 + n.turns * soft((t - n.from) / (n.to - n.from))) * Math.PI * 2, tug = soft((t - n.to) / 0.13); c.addScaledVector(_n, Math.cos(a) * n.r).addScaledVector(_e, Math.sin(a) * n.r).add(_s.copy(n.off).addScaledVector(n.tug, tug).applyQuaternion(_f));
      L.reach(B, c, null, OTHER.pole, OTHER.c, 0.35 * Math.sin(a)); this.wayL.to(A, [LL, B], k); this.wayR.to(D, [LR, H], k); if (seen < 1) this.endR.to(D, [this.fromR, copy(C, D)], seen); R.write(copy(this.wasR, D)); fist = 0.66 * k; this.look = n.nod * k;
    }
    if (seen < 1) this.endL.to(A, [this.fromL, copy(B, A)], seen); L.write(copy(this.wasL, A)); if (n.cast) copy(this.wasR, LR); this.busy = n.cast ? Math.min(w, soft(t / 0.1), soft((n.dur - t) / 0.3)) : k;
    for (const b of FINGERS) T[`${b}.L`].copy(T['hand.L']).multiply(REL[b].slerp(this.curl[b], n.cast ? (t < CAST.goes ? fist * soft(t / 0.06) : fist) * w : fist));
  }
}
