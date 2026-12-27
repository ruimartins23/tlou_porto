// CINZA — Inês, as you see her: which way she faces, how she carries what she carries, and
// everything she does with her hands. The player controller says where she is and how fast
// she is going; this decides what that looks like.
import * as THREE from 'three';
import { person } from './bodies.js';
import { AT, sample, poseBuffer, UPPER, ARMS, RIGHT } from './engine/motion.js';
import { pack } from './pack.js';

const EYE = 1.68, X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const V = (...a) => new THREE.Vector3(...a), Q = () => new THREE.Quaternion();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _e = new THREE.Euler(), _q = Q(), _p = Q(), _m = new THREE.Matrix4(), _v = V(), _w = V(), _t = V(), _h = V();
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
    this.carry();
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

  // What is not in her hand has a place on her: the plank down one side of the pack, the
  // sawn-off down the other, the revolver at her hip.
  stow() {
    const W = this.weapons, B = this.body, P = this.pack, at = B.at; this.slung = [[P.group, 1]]; P.group.userData.hung ??= P.group.position.y; this.holding = W.active; const key0 = Object.keys(W.models).filter((k) => W.owned[k]).join(); this.owns = key0;
    for (const k in W.models) {
      const o = W.models[k], m = this.mount[k]; o.visible = !!W.owned[k];
      if (k === W.active) { B.bones['hand.R'].add(o); o.position.copy(m.p); o.quaternion.copy(m.q); }
      else if (k === 'revolver') { const h = at['thigh.R']; o.quaternion.setFromEuler(_e.set(-Math.PI / 2 - 0.12, 0, 0.06)); B.attach('hips', o, h[0] - 0.098, h[1] + 0.052, h[2] + 0.012); }
      else { const s = k === 'plank' ? -1 : 1; o.quaternion.setFromEuler(k === 'plank' ? _e.set(Math.PI / 2 - 0.06, 0, 0.08) : _e.set(-Math.PI / 2 + 0.05, 0, -0.07)); B.attach('chest', o, s * (P.W / 2 + 0.062), P.cy + (k === 'plank' ? -0.17 : 0.16), P.cz - 0.045); o.userData.hung = o.position.y; this.slung.push([o, 1.25]); }
    }
  }

  // one thing done with the body, over whatever it is doing already
  act(name, { dur, from = 0, to = 1, only = UPPER, fade = 0.07, out = 0.16, most = 1, then = null, tag = name, hold = false } = {}) {
    for (const a of this.acts) if (a.tag === tag) a.end = Math.min(a.end, a.t + fade);
    this.acts.push({ name, dur, from, to, only, fade, out, most, then, tag, hold, t: 0, end: hold ? Infinity : dur, k: 0, u: from }); return this.acts.at(-1);
  }
  doing(tag) { return this.acts.some((a) => a.tag === tag && a.t < a.end - a.out); }

  swing(target) {
    const s = this.side = 1 - this.side, moving = this.speed > 1.2, only = moving ? UPPER : null; this.mark = target;
    this.act(s ? 'swingA' : 'swingB', { dur: 0.30, from: s ? 0.1 : 0, to: s ? 1 : 0.9, only, fade: 0.05, out: 0.04, tag: 'blow', then: () => this.act(s ? 'swingARec' : 'swingBRec', { dur: 0.42, from: 0, to: 0.6, only, fade: 0.02, out: 0.26, tag: 'blow' }) }); this.front = 0.75;
  }
  shot() { this.act('shoot', { dur: 0.42, from: 0.02, to: 0.7, only: ARMS, fade: 0.02, out: 0.2, tag: 'shot', most: 0.9 }); this.front = Math.max(this.front, 0.9); this.kick = 1; }
  reload(t) { this.act('reload', { dur: t, only: ARMS, fade: 0.14, out: 0.2, tag: 'reload' }); }
  throwing() { this.act('throw', { dur: 0.62, from: 0.36, to: 0.92, fade: 0.05, out: 0.2 }); this.front = 0.7; }
  tend() { this.act('use', { dur: 1.1, from: 0.12, to: 0.8, only: ARMS, fade: 0.16, out: 0.3, tag: 'tend' }); }
  pick() { this.act('pick', { dur: 0.62, fade: 0.1, out: 0.24, tag: 'tend', most: 0.85 }); }
  kill(target) { this.mark = target; this.act('hook', { dur: 0.42, only: this.player.crouchBlend > 0.5 ? UPPER : null, fade: 0.06, out: 0.18, tag: 'blow' }); this.front = 0.5; }
  climb(t) { this.act('climb', { dur: t * 1.12, only: null, fade: 0.05, out: 0.12, tag: 'climb' }); }
  // A quick step out of the way: down, away, and weight back over the feet.
  slip(s) { this.duck = s; this.act('land', { dur: 0.46, from: 0, to: 0.62, only: null, fade: 0.05, out: 0.2, most: 0.62, tag: 'slip' }); this.front = 0; }
  hurt(from) { this.body.s.flinch = 1; this.hit = from; }
  die() { this.act('death', { dur: 2.0, only: null, fade: 0.12, tag: 'death', hold: true }); this.gone = true; }
  wake() { this.acts.length = 0; this.gone = false; this.body.s.flinch = 0; this.fresh = true; }

  // Sat down beside somebody: the pack is off and on the ground, and nothing is in her hands.
  rest(dt, at) {
    const P = this.player, B = this.body, s = B.s, G = B.group;
    if (!this.resting) {
      this.resting = true; this.acts.length = 0; B.over.length = 0; Object.assign(s, { crouch: 0, aim: 0, flinch: 0 }); B.tilt.x = B.tilt.z = 0; this.pack.group.visible = false; for (const k in this.weapons.models) this.weapons.models[k].visible = false;
      const g = this.down ||= new THREE.Group(); if (!g.children.length) { const o = this.pack.group.clone(); o.position.set(0, this.pack.H / 2 - this.pack.cy, -this.pack.cz); o.quaternion.identity(); o.scale.setScalar(1); o.visible = true; g.add(o); }
      const c = Math.cos(at.yaw), n = Math.sin(at.yaw), side = 0.98, back = 0.02; g.position.set(at.at.x + c * side + n * back, 0, at.at.z - n * side + c * back); g.position.y = this.world.groundAt(g.position.x, g.position.z, at.y + 1); g.rotation.set(-0.12, at.yaw + Math.PI - 0.35, 0.04); g.visible = true; this.group.parent.add(g);
    }
    B.sat(at, dt, Math.max(-0.7, Math.min(0.7, wrap(P.yaw - at.yaw) * 0.6 + (this.voice?.() ?? 0))));
  }

  update(dt, view) {
    if (this.player.seat) { this.body.mesh.userData.look.thin = this.pack.thin.value = 0; return this.rest(dt, this.player.seat); }
    if (this.resting) { this.resting = false; this.body.getUp(); this.pack.group.visible = true; if (this.down) this.down.visible = false; this.stow(); this.face = this.player.yaw + Math.PI; this.fresh = true; }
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
    const rel = wrap(look - this.face), eyes = this.gone ? 0 : Math.abs(rel) > 2.2 ? 0 : clamp(rel, 0.85); s.look += (eyes * (v > 4 ? 0.5 : 1) - s.look) * (1 - Math.exp(-dt * 7));
    const up = this.gone ? 0 : -P.pitch; s.nod += (clamp(up * 0.5, 0.4) - s.nod) * (1 - Math.exp(-dt * 8));

    // ---- arms
    const raise = facing && gun && !(W.reloadT > 0) && !W.atEase ? 1 : 0; if (raise && !this.raised) this.audio?.play('raise'); this.raised = raise; s.aim += (raise - s.aim) * (1 - Math.exp(-dt * (raise ? 17 : 8)));
    const rise = this.sight && raise ? Math.atan2(this.sight.y - (P.position.y - 0.28 - P.crouchBlend * 0.42), Math.max(0.8, Math.hypot(this.sight.x - P.position.x, this.sight.z - P.position.z))) : P.pitch; this.pitch += (clamp(rise, 1.1) - this.pitch) * (1 - Math.exp(-dt * 18));
    this.kick = Math.max(0, (this.kick || 0) - dt * 5.5);

    // ---- under way
    s.crouch = Math.max(P.crouchBlend, Math.min(0.55, P.landDip * 1.9), (this.dip || 0) * 0.62); B.aloft = !P.grounded && !P.vault; s.flinch = Math.max(0, s.flinch - dt * 2.6);
    this.air = (this.air || 0) + ((B.aloft ? 1 : 0) - (this.air || 0)) * (1 - Math.exp(-dt * (B.aloft ? 12 : 16)));
    const A = B.over; A.length = 0; if (this.air > 0.02) A.push({ name: 'air', u: s.t / 2.5, k: this.air * (P.velY < -6 ? 0.9 : 0.5), only: null });
    const guard = !gun && W.active && (W.alarmed || this.doing('blow')) && !W.atEase ? 1 : 0; this.guarding = (this.guarding || 0) + (guard - (this.guarding || 0)) * (1 - Math.exp(-dt * 6)); if (this.guarding > 0.02) A.push({ name: 'guard', u: s.t / 1.67, k: this.guarding * (v > 4.5 ? 0.35 : 0.8), only: ARMS });
    for (let i = this.acts.length - 1; i >= 0; i--) { const a = this.acts[i]; a.t += dt; if (a.t >= a.end) { this.acts.splice(i, 1); if (a.then && a.end >= a.dur) a.then(); } }
    for (const a of this.acts) { a.u = a.from + (a.to - a.from) * Math.min(1, a.t / a.dur); a.k = a.most * Math.min(1, a.t / a.fade, a.hold ? 1 : Math.max(0, (a.end - a.t) / a.out)); if (a.then) a.k = a.most * Math.min(1, a.t / a.fade); A.push(a); }

    B.empty = W.active && !W.atEase ? 1 : 2; B.effort = this.gone ? 0 : Math.max(Math.pow(1 - P.stamina / P.maxStamina, 0.8), P.health < 35 ? 0.35 : 0);
    G.position.set(P.position.x, P.position.y - EYE + P.stepOff, P.position.z); G.rotation.y = this.face; this.fresh = false;
    if (this.holding !== W.active || this.owns !== Object.keys(W.models).filter((k) => W.owned[k]).join()) { if (this.holding !== W.active && this.holding !== undefined) this.act('hook', { dur: 0.3, from: 0.35, to: 0, only: RIGHT, fade: 0.05, out: 0.2, tag: 'draw' }); this.stow(); }
    // the lens right behind her in a tight place: she is let through grain by grain, and what she holds goes with her
    const thin = this.view ? this.view.thin : 0; B.mesh.userData.look.thin = this.pack.thin.value = thin; if (this.hid !== thin > 0.5) { this.hid = thin > 0.5; if (this.hid) for (const k in W.models) W.models[k].visible = false; else this.stow(); }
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
    L.at = y; for (const [o, k] of this.slung) o.position.y = o.userData.hung + L.y * k;
  }

  // After the body has taken its pose and before it is drawn: the arms rise with the aim, the
  // fist closes, and the other hand goes to the barrels.
  grasp() {
    const B = this.body, T = B.turn, s = B.s, W = this.weapons; if (!W || !this.mount) return;
    if (s.aim > 0.01) {
      const a = -(this.pitch + (this.kick || 0) ** 2 * 0.16) * s.aim, off = 0;
      for (const [b, k] of [['spine', 0.25], ['chest', 0.6], ['neck', 0.7]]) T[b].premultiply(_q.setFromAxisAngle(X, a * k));
      _q.setFromAxisAngle(X, a); for (const S of ['L', 'R']) for (const b of ['clav', 'arm', 'fore', 'hand', 'grip', 'tips', 'thumb']) T[`${b}.${S}`].premultiply(_q);
    }
    if (!W.active || this.gone) return;
    // running, the wrist keeps what she holds low: a barrel at the ground ahead, a plank level at most,
    // and neither of them up past her own face at every other step
    const brisk = this.brisk || 0; if (brisk > 1.5) {
      const gun = W.activeWeapon?.kind === 'gun', k = (1 - s.aim) * Math.min(1, (brisk - 1.5) / 1.5) * (this.acts.length ? 0.3 : 1) * (gun || brisk > 4.5 ? 1 : 1 - (this.guarding || 0)), d = _v.set(0, 0, -1).applyQuaternion(_p.copy(T['hand.R']).multiply(this.mount[W.active].q)), over = Math.asin(Math.max(-1, Math.min(1, d.y))) + (gun ? 0.45 : 0.1);
      if (k > 0.01 && over > 0) T['hand.R'].premultiply(_q.setFromAxisAngle(_w.crossVectors(d, Y).normalize(), -Math.min(1.15, over) * k));
    }
    for (const b of ['grip', 'tips', 'thumb']) T[`${b}.R`].copy(T['hand.R']).multiply(this.curl[b]);
    if (W.active === 'shotgun' && s.aim > 0.02) {
      // two hands on it, so it comes in closer than a pistol
      const g = this.mount.shotgun, at = _h.copy(B.hand('R', null)), tip = -this.pitch * s.aim; at.y -= 0.055 * s.aim + Math.sin(-tip) * 0.19 * s.aim; at.z -= Math.cos(tip) * 0.19 * s.aim; at.x -= 0.03 * s.aim; at.copy(B.hand('R', at.clone())); at.copy(B.hand('R', null)); _p.copy(T['hand.R']).multiply(g.q); at.add(_v.copy(g.p).applyQuaternion(T['hand.R'])).add(_w.set(-0.004, -0.004, -0.165).multiplyScalar(W.models.shotgun.scale.x).applyQuaternion(_p));
      // the gun lies along -z of itself, she along +z: the cradle is written for a gun held level
      const lie = _p.multiply(_q.setFromAxisAngle(Y, Math.PI)), f = _v.copy(this.under.f).applyQuaternion(lie), n = _w.copy(this.under.n).applyQuaternion(lie); at.addScaledVector(f, -0.078).addScaledVector(n, -0.030);
      const over = _t.copy(Y).cross(f).normalize(); B.hand('L', at, s.aim, lie.clone().multiply(this.cradle)); for (const b of ['grip', 'tips']) T[`${b}.L`].premultiply(_q.setFromAxisAngle(over, -(b === 'grip' ? 0.85 : 1.75) * s.aim));
    }
  }

  // where the bullet leaves, in the world
  muzzle(out) { const m = this.weapons.models[this.weapons.active]; this.group.updateMatrixWorld(true); return out.copy(m.userData.muzzle || out.set(0, 0, -0.35)).applyMatrix4(m.matrixWorld); }
  palm(out) { this.group.updateMatrixWorld(true); return out.setFromMatrixPosition(this.body.bones['grip.R'].matrixWorld); }
}
