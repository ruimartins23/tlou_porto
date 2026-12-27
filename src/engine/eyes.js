// CINZA engine — eyes.
//
// The bodies were cast with their eyes open and looking straight ahead, and had no bones to do
// anything about it. The ball turns about its own middle, and the lids turn about the same
// middle, so they slide over it: how far each point of a lid has to go to meet the other one is
// measured off the face when it is loaded.
import * as THREE from 'three';
import { attribute, positionGeometry, positionLocal, normalLocal, vec3, select, sin, cos, float, clamp, mix, normalize } from 'three/tsl';
import { wind } from './wind.js';

const RAD = Math.PI / 180, smooth = (a, b, v) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

// per corner: x, how far it turns to shut the eye; y, 1 if it belongs to the ball
export function eyesOf(g) {
  const P = g.attributes.position, U = g.attributes.uv, n = P.count, lid = new Float32Array(n * 2), tile = (i) => { const u = U.getX(i), v = U.getY(i); return u < 0.5 ? (v < 0.5 ? 'skin' : 'hair') : v > 0.75 && v < 0.875 && u < 0.75 ? (u < 0.625 ? 'ball' : 'brow') : 'cloth'; };
  g.setAttribute('lid', new THREE.BufferAttribute(lid, 2));
  const lo = [9, 9, 9], hi = [-9, -9, -9], ball = []; for (let i = 0; i < n; i++) if (tile(i) === 'ball') { ball.push(i); const p = [Math.abs(P.getX(i)), P.getY(i), P.getZ(i)]; for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a]); hi[a] = Math.max(hi[a], p[a]); } }
  if (!ball.length) return null; const r = (hi[1] - lo[1]) / 2, C = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, hi[2] - r]; for (const i of ball) lid[i * 2 + 1] = 1;
  // The slit between the lids, as somebody standing in front of the face sees it: where the ball shows, column by column.
  const I = g.index, tris = []; for (let t = 0; t < I.count; t += 3) { const v = [I.getX(t), I.getX(t + 1), I.getX(t + 2)], k = tile(v[0]); if (k !== 'skin' && k !== 'ball') continue; const p = v.map((i) => [(P.getX(i) - C[0]) / r, (P.getY(i) - C[1]) / r, (P.getZ(i) - C[2]) / r]); if (p[0][2] > -0.2 && Math.hypot(p[0][0], p[0][1]) < 1.7 && P.getX(v[0]) > 0) tris.push([...p, k === 'ball', Math.min(p[0][0], p[1][0], p[2][0]), Math.max(p[0][0], p[1][0], p[2][0])]); }
  const COLS = 24, ROWS = 30, slitAt = []; for (let k = 0; k <= COLS; k++) {
    const x = -1.2 + k * 0.1, col = tris.filter((t) => t[4] <= x && t[5] >= x); let lo = null, hi = null; for (let j = -ROWS; j <= ROWS; j++) {
      const y = (j / ROWS) * 0.75; let z = -9, ball = false; for (const [a, b, c, is] of col) { const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(d) < 1e-9) continue; const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d, w = 1 - u - v; if (u < 0 || v < 0 || w < 0) continue; const e = u * a[2] + v * b[2] + w * c[2]; if (e > z) { z = e; ball = is; } }
      if (ball) { lo ??= y; hi = y; } } slitAt.push(lo === null ? null : [lo - 0.0125, hi + 0.0125]); }
  const seen = slitAt.map((s, k) => (s ? k : -1)).filter((k) => k >= 0); if (seen.length < 6) return null;
  const first = seen[0], last = seen[seen.length - 1], shutAt = (k) => { const m = (slitAt[k][0] + slitAt[k][1]) / 2; return [m, m]; }; for (let k = 0; k <= COLS; k++) if (!slitAt[k]) slitAt[k] = shutAt(k < first ? first : last);
  const slit = (x) => { const f = Math.max(0, Math.min(COLS - 0.001, (x + 1.2) / 0.1)), k = Math.floor(f), t = f - k; return [0, 1].map((a) => slitAt[k][a] + (slitAt[k + 1][a] - slitAt[k][a]) * t); };
  for (let i = 0; i < n; i++) {
    if (tile(i) !== 'skin') continue; const x = (Math.abs(P.getX(i)) - C[0]) / r, y = (P.getY(i) - C[1]) / r, z = (P.getZ(i) - C[2]) / r, D = Math.hypot(x, y, z); if (D > 1.9 || z < 0) continue;
    const [a, b] = slit(x), gap = b - a; if (gap < 0.03) continue; const over = y > (a + b) / 2, w = (1 - smooth(0.04, 0.55, over ? y - b : a - y)) * (1 - smooth(1.2, 1.8, D)), to = y + (over ? -gap * 0.93 : gap * 0.07) * w, R = Math.hypot(y, z);
    lid[i * 2] = Math.asin(Math.max(-0.99, Math.min(0.99, to / R))) - Math.asin(Math.max(-0.99, Math.min(0.99, y / R)));
  }
  const mid = slitAt[12];
  return { at: C, open: mid[1] - mid[0] };
}

