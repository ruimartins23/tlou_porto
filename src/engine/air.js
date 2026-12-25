// CINZA engine — light you can see in the air. For each pixel, walk from the eye to what it
// looks at and ask the sun's shadow maps, step by step, whether the sun gets there. Drawn
// small, smoothed without crossing edges, and laid over the finished picture.
import * as THREE from 'three';
import {
  Fn, If, Loop, float, vec2, vec3, vec4, uv, uniform, texture, passTexture, getViewPosition, dot, pow, max, min, exp, abs, int, smoothstep,
  interleavedGradientNoise, screenCoordinate, normalize, fract,
} from 'three/tsl';
import { NOISE, openAt, sunAt } from './materials.js';

const quad = new THREE.QuadMesh(), size = new THREE.Vector2();
let saved;

export class SunAir extends THREE.TempNode {
  static get type() { return 'SunAir'; }

  constructor(depthNode, camera, engine, { scale = 0.34, steps = 16 } = {}) {
    super('vec4');
    this.updateBeforeType = THREE.NodeUpdateType.FRAME;
    this.depthNode = depthNode; this.camera = camera; this.engine = engine; this.scale = scale; this.steps = steps;
    this.target = new THREE.RenderTarget(1, 1, { depthBuffer: false, type: THREE.HalfFloatType });
    this.target.texture.name = 'air';
    this.world = uniform(new THREE.Matrix4()); this.unproject = uniform(new THREE.Matrix4()); this.eye = uniform(new THREE.Vector3());
    this.material = new THREE.NodeMaterial(); this.material.name = 'air';
    this.out = passTexture(this, this.target.texture);
    this.ready = false;
  }

  getTextureNode() { return this.out; }

  updateBefore({ renderer }) {
    renderer.getDrawingBufferSize(size);
    this.target.setSize(Math.max(1, Math.round(size.x * this.scale)), Math.max(1, Math.round(size.y * this.scale)));
    const rings = this.engine.shadows.rings;
    if (!this.ready) {
      if (!rings.every((r) => r.lw.shadow.map?.depthTexture)) return;      // the maps are made with the first picture
      this.material.fragmentNode = this.march(rings); this.material.needsUpdate = true; this.ready = true;
    }
    this.world.value.copy(this.camera.matrixWorld); this.eye.value.setFromMatrixPosition(this.camera.matrixWorld);
    this.unproject.value.copy(this.camera.projectionMatrixInverse);
    saved = THREE.RendererUtils.resetRendererState(renderer, saved);
    renderer.setRenderTarget(this.target);
    quad.material = this.material; quad.name = 'air'; quad.render(renderer);
    renderer.setRenderTarget(null);
    THREE.RendererUtils.restoreRendererState(renderer, saved);
  }

  march([, mid]) {
    const u = this.engine.u, N = this.steps, REACH = 150;
    const lit = (r, P) => {
      const q = uniform(r.lw.shadow.matrix).mul(vec4(P, 1)).xyz;
      return { q, v: () => texture(r.lw.shadow.map.depthTexture, vec2(q.x, q.y.oneMinus())).compare(q.z).r };
    };
    return Fn(() => {
      const at = uv(), d = this.depthNode.sample(at).r.toVar();
      const V = getViewPosition(at, d, this.unproject).toVar(), W = this.world.mul(vec4(V, 1)).xyz.toVar();
      const ray = W.sub(this.eye).toVar(), full = ray.length().toVar(), far = min(full, REACH).toVar();
      ray.assign(normalize(ray));
      const c = dot(ray, u.sunDir).toVar(), g = 0.74;
      // most of the light goes nearly straight on, a little goes everywhere
      const phase = float((1 - g * g)).div(pow(float(1 + g * g).sub(c.mul(2 * g)), 1.5)).mul(0.30).add(0.12).min(2.6).toVar();      // never so bright that the street behind it is lost
      const jitter = interleavedGradientNoise(screenCoordinate).toVar(), sum = float(0).toVar(), was = float(0).toVar();
      Loop({ start: int(0), end: int(N), type: 'int', condition: '<' }, ({ i }) => {
        const k = float(i).add(jitter).div(N), t = far.mul(k.mul(k).mul(0.55).add(k.mul(0.45))).toVar();      // closer together near the eye
        const P = this.eye.add(ray.mul(t)).toVar(), s = float(1).toVar(), a = lit(mid, P);
        If(max(abs(a.q.x.sub(0.5)), abs(a.q.y.sub(0.5))).lessThan(0.49), () => { s.assign(a.v()); })
          .Else(() => { s.assign(sunAt(P, vec3(0))); });
        const smoke = texture(NOISE, P.xz.div(19).add(vec2(P.y.mul(0.045), u.time.mul(0.011)))).r.mul(1.1).add(0.45);
        const inside = float(1).sub(openAt(P).a).mul(0.011);              // rooms are dusty
        const thick = exp(max(P.y.sub(u.floor), 0).div(-34)).mul(0.0042).add(inside).mul(smoke);
        // (and clear for the first few steps: a face across a table is not in the fog)
        sum.addAssign(s.mul(thick).mul(t.sub(was)).mul(exp(t.mul(-0.012))).mul(smoothstep(0.5, 12, t).mul(0.85).add(0.15))); was.assign(t);
      });
      return vec4(sum.mul(phase), full, 0, 1);
    })();
  }

  // The small picture brought up to size: nine taps, each trusted as far as it stands at
  // the same distance as the pixel being filled in.
  over() {
    const map = this.out;
    return Fn(() => {
      const at = uv(), V = getViewPosition(at, this.depthNode.sample(at).r, this.unproject), full = V.length().toVar();
      const px = vec2(1).div(vec2(map.size())).toVar(), sum = float(0).toVar(), w = float(1e-4).toVar();
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
        const s = map.sample(at.add(px.mul(vec2(x * 1.35, y * 1.35)))), k = exp(abs(s.g.sub(full)).div(full.mul(0.06).add(0.25)).negate()).mul(x && y ? 0.6 : x || y ? 0.8 : 1).add(0.0005);
        sum.addAssign(s.r.mul(k)); w.addAssign(k);
      }
      return sum.div(w);
    })();
  }

  setup() { return this.out; }
  dispose() { this.target.dispose(); this.material.dispose(); super.dispose?.(); }
}
