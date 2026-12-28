// CINZA — Inês, as you see her: which way she faces, how she carries what she carries, and
// everything she does with her hands. The player controller says where she is and how fast
// she is going; this decides what that looks like.
import * as THREE from 'three';
import { person } from './bodies.js';
import { AT, sample, poseBuffer, wayRound, UPPER, ARMS } from './engine/motion.js';
import { pack } from './pack.js';
import { Draw } from './draw.js';
import { gear } from './gear.js';
import { Hands } from './hands.js';

const EYE = 1.68, X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const V = (...a) => new THREE.Vector3(...a), Q = () => new THREE.Quaternion();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _e = new THREE.Euler(), _q = Q(), _p = Q(), _m = new THREE.Matrix4(), _v = V(), _w = V(), _t = V(), _h = V();
// where in a recording a moment falls: through the points given, and never back
const paced = (P, t) => {
  const n = P.length - 1; if (t <= P[0][0]) return P[0][1]; if (t >= P[n][0]) return P[n][1]; let i = 0; while (t > P[i + 1][0]) i++;
  const by = (j) => (P[j + 1][1] - P[j][1]) / (P[j + 1][0] - P[j][0]), m = (j) => (j === 0 ? by(0) : j === n ? by(n - 1) : (2 * by(j - 1) * by(j)) / (by(j - 1) + by(j))), h = P[i + 1][0] - P[i][0], x = (t - P[i][0]) / h, z = 1 - x;
  return (1 + 2 * x) * z * z * P[i][1] + x * z * z * h * m(i) + x * x * (3 - 2 * x) * P[i + 1][1] - x * x * z * h * m(i + 1);
};
// The recorded blows spend most of their time on getting there and a tenth of a second on arriving. Here the arm is
// back at once and the blow itself takes the time a blow takes: it lands where the damage does, at 0.154 s.
const PACE = { swingA: [[0, 0.20], [0.05, 0.36], [0.154, 0.585], [0.21, 0.72], [0.30, 1]], swingB: [[0, 0.12], [0.05, 0.27], [0.154, 0.475], [0.21, 0.60], [0.30, 0.9]], hook: [[0, 0.12], [0.18, 0.43], [0.31, 0.62], [0.58, 1]] };
const basis = (x, y, z) => Q().setFromRotationMatrix(_m.makeBasis(x, y, z));
const quat = (buf, b) => Q().fromArray(buf, AT[b]);

export class Ines {
  constructor(scene, world, player, weapons, audio) {
    this.player = player; this.world = world; this.weapons = weapons; this.audio = audio;
    const B = this.body = person('ines', { dirt: 0.42, seed: 3.7, tint: '#cdbca6' });
    this.group = B.group; scene.add(B.group);
    B.terrain = (x, z) => world.physics.support(x, z, player.feet, 0.5, 0.04);
    B.grasp = (dt) => this.grasp(dt);
    B.onStep = () => { if (this.player.grounded && this.speed > 0.4 && !this.gone) this.audio?.play(this.speed > 4.6 ? 'stepRun' : this.player.crouchBlend > 0.5 ? 'stepCrouch' : 'step', null, { at: this.group.position }); };
    this.face = player.yaw + Math.PI; this.turnRate = 0; this.wasV = 0; this.acts = []; this.front = 0; this.pitch = 0; this.hand = 0; this.side = 0;
    this.pack = pack(B);
    this.carry(); this.draw = new Draw(B, weapons, this.mount, this.curl); this.draw.onTouch = (what) => this.audio?.play(what === 'out' ? 'unsheathe' : 'sheathe'); this.gear = gear(weapons, this.draw, this.pack); this.hands = new Hands(B, this.curl); this.had = {}; this.wide = 0; this.show();
  }

