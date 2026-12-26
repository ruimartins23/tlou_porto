// CINZA engine — falling.
//
// Somebody who dies stops being animated and becomes weight: seventeen points at the joints,
// held at the lengths the bones have, started from the exact pose and speed the body had and
// pushed by whatever killed it. They fall, fold as far as joints go and no further, slide down
// walls, tumble on stairs, and come to rest on the ground that is really there. Then it stops
// costing anything. The points say where the joints are; the bones are turned to match.
import * as THREE from 'three';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const _a = V(), _b = V(), _c = V(), _d = V(), _x = V(), _y = V(), _z = V(), _m = new THREE.Matrix4(), _q = Q(), _p = Q(), _i = Q();
const SIDES = ['L', 'R'];
// how thick the body is round each joint, and how heavy that part of it is
const PART = { hips: [0.12, 9], chest: [0.13, 9], neck: [0.07, 3], head: [0.105, 3.2], arm: [0.075, 3], fore: [0.05, 1.6], hand: [0.04, 0.8], thigh: [0.09, 5], shin: [0.06, 2.6], foot: [0.05, 1.4], toe: [0.035, 0.6] };
const NAMES = ['hips', 'chest', 'neck', 'head']; for (const s of SIDES) for (const n of ['arm', 'fore', 'hand', 'thigh', 'shin', 'foot', 'toe']) NAMES.push(`${n}.${s}`);
const G = 10.5, STEP = 1 / 120;

function frame(out, right, up) { _x.copy(right).normalize(); _z.crossVectors(_x, up).normalize(); _y.crossVectors(_z, _x); return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); }

