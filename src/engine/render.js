// CINZA engine — the picture.
//
// WebGPU, with three's WebGL2 backend where a browser has none. Each frame:
//   depth, normals and motion      one light pass over the city
//   ambient occlusion              half resolution, applied to skylight only
//   the lit scene                  sun in cascaded shadow, skylight from the baked volume
//   temporal upscaling             drawn smaller, rebuilt at full size from many frames
//   light in the air               the sun's shadow maps, walked through
//   rain                           its own pass, at full size, and only when there is any
//   bloom, film response, grade
import { teach } from './bounce.js';
import * as THREE from 'three';
import {
  pass, mrt, output, normalView, velocity, packNormalToRGB, unpackRGBToNormal, sample, screenUV, builtinAOContext,
  positionView, vec2, vec3, vec4, float, uniform, mix, smoothstep, dot, pow, clamp, min, hash, screenCoordinate, renderOutput, Fn, sin,
  pmremTexture, fog, positionWorld, cameraPosition, normalize, max, exp, texture, positionWorldDirection, equirectUV, fract, abs, ivec2, positionGeometry, step,
} from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { Temporal } from './temporal.js';
import { SunAir } from './air.js';
import { Glance } from './glance.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { ClipShadows, LAYER, mask } from './shadows.js';
import { NOISE, shared, sunlight } from './materials.js';
import { fray, thread, calm } from './thread.js';
import { look, after } from '../city/batch.js';
import { clearUp, thrift } from './thrift.js';
import { Press } from './press.js';
import { drawn, usePress } from './assets.js';

export const VIEW_LAYER = LAYER.HAND;

function flattenSwizzles(code) {
  const at = { x: 0, y: 1, z: 2, w: 3, r: 0, g: 1, b: 2, a: 3 };
  const re = /\.([xyzw]{2,4}|[rgba]{2,4})\.([xyzw]{1,4}|[rgba]{1,4})\b/g;
  for (let was = null; was !== code;) {
    was = code;
    code = code.replace(re, (m, a, b) => {
      const idx = [...b].map((c) => a[at[c]]);
      return idx.includes(undefined) ? m : '.' + idx.join('');
    });
  }
  return code;
}

// Sharpening that knows when to stop (after AMD's RCAS, MIT): each point is pushed away from its four
// neighbours, but never past the lightest or darkest of them, so an edge gets clean and gets no halo.
// Done on the light as the eye spaces it, before bloom and grain: neither should be sharpened. A lone point
// that differs from all four is more likely a flicker than a thing, and is pushed half as far.
const crisp = (picture, much) => Fn(() => {
  const step1 = vec2(1).div(vec2(picture.size())).toVar(), see = (x, y) => { const c = picture.sample(screenUV.add(step1.mul(vec2(x, y)))).rgb.max(0); return c.div(max(c.r, c.g, c.b).add(1)).sqrt().toVar(); };
  const e = see(0, 0), n = see(0, -1), w = see(-1, 0), o = see(1, 0), z = see(0, 1), low = min(min(n, w), min(o, z)).toVar(), top = max(max(n, w), max(o, z)).toVar();
  const Y = vec3(0.25, 0.5, 0.25), m = dot(n.add(w).add(o).add(z).mul(0.25).sub(e), Y).abs(), lone = m.div(max(dot(max(top, e).sub(min(low, e)), Y), 1e-4)).clamp(0, 1).toVar();
  const room = max(low.div(top.mul(4).add(1e-4)).negate(), float(1).sub(top).div(low.mul(4).sub(4).min(-1e-4))).toVar();
  const k = clamp(max(room.r, room.g, room.b), -0.1875, 0).mul(much).mul(lone.mul(-0.5).add(1)).toVar(), c = n.add(w).add(o).add(z).mul(k).add(e).div(k.mul(4).add(1)).clamp(0, 0.9995).toVar(), l = c.mul(c).toVar();
  return l.div(float(1).sub(max(l.r, l.g, l.b)).max(0.002));
})();

export class Engine {
  constructor(parent) {
    const q = new URLSearchParams(location.search);
    this.veiled = !q.has('twice');
    this.renderer = new THREE.WebGPURenderer({ antialias: false, depth: false, powerPreference: 'high-performance', forceWebGL: q.has('webgl') });
    const r = this.renderer;
    teach(r);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NoToneMapping;            // done by hand at the end of the chain
    r.setClearColor(0x000000, 0);
    r.info.autoReset = false;
    parent.appendChild(r.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.08, 7000);
    this.scene.add(this.camera);                    // the weapon in hand hangs off it
    this.handCamera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.02, 12);
    this.handCamera.layers.set(VIEW_LAYER);