  // How each thing sits in her fist. Fists were recorded round a sword and a pistol; what is
  // wanted here is the turn from the bone of the hand to the thing it holds.
  carry() {
    const B = this.body, at = B.at, h = V(...at['hand.R']), g = V(...at['grip.R']), palm = _v.copy(g).sub(h).multiplyScalar(0.86).clone(), inv = B.fit['hand.R'].clone().invert();
    const aim = sample(poseBuffer(), 'aim', 1), fist = sample(poseBuffer(), 'guard', 0), down = V(0, -1, 0).applyQuaternion(inv);
    this.curl = {}; for (const b of ['grip', 'tips', 'thumb']) this.curl[b] = B.fit['hand.R'].clone().invert().multiply(quat(fist, 'hand.R').invert().multiply(quat(fist, `${b}.R`))).multiply(B.fit[`${b}.R`]);
    const M = this.weapons.models; this.mount = {};
    const hold = (key, q, centre, out) => { const o = M[key]; o.quaternion.copy(q); o.position.copy(palm).addScaledVector(down, out).sub(centre.clone().multiply(o.scale).applyQuaternion(q)); B.bones['hand.R'].add(o); this.mount[key] = { p: o.position.clone(), q: o.quaternion.clone() }; };
    // level and straight ahead when the arms are up
    const level = quat(aim, 'hand.R').multiply(B.fit['hand.R']).invert().multiply(_q.setFromAxisAngle(Y, Math.PI));
    hold('revolver', level, V(0, -0.006, 0.040), 0.016); hold('shotgun', level, V(0, -0.004, 0.070), 0.016);
    // a plank lies across the palm, a little forward of the thumb
    const a = 0.5, fwd = V(-Math.sin(a), 0, Math.cos(a)), up = V(0, 1, 0), z = fwd.clone().negate(), x = V().crossVectors(up, z).normalize();
    hold('plank', inv.clone().multiply(basis(x, V().crossVectors(z, x), z)), V(0, 0, 0.03), 0.026);
    // the other hand, under the barrels: palm up, fingers across
    const f = V(-0.74, 0.12, 0.66).normalize(), n = V(0.12, 0.97, 0.05).normalize(), t = V().crossVectors(f, n).normalize(); n.crossVectors(t, f);
    this.cradle = basis(f, n.clone().negate(), V().crossVectors(f, n.clone().negate())).multiply(B.fit['hand.L']); this.under = { f, n };
  }

  // What is not in her hand has a place on her (draw.js). All of it where it belongs, at once:
  wear() { const W = this.weapons, D = this.draw; D.finish(); D.hand = D.to = W.active; for (const k in W.models) if (W.owned[k]) { if (k === W.active) D.give(k); else D.put(k); } this.had = { ...W.owned }; this.show(); }
  // something new goes to its place first, and only what is hers is to be seen
  found() { const W = this.weapons; for (const k in W.models) if (W.owned[k] && !this.had[k] && this.draw.hand !== k) this.draw.put(k); this.had = { ...W.owned }; this.show(); }
  show() { const W = this.weapons; for (const k in W.models) { const on = !!W.owned[k] && !this.resting, g = this.gear[k]; W.models[k].visible = on && !this.hid; g.visible = on; if (g.userData.with) g.userData.with.visible = on; } }
  // Another thing is wanted in her hand. What the arms are at is let go of, but a blow already on its way lands first, and
  // nobody lets go of a wall.
  change(key) {
    let wait = 0; this.found(); for (const a of this.acts) { if (a.tag === 'climb' || (a.tag === 'blow' && (a.then || a.name === 'hook'))) wait = Math.max(wait, a.end - a.t - a.out * 0.5); else if (a.only) this._leave(a, 0.12); }
    if (!this.hands.now?.cast) this.hands.stop(0.12);
    this.draw.change(key, this.weapons.alarmed ? 1.3 : 1, wait);
  }

  // one thing done with the body, over whatever it is doing already
  act(name, { dur, from = 0, to = 1, only = UPPER, fade = 0.07, out = 0.16, most = 1, then = null, tag = name, hold = false, pace = null, goes = false } = {}) {
    for (const a of this.acts) if (a.tag === tag) this._leave(a, Math.max(0.14, fade));
    this.acts.push({ name, dur, from, to, only, fade, out, most, then, tag, hold, pace, goes, way: wayRound(), t: 0, end: hold ? Infinity : dur, k: 0, u: from }); return this.acts.at(-1);
  }
  // Let go of from whatever it was at: what comes next is laid over it, so nothing shows through in between.
  _leave(a, d) { a.most = a.k; a.end = Math.min(a.end, a.t + d); a.out = Math.max(1e-3, a.end - a.t); a.fade = 0; a.then = null; a.hold = false; }
  doing(tag) { return this.acts.some((a) => a.tag === tag && a.t < a.end - a.out); }

