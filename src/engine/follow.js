// CINZA engine — the camera that walks behind her.
//
// It hangs over her right shoulder, or the left where a wall is in the way, comes in close when she aims or talks, and never goes
// through a wall: it is pushed in at once by whatever is behind it and drifts back out slowly.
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
const PAD = 0.17, EYE = 1.68;

export class Follow {
  constructor(camera, physics) {
    this.camera = camera; this.physics = physics;
    this.at = V(); this.back = 2.35; this.side = 0.46; this.up = 0.16; this.fov = 0.8; this.d = 2.35; this.r = 0.46;
    this.ears = { position: V(), matrixWorld: camera.matrixWorld };       // where she hears from: her own head, turned the way you look
    this.dir = V(); this.right = V(); this.aim = V(); this.fresh = true;
  }

  axes(yaw, pitch) {
    const c = Math.cos(pitch); this.dir.set(-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c); this.right.set(Math.cos(yaw), 0, -Math.sin(yaw));
  }

  // the first thing in the way of the lens, from a to b, or the whole way
  free(a, dx, dy, dz, far) { const h = this.physics.raycast(a.x, a.y, a.z, dx, dy, dz, far + PAD, LENS); return h ? Math.max(0, h.t - PAD) : far; }

  // Which shoulder, and how far out from it. A wall at her elbow would fill half the picture, so the lens
  // keeps off it, and goes round to the other side when there is more room there. Not while she takes aim.
  shoulder(dt, A, right, view) {
    const aim = view === 'aim', off = aim ? 0.2 : 0.52, far = this.side + off, R = this.free(A, right.x, 0, right.z, far), L = this.free(A, -right.x, 0, -right.z, far), h = this.hand ||= 1;
    const mine = h > 0 ? R : L, other = h > 0 ? L : R; this.cramped = !aim && mine - off < 0.16 && other > mine + 0.3 ? (this.cramped || 0) + dt : 0; if (this.cramped > 0.35 || this.fresh && this.cramped) { this.hand = -h; this.cramped = 0; }
    // the right is where she looks from when nothing says otherwise
    this.easy = !aim && this.hand < 0 && R >= far - 0.02 ? (this.easy || 0) + dt : 0; if (this.easy > 1.2) { this.hand = 1; this.easy = 0; }
    const want = this.hand * Math.max(0, Math.min(this.side, (this.hand > 0 ? R : L) - off)), r = this.fresh ? want : this.r + (want - this.r) * (1 - Math.exp(-dt * (aim ? 9 : 4)));
    return Math.max(-Math.max(0, L), Math.min(Math.max(0, R), r));
  }

  // Two people on a bench, from behind them, with what they are looking at beyond. It comes in slowly for as long
  // as they sit there, and gives a little when you look about.
  sitting(dt, p, baseFov, calm) {
    const S = p.seat, c = this.camera; if (this.last !== 'seat') { this.last = 'seat'; this.t = 0; this.ox = this.oy = 0; } this.t += dt;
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
    this.axes(p.yaw, p.pitch); const { dir, right } = this, c = this.camera;
    // out to the shoulder first, then back from there
    this.r = this.shoulder(dt, A, right, view);
    const sx = A.x + right.x * this.r, sz = A.z + right.z * this.r; let sy = A.y + this.up; const roof = this.physics.raycast(A.x, A.y - 0.2, A.z, 0, 1, 0, this.up + 0.2 + PAD, LENS); if (roof) sy = Math.min(sy, A.y - 0.2 + roof.t - PAD);
    let far = this.back; const e = 0.13, ux = Math.sin(p.yaw) * dir.y, uy = Math.cos(p.pitch), uz = Math.cos(p.yaw) * dir.y;
    for (const [a, b] of [[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { _p.set(sx + (right.x * a + ux * b) * e, sy + uy * b * e, sz + (right.z * a + uz * b) * e); far = Math.min(far, this.free(_p, -dir.x, -dir.y, -dir.z, this.back)); }
    this.d = far < this.d ? far + (this.d - far) * Math.exp(-dt * 40) : this.d + (far - this.d) * (1 - Math.exp(-dt * (far > 1.2 ? 5 : 3)));
    // backed into a corner there is no room behind her, so it looks down over her head instead
    const tight = Math.max(0, Math.min(1, (1.25 - this.d) / 0.75)) * (view === 'aim' || view === 'fall' ? 0 : 1); if (tight) { const top = this.free(_p.set(sx, sy, sz), 0, 1, 0, 0.42); sy += Math.min(top, 0.42) * tight; }
    const sh = calm ? 0 : p.shakeMag, o = p._shakeOsc;
    c.rotation.order = 'YXZ'; c.rotation.set(p.pitch, p.yaw, calm ? 0 : (p.trauma || 0) ** 2 * 0.05 * Math.sin(o * 0.83));
    c.position.set(sx - dir.x * this.d + Math.sin(o) * sh, sy - dir.y * this.d + Math.cos(o * 1.27) * sh, sz - dir.z * this.d);
    const fov = baseFov * this.fov; if (Math.abs(c.fov - fov) > 0.02) { c.fov = fov; c.updateProjectionMatrix(); }
    c.updateMatrixWorld(); this.ears.position.copy(c.position).lerp(p.position, 0.65); this.fresh = false;
  }

  // A friend between the lens and her would fill the picture: the nearer they stand to it, the less of them is drawn.
  past(dt, group, look, tall = 1.4) {
    const c = this.camera.position, g = group.position, y = Math.max(g.y + 0.2, Math.min(g.y + tall, c.y)), dx = g.x - c.x, dz = g.z - c.z, d = Math.hypot(dx, y - c.y, dz), ahead = dx * this.dir.x + dz * this.dir.z, off = Math.abs(dx * this.right.x + dz * this.right.z);
    const near = Math.min(1, Math.max(0, (1.25 - d) / 0.5)), between = ahead > 0 && ahead < this.d - 0.15 ? Math.min(1, Math.max(0, (0.62 - off) / 0.3)) : 0, want = ahead > -0.4 ? Math.max(near, between) * 0.86 : 0;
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
