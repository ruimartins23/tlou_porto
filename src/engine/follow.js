// CINZA engine — the camera that walks behind her.
//
// It hangs over her right shoulder, or the left where a wall is in the way, comes in close when she aims or talks, and never goes
// through a wall. While you turn it feels ahead for what it is about to meet, so in a lane it comes in before it has to and
// not all at once; close to, it takes in more to either side; and with no room at all it looks past her, and she fades.
// Posts, railings and branches do not count, or every lamp in the city would knock on it.
import * as THREE from 'three';
import { LENS } from './physics.js';

const V = () => new THREE.Vector3();
const VIEWS = {              // back, right, up, share of the field of view
  walk:   { back: 2.35, side: 0.46, up: 0.16, fov: 0.80 },
  run:    { back: 2.75, side: 0.40, up: 0.18, fov: 0.86 },
  low:    { back: 2.10, side: 0.48, up: 0.22, fov: 0.80 },
  aim:    { back: 1.12, side: 0.47, up: 0.12, fov: 0.56 },
  talk:   { back: 1.75, side: 0.52, up: 0.12, fov: 0.70 },
  fall:   { back: 2.9, side: 0.0, up: 0.25, fov: 0.74 },
};
const PAD = 0.17, EYE = 1.68, FEEL = [0.12, 0.26, 0.42, 0.6, 0.82, 1.08], EDGE = [-0.13, 0.13], REEL = 3;      // metres a second it comes in when it can see why

export class Follow {
  constructor(camera, physics) {
    this.camera = camera; this.physics = physics;
    this.at = V(); this.back = 2.35; this.side = 0.46; this.up = 0.16; this.fov = 0.8; this.d = 2.35; this.r = 0.46; this.lift = 0; this.wide = 0; this.thin = 0; this.spin = 0; this.place = 0;      // which of five places beside her: right, left, further right, further left, behind
    this.ears = { position: V(), matrixWorld: camera.matrixWorld };       // where she hears from: her own head, turned the way you look
    this.dir = V(); this.right = V(); this.aim = V(); this.fresh = true;
  }

  axes(yaw, pitch) {
    const c = Math.cos(pitch); this.dir.set(-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c); this.right.set(Math.cos(yaw), 0, -Math.sin(yaw));
  }

  // the first thing in the way of the lens, from a to b, or the whole way
  free(a, dx, dy, dz, far) { const h = this.physics.raycast(a.x, a.y, a.z, dx, dy, dz, far + PAD, LENS); return h ? Math.max(0, h.t - PAD) : far; }

  // How far back the lens may be, given which way she is turning: what it would meet a little further round is as far off
  // as the time it takes to get there, and in that time it can come in so much and no more.
  ahead(A, yaw, pitch, far) {
    const w = Math.abs(this.spin); if (w < 0.25) return far; const s = Math.sign(this.spin), c = Math.cos(pitch), up = this.up - Math.sin(pitch) * this.back; let d = far;
    for (const a of FEEL) { const y = yaw + a * s, sn = Math.sin(y), cs = Math.cos(y), bx = sn * c * this.back + cs * this.r, bz = cs * c * this.back - sn * this.r, L = Math.hypot(bx, up, bz); for (const e of EDGE) { const h = this.physics.raycast(A.x + cs * e, A.y, A.z - sn * e, bx / L, up / L, bz / L, L + PAD, LENS); if (h) d = Math.min(d, (Math.max(0, h.t - PAD) / L) * this.back + (REEL * a) / w); } }
    return d;
  }

  // Which shoulder, and how far out from it. A wall at her elbow would fill half the picture, so the lens keeps off it;
  // and round a corner one side of her has the whole street behind it and the other a wall. So each place it could be is
  // tried, a moment ahead of where she is turning to, and it goes where there is most room: at once if it is a matter
  // of being shut in, after a second if it is only that the right is where she looks from. Not while she takes aim.
  shoulder(dt, A, right, view, p) {
    const aim = view === 'aim', off = aim ? 0.2 : 0.52, far = (aim ? this.side : 0.8) + off, R = this.free(A, right.x, 0, right.z, far), L = this.free(A, -right.x, 0, -right.z, far), seat = (i) => (i === 4 ? 0 : (i & 1 ? -1 : 1) * (i < 2 ? this.side : 0.8)), at = (c) => Math.sign(c) * Math.max(0, Math.min(Math.abs(c), (c > 0 ? R : L) - off));
    let want; if (aim) want = at(this.place & 1 ? -this.side : this.side); else {
      const y = p.yaw + Math.max(-0.7, Math.min(0.7, this.spin * 0.22)), sn = Math.sin(y), cs = Math.cos(y), c = Math.cos(p.pitch), sp = Math.sin(p.pitch); let best = -9, pick = 0, mine = -9;
      for (let i = 0; i < 5; i++) {
        const r = at(seat(i)); let d = this.back; for (const e of EDGE) { const h = this.physics.raycast(A.x + cs * (r + e), A.y + this.up, A.z - sn * (r + e), sn * c, -sp, cs * c, this.back + PAD, LENS); if (h) d = Math.min(d, h.t - PAD); }
        const score = d - (i & 1 ? 0.4 : 0) - (i > 1 && i < 4 ? 0.3 : 0) - Math.max(0, this.side - Math.abs(r)) * 1.2; if (score > best) { best = score; pick = i; } if (i === this.place) mine = score;
      }
      const gain = best - mine; this.shut = gain > 0.02 && pick !== this.place ? (this.shut || 0) + dt : 0; if (this.fresh || this.shut > (gain > 1 ? 0.06 : gain > 0.45 ? 0.3 : 1)) { this.place = pick; this.shut = 0; }
      want = at(seat(this.place));
    }
    const r = this.fresh ? want : this.r + (want - this.r) * (1 - Math.exp(-dt * (aim ? 9 : this.d < 1.2 ? 5 : 3.2)));
    return Math.max(-Math.max(0, L), Math.min(Math.max(0, R), r));
  }