  swing(target) {
    const s = this.side = 1 - this.side, moving = this.speed > 1.2, only = moving ? UPPER : null; this.mark = target;
    const name = s ? 'swingA' : 'swingB', pace = PACE[name]; this.lunge = 0.21;
    this.act(name, { dur: 0.30, only, fade: 0.12, out: 0.04, tag: 'blow', pace, goes: true, then: () => this.act(`${name}Rec`, { dur: 0.42, from: 0, to: 0.6, only, fade: 0, out: 0.26, tag: 'blow', goes: true }) }); this.act(name, { dur: 0.30, only: ARMS, fade: 0.085, out: 1e-3, tag: 'arms', pace }).whole = !only; this.front = 0.75; this.hands.stop(0.08);
  }
  shot() { if (!this.hands.now?.cast) this.hands.stop(0.08); this.act('shoot', { dur: 0.42, from: 0.02, to: 0.7, only: ARMS, fade: 0.02, out: 0.2, tag: 'shot', most: 0.9 }); this.front = Math.max(this.front, 0.9); this.kick = 1; }
  reload(t) { this.hands.stop(); this.act('reload', { dur: t, only: ARMS, fade: 0.14, out: 0.2, tag: 'reload' }); }
  // what it is goes into her free hand: says how long before it leaves
  throwing(mesh) { this.front = 0.8; return this.hands.cast(mesh); }
  // a wound seen to, or something made, once whatever the other hand is putting away is away
  tend(kind = 'bind') { this.hands.wind(kind, this.draw.now ? this.draw.left() : 0); }
  pick() { this.hands.stop(); this.act('pick', { dur: 0.62, fade: 0.1, out: 0.24, tag: 'tend', most: 0.85 }); }
  kill(target) { this.draw.cut(0.08); this.hands.stop(0.06); this.mark = target; const low = this.player.crouchBlend > 0.5; this.lunge = low ? 0 : 0.3; this.act('hook', { dur: 0.58, only: low ? UPPER : null, fade: 0.14, out: 0.22, tag: 'blow', most: low ? 0.9 : 1, pace: PACE.hook, goes: true }); this.front = 0.5; }
  climb(t) { this.draw.cut(0.08); this.hands.stop(0.08); this.act('climb', { dur: t * 1.12, only: null, fade: 0.05, out: 0.14, tag: 'climb' }).step = 0; }      // (the way over is the player's own: the two metres in the recording would be made twice, and taken back)
  // A quick step out of the way: down, away, and weight back over the feet.
  slip(s) { this.duck = s; this.act('land', { dur: 0.46, from: 0, to: 0.62, only: null, fade: 0.05, out: 0.2, most: 0.62, tag: 'slip' }); this.front = 0; }
  hurt(from) { this.body.s.flinch = 1; this.hit = from; }
  die() { this.draw.cut(0.12); this.hands.stop(0.12); this.act('death', { dur: 2.0, only: null, fade: 0.12, tag: 'death', hold: true }); this.gone = true; }
  wake() { this.acts.length = 0; this.hands.end(); this.gone = false; this.body.s.flinch = 0; this.fresh = true; }

  // Sat down beside somebody: the pack is off and on the ground, and nothing is in her hands.
  rest(dt, at) {
    const P = this.player, B = this.body, s = B.s, G = B.group;
    if (!this.resting) {
      this.resting = true; this.acts.length = 0; this.hands.end(); B.over.length = 0; Object.assign(s, { crouch: 0, aim: 0, flinch: 0 }); B.tilt.x = B.tilt.z = 0; this.pack.group.visible = false; this.show();
      const g = this.down ||= new THREE.Group(); if (!g.children.length) { const o = this.pack.group.clone(); o.position.set(0, this.pack.H / 2 - this.pack.cy, -this.pack.cz); o.quaternion.identity(); o.scale.setScalar(1); o.visible = true; g.add(o); }
      const c = Math.cos(at.yaw), n = Math.sin(at.yaw), side = 0.98, back = 0.02; g.position.set(at.at.x + c * side + n * back, 0, at.at.z - n * side + c * back); g.position.y = this.world.groundAt(g.position.x, g.position.z, at.y + 1); g.rotation.set(-0.12, at.yaw + Math.PI - 0.35, 0.04); g.visible = true; this.group.parent.add(g);
    }
    B.sat(at, dt, Math.max(-0.7, Math.min(0.7, wrap(P.yaw - at.yaw) * 0.6 + (this.voice?.() ?? 0))));
  }

