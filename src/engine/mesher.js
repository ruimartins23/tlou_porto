// CINZA engine — geometry straight into merged buffers (see quads.js), and onto the screen.
import * as THREE from 'three';
import { Quads } from './quads.js';
export { Face } from './quads.js';

export class Mesher extends Quads {
  build(scene) {
    const out = [];
    for (const k of this.buckets.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(k.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(k.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(k.uv, 2));
      if (k.c.length) g.setAttribute('color', new THREE.Float32BufferAttribute(k.c, 3));
      g.setIndex(k.i);
      const m = new THREE.Mesh(g, k.mat);
      m.castShadow = k.cast; m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      m.userData.dynamic = true;               // already merged: nothing for the bake to do
      m.userData.baked = true;
      scene.add(m); out.push(m);
    }
    this.buckets.clear();
    return out;
  }
}
