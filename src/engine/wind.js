// CINZA engine — wind. It comes in off the sea, down the river, in gusts that can be watched
// crossing a field: a lean that travels, a swing on top of it, and a small quick shake that is
// different in every leaf. What it moves says how far it gives: grass by its own height, sprays
// of leaves a hand's breadth. Nothing here is remembered from frame to frame except how much
// wind has gone by, so the same moment always looks the same.
import * as THREE from 'three';
import { Fn, vec2, vec3, float, dot, sin, cos, tan, normalize, varying, uniform, renderGroup, positionLocal, positionGeometry, positionPrevious } from 'three/tsl';

export const FROM_SEA = new THREE.Vector2(1.9, 1.1).normalize();      // the way it blows, and the rain with it
// x: how much wind has gone by, y: how hard it blows. Both as they are, and as they were in the last picture.
export const now = uniform(new THREE.Vector2(120, 0)).setGroup(renderGroup), was = uniform(new THREE.Vector2(120, 0)).setGroup(renderGroup);

export const wind = {
  force: 0, held: false,
  open: 1,                    // 0 under a roof: whatever is moved by hand asks this
  blow(dt, force) { this.force = force; this.held = false; was.value.copy(now.value); now.value.x += dt * (0.75 + 0.6 * force); now.value.y = force; },
  get at() { return now.value.x; },
  // held still for a photograph
  pin(at = 120) { this.held = true; now.value.x = at; was.value.copy(now.value); },
};

// reach: metres it leans in a full gale; shake: metres a leaf trembles; drop: how far it goes down as it leans over
export const bent = (P, W, reach, shake, drop) => {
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

// Cloth pegged along its top edge: it lifts away from the wall as a gust goes by, and waves run down it.
// hang: metres below the line; N: out from the wall. Gives back where it goes and which way it faces.
const flap = (P, W, hang, N) => {
  const u = dot(P.xz, vec2(FROM_SEA.x, FROM_SEA.y)).toVar(), v = dot(P.xz, vec2(-FROM_SEA.y, FROM_SEA.x)).toVar(), T = W.x, along = dot(P.xz, vec2(N.z.negate(), N.x)).toVar();
  const g = sin(u.mul(0.17).sub(T.mul(1.15)).add(sin(v.mul(0.09).add(T.mul(0.21))).mul(1.4))).mul(0.5).add(0.5).toVar(), hard = W.y.mul(g.mul(g).add(0.22)).toVar();
  const turn = hard.mul(sin(T.mul(1.9).add(along.mul(0.8))).mul(0.3).add(0.8)).mul(0.85).clamp(0.02, 1.15).toVar(), k = hang.mul(5.2).sub(T.mul(4.4)).add(along.mul(1.9)).toVar(), size = hard.mul(0.13).clamp(0, 0.12).toVar();
  const side = hard.mul(0.16).mul(sin(T.mul(1.3).add(along.mul(0.35)))).add(hard.mul(0.12)).mul(hang), out = sin(turn).mul(hang).add(sin(k).mul(size).mul(hang));
  return { P: P.add(N.mul(out)).add(vec3(N.z.negate(), 0, N.x).mul(side)).sub(vec3(0, cos(turn).oneMinus().mul(hang), 0)), N: normalize(N.add(vec3(0, tan(turn).add(cos(k).mul(size).mul(3.2)), 0)).add(vec3(N.z.negate(), 0, N.x).mul(cos(k).mul(size).mul(-1.6)))) };
};
export const flown = (hang, N) => ({
  at: Fn((builder) => { const P = positionLocal.toVar(); if (builder.needsPreviousData()) positionPrevious.assign(flap(P, was, hang, N).P); return flap(P, now, hang, N).P; })(),
  facing: varying(flap(positionGeometry, now, hang, N).N),
});

// The same gusts for whatever is moved by hand: 0 in a lull, 1 as one goes over.
export function gustAt(x, z) { const T = now.value.x, u = x * FROM_SEA.x + z * FROM_SEA.y, v = z * FROM_SEA.x - x * FROM_SEA.y, g = Math.sin(u * 0.17 - T * 1.15 + Math.sin(v * 0.09 + T * 0.21) * 1.4) * 0.5 + 0.5; return g * g; }
