// CINZA engine — rain. Every streak lives in a box that wraps round the eye and falls on the
// graphics card; a map of how high the city stands keeps it out from under roofs. It is drawn
// after the picture has been rebuilt at full size, or the temporal filter would rub it out,
// so it checks for itself what stands in front of it. Splashes are placed on real ground.
import * as THREE from 'three';
import {
  Fn, float, vec2, vec3, vec4, instanceIndex, hash, mod, uniform, positionGeometry, normalize, cross, max, smoothstep, varying, screenUV,
  cameraPosition, cameraViewMatrix, cameraProjectionMatrix, perspectiveDepthToViewZ, instancedDynamicBufferAttribute, abs, length, mix, step,
} from 'three/tsl';
import { LAYER } from './shadows.js';
import { sky, rain, clock } from './materials.js';
import { tallAt } from './skylight.js';

const SPAN = new THREE.Vector3(24, 15, 24), DROPS = 5200, SPLASHES = 260, LIFE = 0.17;

export class Rain {
  constructor(scene, engine) {
    this.engine = engine;
    this.fall = new THREE.Vector3(1.9, -10.5, 1.1);
    this.offset = uniform(new THREE.Vector3());
    this.pixel = uniform(0.002);                 // how wide one pixel is, a metre away
    this.dir = uniform(this.fall.clone().normalize());
    this.drops = this._mesh(); this.rings = this._mesh();
    this.at = new Float32Array(SPLASHES * 4).fill(-10);
    this.attr = new THREE.InstancedBufferAttribute(this.at, 4); this.attr.setUsage(THREE.DynamicDrawUsage);
    this.next = 0; this.due = 0; this.seed = 1;
    scene.add(this.drops, this.rings);
  }

  _mesh() {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }));
    m.frustumCulled = false; m.userData.dynamic = true; m.layers.set(LAYER.HAND); m.renderOrder = -5; m.count = 1; m.visible = false;
    return m;
  }

  // Called when the chain is rebuilt: `depth` is what the city looks like from here.
  wire(depth, camera) {
    const near = uniform(camera.near), far = uniform(camera.far), u = this.engine.u;
    const inFront = (z) => smoothstep(-0.12, 0.10, perspectiveDepthToViewZ(depth.sample(screenUV).r, near, far).negate().sub(z));
    // behind anything held in the hand, whatever the distance
    const place = (P) => { const c = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(P, 1)).toVar(); return vec4(c.xy, c.w.mul(0.9999), c.w); };
    const viewZ = (P) => cameraViewMatrix.mul(vec4(P, 1)).z.negate();
    const tint = vec3(0.62, 0.69, 0.76).mul(u.flash.mul(3).add(1));

    const i = float(instanceIndex), r = (k) => hash(i.mul(3.17).add(k * 71.3)), span = vec3(SPAN.x, SPAN.y, SPAN.z);
    const home = vec3(r(1), r(2), r(3)).mul(span);
    const P = mod(home.add(this.offset).sub(cameraPosition), span).sub(span.mul(0.5)).add(cameraPosition);
    const D = P.sub(cameraPosition), dist = length(D);
    const wide = max(0.0045, dist.mul(this.pixel).mul(1.15)), long = r(4).mul(0.45).add(0.45);
    const Q = P.add(this.dir.mul(positionGeometry.y.mul(long))).add(normalize(cross(this.dir, D)).mul(positionGeometry.x.mul(wide)));
    const roof = sky.tall.sample(P.xz.sub(sky.min.xz).div(sky.size.xz)).level(0).r.mul(63.75).add(sky.min.y);
    const seen = varying(smoothstep(-0.4, 0.2, P.y.sub(roof)).mul(smoothstep(11.8, 8, length(D.xz))).mul(smoothstep(0.35, 1.3, dist)).mul(float(0.0045).div(wide).mul(0.62).add(0.38)));
    const zDrop = varying(viewZ(Q)), along = varying(positionGeometry.y);
    const a = this.drops.material;
    a.vertexNode = place(Q);
    a.colorNode = tint;
    a.opacityNode = seen.mul(inFront(zDrop)).mul(smoothstep(0.5, 0.0, abs(along))).mul(0.40);
    a.needsUpdate = true;

    const S = instancedDynamicBufferAttribute(this.attr, 'vec4');
    const age = clock.sub(S.w).div(LIFE), size = age.mul(0.05).add(0.028).mul(step(age, 1));      // a splash that is over takes no space at all
    const eye = S.xyz.sub(cameraPosition), side = normalize(cross(vec3(0, 1, 0), eye));
    const C = S.xyz.add(side.mul(positionGeometry.x.mul(size))).add(vec3(0, 1, 0).mul(positionGeometry.y.add(0.5).mul(size).mul(0.75)));
    const zRing = varying(viewZ(C)), t = varying(age), g = varying(positionGeometry.xy);
    const b = this.rings.material;
    b.vertexNode = place(C);
    b.colorNode = tint.mul(1.25);
    b.opacityNode = Fn(() => {
      // a crown: two walls leaning outwards, thinning as they rise
      const x = abs(g.x).mul(2), y = g.y.add(0.5), wall = smoothstep(0.34, 0.02, abs(x.sub(mix(float(0.18), float(0.85), y))));
      const heart = smoothstep(0.9, 0, length(vec2(x, y.mul(1.7)))).mul(0.7);
      return max(wall.mul(0.45), heart).mul(smoothstep(1, 0.2, y)).mul(smoothstep(1, 0.3, t)).mul(smoothstep(0, 0.12, t)).mul(inFront(zRing.sub(0.06))).mul(0.5);
    })();
    b.needsUpdate = true;
  }

  update(dt, eye, ground) {
    const k = rain.value, on = k > 0.01;
    this.drops.visible = this.rings.visible = on;
    if (!on) return;
    this.drops.count = Math.max(1, Math.round(DROPS * k)); this.rings.count = SPLASHES;
    this.pixel.value = 2 * Math.tan(this.engine.camera.fov * Math.PI / 360) / this.engine.renderer.domElement.height;
    const o = this.offset.value.addScaledVector(this.fall, dt);
    for (const c of ['x', 'y', 'z']) o[c] = ((o[c] % SPAN[c]) + SPAN[c]) % SPAN[c];
    this.due = Math.min(40, this.due + dt * 950 * k);
    let moved = false;
    while (this.due >= 1) {
      this.due--;
      // its own dice: the rain must not disturb anybody else's
      const rnd = () => { this.seed = (this.seed * 48271) % 2147483647; return this.seed / 2147483647; };
      const a = rnd() * Math.PI * 2, d = 0.9 + rnd() * rnd() * 13, x = eye.x + Math.cos(a) * d, z = eye.z + Math.sin(a) * d;
      const y = ground(x, z, eye.y + 0.6);
      if (y === null || tallAt(x, z) > y + 0.8) continue;
      const n = this.next; this.next = (n + 1) % SPLASHES;
      this.at[n * 4] = x; this.at[n * 4 + 1] = y; this.at[n * 4 + 2] = z; this.at[n * 4 + 3] = clock.value - rnd() * dt;
      moved = true;
    }
    if (moved) this.attr.needsUpdate = true;
  }
}
