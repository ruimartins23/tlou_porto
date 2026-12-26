// CINZA engine — the Douro. Slow brown-green water that mirrors the city: three moving
// layers of ripples, a real reflection of the far bank bent by them, and the sky wherever
// the mirror has nothing.
import * as THREE from 'three';
import {
  Fn, vec2, vec3, float, texture, positionWorld, cameraPosition, cameraViewMatrix, normalize, mix, dot, max, pow, reflector, uniform, smoothstep, clamp,
} from 'three/tsl';
import { NOISE, skySeen, rain } from './materials.js';

export function makeWater({ x1, x2, z1, z2, y, time }) {
  const geo = new THREE.PlaneGeometry(x2 - x1, z2 - z1);
  const m = new THREE.MeshStandardNodeMaterial();
  const P = positionWorld;
  const h = Fn(([p]) => {
    const a = texture(NOISE, p.div(31).add(vec2(time.mul(0.0052), time.mul(0.0011)))).r;
    const b = texture(NOISE, p.yx.div(12.5).add(vec2(time.mul(-0.011), time.mul(0.013)))).g;
    const c = texture(NOISE, p.div(4.1).add(vec2(time.mul(0.031), time.mul(-0.023)))).b;
    return a.mul(1.5).add(b.mul(0.55)).add(c.mul(0.16));
  });
  const p = P.xz.toVar(), e = 0.16;
  const toEye = cameraPosition.sub(P).toVar();
  const dist = toEye.length().toVar();
  const h0 = h(p).toVar();
  // ripples too small for a pixel become roughness instead of sparkle
  const calm = clamp(float(26).div(dist.add(10)), 0.1, 1).toVar();
  const slope = vec2(h(p.add(vec2(e, 0))).sub(h0), h(p.add(vec2(0, e))).sub(h0)).div(e).mul(calm).mul(0.34).add(texture(NOISE, p.div(1.1).add(time.mul(0.9))).rg.sub(0.5).mul(rain).mul(calm).mul(0.30)).toVar();
  const N = normalize(vec3(slope.x.negate(), 1, slope.y.negate())).toVar();
  const fres = float(0.02).add(float(0.98).mul(pow(float(1).sub(max(dot(normalize(toEye), N), 0)), 5))).toVar();

  const mesh = new THREE.Mesh(geo, m);
  const mirror = reflector({ resolutionScale: 0.5, bounces: false });
  mirror.uvNode = mirror.uvNode.add(slope.mul(vec2(0.055, 0.12)));
  mirror.target.rotation.x = 0;
  // The mirror borrows the camera of whichever pass meets the water first, and that is the
  // depth pass, which sees only bare shapes. It has to be told to look at the real thing.
  const eye = mirror.reflector.getVirtualCamera.bind(mirror.reflector);
  mirror.reflector.getVirtualCamera = (camera) => { const v = eye(camera); v.layers.set(0); return v; };
  mesh.add(mirror.target);
  // Drawing the city twice is only worth it to somebody who can see the river. The water goes
  // last, so the graphics card can say whether any of it showed between the houses, and until
  // it does the mirror keeps the picture it had.
  mesh.occlusionTest = true; mesh.renderOrder = 6;
  const reflect = mirror.reflector.updateBefore.bind(mirror.reflector);
  mirror.reflector.updateBefore = (frame) => { if (!frame.renderer.isOccluded(mesh)) reflect(frame); };
  const on = uniform(1);

  m.colorNode = mix(vec3(0.030, 0.040, 0.030), vec3(0.060, 0.066, 0.046), smoothstep(0.8, 1.6, h0));
  m.roughnessNode = mix(float(0.22), float(0.055), calm).add(rain.mul(0.10));
  m.metalnessNode = float(0);
  m.normalNode = normalize(cameraViewMatrix.mul(vec3(N).toVec4(0)).xyz);
  m.emissiveNode = mirror.rgb.mul(fres).mul(on);
  // where the mirror speaks, the sky probe keeps quiet
  m.aoNode = skySeen(P, vec3(0, 1, 0)).mul(mix(float(1), float(0.12), on));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
  mesh.userData.dynamic = true;
  mesh.receiveShadow = true;
  return {
    mesh,
    // share of screen resolution the reflection is drawn at; 0 leaves only the sky
    setMirror(scale) {
      on.value = scale > 0 ? 1 : 0;
      mirror.reflector.resolutionScale = Math.max(0.05, scale);
      mirror.reflector.updateBeforeType = scale > 0 ? 'frame' : 'none';
    },
  };
}
