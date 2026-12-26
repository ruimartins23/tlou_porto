// CINZA engine — wind. It comes in off the sea, down the river, in gusts that can be watched
// crossing a field: a lean that travels, a swing on top of it, and a small quick shake that is
// different in every leaf. What it moves says how far it gives: grass by its own height, sprays
// of leaves a hand's breadth. Nothing here is remembered from frame to frame except how much
// wind has gone by, so the same moment always looks the same.
import * as THREE from 'three';
import { Fn, vec2, vec3, float, dot, sin, uniform, renderGroup, positionLocal, positionPrevious } from 'three/tsl';

export const FROM_SEA = new THREE.Vector2(1.9, 1.1).normalize();      // the way it blows, and the rain with it
// x: how much wind has gone by, y: how hard it blows. Both as they are, and as they were in the last picture.
const now = uniform(new THREE.Vector2(120, 0)).setGroup(renderGroup), was = uniform(new THREE.Vector2(120, 0)).setGroup(renderGroup);

export const wind = {
  force: 0,
  blow(dt, force) { this.force = force; was.value.copy(now.value); now.value.x += dt * (0.75 + 0.6 * force); now.value.y = force; },
  get at() { return now.value.x; },
  // held still for a photograph
  pin(at = 120) { now.value.x = at; was.value.copy(now.value); },
};

// reach: metres it leans in a full gale; shake: metres a leaf trembles; drop: how far it goes down as it leans over
const bent = (P, W, reach, shake, drop) => {
  const D = vec2(FROM_SEA.x, FROM_SEA.y), T = W.x, u = dot(P.xz, D).toVar(), v = dot(P.xz, vec2(-FROM_SEA.y, FROM_SEA.x)).toVar();
  const g = sin(u.mul(0.17).sub(T.mul(1.15)).add(sin(v.mul(0.09).add(T.mul(0.21))).mul(1.4))).mul(0.5).add(0.5).toVar(), gust = g.mul(g).toVar();
  const lean = W.y.mul(gust.mul(0.95).add(0.3).add(sin(T.mul(2.1).sub(u.mul(0.45)).add(v.mul(0.3))).mul(gust.add(0.4)).mul(0.28))).toVar(), jitter = W.y.mul(gust.add(0.45)).mul(shake).toVar();
  const a = dot(P, vec3(2.7, 3.9, 3.3)).toVar(), s1 = sin(T.mul(5.3).add(a)), s2 = sin(T.mul(6.7).add(a.mul(1.31)).add(1.7));
  const f = lean.mul(reach), side = jitter.mul(s1);
  return P.add(vec3(f.mul(D.x).sub(side.mul(D.y)), jitter.mul(s2).mul(0.7).sub(lean.mul(lean).mul(drop)), f.mul(D.y).add(side.mul(D.x))));
};

// The picture is steadied from one frame to the next, so it has to be told where everything
// was: a leaf that moves and does not say so leaves a smear.
export const blown = (reach, shake, drop = float(0)) => Fn((builder) => {
  const P = positionLocal.toVar();
  if (builder.needsPreviousData()) positionPrevious.assign(bent(P, was, reach, shake, drop));
  return bent(P, now, reach, shake, drop);
})();

// The same gusts for whatever is moved by hand: 0 in a lull, 1 as one goes over.
export function gustAt(x, z) { const T = now.value.x, u = x * FROM_SEA.x + z * FROM_SEA.y, v = z * FROM_SEA.x - x * FROM_SEA.y, g = Math.sin(u * 0.17 - T * 1.15 + Math.sin(v * 0.09 + T * 0.21) * 1.4) * 0.5 + 0.5; return g * g; }
