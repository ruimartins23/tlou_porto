// CINZA engine — a look back. Once a frame has been put together, a copy of it is kept at half its size, with the
// distance of every point written beside its colour. The next frame's puddles are mirrors, and this is what is in them.
import * as THREE from 'three';
import { Fn, perspectiveDepthToViewZ, uv, vec4 } from 'three/tsl';
import { glance } from './materials.js';

export class Glance {
  constructor(renderer, temporal, camera) {
    this.renderer = renderer; this.camera = camera; this.fresh = 0;
    this.target = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }); this.target.texture.generateMipmaps = false;
    const m = this.material = new THREE.NodeMaterial(), at = uv(); m.name = 'glance'; m.depthTest = m.depthWrite = false;
    m.fragmentNode = Fn(() => vec4(temporal.lastColour.sample(at).rgb, perspectiveDepthToViewZ(temporal.lastDepth.sample(at).r, temporal._cameraNearFar.x, temporal._cameraNearFar.y).negate()))();
    this.quad = new THREE.QuadMesh(m); this.was = new THREE.Color();
  }

  // at the end of a frame: what was seen, and from where
  draw(width, height) {
    const w = Math.max(1, width >> 1), h = Math.max(1, height >> 1), t = this.target, r = this.renderer; if (t.width !== w || t.height !== h) t.setSize(w, h);
    const old = r.getRenderTarget(); r.setRenderTarget(t); this.quad.render(r); r.setRenderTarget(old);
    glance.past.value = t.texture; glance.size.value.set(w, h); glance.view.value.copy(this.camera.matrixWorldInverse); glance.lens.value.copy(this.camera.projectionMatrix); glance.on.value = ++this.fresh > 2 ? 1 : 0;
  }

  dispose() { glance.on.value = 0; this.target.dispose(); this.material.dispose(); }
}
