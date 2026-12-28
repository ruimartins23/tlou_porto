// CINZA — putting one thing away and taking hold of another.
//
// Everything Inês carries has a place on her that her right hand can get to with a straight wrist,
// and that neither arm nor leg runs into on the way: the revolver across the chest, on the strap of
// the rucksack; the sawn-off down the right thigh, from the belt; the plank at the side of the bag,
// its handle over the shoulder. To change, the hand takes what it has to where that lives, lets go,
// takes hold of the next and brings it out, and she can do all of it walking, running or low. At
// either end the arm is wherever the rest of the body wants it, so nothing starts or stops with a jump.
import * as THREE from 'three';
import { Arm, Sweep, pose, copy, lean } from './engine/limb.js';

const V = (a) => new THREE.Vector3(...a), Q = () => new THREE.Quaternion(), turn = (x, y, z) => Q().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')), clamp = (v) => Math.max(0, Math.min(1, v));
// a barrel or a plank that points along `d` with its top towards `up`
const lying = (d, up) => { const z = V(d).normalize().negate(), y = V(up); y.addScaledVector(z, -y.dot(z)).normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z)); };

// In metres on the body as it was modelled, she facing +z with her right hand at -x. `hold`: the elbow's side and the
// shoulder with the hand on it; `near`: where an empty hand comes in from; `out`: just clear of its place; `by`: on the
// way between there and an arm that hangs. `keep`: how far it still points the way it was put when it is out.
const PLACES = {
  revolver: { bone: 'chest', at: [-0.030, 1.205, 0.216], points: [0.87, -0.49, 0.03], top: [0.49, 0.86, -0.12], pole: [-0.65, -0.35, 0.70], lift: [0, 0.18, -0.03], trunk: [0.04, 0.22, 0.02], near: [-0.08, -0.02, 0.06], out: { w: [-0.29, 1.17, 0.27], pole: [-0.70, -0.50, -0.30], keep: 0.55 }, by: { w: [-0.28, 1.03, 0.21], pole: [-0.45, -0.35, -0.80] }, look: [0.20, 0.10], time: [0.27, 0.25] },
  shotgun: { bone: 'hook', at: [-0.267, 0.785, -0.007], points: [-0.03, -0.99, -0.12], top: [-0.02, -0.12, 0.99], pole: [-0.27, -0.37, -0.89], lift: [0, 0.03, 0.06], trunk: [0.05, -0.06, 0.07], near: [-0.05, 0.08, 0.01], out: { w: [-0.28, 1.15, -0.03], pole: [-0.45, 0.25, -0.85], keep: 0.70 }, by: { w: [-0.30, 1.05, 0.17], pole: [-0.45, -0.25, -0.85] }, look: [0.12, -0.16], time: [0.30, 0.30] },
  plank: { bone: 'chest', at: [-0.232, 1.52, -0.178], points: [0.02, -1, -0.06], top: [-0.98, 0, 0.15], pole: [0.10, 0.55, 0.83], lift: [0, -0.15, -0.40], trunk: [-0.04, -0.20, -0.06], near: [-0.03, 0.07, 0.06], out: { w: [-0.27, 1.72, 0.03], pole: [-0.10, 0.10, 0.98], keep: 0.15 }, by: { w: [-0.34, 1.32, 0.42], pole: [-0.45, -0.75, 0.10] }, look: [0, -0.10], time: [0.34, 0.31] },
};
// The scabbard hangs from here, beside the joint of the leg, and goes some of the way with it.
const HOOK = [-0.25, 0.90, 0], WITH = 0.3;
for (const k in PLACES) { const P = PLACES[k]; P.q = lying(P.points, P.top); P.at = V(P.at); P.pole = V(P.pole); P.c = turn(...P.lift); P.near = V(P.near); for (const n of ['out', 'by']) { P[n].w = V(P[n].w); P[n].pole = V(P[n].pole); } }
// from one place to the next with nothing in the hand
const OVER = { 'revolver>plank': 0.24, 'plank>revolver': 0.23, 'revolver>shotgun': 0.20, 'shotgun>revolver': 0.19, 'plank>shotgun': 0.25, 'shotgun>plank': 0.25 };
const NONE = Q(), soft = (t) => t * t * (3 - 2 * t), free = (t) => t * t * t * (t * (t * 6 - 15) + 10);