  update(dt, view) {
    if (this.player.seat) { this.body.mesh.userData.look.thin = this.pack.thin.value = 0; return this.rest(dt, this.player.seat); }
    if (this.resting) { this.resting = false; this.body.getUp(); this.pack.group.visible = true; if (this.down) this.down.visible = false; this.wear(); this.face = this.player.yaw + Math.PI; this.fresh = true; }
    const P = this.player, W = this.weapons, B = this.body, s = B.s, G = B.group, v = this.speed = P.vault ? 0 : Math.hypot(P.vel.x, P.vel.z), heading = Math.atan2(P.vel.x, P.vel.z), gun = W.activeWeapon?.kind === 'gun';
    this.front = Math.max(0, this.front - dt); const look = P.yaw + Math.PI;
    // Something is on her: she squares up to it and gives ground facing it. Only a run turns her
    // back on it, or your looking away. Without this a shove spun her round to walk the way it sent her.
    const E = this.foe && !this.foe.dead && !P.running && !P.vault ? this.foe.group.position : null, toFoe = E ? Math.atan2(E.x - P.position.x, E.z - P.position.z) : 0, wary = !!E && Math.hypot(E.x - P.position.x, E.z - P.position.z) < (this.wary ? 5 : 4) && Math.abs(wrap(toFoe - look)) < (this.wary ? 1.5 : 1.2); this.wary = wary;
    const facing = !this.gone && (W.aiming || this.front > 0 || (W.reloadT > 0 && v < 0.5 && gun) || wary);

    // ---- which way she stands: into the walk, or square to what she is aiming at
    let want = this.face;
    if (wary && !W.aiming && this.front <= 0) want = toFoe;
    else if (facing) { want = look; const T = this.mark && !this.mark.dead ? this.mark.group.position : null; if (gun && this.sight && W.aiming) want = Math.atan2(this.sight.x - P.position.x, this.sight.z - P.position.z); else if (!gun && T && Math.hypot(T.x - P.position.x, T.z - P.position.z) < 3.4) want = Math.atan2(T.x - P.position.x, T.z - P.position.z); }
    else if (P.vault) want = Math.atan2(P.vault.x1 - P.vault.x0, P.vault.z1 - P.vault.z0); else if (v > 0.5) want = heading;
    if (this.front <= 0 && !W.aiming) this.mark = null;
    const off = wrap(want - this.face), was = this.face; if (this.fresh) this.face = want; else this.face = wrap(this.face + Math.max(-14 * dt, Math.min(14 * dt, off * (1 - Math.exp(-dt * (facing ? 17 : v > 5 ? 9 : 12))))));
    const rate = wrap(this.face - was) / Math.max(dt, 1e-4); this.turnRate += (rate - this.turnRate) * (1 - Math.exp(-dt * 9));

    // ---- and which way her feet go, when that is not the same
    let way = v > 0.3 ? wrap(heading - this.face) : 0; const back = facing && (B.astern ? Math.abs(way) > 1.45 : Math.abs(way) > 1.95); B.astern = back;
    if (back) way = wrap(way + Math.PI); way = Math.max(-1.5, Math.min(1.5, way)) * (facing ? 1 : 0.35); B.way += wrap(way - B.way) * (1 - Math.exp(-dt * 12));

    // ---- weight: into a turn, back from a stop
    const gain = (v - this.wasV) / Math.max(dt, 1e-4); this.wasV = v; this.gain = (this.gain || 0) + (gain - (this.gain || 0)) * (1 - Math.exp(-dt * 8));
    const calm = P.reducedMotion ? 0 : 1, clamp = (a, m) => Math.max(-m, Math.min(m, a));
    B.tilt.x += (clamp(this.gain * 0.011 * (facing ? 0.4 : 1), 0.13) * calm - B.tilt.x) * (1 - Math.exp(-dt * 10)); B.tilt.z += (clamp(-this.turnRate * v * 0.0085, 0.15) * calm * (facing ? 0.2 : 1) - B.tilt.z) * (1 - Math.exp(-dt * 8));

    // ---- slipping a blow: down and into it, then the weight comes back over the feet
    const D = P.slip; this.dip = (this.dip || 0) + ((D ? 1 : 0) - (this.dip || 0)) * (1 - Math.exp(-dt * (D ? 26 : 9)));
    if (this.dip > 0.02 && this.duck) { const a = wrap(Math.atan2(this.duck.x, this.duck.z) - this.face), k = this.dip * calm * (D ? 0.34 : -0.12); B.tilt.x += (Math.cos(a) * k - B.tilt.x) * (1 - Math.exp(-dt * 20)); B.tilt.z += (-Math.sin(a) * k - B.tilt.z) * (1 - Math.exp(-dt * 20)); }

    // ---- where she looks
    const rel = wrap(look - this.face), eyes = this.gone ? 0 : Math.abs(rel) > 2.2 ? 0 : clamp(rel, 0.85); const glance = this.gone || W.alarmed || W.aiming ? 0 : 1, [nod, aside] = this.draw.look; s.look += (eyes * (v > 4 ? 0.5 : 1) + aside * glance - s.look) * (1 - Math.exp(-dt * 7));
    const up = this.gone ? 0 : -P.pitch; s.nod += (clamp(up * 0.5, 0.4) + (nod + this.hands.look) * glance - s.nod) * (1 - Math.exp(-dt * 8));

    // ---- arms
    const raise = facing && gun && this.draw.ready && !(W.reloadT > 0) && !W.atEase ? 1 : 0; if (raise && !this.raised) this.audio?.play('raise'); this.raised = raise; { const w = raise ? 27 : 13, x = s.aim - raise, c = ((this.aimV || 0) + w * x) * dt, e = Math.exp(-w * dt); this.aimV = ((this.aimV || 0) - w * c) * e; s.aim = clamp(raise + (x + c) * e, 1); if (s.aim < 0) s.aim = this.aimV = 0; else if (s.aim === 1) this.aimV = 0; }      // an arm has to get going, and slow down
    const rise = this.sight && raise ? Math.atan2(this.sight.y - (P.position.y - 0.28 - P.crouchBlend * 0.42), Math.max(0.8, Math.hypot(this.sight.x - P.position.x, this.sight.z - P.position.z))) : P.pitch; this.pitch += (clamp(rise, 1.1) - this.pitch) * (1 - Math.exp(-dt * 18));
    this.kick = Math.max(0, (this.kick || 0) - dt * 5.5);

    // ---- under way
    s.crouch = Math.max(P.crouchBlend, Math.min(0.55, P.landDip * 1.9), (this.dip || 0) * 0.62); B.aloft = !P.grounded && !P.vault; s.flinch = Math.max(0, s.flinch - dt * 2.6);
    this.air = (this.air || 0) + ((B.aloft ? 1 : 0) - (this.air || 0)) * (1 - Math.exp(-dt * (B.aloft ? 12 : 16)));
    const A = B.over; A.length = 0; if (this.air > 0.02) A.push({ name: 'air', u: s.t / 2.5, k: this.air * (P.velY < -6 ? 0.9 : 0.5), only: null });
    const guard = !gun && W.active && (W.alarmed || this.doing('blow')) && !W.atEase ? 1 : 0; this.guarding = (this.guarding || 0) + (guard - (this.guarding || 0)) * (1 - Math.exp(-dt * 6)); if (this.guarding > 0.02) A.push(Object.assign(this.up_ ||= { name: 'guard', only: ARMS, way: wayRound() }, { u: s.t / 1.67, k: this.guarding * (v > 4.5 ? 0.35 : 0.8) })); else if (this.up_) this.up_ = null;
    // a step into the blow, out of the legs, and back; and where it lands on something, the arm feels it
    const own = dt * (W.swingHold > 0 ? 0.2 : 1); this.lunge = Math.max(0, (this.lunge || 0) - own); this.step = (this.step || 0) + ((this.lunge > 0 ? 0.36 : 0) - (this.step || 0)) * (1 - Math.exp(-own * (this.lunge > 0 ? 13 : 6)));
    for (let i = this.acts.length - 1; i >= 0; i--) { const a = this.acts[i]; a.t += a.pace || a.goes ? own : dt; if (a.t >= a.end) { this.acts.splice(i, 1); if (a.then && a.end >= a.dur) a.then(); } }
    for (const a of this.acts) { a.u = a.pace ? paced(a.pace, a.t) : a.from + (a.to - a.from) * Math.min(1, a.t / a.dur); if (a.goes) a.step = this.step; a.k = a.most * Math.min(1, a.fade ? a.t / a.fade : 1, a.hold || a.then ? 1 : Math.max(0, (a.end - a.t) / a.out)); A.push(a); }

    B.empty = W.active && !W.atEase ? 1 : 2; B.effort = this.gone ? 0 : Math.max(Math.pow(1 - P.stamina / P.maxStamina, 0.8), P.health < 35 ? 0.35 : 0);
    G.position.set(P.position.x, P.position.y - EYE + P.stepOff, P.position.z); G.rotation.y = this.face; this.fresh = false;
    if (this.draw.to !== W.active) this.wear(); else for (const k in W.owned) if (W.owned[k] !== !!this.had[k]) { this.found(); break; }
    // the lens right behind her in a tight place: she is let through grain by grain, and what she holds goes with her
    const thin = this.view ? this.view.thin : 0; B.mesh.userData.look.thin = this.pack.thin.value = thin; if (this.hid !== thin > 0.5) { this.hid = thin > 0.5; this.show(); }
    const pace = v * dt * (D ? 0.5 : 1); this.brisk = v + ((this.brisk || 0) - v) * Math.exp(-dt * (v > (this.brisk || 0) ? 30 : 5)); B.walk(pace, dt); B.pose(dt); this._load(dt * calm);
  }

