// CINZA engine — things in the air. Ash that is always falling around you, wherever you
// are, moved entirely on the graphics card; and one pool of soft particles for every puff,
// spark and spore in the game.
import * as THREE from 'three';
import {
  float, vec3, instanceIndex, hash, mod, cameraPosition, sin, uv, length, smoothstep, instancedDynamicBufferAttribute, pow, clamp, skySeenAt,
} from './nodes.js';

export function makeAsh(time, count = 900, span = 34) {
  const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
  const i = float(instanceIndex);
  const r = (k) => hash(i.mul(3.17).add(k * 71.3));
  const t = time;
  const fall = r(4).mul(0.42).add(0.16);
  const home = vec3(
    r(1).mul(span).add(sin(t.mul(r(5).mul(0.5).add(0.25)).add(i)).mul(0.9)).add(t.mul(0.35)),
    r(2).mul(span).sub(t.mul(fall)),
    r(3).mul(span).add(sin(t.mul(r(6).mul(0.4).add(0.3)).add(i.mul(1.7))).mul(0.9)));
  // a box of ash that wraps round the camera, so there is as much on the bridge as at the Sé
  const p = mod(home.sub(cameraPosition), span).sub(span / 2).add(cameraPosition);
  m.positionNode = p;
  const near = length(p.sub(cameraPosition));
  m.scaleNode = r(7).mul(0.022).add(0.008);
  const d = length(uv().sub(0.5)).mul(2);
  m.opacityNode = smoothstep(1, 0.35, d).mul(smoothstep(span / 2, span / 3, near)).mul(smoothstep(0.4, 1.4, near)).mul(0.7);
  m.colorNode = vec3(0.62, 0.58, 0.52).mul(skySeenAt(p));
  const s = new THREE.Sprite(m);
  s.count = count;
  s.frustumCulled = false;
  s.renderOrder = 4;
  s.userData.dynamic = true;
  return s;
}

export function makeParticles({ pos, col, size, alpha, max }) {
  const attr = (a, n) => { const b = new THREE.InstancedBufferAttribute(a, n); b.setUsage(THREE.DynamicDrawUsage); return b; };
  const A = { pos: attr(pos, 3), col: attr(col, 3), size: attr(size, 1), alpha: attr(alpha, 1) };
  const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
  m.positionNode = instancedDynamicBufferAttribute(A.pos, 'vec3');
  m.scaleNode = instancedDynamicBufferAttribute(A.size, 'float').mul(1.7);
  m.colorNode = instancedDynamicBufferAttribute(A.col, 'vec3');
  const d = clamp(length(uv().sub(0.5)).mul(2), 0, 1);
  m.opacityNode = instancedDynamicBufferAttribute(A.alpha, 'float').mul(pow(float(1).sub(d.mul(d)), 2.2));
  const s = new THREE.Sprite(m);
  s.count = max;
  s.frustumCulled = false;
  s.renderOrder = 5;
  s.userData.dynamic = true;
  return { mesh: s, dirty() { for (const k in A) A[k].needsUpdate = true; } };
}