const _p = new THREE.Vector3(), _w = new THREE.Vector3(), _j = new THREE.Vector3(), _s = new THREE.Vector3(), _q = Q(), _h = Q(), _t = Q(), _k = Q();
const LIVE = pose(), A = pose(), B = pose(), C = pose(), D = pose(), E = pose(), F = pose(), NOW = pose();

export class Draw {
  constructor(body, weapons, mount, curl) {
    Object.assign(this, { body, weapons, mount, curl }); this.arm = new Arm(body, 'R'); this.way = new Sweep(); this.from = pose(); this.trunk = Q(); this.trunk0 = Q(); this.look = [0, 0]; this.settling = []; this.sag = 0; this.onTouch = null;
    const h = this.hook = new THREE.Object3D(), at = body.at.hips; h.name = 'hook'; h.position.set(HOOK[0] - at[0], HOOK[1] - at[1], HOOK[2] - at[2]); body.bones.hips.add(h); this.hung = Q(); this.sway = 0;
    this.hand = this.to = this.last = this.now = this.tail = null;                     // `hand`: what is in it; `to`: what is wanted there
  }
  // the hand has what was asked for, if not yet where it is used
  get ready() { return !this.now || this.now.what === 'draw'; }
  // how much of the arm that holds it is its own again
  get own() { const n = this.now; if (!n) return 1; const u = clamp(n.t / n.dur); return n.what === 'draw' ? soft(u) : n.what === 'stow' ? 1 - soft(clamp(u * 1.6)) : 0; }

  // ---- where things hang
  _node(n) { return n === 'hook' ? this.hook : this.body.bones[n]; }
  _turn(n) { return n === 'hook' ? this.hung : this.body.turn[n]; }
  _bone(out, n) { const b = this.body, h = b.bones.hips.position; if (n === 'hips') return out.copy(h); if (n === 'hook') return out.copy(this.hook.position).applyQuaternion(b.turn.hips).add(h); if (n === 'hand.R') return this.arm.begin().wrist(out); b._joint(_s, h, 'hips', 'spine'); return b._joint(out, _s, 'spine', 'chest'); }
  origin(n, out = new THREE.Vector3()) { return out.fromArray(n === 'hook' ? HOOK : this.body.at[n]); }
  home(k, out = new THREE.Vector3()) { const P = PLACES[k]; return out.copy(P.at).sub(this.origin(P.bone, _s)); }
  place(k) { return [this._node(PLACES[k].bone), this.home(k), PLACES[k].q]; }
  // something put in its place, or in the hand, at once
  put(k) { this._set(k, PLACES[k].bone, this.home(k), PLACES[k].q); }
  give(k) { this._set(k, 'hand.R', this.mount[k].p, this.mount[k].q); }
  _set(k, bone, p, q) { const o = this.weapons.models[k]; this._still(o); this._node(bone).add(o); o.position.copy(p); o.quaternion.copy(q); o.userData.hung = p.y; }
  _still(o) { this.settling = this.settling.filter((s) => s.o !== o); }
  // The same from wherever it is, over the next few frames: a hand is never exactly where it meant to be. Between what
  // it leaves and what it goes to, each still moving, and not on a long arm swung about by the hand.
  _pass(k, bone, p, q, dur) {
    const o = this.weapons.models[k], s = { o, was: o.parent.name, p0: o.position.clone(), q0: o.quaternion.clone(), to: bone, p1: p.clone(), q1: q.clone(), t: 0, dur }; this._still(o); this._node(bone).add(o); this.settling.push(s); this._between(s, 0); s.gap = o.position.distanceTo(p);
  }
  _between(s, u) {
    const F = this._turn(s.was), G = this._turn(s.to); _w.copy(s.p0).applyQuaternion(F).add(this._bone(_p, s.was)); _q.copy(F).multiply(s.q0); this._bone(_j, s.to); _w.lerp(_p.copy(s.p1).applyQuaternion(G).add(_j), u); _q.slerp(_h.copy(G).multiply(s.q1), u);
    _t.copy(G).invert(); s.o.position.copy(_w).sub(_j).applyQuaternion(_t); s.o.quaternion.copy(_t).multiply(_q); s.o.userData.hung = s.o.position.y;
  }
  // the straps give as she comes down on a foot: what hangs from them gives with them
  give_(y) { this.sag = y; for (const k in PLACES) if (PLACES[k].bone === 'chest' && k !== this.hand && this.weapons.owned[k]) { const o = this.weapons.models[k]; o.position.y = o.userData.hung + y; } }
  // and the scabbard goes with the leg
  _hang(dt) { const T = this.body.turn; _p.set(0, -1, 0).applyQuaternion(T['thigh.R']).applyQuaternion(_t.copy(T.hips).invert()); const want = -WITH * Math.max(-0.5, Math.min(1.8, Math.atan2(_p.z, -_p.y))); this.sway += (want - this.sway) * (1 - Math.exp(-dt * 16)); this.hook.quaternion.setFromAxisAngle(_p.set(1, 0, 0), this.sway); this.hung.copy(T.hips).multiply(this.hook.quaternion); }