export class Ragdoll {
  // vel: how the body was moving. blow: { x, y, z, at } metres a second given to the part it landed on
  constructor(body, physics, vel, blow = null) {
    this.body = body; this.physics = physics; this.t = 0; this.rest = 0; this.left = 0; this.thud = null; this.hit = false; this.asleep = false;
    const T = body.turn, at = body.at, g = body.group, k = g.scale.y, h = body.bones.hips.position; this.k = k;
    // where every joint is now, in the body's own space and then in the world
    body.group.updateMatrixWorld(true); const spin = this.spin = g.quaternion.clone(), lean = body.mesh.quaternion.clone(); body.mesh.rotation.set(0, 0, 0); body.tilt.x = body.tilt.z = 0;
    if (Math.abs(lean.w) < 0.99999) for (const n in T) T[n].premultiply(lean);
    const P = this.P = {}, own = { hips: h.clone().applyQuaternion(lean) }, chain = [['spine', 'hips'], ['chest', 'spine'], ['neck', 'chest'], ['head', 'neck']]; for (const s of SIDES) chain.push([`clav.${s}`, 'chest'], [`arm.${s}`, `clav.${s}`], [`fore.${s}`, `arm.${s}`], [`hand.${s}`, `fore.${s}`], [`thigh.${s}`, 'hips'], [`shin.${s}`, `thigh.${s}`], [`foot.${s}`, `shin.${s}`], [`toe.${s}`, `foot.${s}`]);
    for (const [b, p] of chain) own[b] = _a.set(at[b][0] - at[p][0], at[b][1] - at[p][1], at[b][2] - at[p][2]).applyQuaternion(T[p]).add(own[p]).clone();
    // the point for the head is in the middle of the skull, not where it joins the neck
    this.crown = new THREE.Vector3(0, 0.10, 0.015); own.head = _a.copy(this.crown).applyQuaternion(T.head).add(own.head).clone();
    for (const n of NAMES) { const [r, m] = PART[n.split('.')[0]], p = own[n].clone().multiplyScalar(k).applyQuaternion(spin).add(g.position); P[n] = { p, was: p.clone(), r: r * k, w: 1 / m, v: V(), down: false }; }
    // the lengths as modelled, not as they happen to be bent now
    const len = (a, b) => { const A = at[a], B = at[b], c = (n) => (n === 'head' ? this.crown : null), u = c(a), v = c(b); return Math.hypot(A[0] + (u?.x || 0) - B[0] - (v?.x || 0), A[1] + (u?.y || 0) - B[1] - (v?.y || 0), A[2] + (u?.z || 0) - B[2] - (v?.z || 0)) * k; };
    this.rods = []; this.gaps = []; const rod = (a, b, s = 1) => this.rods.push([P[a], P[b], len(a, b), s]), gap = (a, b, least, most = Infinity, s = 1) => this.gaps.push([P[a], P[b], least, most, s]);
    rod('arm.L', 'arm.R'); rod('thigh.L', 'thigh.R'); rod('hips', 'thigh.L'); rod('hips', 'thigh.R'); rod('chest', 'arm.L'); rod('chest', 'arm.R'); rod('neck', 'arm.L'); rod('neck', 'arm.R'); rod('neck', 'chest'); rod('hips', 'chest'); rod('neck', 'head');
    for (const s of SIDES) { rod(`arm.${s}`, `fore.${s}`); rod(`fore.${s}`, `hand.${s}`); rod(`thigh.${s}`, `shin.${s}`); rod(`shin.${s}`, `foot.${s}`); rod(`foot.${s}`, `toe.${s}`); }
    // a back bends and twists, a little
    for (const [a, b] of [['arm.L', 'thigh.L'], ['arm.R', 'thigh.R'], ['arm.L', 'thigh.R'], ['arm.R', 'thigh.L']]) { const l = len(a, b); gap(a, b, l * 0.84, l * 1.10, 0.8); }
    { const l = len('neck', 'hips'); gap('neck', 'hips', l * 0.88, l * 1.01, 0.8); const c = len('head', 'chest'); gap('head', 'chest', c * 0.80, c * 1.0, 0.9); for (const s of SIDES) { const n = len('head', `arm.${s}`); gap('head', `arm.${s}`, n * 0.72, n * 1.3); } }
    for (const s of SIDES) {
      const a = len(`arm.${s}`, `fore.${s}`) + len(`fore.${s}`, `hand.${s}`), l = len(`thigh.${s}`, `shin.${s}`) + len(`shin.${s}`, `foot.${s}`), f = len(`shin.${s}`, `foot.${s}`), t = len(`foot.${s}`, `toe.${s}`);
      gap(`arm.${s}`, `hand.${s}`, a * 0.34, a * 0.995); gap(`thigh.${s}`, `foot.${s}`, l * 0.36, l * 0.995); gap(`shin.${s}`, `toe.${s}`, Math.sqrt(f * f + t * t) * 0.94, (f + t) * 0.95); gap(`hand.${s}`, 'hips', 0.17 * k); gap(`hand.${s}`, 'chest', 0.17 * k); gap(`fore.${s}`, 'hips', 0.17 * k); gap(`shin.${s}`, 'chest', 0.30 * k);
    }
    gap('shin.L', 'shin.R', 0.13 * k); gap('foot.L', 'foot.R', 0.12 * k); gap('hand.L', 'hand.R', 0.10 * k);
    // for a moment there is still some life in the legs: they give way, they do not vanish
    this.tone = SIDES.map((s) => [P[`thigh.${s}`], P[`foot.${s}`], P[`thigh.${s}`].p.distanceTo(P[`foot.${s}`].p)]); this.limp = 0.55 + Math.random() * 0.35;
    for (const n in P) P[n].v.set(vel.x, vel.y || 0, vel.z);
    if (blow) { const c = P[blow.at] || P.chest; for (const n in P) { const d = P[n].p.distanceTo(c.p), share = Math.exp(-d * 2.6) * 0.8 + 0.2; P[n].v.x += blow.x * share; P[n].v.y += (blow.y || 0) * share; P[n].v.z += blow.z * share; } }
    // what each bone looked like beside the line it runs along, so that it can be put back there
    this.now = {}; for (const n in T) this.now[n] = T[n].clone().premultiply(spin);
    this.flat = {}; { const d = (a, b) => _a.set(at[a][0] - at[b][0], at[a][1] - at[b][1], at[a][2] - at[b][2]).clone(); this.flat.hips = frame(Q(), d('thigh.L', 'thigh.R'), d('chest', 'hips')).invert(); this.flat.chest = frame(Q(), d('arm.L', 'arm.R'), d('neck', 'chest')).invert(); }
  }

  step(dt) {
    if (this.asleep) return; this.left = Math.min(0.05, this.left + dt); while (this.left >= STEP) { this.left -= STEP; this._sub(STEP); } this._pose();
  }

