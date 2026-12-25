// CINZA — which way. Far off it follows the real streets; close to, the ground a body can
// actually cover. What it hands back is a point a little way ahead that you could walk to.
import * as THREE from 'three';
import { Ways } from './city/ways.js';
import { WAYS_EXTRA, roomAt, doorOf } from './city/places.js';
import { SIGHT } from './engine/physics.js';

export class Guide {
  constructor(world) {
    this.world = world; this.ways = new Ways(world.land.map, { extra: WAYS_EXTRA }); this.at = new THREE.Vector3(); this.want = null; this.t = 0; this.left = 0; this.goal = null; this.has = false;
    this.names = new Map(); const B = 16; for (const [pts, , w10, called, up] of world.land.map.streets) { if (!called || (up && /inferior/.test(called))) continue; const name = called.replace('Luiz I', 'Luís I');      // the low deck is in the river
      for (let i = 0; i + 3 < pts.length; i += 2) { const ax = pts[i] / 20, az = pts[i + 1] / 20, bx = pts[i + 2] / 20, bz = pts[i + 3] / 20, L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 8) || 1, seen = new Set(); for (let k = 0; k <= n; k++) { const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n, g = `${Math.floor(x / B)}|${Math.floor(z / B)}`; if (seen.has(g)) continue; seen.add(g); if (!this.names.has(g)) this.names.set(g, []); this.names.get(g).push([ax, az, bx, bz, w10 / 20, name, up]); } } } this.B = B;
    this.street = null; this.cand = null; this.candT = 0;
  }

  // which street this is, by whose middle line we are nearest to for our width
  nameAt(x, z, y) { const B = this.B, I = Math.floor(x / B), J = Math.floor(z / B); let best = null, bd = 5; for (let i = I - 1; i <= I + 1; i++) for (let j = J - 1; j <= J + 1; j++) for (const [ax, az, bx, bz, w, name, up] of this.names.get(`${i}|${j}`) || []) { if (!!up !== y > this.world.land.at(x, z) + 8) continue; const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - ax - dx * t, z - az - dz * t) - w; if (d < bd) { bd = d; best = name; } } return best; }
  // says the name once you have really turned into it
  turned(x, z, y, dt) { const n = this.nameAt(x, z, y); if (n !== this.cand) { this.cand = n; this.candT = 0; } else this.candT += dt; if (n && n !== this.street && this.candT > 1.1) { this.street = n; return n; } return null; }

  update(goal, eye, dt) {
    if (!goal) { this.has = false; return null; }
    if (!this.goal || this.goal.distanceToSquared(goal) > 0.25) { this.goal = goal.clone(); this.t = 0; }
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.45; const W = this.world, nav = W.nav, feet = eye.y - 1.68; let to = goal, on = true, extra = 0;
      // in and out of buildings by the door
      const a = roomAt(W, eye, feet), b = roomAt(W, goal); let street = !a;
      if (a !== b) { const d = doorOf(W, a || b), k = Math.hypot(d.x - eye.x, d.z - eye.z); if (k > 4) { extra = Math.hypot(goal.x - d.x, goal.z - d.z); to = d; on = false; } else street = !b; }
      const dest = to;
      const gap = Math.hypot(dest.x - eye.x, dest.z - eye.z); this.ways.aim(dest.x, dest.z); this.left = gap + extra;
      if (street && (gap > 34 || Math.abs(dest.y - feet) > 7)) { const p = this.ways.path(eye.x, eye.z, 62), d = this.ways.left(eye.x, eye.z); if (p.length > 1 && isFinite(d)) { this.left = Math.max(gap, d) + extra; if (d > 48) { const q = p[p.length - 1]; to = this._to ||= new THREE.Vector3(); to.set(q[0], W.groundAt(q[0], q[1], feet + 14) ?? feet, q[1]); on = false; } } }
      const near = nav?.path(eye.x, feet, eye.z, to.x, to.y, to.z), v = this.want ||= new THREE.Vector3();
      if (near && near.length) {
        // as far along as can be seen from here, but never further than a street's length
        let b = near[0], w = 0, px = eye.x, pz = eye.z; for (const q of near) { w += Math.hypot(q.x - px, q.z - pz); px = q.x; pz = q.z; const gap = Math.hypot(b.x - eye.x, b.z - eye.z), straight = Math.hypot(q.x - eye.x, q.z - eye.z);
          // in sight is not the same as in reach: a gallery is shown by the foot of its stairs
          if (gap > 1.4 && (w > straight * 1.35 + 2.5 || (q.y - feet > 1.8 && b.y - feet < 0.6))) break; if (gap > 5 && !W.physics.clear(eye.x, eye.y, eye.z, q.x, q.y + 1.5, q.z, SIGHT, 0.5)) break; b = q; if (w > 58) break; } v.set(b.x, b.y, b.z);
        if (on && b === near[near.length - 1]) v.copy(goal);
      } else v.copy(to);
      if (!this.has || v.distanceTo(this.at) > 40) this.at.copy(v); this.has = true;
    }
    this.at.lerp(this.want, 1 - Math.exp(-dt * 5)); return this.at;
  }
}