  // ---- the order of things: away with one, across, out with the other. A change of mind turns round from wherever the hand is.
  change(to, haste = 1, wait = 0) {
    this.to = to; this.haste = haste; const n = this.now; if (this.hand === to && !n) return; if (!this.hand && !n) { this.hand = to; this.give(to); return; }
    if (!n) this._begin('stow', wait); else if (this.hand && this.hand !== to) { if (n.what !== 'stow') this._begin('stow', 0, true); } else if (this.hand) { if (n.what !== 'draw') this._begin('draw', 0, true); } else if (n.k !== to) this._begin('take', 0, true);
  }
  _begin(what, wait = 0, cut = false) {
    const k = what === 'stow' ? this.hand : this.to; this.way.begin(); if (cut) copy(this.from, NOW); this.trunk0.copy(this.trunk); this.tail = null;
    this.now = { what, k, t: -wait, cut, dur: what === 'stow' ? PLACES[k].time[0] : what === 'draw' ? PLACES[k].time[1] : OVER[`${this.last}>${k}`] || 0.24 };
  }
  // seconds until it can be used, which is a little before the arm has finished with it
  left() {
    const n = this.now; if (!n) return 0; const out = PLACES[this.to].time[1]; let t = n.dur - n.t - out * 0.2; if (n.what !== 'draw') t += out; if (n.what === 'stow') t += OVER[`${n.k}>${this.to}`] || 0.24; return Math.max(0, t / this.haste);
  }
  // Something else needs the hands this instant: what was on its way is where it was going, and the arm is let go.
  cut(fade = 0.1) {
    const n = this.now; if (!n) return; if (n.t <= 0 && !n.cut) this.arm.begin().read(NOW);
    if (this.hand !== this.to) { if (this.hand) this._pass(this.hand, PLACES[this.hand].bone, this.home(this.hand), PLACES[this.hand].q, 0.12); this._pass(this.to, 'hand.R', this.mount[this.to].p, this.mount[this.to].q, 0.12); this.hand = this.to; }
    copy(this.from, NOW); this.way.begin(); this.trunk0.copy(this.trunk); this.tail = { t: 0, dur: fade }; this.now = null;
  }
  // and with nobody looking
  finish() { this.now = this.tail = null; this.settling.length = 0; this.trunk.identity(); this.look[0] = this.look[1] = 0; }

  // ---- the arm
  // the hand on something in its place, `off` from it or not
  _on(out, k, off = null) {
    const P = PLACES[k], T = this.body.turn, m = this.mount[k]; this.home(k, _w); if (P.bone === 'chest') _w.y += this.sag; _w.applyQuaternion(this._turn(P.bone)).add(this._bone(_j, P.bone));
    _h.copy(this._turn(P.bone)).multiply(P.q).multiply(_t.copy(m.q).invert()); _w.sub(_p.copy(m.p).applyQuaternion(_h)); if (off) _w.add(_p.copy(off).applyQuaternion(T.chest)); return this.arm.reach(out, _w, _h, P.pole, P.c);
  }
  // somewhere between there and an arm that hangs
  _by(out, k, n) {
    const P = PLACES[k], g = P[n], T = this.body.turn, at = this.body.at.chest; _w.set(g.w.x - at[0], g.w.y - at[1], g.w.z - at[2]).applyQuaternion(T.chest).add(this.arm.chest); _k.copy(NONE).slerp(P.c, n === 'out' ? 0.8 : 0.35);
    this.arm.reach(out, _w, null, g.pole, _k, 0.15); if (!g.keep) return out;
    _h.copy(this._turn(P.bone)).multiply(P.q).multiply(_t.copy(this.mount[k].q).invert()); _t.copy(T.chest).multiply(out.a).multiply(out.f).multiply(out.h).slerp(_h, g.keep); return this.arm.reach(out, _w, _t, g.pole, _k);
  }

