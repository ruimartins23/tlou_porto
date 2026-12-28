// CINZA engine — the sun's shadows.
//
// Three square maps around the player, each about four times wider than the last. The near
// one is redrawn every frame with everything in it, the middle one every other frame, and
// the wide one holds only the city, which does not move, so it is redrawn only once the
// player has walked far enough to need it. All three slide in whole texels, so an edge
// never crawls.
import * as THREE from 'three';
import { sunAt, shared } from './materials.js';
import { Fn, shadow, normalWorldGeometry, positionWorld, dot, abs, max, mix, smoothstep, float } from 'three/tsl';

// what a camera can be asked to see
export const LAYER = { DRAW: 0, HAND: 1, MOVING: 2, CITY: 3, FLAT: 4 };
export const mask = (...l) => l.reduce((m, i) => m | (1 << i), 0);

// The colour that three draws beside the depth is never looked at: a quarter of the room will do for it.
const lean = (node) => { const make = node.setupRenderTarget; node.setupRenderTarget = function (s, b) { const r = make.call(this, s, b); r.shadowMap.texture.format = THREE.RedFormat; return r; }; return node; };

class Caster extends THREE.Object3D {
  constructor() { super(); this.target = new THREE.Object3D(); }
}

export class ClipShadows extends THREE.ShadowBaseNode {
  constructor(light, toSun, { res = 2048, sizes = [14, 60] } = {}) {
    super(light);
    this.toSun = toSun;
    this.right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), toSun).normalize();
    this.up = new THREE.Vector3().crossVectors(toSun, this.right);
    this.frame = 0;
    this.rings = sizes.map((size, i) => {
      const lw = new Caster();
      lw.castShadow = true;
      const s = light.shadow.clone();
      s.radius = i === 0 ? 2.6 : i === 1 ? 1.5 : 1.1;
      const c = s.camera; c.near = 1; c.far = 560;
      c.layers.mask = i < 2 ? mask(LAYER.MOVING, LAYER.CITY) : mask(LAYER.CITY);
      s.autoUpdate = false; s.needsUpdate = true;
      lw.shadow = s;
      return { size, wide: shared(size), texel: 0, lw, node: lean(shadow(lw, s)), centre: shared(new THREE.Vector3(1e6, 0, 0)), seen: new THREE.Vector3(1e6, 0, 0) };
    });
    this._t = new THREE.Vector3(); this.fit({ res, sizes });
  }

  // Another quality setting. Every material has these maps built into it, so they are changed where
  // they stand: with new ones in their place the whole city would go on looking at the old, and see no sun.
  fit({ res, sizes }) {
    this.rings.forEach((r, i) => {
      const size = sizes[i], texel = r.texel = (2 * size) / res, s = r.lw.shadow, c = s.camera; r.size = r.wide.value = size;
      s.mapSize.set(res, res); s.bias = -0.00006 - texel * 0.0011; s.normalBias = 0.012 + texel * 0.9;
      c.left = c.bottom = -size; c.right = c.top = size; c.updateProjectionMatrix();
    });
    this.reset();
  }

  update(focus, ahead) {
    this.frame++;
    this.rings.forEach((r, i) => {
      // lean the map the way the player looks: nobody sees the shadow behind them
      const t = this._t.copy(focus).addScaledVector(ahead, r.size * (i < 2 ? 0.55 : 0.2));
      const far = t.distanceTo(r.seen) > r.size * (i === 0 ? 0 : i === 1 ? 0.04 : 0.09);
      const due = i === 0 || (i === 1 && (this.frame & 1)) || (i === 2 && (far || this.frame < 4));
      if (!due) return;
      r.seen.copy(t);
      const a = Math.round(t.dot(this.right) / r.texel) * r.texel, b = Math.round(t.dot(this.up) / r.texel) * r.texel, c = t.dot(this.toSun);
      const p = r.centre.value.set(0, 0, 0).addScaledVector(this.right, a).addScaledVector(this.up, b).addScaledVector(this.toSun, c);
      r.lw.target.position.copy(p); r.lw.target.updateMatrixWorld();
      r.lw.position.copy(p).addScaledVector(this.toSun, 280); r.lw.updateMatrixWorld();
      r.lw.shadow.needsUpdate = true;
    });
  }

  // each ring looks after its own map; there is nothing to do per render here
  updateBefore() {}

  reset() { this.frame = 0; for (const r of this.rings) { r.seen.set(1e6, 0, 0); r.lw.shadow.needsUpdate = true; } }

  setup() {
    const R = shared(this.right), U = shared(this.up), S = shared(this.toSun);
    return Fn((builder) => {
      this.setupShadowPosition(builder);
      const out = (r) => {
        const d = positionWorld.sub(r.centre);
        return max(abs(dot(d, R)), abs(dot(d, U))).div(r.wide);
      };
      // past the last map, the city's own shadow, worked out once and for all
      let s = float(sunAt(positionWorld, normalWorldGeometry));
      for (const r of [...this.rings].reverse()) s = mix(float(r.node), s, smoothstep(0.80, 0.96, out(r)));
      // A wall with its back to the sun gets none of it, whatever the relief in its stones
      // says: their edges lean towards the light, and glowed along every joint of a dark room.
      if (builder.material?.side === THREE.FrontSide) s = s.mul(smoothstep(0, 0.09, dot(normalWorldGeometry, S)));
      return s;
    })();
  }

  dispose() { for (const r of this.rings) r.lw.shadow.dispose(); super.dispose?.(); }
}
