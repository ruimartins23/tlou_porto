// CINZA engine — the dress rehearsal.
//
// The first time a kind of thing is drawn its shader has to be written, compiled and its
// textures sent to the card, and that can take longer than a whole frame. So one of each is
// drawn behind the loading curtain, the hidden ones too, and nothing has a first time later.
import * as THREE from 'three';
import { rehearsal } from '../city/batch.js';
import { handOver } from './thrift.js';

const kindOf = (o, m) => `${m.uuid}|${Object.keys(o.geometry.attributes).sort()}|${o.isSkinnedMesh ? 's' : ''}|${o.isInstancedMesh || o.count > 1 ? o.uuid : ''}|${o.receiveShadow}|${o.castShadow}|${o.layers.mask}`;

const standing = (o) => { for (let p = o; p; p = p.parent) if (p.userData.standing) return !o.isInstancedMesh; return false; };

export async function rehearse(engine, { extra = [], water = null, batch = 48, limit = 15000, progress = () => {} } = {}) {
  const { scene } = engine, cast = [], seen = new Set(); if (engine.renderer.backend.isWebGPUBackend) handOver(engine.renderer.backend, scene);
  const pick = (o) => {
    if (!(o.isMesh || o.isSprite || o.isPoints) || !o.geometry) return;
    for (const m of [].concat(o.material)) { const k = kindOf(o, m); if (seen.has(k)) continue; seen.add(k); cast.push(o); }
  };
  scene.traverse(pick);
  // and all of what never moves, so that the card has it before you turn round
  const kinds = cast.length, had = new Set(cast); scene.traverse((o) => { if (o.isMesh && standing(o) && !had.has(o)) cast.push(o); });
  // shapes and materials that only meet once you walk into the next street
  const wings = new THREE.Group(); wings.scale.setScalar(1e-6); wings.position.copy(engine.camera.position);
  for (const o of extra) { wings.add(o); o.traverse(pick); }
  scene.add(wings); wings.updateMatrixWorld(true); wings.visible = false;
  // looking down the river, so that its mirror takes part
  const eye = engine.camera, was = [eye.position.clone(), eye.quaternion.clone()], cull = water?.frustumCulled;
  if (water) { eye.position.set(water.position.x, water.position.y + 9, water.position.z); eye.quaternion.set(0, 0, 0, 1); water.frustumCulled = false; }
  // a WebGL that cannot make shaders on the side makes each while everything waits: do what fits
  rehearsal.on = true; engine.sweep = 64; const back = engine.renderer.backend, old = !back.isWebGPUBackend && !back.parallel, began = performance.now(); if (old) { batch = 8; limit = 9000; }
  for (let i = 0, n; i < cast.length; i += n) {
    if (i < kinds && performance.now() - began > limit) i = kinds;
    n = i < kinds ? Math.min(batch, kinds - i) : 700;
    const undo = [];
    for (const o of cast.slice(i, i + n)) {
      undo.push([o, 'frustumCulled', o.frustumCulled]); o.frustumCulled = false;
      // a shader is as much made for one triangle as for a million, and the driver keeps room for as many as it was ever given
      const range = o.geometry.drawRange; if (!Array.isArray(o.material)) { undo.push([range, 'count', range.count]); range.count = Math.min(3, range.count); }
      for (let p = o; p && p !== scene; p = p.parent) if (!p.visible) { undo.push([p, 'visible', false]); p.visible = true; }
    }
    engine.shadows.reset(); engine.nextFrame(); engine.render();
    for (const [o, k, v] of undo.reverse()) o[k] = v;
    progress(Math.min(1, (i + n) / kinds) * 0.3);
    await new Promise((ok) => setTimeout(ok));
  }
  rehearsal.on = false; if (water) { eye.position.copy(was[0]); eye.quaternion.copy(was[1]); water.frustumCulled = cull; }
  wings.removeFromParent(); for (const o of [...wings.children]) o.removeFromParent();
  // they are being made now, on every core there is
  await engine.ready((k) => progress(0.3 + k * 0.7));
  engine.sweep = 0; engine.shadows.reset(); engine.nextFrame(); engine.render();
  await Promise.race([engine.idle(), new Promise((ok) => setTimeout(ok, 4000))]);
  return cast.length;
}
