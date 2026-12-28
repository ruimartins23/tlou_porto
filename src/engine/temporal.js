// CINZA — one picture out of many.
//
// Every frame is drawn small, and shifted by a fraction of a pixel; put together over time they
// make a large, clean one. Standing still that is easy. Moving, every pixel has to be found again
// where it was a moment ago, and the question is what to believe:
//
//   - was this surface in view at all? Asked in metres, so it holds at three as at eighty.
//   - the old picture is read with a sharp filter. Read softly, sixty times a second, it melts.
//   - what the old picture says is held to what is around it now, and fine lines are only
//     trusted beyond that while nothing moves.
//   - each pixel knows how much it has gathered. One just uncovered learns fast, and an old one
//     hardly changes.
//
// The buffers, the shifting of the camera and the order of things are three's TAAUNode (MIT);
// what is done with them is ours.
import TAAUNode from 'three/addons/tsl/display/TAAUNode.js';
import { HalfFloatType, Matrix4, RenderTarget } from 'three/webgpu';
import { velocity, convertToTexture, exp, float, Fn, getViewPosition, If, ivec2, luminance, max, min, mix, perspectiveDepthToViewZ, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';

const press = (c) => c.div(max(c.r, c.g, c.b).add(1)), release = (c) => c.div(float(1).sub(max(c.r, c.g, c.b)).max(0.002));     // so that one bright spark does not outvote its neighbours

// How the camera sees with no shift. Every surface writes down which matrix it measures its motion
// against the first time it is drawn, so this one has to be there before that and never change
// places. Left to the node, the first frame is measured against the shifted camera, for good, and
// the whole picture trembles when nothing moves.
const LEVEL = new Matrix4();

export class Temporal extends TAAUNode {
  static get type() { return 'Temporal'; }

  constructor(picture, depth, motion, camera, marks) {
    super(convertToTexture(picture), depth, motion, camera); this.marks = marks;
    // theirs keeps a second picture as large as the screen, of what must not be forgotten; ours has no use for it
    this._historyRenderTarget.dispose(); this._historyRenderTarget = new RenderTarget(1, 1, { depthBuffer: false, type: HalfFloatType }); this._historyRenderTarget.texture.name = 'history';
    LEVEL.copy(camera.projectionMatrix); this._originalProjectionMatrix = LEVEL; velocity.setProjectionMatrix(LEVEL);
    this.still = uniform(24); this.moving = uniform(5);        // how many frames a pixel remembers
    this.through = uniform(0.6);                               // and one with a railing in it, and the street going by behind at another speed
    this.grip = uniform(1.15);                                 // how far the past may stray from the present, in standard deviations
    this.slack = uniform(0.02); this.far = uniform(0.008);     // how far apart two surfaces may be and pass for the same one: a share of the distance, and more with every metre
  }

  clearViewOffset() { super.clearViewOffset(); velocity.setProjectionMatrix(LEVEL); }

  // the last whole picture, and how deep it was
  get lastColour() { return (this._lastColour ||= texture(this._historyRenderTarget.textures[0])); }
  get lastDepth() { return (this._lastDepth ||= texture(this._previousDepthRenderTarget.depthTexture)); }

  setup(builder) {
    const out = super.setup(builder), past = texture(this._historyRenderTarget.textures[0]), shift = this._jitterOffset, eye = this._cameraNearFar;

    // Catmull-Rom in five reads
    const recall = Fn(([at, size]) => {
      const p = at.mul(size).toVar(), c = p.sub(0.5).floor().add(0.5).toVar(), f = p.sub(c).toVar();
      const w0 = f.mul(f.mul(f.mul(-0.5).add(1)).sub(0.5)), w1 = f.mul(f).mul(f.mul(1.5).sub(2.5)).add(1), w2 = f.mul(f.mul(f.mul(-1.5).add(2)).add(0.5)), w3 = f.mul(f).mul(f.mul(0.5).sub(0.5));
      const wm = w1.add(w2).toVar(), a = c.sub(1).div(size).toVar(), m = c.add(w2.div(wm)).div(size).toVar(), b = c.add(2).div(size).toVar(), sum = vec3(0).toVar(), all = float(0).toVar();
      for (const [u, v, w] of [[m.x, a.y, wm.x.mul(w0.y)], [a.x, m.y, w0.x.mul(wm.y)], [m.x, m.y, wm.x.mul(wm.y)], [b.x, m.y, w3.x.mul(wm.y)], [m.x, b.y, wm.x.mul(w3.y)]]) { const k = w.toVar(); sum.addAssign(press(past.sample(vec2(u, v)).rgb.max(0)).mul(k)); all.addAssign(k); }
      return sum.div(all).max(0);
    });

    // a railing far off is thinner than a pixel and comes and goes as the camera is shifted: the further, the more is forgiven
    const room = (z) => z.mul(z.mul(this.far).add(this.slack)).add(0.04);

    this._resolveMaterial.outputNode = null;
    this._resolveMaterial.fragmentNode = Fn(() => {
      const at = uv(), size = vec2(this.beautyNode.size()).toVar(), whole = vec2(past.size()).toVar(), p = at.mul(size).toVar(), tap = p.sub(shift.add(0.5)).round().toVar();

      // what is there now: the nearest and farthest thing about this pixel, and how the nearest moved
      const near = float(2).toVar(), far = float(-1).toVar(), who = vec2(0).toVar(), bars = float(0).toVar();
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) { const q = tap.add(vec2(x, y)).toVar(), d = this.depthNode.load(q).r.toVar(); If(d.lessThan(near), () => { near.assign(d); who.assign(q); }); far.assign(max(far, d)); bars.assign(max(bars, this.marks.load(q).a.oneMinus())); }
      const go = this.velocityNode.load(who).xy.mul(vec2(0.5, -0.5)).toVar(), from = at.sub(go).toVar(), pace = go.mul(whole).length().toVar();

      // the picture now, and how much its neighbours differ
      const sum = vec3(0).toVar(), all = float(0).toVar(), best = float(0).toVar(), m1 = vec3(0).toVar(), m2 = vec3(0).toVar();
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) { const t = tap.add(vec2(x, y)), e = p.sub(t.add(shift).add(0.5)).toVar(), w = exp(e.dot(e).mul(-2.29)).toVar(), c = press(this.beautyNode.load(ivec2(t)).rgb.max(0)).toVar(); sum.addAssign(c.mul(w)); all.addAssign(w); best.assign(max(best, w)); m1.addAssign(c); m2.addAssign(c.mul(c)); }
      const now = sum.div(all.max(1e-5)).toVar(), mean = m1.div(9).toVar(), dev = m2.div(9).sub(mean.mul(mean)).max(0).sqrt().toVar();

      // was it in view? The place that was seen there, measured from where we stand now
      const d0 = this._previousDepthNode.sample(from).r, seen = this._previousCameraWorldMatrix.mul(vec4(getViewPosition(from, d0, this._previousCameraProjectionMatrixInverse), 1)).xyz, was = this._cameraWorldMatrixInverse.mul(vec4(seen, 1)).z.negate().toVar();
      const a = perspectiveDepthToViewZ(near, eye.x, eye.y).negate().toVar(), b = perspectiveDepthToViewZ(far, eye.x, eye.y).negate().toVar();
      const inside = from.greaterThanEqual(0).all().and(from.lessThanEqual(1).all()), same = was.greaterThan(a.sub(room(a))).and(was.lessThan(b.add(room(b)))), known = inside.and(same);

      // the past, held to the present
      const old = recall(from, whole).toVar(), reach = dev.mul(this.grip).add(1e-5).toVar(), off = old.sub(mean).toVar(), u = off.abs().div(reach), k = max(u.x, u.y, u.z);
      const held = k.greaterThan(1).select(mean.add(off.div(k)), old), lm = luminance(mean), line = luminance(now).sub(lm).abs().div(lm.max(1e-4)).smoothstep(0, 0.2), rest = float(1).sub(pace.mul(5).saturate());
      const then = mix(held, old, line.mul(rest));

      const n = known.select(past.sample(from).a.mul(64), 0).toVar(), cap = mix(mix(this.still, this.moving, pace.div(1.5).saturate()), this.through, bars.mul(pace.mul(2).saturate())), kept = min(n, cap).toVar();
      const w = known.select(best.div(kept.add(best).max(1e-4)), 1);
      return vec4(release(mix(then, now, w)), min(kept.add(best), 64).div(64));
    })();

    this._seedMaterial.outputNode = null;
    this._seedMaterial.fragmentNode = vec4(this.beautyNode.sample(uv()).rgb, 0);
    return out;
  }
}
