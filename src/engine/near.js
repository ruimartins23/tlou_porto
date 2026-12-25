// CINZA engine — small things stop being drawn once they are too far off to make out.
//
// Works on layers, not on `visible`: whether a thing is there is the game's business, and
// this must never argue with it.
import * as THREE from 'three';

const _v = new THREE.Vector3(), _s = new THREE.Vector3();
export class Near {
  constructor(scene) { this.scene = scene; this.list = []; this.age = 1e9; this.turn = 0; }

  gather() {
    const known = new Map(this.list.map((e) => [e.o, e])), list = [];
    const walk = (o) => {
      if (o.userData.reach && !o.isGroup) {                       // a merged handful of small things
        const e = known.get(o); if (e) { list.push(e); return; }
        o.geometry.boundingSphere || o.geometry.computeBoundingSphere(); const s = o.geometry.boundingSphere;
        list.push({ o, mask: o.layers.mask, far: o.userData.reach + s.radius, at: s.center.clone().applyMatrix4(o.matrixWorld), off: false }); return;
      }
      if (o.isCamera || o.userData.baked || o.isSkinnedMesh || o.isBone || o.isInstancedMesh || o.isLight || (o.isMesh && !o.frustumCulled)) return;   // rain and sky go wherever the eye goes
      if ((o.isMesh || o.isSprite) && !o.isPoints) {
        const e = known.get(o);
        if (e) list.push(e);
        else {
          let r = 0.5;
          if (o.isMesh) { const g = o.geometry; g.boundingSphere || g.computeBoundingSphere(); r = g.boundingSphere?.radius ?? 1e9; }
          const size = r * o.getWorldScale(_s).length() / 1.732;
          if (size < 1.6) list.push({ o, mask: o.layers.mask, far: Math.min(95, 26 + size * 55), off: false });
        }
      }
      for (const c of o.children) walk(c);
    };
    // the city itself is merged by material and place: only what stands loose is walked
    for (const c of this.scene.children) if (!c.userData.city || c.isSprite || !c.userData.baked) walk(c);
    this.list = list;
  }

  update(eye, dt) {
    this.age += dt;
    if (this.age > 2.5) { this.age = 0; this.gather(); }
    const n = this.list.length, step = 6;                       // a sixth of them each frame
    this.turn = (this.turn + 1) % step;
    for (let i = this.turn; i < n; i += step) {
      const e = this.list[i], d = e.at ? e.at.distanceTo(eye) : _v.setFromMatrixPosition(e.o.matrixWorld).distanceTo(eye), off = d > (e.off ? e.far - 3 : e.far);
      if (off === e.off) continue;
      if (off) { e.mask = e.o.layers.mask; e.o.layers.mask = 0; } else e.o.layers.mask = e.mask;
      e.off = off;
    }
  }
}