  // Two people on a bench, from behind them, with what they are looking at beyond. It comes in slowly for as long
  // as they sit there, and gives a little when you look about.
  sitting(dt, p, baseFov, calm) {
    const S = p.seat, c = this.camera; if (this.last !== 'seat') { this.last = 'seat'; this.t = 0; this.ox = this.oy = 0; } this.t += dt; this.thin = this.wide = this.lift = 0;
    const w = Math.atan2(Math.sin(p.yaw - S.yaw), Math.cos(p.yaw - S.yaw)), lim = (v, m) => m * Math.tanh(v / m), f = 1 - Math.exp(-dt * 4); this.ox += (lim(w, 0.5) - this.ox) * f; this.oy += (lim(p.pitch, 0.22) - this.oy) * f;
    const in_ = calm ? 0.5 : 1 - Math.exp(-this.t / 38), back = 3.1 - 0.75 * in_, yaw = S.yaw + this.ox, cs = Math.cos(S.yaw), sn = Math.sin(S.yaw); this.axes(yaw, this.oy + 0.012);
    const A = _p.set(S.at.x, S.y + 1.32 - 0.08 * in_, S.at.z), d = Math.max(1.1, this.free(A, sn, 0, cs, back)); c.rotation.order = 'YXZ'; c.rotation.set(this.oy + 0.012, yaw, 0); c.position.set(A.x + sn * d + cs * 0.12, A.y, A.z + cs * d - sn * 0.12);
    const fov = baseFov * 0.6; if (Math.abs(c.fov - fov) > 0.02) { c.fov = fov; c.updateProjectionMatrix(); } c.updateMatrixWorld(); this.ears.position.copy(c.position).lerp(A, 0.65); this.fresh = true; this.fov = 0.6;
  }