  _sub(h) {
    const P = this.P, ph = this.physics; this.t += h; let most = 0;
    // lying there it stops twitching: what is left of the movement soaks away, unless it is still falling
    const tired = this.hit && this.t > 1.2 && P.hips.v.y > -1.5 ? Math.exp(-h * Math.min(9, (this.t - 1.2) * 5)) : 1;
    for (const n in P) { const o = P[n]; o.v.multiplyScalar(tired); o.v.y -= G * h; o.v.multiplyScalar(1 - 0.35 * h); o.was.copy(o.p); o.p.addScaledVector(o.v, h); }
    const tone = Math.max(0, 1 - this.t / this.limp) ** 0.7 * 0.32;
    for (let i = 0; i < 7; i++) {
      for (const [a, b, l, s] of this.rods) pull(a, b, l, s);
      for (const [a, b, lo, hi, s] of this.gaps) { const d = a.p.distanceTo(b.p); if (d < lo) pull(a, b, lo, s); else if (d > hi) pull(a, b, hi, s); }
      if (tone) for (const [a, b, l] of this.tone) pull(a, b, l, tone);
      if (i % 2 === 0) this._joints();
      for (const n in P) this._floor(P[n]);
    }
    for (const n in P) {
      const o = P[n]; _d.copy(o.p).sub(o.was); const d = _d.length();
      if (d > 0.004) { _d.multiplyScalar(1 / d); const w = ph.raycast(o.was.x, o.was.y, o.was.z, _d.x, _d.y, _d.z, d + o.r, 1); if (w && w.ny < 0.6) { const back = Math.min(0, (o.p.x - w.x) * w.nx + (o.p.y - w.y) * w.ny + (o.p.z - w.z) * w.nz - o.r); o.p.x -= w.nx * back; o.p.y -= w.ny * back; o.p.z -= w.nz * back; } }
      _d.copy(o.p).sub(o.was).multiplyScalar(1 / h); const fell = -o.v.y;
      if (o.down) {                                                          // on the ground: most of the speed goes into it, and cloth grips stone
        if (fell > 1.3 && !this.hit && (n === 'chest' || n === 'hips' || n === 'neck' || n === 'head')) { this.hit = true; this.thud?.(Math.min(1.4, fell / 3.2)); }
        const grip = Math.exp(-h * 15); _d.x *= grip; _d.z *= grip; _d.y = Math.min(_d.y, 0.35);
      }
      const v = _d.length(); if (v > 14) _d.multiplyScalar(14 / v); o.v.copy(_d); if (o.w < 0.7) most = Math.max(most, v);
    }
    this.rest = most < 0.16 ? this.rest + h : 0; if (this.rest > 0.35 || this.t > 7) this.asleep = true;
  }

  // knees fold one way and elbows the other
  _joints() {
    const P = this.P; _x.copy(P['thigh.L'].p).sub(P['thigh.R'].p); _y.copy(P.chest.p).sub(P.hips.p); _z.crossVectors(_x, _y).normalize(); const front = _c.copy(_z);
    for (const s of SIDES) {
      const a = P[`thigh.${s}`], k = P[`shin.${s}`], f = P[`foot.${s}`]; _a.copy(a.p).add(f.p).multiplyScalar(0.5); _b.copy(k.p).sub(_a); _d.copy(f.p).sub(a.p).normalize(); const shin = _x.copy(front).addScaledVector(_d, -front.dot(_d));
      if (shin.lengthSq() > 0.05) { shin.normalize(); const off = _b.dot(shin); if (off < 0.015) { const m = (0.015 - off) * 0.5; k.p.addScaledVector(shin, m); a.p.addScaledVector(shin, -m * 0.3); f.p.addScaledVector(shin, -m * 0.4); } }
      const A = P[`arm.${s}`], e = P[`fore.${s}`], w = P[`hand.${s}`]; _a.copy(A.p).add(w.p).multiplyScalar(0.5); _b.copy(e.p).sub(_a); _d.copy(w.p).sub(A.p).normalize(); const back = _x.copy(front).multiplyScalar(-1).addScaledVector(_d, front.dot(_d));
      if (back.lengthSq() > 0.05) { back.normalize(); const off = _b.dot(back); if (off < -0.02) e.p.addScaledVector(back, (-0.02 - off) * 0.4); }
    }
  }