    this.u = {
      still: uniform(1),
      time: shared(0), exposure: shared(1), listen: shared(0), grain: shared(0.035), vignette: shared(0.17),
      sunDir: shared(new THREE.Vector3(0, 1, 0)), haze: shared(1), hurt: shared(0), struck: shared(0), failing: shared(0),
      floor: shared(0), storm: shared(0), flash: shared(0), beams: shared(1),
    };
    this.quality = null;
    this._ahead = new THREE.Vector3();
  }

  async init() {
    await this.renderer.init(); const { scene } = this;
    { const b = this.renderer.backend; if (b.isWebGPUBackend) { thrift(b, drawn); if (!location.search.includes('unpressed')) usePress(new Press(b.device, (t, enc) => b.textureUtils._generateMipmaps(t, enc))); } }
    // A shader once made is kept. Left alone, three drops each one the moment nothing on
    // screen wears it, and makes it again, in the middle of a frame, when you turn back.
    this.renderer._nodes.nodeBuilderCache.delete = () => false;
    // And made on another thread. Whatever wears it is left out of the picture until it is
    // ready, which is a few frames without a crate, not a third of a second without a game.
    // Only what is drawn once, or over the whole screen, has to be there on time: the light
    // of the sky is, and a city without it is black.
    const back = this.renderer.backend, make = back.createRenderPipeline.bind(back); this.making = new Set(); this.made = 0;
    // So many at a time, and cleared up after every so many while the curtain is down. The browser takes the text of each
    // apart, two megabytes of it, and holds on to that until it next clears up; and the first picture alone asks for four hundred.
    // Whoever waits is noted down as they were when they asked: one material casts every shadow, turned inside out for some.
    const crew = back.isWebGPUBackend ? 32 : Infinity, line = []; let busy = 0, k = 0; this.sweep = 0;
    const next = () => { while (busy < crew && line.length) { const [o, done] = line.shift(), mine = []; busy++; make(o, mine); if (this.sweep && ++k % this.sweep === 0) clearUp(); Promise.all(mine).then(() => { busy--; done(); next(); }); } };
    if (back.isWebGPUBackend || back.parallel) back.createRenderPipeline = (o, wait) => {
      if (wait || o.scene !== this.scene) return make(o, wait);
      const m = o.material, as = Object.create(o, { pipeline: { value: o.pipeline }, material: { value: Object.assign(Object.create(Object.getPrototypeOf(m)), m) } }), p = new Promise((ok) => line.push([as, ok])); this.making.add(p); p.then(() => { this.making.delete(p); this.made++; }); next();
    };
    // Three can ask the card whether a thing could be seen, but it ends the question even when
    // the thing was never drawn, its shader still being made, and that throws the whole pass away.
    const end = back.finishRender.bind(back), told = back.resolveOccludedAsync.bind(back);
    back.finishRender = (ctx) => { const d = back.get(ctx); if (ctx.occlusionQueryCount > 0 && !d.lastOcclusionObject?.occlusionTest) d.occlusionQueryIndex = Math.max(d.occlusionQueryIndex, ctx.occlusionQueryCount); return end(ctx); };
    back.resolveOccludedAsync = (ctx) => { const d = back.get(ctx); if (d.currentOcclusionQueryObjects?.includes(undefined)) d.currentOcclusionQueryObjects = null; return told(ctx); };
    this.renderer._pipelines._releaseProgram = this.renderer._pipelines._releasePipeline = () => {};
    // At the start of a pass the big batches find out what its camera sees. Three counts the
    // whole of a batch as drawn, whatever was left off the list.
    const r = this.renderer, walk = r._projectObject, count = r.info.update.bind(r.info);
    r.info.update = (o, n, k) => count(o, o.userData.drawn ?? n, k);
    const veiling = (camera) => { const v = this.veil, on = !!(v && this.begun && camera === this.camera); if (on) this.begun = false; if (v) v.visible = on; };      // only for the picture itself: the river's mirror and the shadows are drawn in the middle of it
    r._projectObject = function (o, camera, ...rest) { if (o !== scene) return walk.call(this, o, camera, ...rest); veiling(camera); const hidden = look(camera); walk.call(this, o, camera, ...rest); after(hidden); };
    // The river's mirror is drawn from inside another pass. What follows it in that pass would
    // be taken for lit the way the mirror was, and get a second shader made for nothing.
    const lights = this.renderer.lighting, done = lights.finishRender.bind(lights);
    lights.finishRender = (scene) => { done(scene); this.renderer.info.calls++; };
    this.webgpu = !!this.renderer.backend.isWebGPUBackend;
    const dev = this.renderer.backend.device;
    if (dev) {
      // Chromium 153's shader compiler gives up on a swizzle of a swizzle that ends in one
      // component (`v.xy.x`), and the standard lighting code is full of them. They mean the
      // same thing collapsed.
      const make = dev.createShaderModule.bind(dev);
      dev.createShaderModule = (d) => make({ ...d, code: flattenSwizzles(d.code) });
    }
    return this;
  }

  // ------------------------------------------------------------------ sky, sun, air
  setSky({ sky, env }, toSun) {
    this.u.sunDir.value.copy(toSun); sunlight.dir.value.copy(toSun);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(6400, 48, 24), new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }));
    dome.material.colorNode = Fn(() => {
    const d = normalize(positionWorldDirection);
    const c = texture(sky, equirectUV(d)).rgb.toVar();
    // a storm closes over the same sky: two decks of cloud sliding at their own pace
    const up = d.xz.div(max(d.y, 0.05).add(0.14)).toVar(), T = this.u.time;
    const deck = texture(NOISE, up.div(5.2).add(vec2(T.mul(0.0032), T.mul(0.0011)))).r.mul(0.62).add(texture(NOISE, up.div(1.7).add(vec2(T.mul(0.0064), T.mul(-0.002)))).g.mul(0.38)).toVar();
    const cloud = mix(vec3(0.105, 0.125, 0.155), vec3(0.40, 0.44, 0.49), smoothstep(0.28, 0.80, deck)).toVar();
    cloud.assign(cloud.mul(this.u.flash.mul(smoothstep(0.75, 0.2, deck)).mul(5).add(1)));
    c.assign(mix(c, cloud, smoothstep(deck.mul(0.55), deck.mul(0.55).add(0.45), this.u.storm)));
    // the same haze that hides the far bank, lying along the horizon
    const s = max(dot(d, this.u.sunDir), 0);
    const low = smoothstep(0.16, -0.02, d.y);
    return mix(c, this._air(s), low.mul(0.72));
    })();
    dome.frustumCulled = false;
    dome.renderOrder = -10;
    dome.userData.dynamic = true;
    dome.layers.enable(LAYER.FLAT);
    this.dome = dome;
    this.scene.add(dome);
    // the same light from the sky, with the gold taken out of it as the weather closes in
    // behind closed cloud there is no low sun left to shine in a puddle, not even a tenth of one
    const maker = new THREE.PMREMGenerator(this.renderer), soft = maker.fromEquirectangular(env).texture; maker.dispose(); env.dispose();      // made once: what it is made from, and with, can go
    const open = pmremTexture(soft).rgb, e = mix(open, min(open, vec3(0.6)), smoothstep(0.1, 0.8, this.u.storm)), grey = min(dot(e, vec3(0.35, 0.5, 0.15)), 0.55);
    this.scene.environmentNode = mix(e, vec3(0.80, 0.93, 1.08).mul(grey), this.u.storm.mul(0.9)).mul(this.u.flash.mul(2.6).add(1));

    // air: thick over the river and in the low streets, thinner up at the Sé, gold towards
    // the sun and blue-grey away from it
    const V = positionWorld.sub(cameraPosition).toVar();
    const dist = V.length().toVar();
    const dir = V.div(max(dist, 0.001));
    const midY = positionWorld.y.add(cameraPosition.y).mul(0.5);
    const drift = texture(NOISE, positionWorld.xz.div(150).add(vec2(this.u.time.mul(0.0016), 0))).r;
    const density = exp(max(midY.sub(this.u.floor), 0).div(-32)).mul(0.0015).add(0.00042).mul(drift.mul(0.7).add(0.65)).mul(this.u.haze).mul(this.u.storm.mul(0.9).add(1));
    const amount = float(1).sub(exp(density.mul(max(dist.sub(4), 0)).negate())).min(0.94);
    this.scene.fogNode = fog(this._air(max(dot(dir, this.u.sunDir), 0)), amount);
  }

  _air(s) {
    const fair = mix(vec3(0.34, 0.40, 0.49), vec3(0.90, 0.66, 0.43), pow(s, 6).mul(0.58)).add(vec3(0.9, 0.52, 0.22).mul(pow(s, 48)).mul(0.26));
    return mix(fair, vec3(0.215, 0.245, 0.285), this.u.storm.mul(0.95)).mul(this.u.flash.mul(1.7).add(1));
  }

  setSun(sun) {
    this.sun = sun;
    sun.castShadow = true;
  }

  // ------------------------------------------------------------------ the chain
  // Rebuilt when the quality setting changes: a step that is off is not in the graph.
  build(q) {
    this.quality = q;
    const { scene, camera, renderer, u } = this;
    if (this.shadows) this.shadows.fit({ res: q.shadow, sizes: q.rings });
    else this.sun.shadow.shadowNode = this.shadows = new ClipShadows(this.sun, this.u.sunDir.value, { res: q.shadow, sizes: q.rings });
    this.pipeline?.dispose?.(); this.air?.dispose(); this.air = null; this.temporal?.dispose(); this.temporal = null; this.glance?.dispose(); this.glance = null;
    const post = this.pipeline = new THREE.RenderPipeline(renderer);
    post.outputColorTransform = false;

    const lit = pass(scene, camera);
    let img, beams = null;
    this.scaled = [lit];
    if (q.ao || q.taa) {
      const pre = pass(scene, camera);
      pre.transparent = false;
      this.scaled.push(pre);
      const shapes = new THREE.Layers(); shapes.mask = mask(LAYER.MOVING, LAYER.CITY, LAYER.FLAT);
      pre.setLayers(shapes);
      pre.setMRT(mrt({ output: vec4(packNormalToRGB(normalView), 1), velocity }));
      Object.assign(pre.getTexture('velocity'), { type: THREE.HalfFloatType, format: THREE.RGFormat });      // named first: a texture asked for later is a copy of the one below, bytes and all
      pre.getTexture('output').type = THREE.UnsignedByteType;
      const depth = pre.getTextureNode('depth'), packed = pre.getTextureNode('output'), motion = pre.getTextureNode('velocity');
      if (q.ao) {
        const gt = this.ao = ao(depth, sample((uv) => unpackRGBToNormal(packed.sample(uv))), camera);
        gt.samples.value = q.aoSamples;
        gt.radius.value = 0.75;
        gt.distanceExponent.value = 1.4;
        gt.thickness.value = 1.2;
        gt.useTemporalFiltering = q.taa;
        const occl = gt.getTextureNode().sample(screenUV).r;
        // Its reach is three quarters of a metre. Past forty metres that is a few pixels, and all
        // it finds there is the grid it is drawn on: a net thrown over the hills.
        lit.contextNode = builtinAOContext(mix(pow(occl, 1.25), float(1), smoothstep(12, 38, positionView.z.negate())));
      }
      // depth first, then occlusion, then the picture that needs them both. Left to find its
      // own order the lit pass can start first and ask for depth halfway through itself.
      // The first pass already knows what stands nearest at every point, so the picture is begun with
      // that, and nothing behind it is lit for nothing: a leaf behind a leaf, the house behind the tree.
      // A hair further off than it was, or a point that comes out a rounding apart would be lost; and
      // not where something you see through is standing, which leaves the mark of a whole sheet there.
      const veil = this.veil ||= new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.NodeMaterial()), m = veil.material, dot2 = ivec2(screenCoordinate.xy);
      m.vertexNode = vec4(positionGeometry.xy, 0, 1); m.fragmentNode = vec4(0); m.depthNode = mix(float(1), depth.load(dot2).r.mul(1 + 2 ** -20).min(1), step(0.998, packed.load(dot2).a)); m.colorWrite = false; m.depthFunc = THREE.AlwaysDepth; m.fog = m.lights = false; m.needsUpdate = true;
      veil.name = 'veil'; veil.userData.own = true; veil.frustumCulled = false; veil.renderOrder = -1e6; veil.visible = false; if (!veil.parent) scene.add(veil);
      const draw = lit.updateBefore.bind(lit);
      lit.updateBefore = (frame) => {
        frame.updateBeforeNode(pre); if (q.ao) frame.updateBeforeNode(this.ao);
        this.begun = this.veiled && renderer.backend.isWebGPUBackend === true; draw(frame); this.begun = false;
      };
      img = q.taa ? (this.temporal = new Temporal(lit, depth, motion, camera, packed)) : lit.getTextureNode();
      if (this.temporal && q.mirror) this.glance = new Glance(renderer, this.temporal, camera);
      if (q.air) { this.air = new SunAir(depth, camera, this, { scale: 0.34, ...q.air }); beams = this.air.over(); }
    } else img = lit.getTextureNode();

    const hand = pass(scene, this.handCamera, { samples: q.taa ? 4 : 0 });
    const h = hand.getTextureNode();
    // Only the rain is drawn there now. Dry, two empty frames wipe it clean and then it rests, folded up: a surface
    // for rain as large as the screen, four points deep, is a quarter of a gigabyte.
    const drawHand = hand.updateBefore.bind(hand); let rest = 2;
    hand.updateBefore = (frame) => { const wet = this.rain?.drops.visible || this.rain?.rings.visible; if (!wet && rest-- <= 0) { rest = 0; return; } if (wet) rest = 2; hand.setResolutionScale(wet ? 1 : 1 / 32); drawHand(frame); };
    this.rain?.wire(this.scaled.at(-1).getTextureNode('depth'), camera);
    this.setScale(1);
    let far = q.sharpen && this.temporal ? crisp(this.temporal.getTextureNode(), this.u.still.mul(0.9).add(0.1).mul(q.sharpen)) : img.rgb;
    if (beams) far = far.add(vec3(1.0, 0.70, 0.42).mul(beams).mul(u.beams));
    // the hand is drawn over nothing, so its colour already carries its own coverage
    let col = far.mul(float(1).sub(h.a)).add(h.rgb).toVar();
    if (q.bloom) col = col.add(bloom(vec4(col, 1), 0.16, 0.7, 1.1).rgb);
    post.outputNode = this._grade(col);
    post.needsUpdate = true;
  }

  _grade(linear) {
    const u = this.u;
    return Fn(() => {
      const c = renderOutput(vec4(linear.mul(u.exposure), 1), THREE.AgXToneMapping, THREE.SRGBColorSpace).rgb.toVar();
      const luma = dot(c, vec3(0.299, 0.587, 0.114)).toVar();
      // film response: AgX is deliberately flat, so the contrast is chosen here
      const k = clamp(c, 0, 1).toVar();
      c.assign(mix(k, k.mul(k).mul(float(3).sub(k.mul(2))), 0.42));
      c.assign(mix(vec3(luma), c, 1.12));
      c.assign(c.mul(mix(vec3(0.93, 0.99, 1.05), vec3(1.04, 1.0, 0.94), smoothstep(0.12, 0.75, luma))));
      const d = screenUV.sub(0.5);
      // as a lens does it: falling away from the middle outwards, with no edge to it anywhere
      const vig = pow(float(1).add(dot(d, d).mul(d.y.abs().mul(0.3).add(1)).mul(1.1)), -2).sub(0.25).div(0.75).clamp(0, 1).toVar();
      c.assign(c.mul(mix(float(1).sub(u.vignette), float(1), vig)));
      // badly hurt: the colour goes out of the world from the edges in, and the corners close, warm and dark, with the heart
      const rim = float(1).sub(vig).toVar(), beat = sin(u.time.mul(5.4)).mul(0.5).add(0.5).pow(3).mul(0.35).add(0.75);
      c.assign(mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))), u.hurt.mul(rim.mul(0.7).add(0.22)).clamp(0, 0.85)));
      c.assign(c.mul(mix(vec3(1), vec3(0.50, 0.17, 0.15), u.hurt.mul(beat).mul(smoothstep(0.18, 0.85, rim)).clamp(0, 1))));
      const g = hash(screenCoordinate.x.add(screenCoordinate.y.mul(1973)).add(fract(u.time.mul(7.13)).mul(9973))).sub(0.5);
      c.assign(c.add(g.mul(u.grain).mul(float(1.15).sub(luma))));
      // listening: the colour drains out and the edges close in
      const l = pow(dot(c, vec3(0.3, 0.59, 0.11)), 1.3).mul(0.86);
      const focus = vec3(l).mul(vec3(0.46, 0.6, 0.84)).mul(sin(u.time.mul(3.4)).mul(0.08).add(0.92)).mul(mix(float(1), vig, 0.7));
      c.assign(clamp(mix(c, focus, u.listen), 0, 1));
      // What the page used to lay over the picture, each a sheet of glass as large as the window: corners a little darker
      // still, red when she is struck, and a pulse when there is not much left of her. Here they cost nothing.
      const out = d.length().mul(Math.SQRT2).toVar(), ring = out.sub(0.62).toVar();
      c.assign(c.mul(float(1).sub(ring.div(0.38).clamp(0, 1).mul(0.14))));
      c.assign(mix(c, vec3(120 / 255, 10 / 255, 10 / 255), mix(float(0.05), float(0.5), out.sub(0.25).div(0.75).clamp(0, 1)).mul(u.struck)));
      c.assign(mix(c, vec3(80 / 255, 6 / 255, 6 / 255), ring.div(0.53).clamp(0, 1).mul(0.3).mul(u.failing)));
      return vec4(c, 1);
    })();
  }

  // How large the city is drawn before it is rebuilt at full size: as many points as the preset
  // lights, and then whatever the machine is keeping up with. The screen itself never changes size.
  setScale(k) {
    this.scale = k; const q = this.quality, all = Math.max(1, this.renderer.domElement.width * this.renderer.domElement.height), share = (n, most) => Math.min(most, Math.sqrt(n / all));
    for (const p of this.scaled) p.setResolutionScale(share(q.lit, 1) * k);
    if (q.ao && this.ao) this.ao.resolutionScale = share(q.ao, 0.6); if (this.air) this.air.scale = share(q.air.lit, 0.5);
  }

  setSize(w, h, ratio) {
    this.camera.aspect = this.handCamera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.handCamera.updateProjectionMatrix();
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h);
    if (this.quality) this.setScale(this.scale);
  }

  render() {
    const c = this.camera, h = this.handCamera; thread.value = this.temporal?._jitterIndex ?? 0; fray.value = this.temporal ? 1 : 0;
    c.updateMatrixWorld();
    c.matrixWorld.decompose(h.position, h.quaternion, h.scale);
    const hf = c.fov * (72 / (this.baseFov || 72)); if (h.fov !== hf) { h.fov = hf; h.updateProjectionMatrix(); }
    // the picture is sharpened in full when she stands and looks, and hardly while it moves: nobody sees the
    // edge of a stone going past, but everybody sees it twinkle
    const t = performance.now(), dt = Math.min(0.1, Math.max(0.001, (t - (this._t || 0)) / 1000)), pace = (h.position.distanceTo(this._p ||= h.position.clone()) + h.quaternion.angleTo(this._q ||= h.quaternion.clone()) * 3) / dt, s = this.u.still, want = 1 - Math.min(1, Math.max(0, (pace - 0.12) / 0.8));
    s.value += (want - s.value) * (1 - Math.exp(-dt * (want < s.value ? 14 : 4))); calm.value = s.value; this._t = t; this._p.copy(h.position); this._q.copy(h.quaternion);
    this.dome?.position.copy(h.position);
    this._ahead.set(0, 0, -1).applyQuaternion(h.quaternion).setY(0).normalize();
    this.shadows.update(h.position, this._ahead);
    // Everything is where it is for the whole frame. Left to itself each of the seven passes
    // would walk the scene and work it all out again.
    this.scene.updateMatrixWorld(); this.scene.matrixWorldAutoUpdate = false;
    this.pipeline.render();
    if (this.glance) { const t = this.temporal._historyRenderTarget; if (t.width > 1) this.glance.draw(t.width, t.height); }
    this.scene.matrixWorldAutoUpdate = true;
  }

  // Passes run once per animation frame however often they are asked for. Timings that draw
  // back to back have to say that a new frame has begun, or they measure nothing.
  nextFrame() { this.renderer._nodes.nodeFrame.update(); }

  // Every shader asked for so far is ready.
  // Every shader asked for has been made. The browser only passes on "this one is done" when it
  // hears from the page, and with a second tab drawing all the time it can forget for minutes:
  // so the queue is knocked on while we wait, and nobody waits for ever. What is still missing
  // when patience runs out appears in the picture as it arrives.
  async ready(tell = () => {}, patience = 15000) {
    const total = this.making.size, from = this.made, q = this.renderer.backend.device?.queue; let heard = performance.now(), n = -1;
    while (this.making.size && performance.now() - heard < patience) {
      q?.submit([]); await Promise.race([...this.making, new Promise((ok) => setTimeout(ok, 40))]);
      if (this.made !== n) { n = this.made; heard = performance.now(); tell((n - from) / total); }
    }
  }

  // Nothing left on the graphics queue. For honest timings.
  idle() {
    const q = this.renderer.backend.device?.queue;
    return q ? q.onSubmittedWorkDone() : Promise.resolve();
  }
}