// gaze: x to the side, y up, z how far shut
export function looking(m, eyes, gaze, thin) {      // thin: how far the hair of the dead has sunk to the skull
  // it has to happen to the face as it was cast, before the bones carry it off
  const place = m.setupPosition, key = m.name; m.customProgramCacheKey = () => key; m.setupPosition = function (builder) {
    const L = attribute('lid', 'vec2');
    const C = vec3(select(positionGeometry.x.lessThan(0), float(-eyes.at[0]), float(eyes.at[0])), eyes.at[1], eyes.at[2]).toVar(), a = L.x.mul(gaze.z).add(L.y.mul(gaze.y)).toVar(), b = L.y.mul(gaze.x).toVar(), ca = cos(a).toVar(), sa = sin(a).toVar(), cb = cos(b).toVar(), sb = sin(b).toVar();
    const turn = (v) => { const y = v.y.mul(ca).add(v.z.mul(sa)), z = v.z.mul(ca).sub(v.y.mul(sa)).toVar(); return vec3(v.x.mul(cb).add(z.mul(sb)), y, z.mul(cb).sub(v.x.mul(sb))); };
    // a lid that is down lies on the ball and faces the way the ball does
    const down = clamp(L.x.abs().mul(gaze.z).mul(2.4), 0, 1).toVar(), at = turn(positionGeometry.sub(C).toVar()).toVar(); positionLocal.assign(C.add(at.mul(down.mul(0.05).add(1)))); normalLocal.assign(normalize(mix(turn(normalLocal.toVar()), normalize(at), down.mul(0.85))));
    if (thin) positionLocal.subAssign(normalLocal.mul(thin));
    return place.call(this, builder);
  };
}

// What a pair of eyes does by itself: they rest on something, jump a little about it, look away and
// back, and shut for a tenth of a second now and then, and whenever they have far to go.
const _p = new THREE.Vector3(), _q = new THREE.Quaternion();
export class Eyes {
  constructor(eyes, seed) { this.rest = Math.max(0, Math.min(0.3, (eyes.open - 0.56) / eyes.open)); this.lead = null; this.t = 1 + (seed % 1) * 3; this.jump = 0; this.shut = 9; this.x = this.y = this.ox = this.oy = 0; this.lids = 0; }

  // `head`: the bone. `point`: where in the world to look, or null for wherever the head points
  step(dt, gaze, head, point, dead, down) {
    if (wind.held || dt <= 0) { gaze.set(0, 0, dead ? 0 : this.rest, 0); return; }
    if (down) { this.lids += (0.6 - this.lids) * (1 - Math.exp(-dt * 1.6)); gaze.set(this.x, this.y + (0.12 - this.y) * 0.5, this.lids, 0); return; }
    let x = 0, y = 0; if (point) {
      _p.setFromMatrixPosition(head.matrixWorld); _p.subVectors(point, _p); _p.y -= 0.06; _p.applyQuaternion(_q.setFromRotationMatrix(head.matrixWorld).invert()); const flat = Math.hypot(_p.x, _p.z), yaw = Math.atan2(_p.x, _p.z);
      if (Math.abs(yaw) < 1.15) { x = Math.max(-0.52, Math.min(0.52, yaw)); y = Math.max(-0.34, Math.min(0.3, Math.atan2(_p.y, flat))); } }
    if ((this.jump -= dt) < 0) {
      const away = Math.random() < (dead ? 0.5 : point ? 0.16 : 0.3), k = away ? 0.34 : dead ? 0.12 : 0.035; this.ox = (Math.random() - 0.5) * 2 * k; this.oy = (Math.random() - 0.6) * k; this.jump = dead ? 0.08 + Math.random() * 0.9 : away ? 0.3 + Math.random() * 0.8 : 0.35 + Math.random() * 1.6; }
    x += this.ox; y += this.oy; const far = Math.hypot(x - this.x, y - this.y), k = 1 - Math.exp(-dt * 38); this.x += (x - this.x) * k; this.y += (y - this.y) * k;
    this.shut += dt; if (!dead && ((this.t -= dt) < 0 || (far > 0.38 && this.shut > 0.8))) { this.shut = 0; this.t = Math.random() < 0.14 ? 0.32 : 1.8 + Math.random() * 4.2; }
    const s = this.shut, blink = dead || s > 0.27 ? 0 : s < 0.075 ? s / 0.075 : s < 0.11 ? 1 : 1 - smooth(0.11, 0.27, s), open = Math.max(-0.12, (dead ? 0 : this.rest) - this.y * 0.9);
    this.lids = Math.max(open, blink + open * (1 - blink)); gaze.set(this.x, this.y, this.lids, 0);
  }
}