  // What is on her back has a weight of its own: it sinks into the straps as she comes down on a
  // foot, and is still coming down when she goes up again.
  _load(dt) {
    const B = this.body, L = this.sag ||= { y: 0, v: 0, at: null, up: 0 }; B._joint(_v, B.bones.hips.position, 'hips', 'spine'); B._joint(_w, _v, 'spine', 'chest'); const y = _w.y;
    if (dt > 0 && L.at !== null && dt < 0.09) {
      const up = L.up + ((y - L.at) / dt - L.up) * Math.min(1, dt * 40), pull = Math.max(-30, Math.min(30, (up - L.up) / dt)); L.up = up;
      for (let i = 0, n = Math.ceil(dt / 0.006), d = dt / n; i < n; i++) { L.v += (-1930 * L.y - 28 * L.v - pull) * d; L.y += L.v * d; } if (Math.abs(L.y) > 0.022) { L.y = Math.sign(L.y) * 0.022; L.v = 0; }
    } else L.y = L.v = L.up = 0;
    L.at = y; const P = this.pack.group; P.position.y = (P.userData.hung ??= P.position.y) + L.y; this.draw.give_(L.y); for (const k of ['revolver', 'plank']) { const o = this.gear[k]; o.position.y = (o.userData.hung ??= o.position.y) + L.y; }
  }