  _floor(o) {
    const y = this.physics.floorAt(o.p.x, o.p.z, Math.max(o.was.y, o.p.y) + 0.3), top = this._top(o), g = Math.max(y ?? -1e3, top); o.down = o.p.y < g + o.r + 0.004; if (o.p.y < g + o.r) o.p.y = g + o.r;
  }
  // low things to lie across: kerbs, steps, a car
  _top(o) { if (o.seen === undefined || Math.hypot(o.p.x - o.sx, o.p.z - o.sz) > 0.06) { o.sx = o.p.x; o.sz = o.p.z; o.seen = this.physics.support(o.p.x, o.p.z, Math.max(o.was.y, o.p.y), 0.16, 0.02) ?? -1e3; } return o.seen; }

  // ---- back from joints to bones
  _pose() {
    const B = this.body, P = this.P, N = this.now, g = B.group, at = B.at, inv = _i.copy(this.spin).invert();
    const old = this._old ||= {}; for (const n of ['chest', 'hips']) (old[n] ||= Q()).copy(N[n]);
    frame(N.hips, _a.copy(P['thigh.L'].p).sub(P['thigh.R'].p), _b.copy(P.chest.p).sub(P.hips.p)).multiply(this.flat.hips);
    frame(N.chest, _a.copy(P['arm.L'].p).sub(P['arm.R'].p), _b.copy(P.neck.p).sub(P.chest.p)).multiply(this.flat.chest);
    N.spine.copy(N.hips).slerp(N.chest, 0.5);
    const follow = (n, was, now) => { _q.copy(now).multiply(_p.copy(was).invert()); N[n].premultiply(_q); };
    const point = (n, from, to, a, b) => { _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).applyQuaternion(N[n]).normalize(); _b.copy(to).sub(from).normalize(); N[n].premultiply(_q.setFromUnitVectors(_a, _b)); };
    const save = (n) => (old[n] ||= Q()).copy(N[n]);
    save('neck'); save('head'); follow('neck', old.chest, N.chest); follow('head', old.chest, N.chest);
    const skull = [at.head[0], at.head[1] + this.crown.y, at.head[2] + this.crown.z]; point('head', P.neck.p, P.head.p, at.neck, skull); N.neck.slerp(_q.copy(N.chest).slerp(N.head, 0.6), 0.5); N.jaw.copy(N.head).multiply(_q.setFromAxisAngle(_a.set(1, 0, 0), 0.22));
    for (const s of SIDES) {
      const run = (a, b, wasP, nowP) => { save(a); follow(a, wasP, nowP); point(a, P[a].p, P[b].p, at[a], at[b]); };
      save(`clav.${s}`); N[`clav.${s}`].copy(N.chest); run(`arm.${s}`, `fore.${s}`, old.chest, N.chest); run(`fore.${s}`, `hand.${s}`, old[`arm.${s}`], N[`arm.${s}`]);
      for (const f of ['hand', 'grip', 'tips', 'thumb']) follow(`${f}.${s}`, old[`fore.${s}`], N[`fore.${s}`]);
      run(`thigh.${s}`, `shin.${s}`, old.hips, N.hips); run(`shin.${s}`, `foot.${s}`, old[`thigh.${s}`], N[`thigh.${s}`]); run(`foot.${s}`, `toe.${s}`, old[`shin.${s}`], N[`shin.${s}`]); N[`toe.${s}`].copy(N[`foot.${s}`]);
    }
    for (const n in N) B.turn[n].copy(inv).multiply(N[n]);
    // the body is wherever its hips have got to, for whoever wants to search it
    const y = Math.min(P.hips.p.y, ...SIDES.map((s) => P[`foot.${s}`].p.y)) - 0.06; g.position.set(P.hips.p.x, y, P.hips.p.z); B.bones.hips.position.copy(P.hips.p).sub(g.position).applyQuaternion(inv).multiplyScalar(1 / this.k);
  }
}

function pull(a, b, l, s) {
  _a.copy(b.p).sub(a.p); const d = _a.length() || 1e-4, k = ((d - l) / d) * s / (a.w + b.w); a.p.addScaledVector(_a, k * a.w); b.p.addScaledVector(_a, -k * b.w);
}
