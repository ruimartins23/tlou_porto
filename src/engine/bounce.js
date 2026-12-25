// CINZA engine — sunlight on its second journey.
//
// The far side of a narrow street is lit by the near side of it. How much, and from where,
// was worked out ahead of time (tools/bounce.mjs); here it falls on whatever is there: a
// wall, a face, the gun in your hand. It goes when the sun does.
import * as THREE from 'three';
import { AnalyticLightNode } from 'three/webgpu';
import { Fn, vec3, float, max, dot, mix, smoothstep, positionWorld, normalWorld, normalWorldGeometry, normalize } from 'three/tsl';
import { sky, skySeen, volumeAt } from './materials.js';

const TOP = 0.45;                                 // as in the tool

// share of full sun falling on a surface at P that faces N, by way of something else
const bounced = Fn(([P, N]) => {
  const G = sky.tall.sample(P.xz.sub(sky.min.xz).div(sky.tallSize)).level(0).ba, g = G.x.mul(652.8).add(G.y.mul(2.55)).sub(10);
  const s = sky.tex.sample(volumeAt(P, g, 1)).level(0);
  // the halls have their own light, measured indoors
  const q = sky.roomAt.mul(P.toVec4(1)).xyz, d = max(sky.roomMin.sub(q), q.sub(sky.roomMax)), out = smoothstep(0, 0.6, max(max(d.x, d.y), d.z));
  return s.a.mul(s.a).mul(TOP).mul(max(dot(s.rgb.mul(2).sub(1), N).mul(2).add(1), 0)).mul(out);
});

export class BounceLight extends THREE.Light { constructor(color, intensity) { super(color, intensity); this.isBounceLight = true; this.type = 'BounceLight'; } }

class BounceLightNode extends AnalyticLightNode {
  static get type() { return 'BounceLightNode'; }
  setup(builder) {
    // materials scale everything that is not direct by the sky they see. This is not sky.
    const own = normalize(normalWorldGeometry), P = positionWorld;
    builder.context.irradiance.addAssign(this.colorNode.mul(bounced(P.add(own.mul(1.1)), normalWorld)).div(max(skySeen(P, own), 0.12)));
  }
}
export const teach = (renderer) => renderer.library.addLight(BounceLightNode, BounceLight);