  // After the body has taken its pose and before it is drawn: the arms rise with the aim, the
  // fist closes, and the other hand goes to the barrels.
  grasp(dt) {
    const B = this.body, T = B.turn, s = B.s, W = this.weapons, D = this.draw; if (!D) return;
    if (s.aim > 0.01) {
      const a = -(this.pitch + (this.kick || 0) ** 2 * 0.16) * s.aim;
      for (const [b, k] of [['spine', 0.25], ['chest', 0.6], ['neck', 0.7]]) T[b].premultiply(_q.setFromAxisAngle(X, a * k));
      _q.setFromAxisAngle(X, a); for (const S of ['L', 'R']) for (const b of ['clav', 'arm', 'fore', 'hand', 'grip', 'tips', 'thumb']) T[`${b}.${S}`].premultiply(_q);
    }
    this.hands.pose(dt, s.aim); if (this.gone) return D.pose(dt);
    // that hand hangs clear of the scabbard
    const doing = Math.min(1, this.acts.reduce((n, a) => Math.max(n, a.k), s.aim) + (this.guarding || 0)), wide = this.wide += ((W.owned.shotgun ? (D.hand === 'shotgun' ? 0.045 : 0.075) : 0) * (1 - doing) - this.wide) * (1 - Math.exp(-dt * 6)); if (wide > 0.002) { _q.setFromAxisAngle(_v.set(0, 0, 1).applyQuaternion(T.chest), -wide); for (const b of ['arm', 'fore', 'hand', 'grip', 'tips', 'thumb']) T[`${b}.R`].premultiply(_q); }
    const held = D.hand, m = held && this.mount[held];
    // running, the wrist keeps what she holds low: a barrel at the ground ahead, a plank level at most,
    // and neither of them up past her own face at every other step
    const brisk = this.brisk || 0; if (m && brisk > 1.5) {
      const gun = held !== 'plank', k = (1 - s.aim) * Math.min(1, (brisk - 1.5) / 1.5) * (this.acts.length ? 0.3 : 1) * (gun || brisk > 4.5 ? 1 : 1 - (this.guarding || 0)), d = _v.set(0, 0, -1).applyQuaternion(_p.copy(T['hand.R']).multiply(m.q)), over = Math.asin(Math.max(-1, Math.min(1, d.y))) + (gun ? 0.45 : 0.1);
      if (k > 0.01 && over > 0) D.arm.turn(_q.setFromAxisAngle(_w.crossVectors(d, Y).normalize(), -Math.min(1.15, over) * k));
    }
    if (held) for (const b of ['grip', 'tips', 'thumb']) T[`${b}.R`].copy(T['hand.R']).multiply(this.curl[b]);
    // two hands on it, so it comes in closer than a pistol
    const two = held === 'shotgun' ? s.aim : 0, tip = -this.pitch * s.aim; if (two > 0.02) { const at = _h.copy(B.hand('R', null)); at.y -= 0.055 * two + Math.sin(-tip) * 0.19 * two; at.z -= Math.cos(tip) * 0.19 * two; at.x -= 0.03 * two; B.hand('R', at.clone()); }
    D.pose(dt);
    const k = two * D.own * (1 - this.hands.busy); if (k > 0.02) {
      const at = _h.copy(B.hand('R', null)); _p.copy(T['hand.R']).multiply(m.q); at.add(_v.copy(m.p).applyQuaternion(T['hand.R'])).add(_w.set(-0.004, -0.004, -0.165).multiplyScalar(W.models.shotgun.scale.x).applyQuaternion(_p));
      // the gun lies along -z of itself, she along +z: the cradle is written for a gun held level
      const lie = _p.multiply(_q.setFromAxisAngle(Y, Math.PI)), f = _v.copy(this.under.f).applyQuaternion(lie), n = _w.copy(this.under.n).applyQuaternion(lie); at.addScaledVector(f, -0.078).addScaledVector(n, -0.030);
      const over = _t.copy(Y).cross(f).normalize(); B.hand('L', at, k, lie.clone().multiply(this.cradle)); this.hands.L.share(0.5 * k); for (const b of ['grip', 'tips']) T[`${b}.L`].premultiply(_q.setFromAxisAngle(over, -(b === 'grip' ? 0.85 : 1.75) * k));
    }
  }

  // where the bullet leaves, in the world
  muzzle(out) { const m = this.weapons.models[this.weapons.active]; this.group.updateMatrixWorld(true); return out.copy(m.userData.muzzle || out.set(0, 0, -0.35)).applyMatrix4(m.matrixWorld); }
  palm(out) { this.group.updateMatrixWorld(true); return out.setFromMatrixPosition(this.body.bones['grip.R'].matrixWorld); }
}