  // Called with the rest of the body in place and before it is drawn.
  pose(dt) {
    this._hang(dt); this._arm(dt);
    for (let i = this.settling.length - 1; i >= 0; i--) { const s = this.settling[i]; this._between(s, soft(clamp(s.t / s.dur))); if (s.t >= s.dur) this.settling.splice(i, 1); s.t += dt; }
  }
  _arm(dt) {
    const n = this.now, R = this.arm; if (!n) {
      const e = this.tail; if (!e) return; e.t += dt; const u = soft(clamp(e.t / e.dur)); R.begin().read(LIVE); this.trunk.copy(this.trunk0).slerp(NONE, u); lean(this.body, this.trunk); R.write(this.way.to(NOW, [this.from, LIVE], u)); this.fist(1); this.look[0] = this.look[1] = 0; if (e.t >= e.dur) this.tail = null; return;
    }
    n.t += dt * this.haste; if (n.t <= 0) return;
    const u = clamp(n.t / n.dur), P = PLACES[n.k], stow = n.what === 'stow', draw = n.what === 'draw';
    // the back leads: it has turned before the arm gets there, and lets go of it as the arm comes away
    R.begin().read(LIVE); this.trunk.copy(this.trunk0).slerp(draw ? NONE : (P.lean ||= turn(...P.trunk)), free(clamp(u * 1.18))); lean(this.body, this.trunk); R.begin();
    // up to it gently, away with it like something wanted
    const s = stow || draw ? soft(draw ? u : Math.pow(u, 0.88)) : soft(u) * 0.55 + u * 0.45;
    const keys = stow ? [n.cut ? this.from : LIVE, this._by(B, n.k, 'by'), this._by(C, n.k, 'out'), this._on(D, n.k)]
      : draw ? [n.cut ? this.from : this._on(A, n.k), this._by(B, n.k, 'out'), this._by(C, n.k, 'by'), LIVE]
      : n.cut ? [this.from, this._by(B, n.k, n.k === 'plank' ? 'by' : 'out'), this._on(C, n.k, P.near), this._on(D, n.k)]
      : [this._on(A, this.last), this._on(B, this.last, PLACES[this.last].near), this._by(C, this.last, this.last === 'plank' ? 'by' : 'out'), this._by(D, n.k, n.k === 'plank' ? 'by' : 'out'), this._on(E, n.k, P.near), this._on(F, n.k)];
    R.write(this.way.to(NOW, keys, this.way.even(keys, s, R)));
    // fingers: open on the way there, shut on it
    this.fist(n.what !== 'take' ? 1 : clamp(1 - (u * n.dur) / 0.07) + clamp(1 - ((1 - u) * n.dur) / 0.06) * 0.8);
    const g = stow ? soft(u) : draw ? 1 - soft(u) : 1; this.look[0] = P.look[0] * g; this.look[1] = P.look[1] * g;
    if (u < 1) return;
    if (stow) { this._pass(n.k, P.bone, this.home(n.k), P.q, 0.09); this.last = n.k; this.hand = null; this.onTouch?.('away', n.k); this._begin('take'); }
    else if (draw) { this.now = null; this.trunk.identity(); this.look[0] = this.look[1] = 0; } else { this._pass(n.k, 'hand.R', this.mount[n.k].p, this.mount[n.k].q, 0.08); this.hand = n.k; this.onTouch?.('out', n.k); this._begin('draw'); }
  }
  fist(k) { const T = this.body.turn; for (const b of ['grip', 'tips', 'thumb']) T[`${b}.R`].copy(T['hand.R']).multiply(_q.copy(NONE).slerp(this.curl[b], 0.18 + 0.82 * clamp(k))); }
}