  update(dt, p, view, { baseFov = 72, calm = false, spot = null } = {}) {
    if (p.seat) return this.sitting(dt, p, baseFov, calm);
    const v = VIEWS[view], k = (r) => (this.fresh ? 1 : 1 - Math.exp(-dt * r)), quick = view === 'aim' || this.last === 'aim' ? 11 : 4.5;
    this.back += (v.back - this.back) * k(quick); this.side += (v.side - this.side) * k(quick); this.up += (v.up - this.up) * k(quick); this.fov += (v.fov - this.fov) * k(quick); this.last = view;
    // her shoulders, a moment behind her
    const feet = p.position.y - EYE + p.stepOff, y = feet + 1.5 - p.crouchBlend * 0.42 - p.landDip * 0.5, A = this.at;
    if (this.fresh || Math.hypot(A.x - p.position.x, A.z - p.position.z) > 2.2 || Math.abs(A.y - y) > 2.5) { A.set(p.position.x, y, p.position.z); this.d = this.back; this.r = this.side; }
    else { const f = 1 - Math.exp(-dt * (view === 'aim' ? 45 : 17)); A.x += (p.position.x - A.x) * f; A.z += (p.position.z - A.z) * f; A.y += (y - A.y) * (1 - Math.exp(-dt * (p.grounded ? 9 : 16))); }
    if (spot) { const f = 1 - Math.exp(-dt * 3); this.lie ||= A.clone(); A.copy(this.lie.lerp(_p.set(spot.x, spot.y + 0.35, spot.z), f)); } else this.lie = null;
    this.axes(p.yaw, p.pitch); const { dir, right } = this, c = this.camera, turn = Math.atan2(Math.sin(p.yaw - this.yaw0), Math.cos(p.yaw - this.yaw0)); this.yaw0 = p.yaw; this.spin = this.fresh ? 0 : this.spin + (turn / Math.max(dt, 0.004) - this.spin) * (1 - Math.exp(-dt * 14));
    // out to the shoulder first, then back from there
    this.r = this.shoulder(dt, A, right, view, p);
    const sx = A.x + right.x * this.r, sz = A.z + right.z * this.r; let sy = A.y + this.up; const roof = this.physics.raycast(A.x, A.y - 0.2, A.z, 0, 1, 0, this.up + 0.2 + PAD, LENS); if (roof) sy = Math.min(sy, A.y - 0.2 + roof.t - PAD);
    let far = this.back; const e = 0.13, ux = Math.sin(p.yaw) * dir.y, uy = Math.cos(p.pitch), uz = Math.cos(p.yaw) * dir.y;
    for (const [a, b] of [[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { _p.set(sx + (right.x * a + ux * b) * e, sy + uy * b * e, sz + (right.z * a + uz * b) * e); far = Math.min(far, this.free(_p, -dir.x, -dir.y, -dir.z, this.back)); }
    // never further than there is room; before that, and on the way back out, at a pace the eye can follow
    const want = this.ahead(A, p.yaw, p.pitch, far); this.d = Math.min(far, want < this.d ? Math.max(want, this.d - dt * REEL * 1.6) : Math.min(this.d + dt * REEL * 1.2, this.d + (want - this.d) * (1 - Math.exp(-dt * 6))));
    // with no room behind her nor beside her it looks out over her head instead
    const free = view === 'fall' ? 0 : 1, near = Math.max(0, Math.min(1, ((view === 'aim' ? 0.95 : 1.25) - this.d) / 0.75)) * free, over = view === 'aim' ? 0 : near * Math.max(0, Math.min(1, (0.42 - Math.abs(this.r)) / 0.24)); this.lift += (over * 0.42 - this.lift) * k(7);
    if (this.lift > 0.005) sy += Math.min(this.free(_p.set(sx, sy, sz), 0, 1, 0, 0.42), this.lift);
    // and takes in more to either side, or a lane is nothing but wall
    this.wide += (near * (view === 'aim' ? 0.03 : 0.13) - this.wide) * k(4);
    const sh = calm ? 0 : p.shakeMag, o = p._shakeOsc;
    c.rotation.order = 'YXZ'; c.rotation.set(p.pitch, p.yaw, calm ? 0 : (p.trauma || 0) ** 2 * 0.05 * Math.sin(o * 0.83));
    c.position.set(sx - dir.x * this.d + Math.sin(o) * sh, sy - dir.y * this.d + Math.cos(o * 1.27) * sh, sz - dir.z * this.d);
    const fov = baseFov * (this.fov + this.wide); if (Math.abs(c.fov - fov) > 0.02) { c.fov = fov; c.updateProjectionMatrix(); }
    // where the lens would be inside her there is nothing of her to see but her shadow
    const off = Math.hypot(c.position.x - p.position.x, c.position.z - p.position.z), hide = free && c.position.y < feet + 1.98 - p.crouchBlend * 0.42 ? Math.max(0, Math.min(1, (0.44 - off) / 0.14)) : 0; this.thin += (hide - this.thin) * k(hide > this.thin ? 16 : 8); if (this.thin < 0.01) this.thin = 0; else if (this.thin > 0.985) this.thin = 1;
    c.updateMatrixWorld(); this.ears.position.copy(c.position).lerp(p.position, 0.65); this.fresh = false;
  }

  // A friend between the lens and her would fill the picture: the nearer they stand to it, the less of them is drawn.
  past(dt, group, look, tall = 1.4) {
    const c = this.camera.position, g = group.position, y = Math.max(g.y + 0.2, Math.min(g.y + tall, c.y)), dx = g.x - c.x, dz = g.z - c.z, d = Math.hypot(dx, y - c.y, dz), ahead = dx * this.dir.x + dz * this.dir.z, off = Math.abs(dx * this.right.x + dz * this.right.z);
    const near = Math.min(1, Math.max(0, (0.6 - d) / 0.22)), between = ahead > 0 && ahead < this.d - 0.15 ? Math.min(1, Math.max(0, (0.44 - off) / 0.2)) : 0, want = ahead > -0.4 ? Math.max(near, between) * 0.86 : 0;
    look.thin = this.fresh ? want : look.thin + (want - look.thin) * (1 - Math.exp(-dt * 7)); if (look.thin < 0.01) look.thin = 0;
  }

  // Turn the view until the middle of it is on a point. The lens is not where her eyes are,
  // so it goes round a few times: where it looks from depends on where it looks.
  face(p, x, y, z) {
    for (let i = 0; i < 6; i++) {
      this.axes(p.yaw, p.pitch); const A = p.position, ay = p.position.y - EYE + 1.5 - p.crouchBlend * 0.42 + this.up, cx = A.x + this.right.x * this.r - this.dir.x * this.d, cy = ay - this.dir.y * this.d, cz = A.z + this.right.z * this.r - this.dir.z * this.d;
      p.yaw = Math.atan2(-(x - cx), -(z - cz)); p.pitch = Math.max(-1.3, Math.min(1.2, Math.atan2(y - cy, Math.hypot(x - cx, z - cz))));
    }
  }
}
const _p = V();
