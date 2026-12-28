// CINZA engine — people.
//
// A body is one skinned mesh over 28 bones, one colour atlas and one normal atlas. How it
// moves was recorded (motion.js); what it does with that is worked out each frame from what
// the body is doing, so a walk speeds up with the ground covered, a hit interrupts a lunge
// halfway, each foot finds its own stair, and no two bodies in a crowd move together.
import * as THREE from 'three';
import {
  bool, texture, uv, uniform, mix, smoothstep, float, vec2, vec3, normalMap, positionWorld, normalWorldGeometry, normalize,
  positionGeometry, step, dot, interleavedGradientNoise, screenCoordinate, positionView, positionLocal, positionPrevious, normalView,
  dFdx, dFdy, fract, atan, cross, sign, attribute, select, max, sin, pow, vec4, clamp, cameraViewMatrix, cameraPosition, cameraProjectionMatrix, modelWorldMatrix, normalLocal, screenSize, Fn,
} from 'three/tsl';
import { NOISE, skySeen, sunAt, overcast } from './materials.js';
import { hairOf, trim } from './hair.js';
import { eyesOf, looking, Eyes } from './eyes.js';
import { wind, gustAt, FROM_SEA, now, was } from './wind.js';
import { fray, thread, calm } from './thread.js';
import { track, tex, BASE } from './assets.js';
import { loadMotion, sample, mix as blend, lay, follow, stretch, gait, fit, clip, poseBuffer, AT, BONES as MOVED, STILL, UPPER, ARMS, TRUNK, LEGS } from './motion.js';

const R = 1.3;
const DATA = {};

export async function loadPeople(ids) {
  const moves = loadMotion();
  const list = await track(fetch(`${BASE}people/people.json`).then((r) => r.json()));
  await Promise.all(ids.map((id) => track(fetch(`${BASE}people/${id}.bin`).then((r) => r.arrayBuffer()).then((b) => { DATA[id] = unpack(b, list[id]); }))));
  await moves;
}

function unpack(buf, meta) {
  const n = meta.verts, g = new THREE.BufferGeometry();
  const q = new Int16Array(buf, 0, n * 4), p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { p[i * 3] = (q[i * 4] / 32767) * R; p[i * 3 + 1] = (q[i * 4 + 1] / 32767) * R + R; p[i * 3 + 2] = (q[i * 4 + 2] / 32767) * R; }
  const nb = new Int8Array(buf, n * 8, n * 4), nn = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) nn[i * 3 + a] = nb[i * 4 + a] / 127;
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(buf, n * 12, n * 2), 2, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(buf, n * 16, n * 4), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(buf, n * 20, n * 4), 4, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, n * 24, meta.indices), 1));
  if (meta.strands) trim(g); const far = coarse(g), hair = hairOf(g, meta), eyes = eyesOf(hair.g), light = hair.dress(far); light.setAttribute('lid', hair.g.attributes.lid);
  return { g: hair.g, meta, far: light, tail: hair.tail, eyes };
}

// The same body for when it is a street away: corners that fall in the same small cell of
// space (and of the texture, so seams stay shut) are drawn as one. It borrows every buffer.
function coarse(g, cell = 0.034) {
  const P = g.attributes.position, T = g.attributes.uv, I = g.index, rep = new Map(), to = new Uint16Array(P.count), out = [];
  for (let i = 0; i < P.count; i++) {
    const head = P.getY(i) > 1.42 ? 0.6 : 1, c = cell * head;
    const key = `${Math.floor(P.getX(i) / c)},${Math.floor(P.getY(i) / c)},${Math.floor(P.getZ(i) / c)},${Math.floor(T.getX(i) * 7)},${Math.floor(T.getY(i) * 7)}`;
    if (!rep.has(key)) rep.set(key, i); to[i] = rep.get(key);
  }
  for (let i = 0; i < I.count; i += 3) { const a = to[I.getX(i)], b = to[I.getX(i + 1)], c = to[I.getX(i + 2)]; if (a !== b && b !== c && a !== c) out.push(a, b, c); }
  const f = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) f.setAttribute(k, g.attributes[k]);
  f.setIndex(new THREE.BufferAttribute(new Uint16Array(out), 1)); f.boundingSphere = g.boundingSphere; f.boundingBox = g.boundingBox;
  return f;
}

// ---------------------------------------------------------------- how a body looks
// rot: how far gone (0 alive, 1 long dead on its feet). dirt: weather and years. tint: cloth.
// Everyone cast from the same model wears one material; what differs is read off the body.
const WEAR = new Map();

// Hair is lit along the strand and not across it: a cylinder thinner than a pixel throws the sun
// back in a ring. One ring is off its surface and has the sun's colour, a wider one has been
// through the hair and has the hair's. `relief` is what tools/hair.py stored: how far a point
// leans across its strand, and which way the strand runs, as twice the angle.
const SUN = normalize(vec3(-160, 76, 95));
function combed(relief, colour, only, stray) {
  const w = mix(normalize(relief.gb.mul(2).sub(1)), vec2(-1, 0.001), stray).toVar(), cx = float(1).add(w.x).mul(0.5).max(0).sqrt(), cy = float(1).sub(w.x).mul(0.5).max(0).sqrt().mul(select(w.y.lessThan(0), float(-1), float(1)));
  const px = dFdx(positionView), py = dFdy(positionView), a = dFdx(uv()), b = dFdy(uv()), turn = select(a.x.mul(b.y).lessThan(a.y.mul(b.x)), float(-1), float(1));
  const U = px.mul(b.y).sub(py.mul(a.y)).mul(turn), V = py.mul(a.x).sub(px.mul(b.x)).mul(turn), eye = normalize(positionView).negate().toVar(), S = normalize(mix(normalView, eye, stray)).toVar();
  const along = U.mul(cx).add(V.mul(cy)).toVar(), T = normalize(along.sub(S.mul(dot(along, S))).add(vec3(0, 1e-6, 0))).toVar(), across = normalize(U.mul(cy.negate()).add(V.mul(cx)).add(vec3(1e-6, 0, 0))), lean = relief.r.mul(2).sub(1).mul(float(1).sub(stray)).toVar();
  const N = normalize(S.add(across.mul(lean.mul(1.1)))).toVar(), L = cameraViewMatrix.mul(vec4(SUN, 0)).xyz.toVar(), up = cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz;
  const ring = (l, shift, tight) => { const t = normalize(T.add(S.mul(shift))), h = normalize(l.add(eye)), d = dot(t, h).toVar(); return pow(float(1).sub(d.mul(d)).max(0).sqrt(), tight).mul(smoothstep(-1, 0, d)); };
  const lit = sunAt(positionWorld, vec3(0, 1, 0)).mul(float(1).sub(overcast)).mul(smoothstep(-0.25, 0.55, dot(S, L))).toVar(), wander = lean.mul(0.16);
  const sun = vec3(1.0, 0.80, 0.56).mul(ring(L, wander.sub(0.07), 110).mul(0.10)).add(colour.mul(vec3(1.0, 0.76, 0.5)).mul(ring(L, wander.add(0.11), 16)).mul(1.5)).mul(lit);
  const sky = vec3(0.62, 0.72, 0.86).mul(ring(up, wander, 26).mul(0.045)).add(colour.mul(ring(up, wander.add(0.1), 9)).mul(0.22)).mul(skySeen(positionWorld, normalize(normalWorldGeometry)));
  return { N, shine: sun.add(sky).mul(only) };
}

// The streaks of a cropped head, and the way light falls across them, for bodies that brought no combed hair.
function cropped(id, strands) {
  if (strands || !DATA[id].meta.hair) return null; const H = DATA[id].meta.bones.find((b) => b.name === 'head').at, d = positionGeometry.sub(vec3(0, H[1] + 0.105, H[2] + 0.005)), back = vec3(d.x, d.y.mul(0.9).sub(d.z.mul(0.44)), d.z.mul(0.9).add(d.y.mul(0.44)));
  const round = atan(back.x, back.z).div(6.28318), down = back.y.div(back.length()), near = smoothstep(9, 3, positionView.length()), at = (u, v) => texture(NOISE, vec2(round.mul(u), down.mul(v)));
  const lock = mix(float(0.5), smoothstep(0.33, 0.67, at(3, 0.09).r.mul(0.42).add(at(8, 0.2).g.mul(0.58))), near).toVar();
  const bent = (off) => { const px = dFdx(positionView).toVar(), py = dFdy(positionView).toVar(), N = normalView.toVar(), a = cross(py, N), b = cross(N, px), det = dot(px, a).toVar(), h = lock.mul(float(1).sub(off)).mul(0.0030); return normalize(det.abs().mul(N).sub(a.mul(dFdx(h)).add(b.mul(dFdy(h))).mul(sign(det)))); };
  return { lock, bent };
}

// What hangs free of the head: `sway` says how far along the tail a point is and which lock it
// belongs to. The swing itself is worked out once a frame, in Body._hair.
function swinging(own) {
  const S = own('swing', new THREE.Vector4()), S0 = own('swung', new THREE.Vector4()), at = attribute('sway', 'vec2');
  const hang = (P, s, W) => { const w = at.x, k = w.mul(w).mul(0.6).add(w.mul(0.4)), t = W.x.mul(6), lock = at.y.mul(6.283), a = s.w.mul(w); return P.add(s.xyz.mul(k)).add(vec3(sin(t.add(lock).add(P.y.mul(19))).mul(a), 0, sin(t.mul(1.3).add(lock.mul(2)).add(P.y.mul(15))).mul(a).mul(0.7))); };
  // a single hair is thinner than a point of the picture and would come and go as dots: drawn a
  // point wide it is a line, and from further off than a few steps it is left out
  const wide = () => { const far = modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz.sub(cameraPosition).length().toVar(), point = far.div(cameraProjectionMatrix.element(1).y.abs().mul(screenSize.y)); return step(1.5, at.y).mul(select(far.lessThan(4.5).and(calm.greaterThan(0.6)), clamp(point.mul(0.95).sub(0.0003), 0, 0.0011), float(-0.0004))); };
  return Fn((builder) => { const more = normalLocal.mul(wide()).toVar(), P = positionLocal.toVar(); if (builder.needsPreviousData()) positionPrevious.assign(hang(positionPrevious.add(more), S0, was)); return hang(P.add(more), S, now); })();
}

function dress(id) {
  if (WEAR.has(id)) return WEAR.get(id);
  const m = new THREE.MeshStandardNodeMaterial(), { tail, meta: { strands } } = DATA[id]; m.name = `body ${id}`;
  const D = texture(tex(`people/${id}_d`, true)), uvw = uv();
  const own = (k, v) => uniform(v).onObjectUpdate(({ object }) => object.userData.look?.[k]);
  const U = { rot: own('rot', 0), dirt: own('dirt', 0.4), blood: own('blood', 0), seed: own('seed', 0), tint: own('tint', new THREE.Color('#ffffff')), thin: own('thin', 0) };
  const left = step(uvw.x, 0.5), high = step(uvw.y, 0.5);
  const skin = left.mul(high), hair = left.mul(float(1).sub(high));
  // the eyes have a corner of the atlas to themselves
  const eye = step(0.5, uvw.x).mul(step(uvw.x, 0.625)).mul(step(0.75, uvw.y)).mul(step(uvw.y, 0.875)), cloth = float(1).sub(left).mul(float(1).sub(eye));
  const P = positionGeometry.add(vec3(U.seed.mul(3.1), 0, U.seed.mul(1.7)));
  const n1 = texture(NOISE, vec2(P.x.add(P.z), P.y).div(0.9)), n2 = texture(NOISE, vec2(P.x.sub(P.z), P.y).div(0.23)), n3 = texture(NOISE, uvw.mul(9).add(U.seed));
  let c = D.rgb;
  // the living have blood under the skin; these have not
  const lum = dot(c, vec3(0.3, 0.59, 0.11));
  const dead = mix(vec3(0.20, 0.215, 0.17), vec3(0.36, 0.35, 0.285), lum.mul(1.6)).mul(lum.mul(1.25).add(0.10));
  const veins = smoothstep(0.075, 0.0, n3.r.sub(0.5).abs()).mul(smoothstep(0.35, 0.7, n1.g));
  // bruised where it pools, and rust-coloured where the growth has begun under it
  const pooled = mix(dead, vec3(0.085, 0.052, 0.066), smoothstep(0.42, 0.7, n1.r.mul(0.6).add(n2.r.mul(0.4))).mul(0.62));
  const bloom = smoothstep(0.44, 0.62, n2.a.mul(0.55).add(n1.b.mul(0.45)).add(smoothstep(1.2, 1.6, positionGeometry.y).mul(0.16))).mul(smoothstep(0.7, 1.35, positionGeometry.y));
  const sick = mix(mix(mix(c, pooled, 0.9), vec3(0.05, 0.036, 0.046), veins.mul(0.7)), vec3(0.17, 0.092, 0.040).mul(n3.g.mul(1.1).add(0.45)), bloom.mul(0.75)).mul(mix(float(1), float(0.45), smoothstep(0.6, 0.85, n2.b)));
  // weathered: ruddy where the blood is near, sallow elsewhere, and never quite clean
  const ruddy = c.mul(vec3(0.86, 0.72, 0.60)).mul(mix(vec3(1.05, 0.93, 0.88), vec3(0.93, 0.99, 0.97), smoothstep(0.35, 0.65, n2.g))).mul(mix(float(0.88), float(1.08), n3.b));
  c = mix(c, mix(ruddy, ruddy.mul(vec3(0.62, 0.55, 0.47)), smoothstep(0.52, 0.72, n2.r.mul(0.6).add(n3.r.mul(0.4))).mul(U.dirt)), skin.mul(float(1).sub(U.rot)));
  c = mix(c, sick, U.rot.mul(skin));
  // the thread of what they wear, from a scanned weave: seen close to, gone a few steps off
  const weave = texture(tex('canvas'), uvw.mul(17)).toVar(), worn = cloth.mul(smoothstep(6, 2, positionView.length())).toVar();
  c = mix(c, c.mul(weave.b.sub(0.5).mul(1.5).add(1.02)), worn);
  // eight years of rain take the dye out of anything
  c = mix(c, mix(c, vec3(lum), U.rot.mul(0.62)).mul(U.tint), cloth);
  // living eyes are wet, and brighter than the socket they sit in; the others have clouded over
  const sat = smoothstep(0.12, 0.42, c.r.sub(c.b));
  // the scan's iris is a deep red: the colour goes, its pattern stays, and it comes out hazel brown
  const alive = mix(c.mul(1.25), vec3(0.72, 0.40, 0.17).mul(c.r).mul(1.15).add(vec3(0.006, 0.004, 0.002)), smoothstep(0.015, 0.06, c.r.sub(c.b))), clouded = mix(c.mul(vec3(0.62, 0.40, 0.33)), vec3(0.36, 0.37, 0.33), sat.mul(0.8));
  c = mix(c, mix(alive, clouded, U.rot), eye);
  // Cropped heads were cast smooth, like a cap. Hair grows out from the crown: streaks that run down from it, some
  // darker than others, each with a side to it; and on the dead it has come out in handfuls.
  const crown = cropped(id, strands), shorn = crown ? smoothstep(0.50, 0.57, n2.r.mul(0.5).add(n1.g.mul(0.5)).add(n3.b.sub(0.5).mul(0.16))).mul(U.rot).mul(hair).toVar() : float(0);
  if (crown) c = mix(c.mul(mix(float(1), crown.lock.mul(1.25).add(0.38), hair)), dead.add(vec3(0.10, 0.085, 0.065)).mul(mix(vec3(1), vec3(0.62, 0.40, 0.33), smoothstep(0.4, 0.7, n3.r))).mul(0.62), shorn);
  // mud climbs from the hem; damp and soot settle in patches
  const mud = smoothstep(0.95, 0.05, P.y.add(n1.r.mul(0.7)).sub(0.2)).mul(0.8).add(smoothstep(0.5, 0.8, n1.b).mul(0.7)).mul(U.dirt).min(1).mul(float(1).sub(eye));
  c = mix(c, vec3(0.085, 0.068, 0.048).mul(n2.g.mul(0.8).add(0.6)), mud.mul(mix(float(0.45), float(0.88), cloth)));
  const gore = smoothstep(0.66, 0.78, n1.a.mul(0.55).add(n2.a.mul(0.45)).add(smoothstep(0.9, 1.5, P.y).mul(0.1))).mul(U.blood).mul(float(1).sub(eye));
  c = mix(c, vec3(0.052, 0.014, 0.009), gore.mul(0.82).mul(float(1).sub(hair.mul(0.8))));
  m.colorNode = c;
  // a hair is thinner than a pixel: where it ends, and in the brows, each pixel is there some of
  // the time, and the frames blend that into an edge that is soft instead of a cut-out
  const brow = step(0.625, uvw.x).mul(step(uvw.x, 0.75)).mul(step(0.75, uvw.y)).mul(step(uvw.y, 0.875));
  m.opacityNode = D.a.add(interleavedGradientNoise(screenCoordinate.xy.add(thread.mul(5.588238))).sub(0.5).mul(0.86).mul(fray).mul(hair.add(brow)));
  m.alphaTest = 0.45;
  // somebody standing right in front of the lens is let through, grain by grain; their shadow stays (follow.js)
  m.maskNode = U.thin.lessThan(interleavedGradientNoise(screenCoordinate.xy.add(thread.mul(5.588238))).mul(0.98).add(0.01)); m.maskShadowNode = bool(true);
  m.roughnessNode = mix(mix(mix(mix(float(0.86), mix(float(0.44), float(0.66), n3.g), skin), float(strands ? 0.8 : 0.9), hair), float(0.34), gore.mul(0.8)), mix(float(0.09), float(0.3), U.rot), eye);
  const lid = c.mul(eye).mul(mix(float(0.10), float(0.05), U.rot));      // the light that gets in under a lid
  m.emissiveNode = lid;
  m.metalnessNode = float(0);
  const relief = texture(tex(`people/${id}_n`)); m.normalNode = normalMap(vec3(relief.xy.add(weave.rg.sub(0.5).mul(worn).mul(0.55)), relief.z), vec2(1, 1));
  if (crown) m.normalNode = normalize(mix(m.normalNode, crown.bent(shorn), hair));      // (mixed, not chosen: a branch would keep what they share to itself)
  if (strands) {
    const stray = step(1.5, attribute('sway', 'vec2').y); m.colorNode = c = mix(c, c.mul(1.5), stray);      // one hair alone lets the light through
    const { N, shine } = combed(relief, c, hair, stray); m.normalNode = select(hair.greaterThan(0.5), N, m.normalNode); m.emissiveNode = lid.add(shine.mul(hair));
  }
  if (tail) m.positionNode = swinging(own);
  if (DATA[id].eyes) looking(m, DATA[id].eyes, own('gaze', new THREE.Vector4()), crown ? U.rot.mul(hair).mul(fract(U.seed.mul(7.31)).mul(0.0065).add(0.0025)).mul(DATA[id].g.attributes.sway ? step(attribute('sway', 'vec2').y, 1.5) : 1) : null);
  m.aoNode = skySeen(positionWorld, normalize(normalWorldGeometry));
  m.side = THREE.DoubleSide;               // hair and hems are single sheets
  WEAR.set(id, m);
  return m;
}

// ---------------------------------------------------------------- how a body moves
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _e = new THREE.Euler();
// how far each joint is from the outside of the body, lying down
const THICK = { hips: 0.11, chest: 0.11, head: 0.07, shin: 0.06, foot: 0.075, fore: 0.02, arm: 0.05 };
const ONE = poseBuffer(), TWO = poseBuffer(), NONE = poseBuffer(), WAY = ['thigh', 'shin', 'foot', 'toe'], LIMB = ['clav', 'arm', 'fore', 'hand', 'grip', 'tips', 'thumb'], _w = new THREE.Quaternion(), v3 = () => new THREE.Vector3(), _u = v3(), _v = v3(), _g = v3(), _n = v3(), _t = v3(), _j0 = v3(), _j1 = v3(), _j2 = v3(), _j3 = v3(), DOWN = new THREE.Vector3(0, -1, 0);
const FEET = { L: { hip: v3(), knee: v3(), ankle: v3(), ball: v3() }, R: { hip: v3(), knee: v3(), ankle: v3(), ball: v3() } };
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => k * k * (3 - 2 * k);

export class Body {
  constructor(id, look = {}) {
    const { g, meta, far } = DATA[id];
    this.meta = meta; this.full = g; this.far = far;
    this.group = new THREE.Group();
    this.bones = {};
    const list = meta.bones.map((b) => { const o = new THREE.Bone(); o.name = b.name; this.bones[b.name] = o; return o; });
    meta.bones.forEach((b, i) => {
      const a = b.parent >= 0 ? meta.bones[b.parent].at : [0, 0, 0];
      list[i].position.set(b.at[0] - a[0], b.at[1] - a[1], b.at[2] - a[2]);
      if (b.parent >= 0) list[b.parent].add(list[i]);
    });
    this.hipY = list[0].position.y; this.hipZ = list[0].position.z;
    const { rot = 0, dirt = 0.4, tint = '#ffffff', seed = 0, blood = 0 } = look;
    const mesh = this.mesh = new THREE.SkinnedMesh(g, dress(id));
    mesh.userData.look = { rot, dirt, blood, seed, thin: 0, tint: new THREE.Color(tint), swing: new THREE.Vector4(), swung: new THREE.Vector4(), gaze: new THREE.Vector4() };
    this.eyes = DATA[id].eyes ? new Eyes(DATA[id].eyes, seed) : null; this.regard = null;      // regard: a point to look at
    this.tail = DATA[id].tail; this.lock0 = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, sx: 0, sz: 0, ux: 0, uz: 0, on: false };
    mesh.add(list[0]);
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(list));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 1.7);
    this.group.add(mesh);
    // the angle each arm has to drop from the way it was modelled to hang at the side
    const at = Object.fromEntries(meta.bones.map((b) => [b.name, b.at]));
    this.drop = { L: this._down(at['arm.L'], at['fore.L']), R: this._down(at['arm.R'], at['fore.R']) };
    this.dropF = { L: this._down(at['fore.L'], at['hand.L']), R: this._down(at['fore.R'], at['hand.R']) };
    // the forearms were modelled a little forward; hanging loose, they are not
    const f = (S) => Math.atan2(at[`hand.${S}`][2] - at[`fore.${S}`][2], Math.hypot(at[`hand.${S}`][0] - at[`fore.${S}`][0], at[`hand.${S}`][1] - at[`fore.${S}`][1]));
    this.hang = { L: f('L'), R: f('R') };
    this.leg = at['thigh.L'][1] - at['foot.L'][1];
    this.v = 0;
    this.fit = fit(at); this.at = at; this.buf = poseBuffer(); this.gait = {}; this.low = {}; this.over = [];
    this.way = 0;                           // where the feet are going, seen from where the chest is facing
    this.tilt = { x: 0, z: 0 };             // leaning into it
    this.duck = 0; this.up = { L: false, R: false }; this.onStep = null; this.terrain = null; this.rise = { L: 0, R: 0, hips: 0 }; this.lock = { L: { on: false, spent: false, x: 0, z: 0, ox: 0, oz: 0, px: 0, pz: 0, pace: 0 }, R: { on: false, spent: false, x: 0, z: 0, ox: 0, oz: 0, px: 0, pz: 0, pace: 0 } };   // (x, z) => height of the ground, for whoever is near enough to be looked at
    this.turn = {};                         // each bone's rotation in the body's own space
    for (const b of meta.bones) this.turn[b.name] = new THREE.Quaternion();
    this.s = { phase: Math.random() * 6, amp: 0, run: 0, lunge: 0, reach: 0, crouch: 0, flinch: 0, fall: 0, look: 0, nod: 0, aim: 0, sit: 0, t: Math.random() * 50 };
    this.gone = null;                       // 'L' or 'R' for a lost arm
    this.kind = look.kind || 'alive';
    this.quirk = { lean: 0, limp: 0, head: 0, ...look.quirk };
    this.pose(0);
  }

  // (a ghost drawn over the body follows whichever is showing)
  // full detail up close, the light version down the street (with some give, so it never dithers)
  detail(d) { const m = this.mesh, want = d > (m.geometry === this.far ? 17 : 20) ? this.far : this.full; if (m.geometry !== want) { m.geometry = want; if (this.ghost) this.ghost.geometry = want; } }

  _down(a, b) { const x = b[0] - a[0], y = b[1] - a[1]; return -Math.PI / 2 - Math.atan2(y, x); }

  // set a bone's rotation in body space; children are then free to be set the same way
  set(name, q) { this.turn[name].copy(q); }
  euler(name, x, y, z, order = 'YXZ') { this.turn[name].setFromEuler(_e.set(x, y, z, order)); }

  // On a seat whose top is `at.top` over the ground at `at`: legs down, hands in the lap, looking `look` to the side.
  sat(at, dt, look = 0) {
    const s = this.s; s.sit = s.chair = 1; s.amp = s.run = s.crouch = 0; s.look += (look - s.look) * (1 - Math.exp(-dt * 2.2)); this.top = at.top + 0.085;
    this.group.position.set(at.x, at.y, at.z); this.group.rotation.y = at.yaw + Math.PI; this.pose(dt);
  }
  getUp() { this.s.sit = this.s.chair = 0; this.top = null; this.s.look = 0; }

  // Sitting, kneeling, lying against a wall: poses made for one place in the story.
  _posed() {
    const s = this.s, dead = this.kind === 'infected' || this.kind === 'eco', b = this.bones;
    const ph = s.phase, a = s.amp, run = s.run, br = Math.sin(s.t * (dead ? 2.3 : 1.5)) * (dead ? 1.6 : 1);
    const lean = this.quirk.lean, limp = this.quirk.limp;
    const L = Math.sin(ph), C = Math.cos(ph);

    // ---- trunk. Weight goes over the standing foot; shoulders turn against the hips.
    const crouch = s.crouch, bend = lerp(0.03 + (dead ? 0.16 : 0), 0.34, run * a) + crouch * 0.5 + s.lunge * 0.42 - (s.sit || 0) * (s.chair ? -0.07 : 0.42);
    const sway = C * 0.05 * a * (dead ? 2.1 : 1), yaw = L * 0.13 * a;
    const jerk = dead ? Math.sin(s.t * 7.1) * Math.sin(s.t * 1.3) * 0.05 : 0;
    this.euler('hips', bend * 0.22, yaw, sway * 0.6 + lean * 0.4);
    this.euler('spine', bend * 0.6 + br * 0.006, yaw * 0.2, -sway * 0.3 + lean * 0.8);
    this.euler('chest', bend * 1.0 + br * 0.013 - s.flinch * 0.5, -yaw * 0.9 + s.look * 0.25 + jerk, lean + sway * 0.3);
    const up = dead ? 0.55 : 0.12;                       // chin off the chest, eyes on what it wants
    this.euler('neck', bend * up + s.nod * 0.4 - s.flinch * 0.3, -yaw * 0.4 + s.look * 0.6 + jerk, lean * 0.4 + this.quirk.head * 0.5);
    this.euler('head', bend * up * 0.5 + s.nod - s.flinch * 0.5 + (dead ? 0.03 : 0), s.look + jerk * 2, this.quirk.head + sway * 0.4);
    const gape = dead ? 0.07 + 0.05 * Math.max(0, br) + s.lunge * 0.3 : s.jaw || 0;
    _q.setFromAxisAngle(X, gape); this.turn.jaw.copy(this.turn.head).multiply(_q);

    // ---- arms
    for (const S of ['L', 'R']) {
      const sg = S === 'L' ? 1 : -1, sw = sg * L * a;
      let fwd = dead ? -0.12 : 0, el = lerp(dead ? 0.22 : 0.0, 0.95, run * a), out = 0.09;
      let f = fwd + sw * lerp(0.36, 0.7, run);
      el += Math.max(0, -sw) * 0.22 - this.hang[S] * 0.7;
      const reach = Math.max(s.reach, s.lunge);         // hands up for you
      f = lerp(f, -1.42 + sg * 0.12 + Math.sin(s.t * 3.1 + sg) * 0.07, reach);
      el = lerp(el, 0.42 + Math.sin(s.t * 2.3 + sg * 2) * 0.1 - s.lunge * 0.2, reach);
      out = lerp(out, 0.02 - s.lunge * 0.12, reach);
      if (s.aim > 0) { f = lerp(f, S === 'R' ? -1.36 : -1.24, s.aim); el = lerp(el, S === 'R' ? 0.12 : 0.42, s.aim); out = lerp(out, S === 'R' ? -0.16 : -0.42, s.aim); }
      if (s.chair) { f = -0.20 - 0.05 * sg; el = 0.22 + 0.08 * sg; out = -0.02; } else if (s.sit) { f = lerp(f, S === 'R' ? -0.15 : -0.5, s.sit); el = lerp(el, S === 'R' ? 0.55 : 1.1, s.sit); }
      const lower = this.drop[S] + 0, side = sg * out;
      _p.copy(this.turn.chest);
      this.turn[`clav.${S}`].copy(_p).multiply(_q.setFromAxisAngle(Z, -sg * reach * 0.12 + sg * br * 0.008));
      // drop the arm to the side, then swing it from the shoulder
      _q.setFromAxisAngle(X, f - bend * 0.8 * (1 - reach * 0.4));
      this.turn[`arm.${S}`].copy(_p).multiply(_q).multiply(_p.setFromAxisAngle(Z, lower + side));
      _p.copy(this.turn.chest);
      _q.setFromAxisAngle(X, f - el - bend * 0.8 * (1 - reach * 0.4));
      this.turn[`fore.${S}`].copy(_p).multiply(_q).multiply(_p.setFromAxisAngle(Z, this.dropF[S] + side * 0.5));
      const wrist = dead ? lerp(0.35, -0.35, reach) : 0.05;
      this.turn[`hand.${S}`].copy(this.turn[`fore.${S}`]).multiply(_q.setFromAxisAngle(Z, sg * wrist * -0.4));
      const curl = lerp(dead ? 0.55 : 0.4, dead ? 0.75 : 0.3, reach) + s.aim * 0.9;
      this.turn[`grip.${S}`].copy(this.turn[`hand.${S}`]).multiply(_q.setFromAxisAngle(Z, -sg * curl * 0.7));
      this.turn[`tips.${S}`].copy(this.turn[`grip.${S}`]).multiply(_q.setFromAxisAngle(Z, -sg * curl));
      this.turn[`thumb.${S}`].copy(this.turn[`hand.${S}`]);
    }

    // ---- legs: swing from the hip, and the knee folds only on the way forward
    const sink = crouch * 0.95;
    let low = 0;
    for (const S of ['L', 'R']) {
      const sg = S === 'L' ? 1 : -1, p = ph + (sg > 0 ? 0 : Math.PI), l = Math.sin(p), c = Math.cos(p);
      const lame = 1 - (S === 'L' ? limp : 0) * 0.55;
      const stride = lerp(0.44, 0.66, run) * a * lame;
      let hip = -l * stride - (run * a) * 0.16, knee = Math.max(0, c) * lerp(0.95, 1.75, run) * a * lame + 0.05 + run * a * 0.25;
      hip -= sink; knee += sink * 1.9;
      if (s.chair) { hip = -1.42 - 0.05 * sg; knee = 1.38 + 0.16 * sg; } else if (s.sit) { hip = lerp(hip, S === 'L' ? -2.2 : -1.5, s.sit); knee = lerp(knee, S === 'L' ? 1.95 : 0.15, s.sit); }
      const spread = -sg * (0.03 + crouch * 0.1);
      this.euler(`thigh.${S}`, hip, yaw * 0.4, spread);
      this.euler(`shin.${S}`, hip + knee, yaw * 0.4, spread * 0.4);
      const roll = l > 0 ? -0.22 * l * a : Math.max(0, -l) * 0.5 * a;     // heel first, off the toe
      const flat = (hip + knee) * 0.16 + roll;
      this.euler(`foot.${S}`, flat, -sg * 0.06, 0);
      this.euler(`toe.${S}`, Math.min(0, flat) * 0.4, -sg * 0.06, 0);
      const len = this.leg * 0.5, y = Math.cos(hip) * len + Math.cos(hip + knee) * len;
      low = Math.max(low, y);
    }
    // the hips ride at the height that keeps the lower foot on the ground
    const h = this.bones.hips;
    h.position.y = this.hipY - (this.leg - low);
    h.position.z = this.hipZ + (dead ? 0 : 0) - crouch * 0.12;
    h.position.x = C * 0.025 * a;
  }

  // Standing about: the weight goes from one leg to the other, the arms hang, and the breath comes. After a run it comes
  // fast and from the shoulders, and takes a while to go. `effort`: how spent, 0 to 1.
  _waits(dt, a, low) {
    const s = this.s, E = this.effort || 0, k = this.puff = (this.puff || 0) + (E - (this.puff || 0)) * (1 - Math.exp(-dt * (E > (this.puff || 0) ? 1.6 : 0.42))); this.lung = (this.lung ?? this.quirk.head * 40) + dt * (1.5 + 4.6 * k);
    const br = Math.sin(this.lung), up = Math.max(0, br), deep = 0.35 + 2.1 * k, still = (1 - a) * (1 - low) * (1 - s.aim) * (s.sit > 0.01 || s.fall > 0 ? 0 : 1), calm = still * (1 - Math.min(1, this.over.reduce((n, o) => Math.max(n, o.k), 0)));
    this._add('chest', (-0.022 * br - 0.012) * deep, 0, 0); this._add('neck', 0.012 * br * deep, 0, 0); this._add('head', 0.010 * br * deep + 0.05 * k * still, 0, 0); this._add('spine', 0.075 * k * still, 0, 0);
    this._add('clav.L', 0, 0, 0.016 * up * deep); this._add('clav.R', 0, 0, -0.016 * up * deep); if (!s.jaw) s.gasp = 0.05 * k + 0.05 * k * up; else s.gasp = 0;
    this.idleT = still > 0.9 ? (this.idleT || 0) + dt : 0; if (!this.idleT) this.leans = 0; else if (this.idleT > (this.next || 2.5)) { this.leans = this.leans > 0 ? -1 : 1; this.next = this.idleT + 5 + 5 * Math.abs(Math.sin(s.t * 1.7)); }
    this.rest = (this.rest || 0) + ((this.leans || 0) * still - (this.rest || 0)) * (1 - Math.exp(-dt * 1.7)); const r = this.rest; if (Math.abs(r) > 0.005) { this._add('hips', 0, 0, 0.045 * r); this._add('spine', 0, 0.03 * r, -0.05 * r); this._add('chest', 0, 0.03 * r, -0.02 * r); this._add('head', 0, 0, 0.025 * r); }
    this.shift = 0.030 * r; if (calm > 0.01) for (const [S, d] of [['L', -1], ['R', 1]]) { this._add(`arm.${S}`, 0, 0, d * 0.085 * calm); this._add(`fore.${S}`, 0, 0, d * 0.03 * calm); }
    // an empty hand is not a fist
    for (const S of ['L', 'R']) if (S === 'L' ? this.empty : this.empty === 2) { const o = this.open ||= { L: 0, R: 0 }, w = this.over.some((q) => q.k > 0.3 && q.only !== LEGS) || s.aim > 0.1 || s.flinch > 0.1 ? 0 : 1; o[S] += (w - o[S]) * (1 - Math.exp(-dt * 7)); const T = this.turn; T[`grip.${S}`].slerp(T[`hand.${S}`], 0.62 * o[S]); T[`tips.${S}`].slerp(T[`grip.${S}`], 0.55 * o[S]); T[`thumb.${S}`].slerp(T[`hand.${S}`], 0.25 * o[S]); }
  }

  // for a portrait: the same breath and the same leg, every time
  hush() { Object.assign(this, { puff: 0, lung: 0, rest: 0, shift: 0, leans: 0, idleT: 0, next: 0, open: { L: 1, R: 1 } }); }

  pose(dt) {
    const s = this.s; s.t += dt;
    if (this.doll) { this.doll.step(dt); this._apply(); return; }        // nobody is moving it any more
    if (s.sit > 0.01 || s.fall > 0.3) this._posed(); else this._moved(dt);
    const h = this.bones.hips;
    // ---- going down: the knees give, then the body follows
    if (s.fall > 0) this._fall(s.fall);
    if (s.fall > 0 || s.sit > 0) {
      const floor = this._lowest();
      h.position.y = s.chair && this.top ? Math.max(-floor, this.top) : -floor;
      if (s.fall > 0) this._restArms(floor, ease(Math.max(0, Math.min(1, (s.fall - 0.35) / 0.5))));
    }
    this._apply(); this._hair(dt);
    if (this.eyes && this.mesh.geometry !== this.far) { const L = this.mesh.userData.look, on = this.regard || (Body.seen && Body.hero !== this && Body.seen.distanceToSquared(this.group.position) < 81 ? Body.seen : null); this.eyes.step(dt, L.gaze, this.bones.head, on, L.rot > 0.5, s.fall > 0.2); }
  }

  _moved(dt) {
    const s = this.s, dead = this.kind === 'infected' || this.kind === 'eco', kind = dead ? 'dead' : 'alive', P = this.buf, T = this.turn, a = s.amp, u = s.phase / 6.283185, G = this.gait;
    // ---- standing or going, upright or low
    sample(P, STILL[kind], s.t / clip(STILL[kind]).len);
    if (!dead) blend(P, NONE, 0.72, LEGS);        // recorded braced for a fight; people wait with their feet under them
    if (a > 0.01) {
      gait(kind, this.v, this, G); sample(ONE, G.a, u);
      if (G.w > 0.01) { sample(TWO, G.b, u); if (dead && G.a === 'zwalk') { blend(TWO, ONE, G.w); blend(ONE, TWO, 1); blend(ONE, sample(TWO, 'zwalk', u), 0.7, TRUNK); } else blend(ONE, TWO, G.w); }
      if (dead && G.a !== 'zwalk') blend(ONE, sample(TWO, 'zwalk', u), 0.7 - 0.25 * G.w, TRUNK);      // legs that still know how to run, under a body that has forgotten
      stretch(ONE, G.a, G.b, G.w, G.long); blend(P, ONE, a);
    }
    this.duck = 0; if (s.crouch > 0.01) {
      sample(TWO, 'crouch', s.t / clip('crouch').len);
      const L = this.low; if (a > 0.01) { gait('low', this.v, this, L); if (L.w < 0.99) { sample(ONE, 'creep', u); stretch(ONE, 'creep', 'creep', 0, Math.min(1.4, L.long)); blend(TWO, ONE, a * (1 - L.w)); } if (L.w > 0.01) { sample(ONE, 'jog', u); stretch(ONE, 'jog', 'jog', 0, L.long); blend(TWO, ONE, a * L.w, LEGS); blend(TWO, ONE, a * L.w * 0.45, ARMS); } }
      this.duck = s.crouch * a * L.w * 0.19 * this.leg / 0.83;       // running low: the stride of a jog, under hips held down
      blend(P, TWO, s.crouch * 0.86);
    }
    // ---- what the rest of the body is doing meanwhile
    if (s.aim > 0.01) blend(P, sample(ONE, 'aim', 1), s.aim, UPPER);
    // (recorded over metres of floor, some of them: `step`, where there is one, is how far the body really goes)
    for (const o of this.over) if (o.k > 0.005) { sample(ONE, o.name, o.u); if (o.step !== undefined) { ONE[0] *= 0.5; ONE[2] = o.step / this.leg; } if (o.only && !o.whole) follow(ONE); if (o.way) lay(P, ONE, o.k, o.only, o.way); else blend(P, ONE, o.k, o.only); }
    // a blow takes a few frames to go through somebody
    const hurt = this.hurt = s.flinch > 0.01 || this.hurt > 0.01 ? (this.hurt || 0) + (s.flinch - (this.hurt || 0)) * (1 - Math.exp(-dt * 38)) : 0;
    if (hurt > 0.01) blend(P, sample(ONE, 'hitChest', 0.25 + (1 - s.flinch) * 0.75), Math.min(1, hurt * (this.jolt ? 0.9 : 1.6)), TRUNK);
    for (const b of MOVED) { const q = AT[b]; T[b].set(P[q], P[q + 1], P[q + 2], P[q + 3]).multiply(this.fit[b]); }
    // the feet go one way while the chest looks another
    if (Math.abs(this.way) > 0.01) { _w.setFromAxisAngle(Y, this.way); for (const S of ['L', 'R']) for (const b of WAY) T[`${b}.${S}`].premultiply(_w); T.hips.premultiply(_w.setFromAxisAngle(Y, this.way * 0.55)); T.spine.premultiply(_w.setFromAxisAngle(Y, this.way * 0.25)); }

    // ---- what is this body's own
    const br = Math.sin(s.t * (dead ? 2.3 : 1.5)), jerk = dead ? Math.sin(s.t * 7.1) * Math.sin(s.t * 1.3) * 0.07 : 0, { lean, limp, head } = this.quirk, bend = s.lunge * 0.42;
    this._add('spine', bend * 0.5, 0, lean * 0.5); this._add('chest', bend * 0.9, s.look * 0.18 + jerk, lean * 0.9);
    this._add('neck', bend * 0.4 + s.nod * 0.4, s.look * 0.5 + jerk, lean * 0.4 + head * 0.5); this._add('head', bend * 0.2 + s.nod, s.look + jerk * 2, head);
    const low = dead ? 0 : s.crouch * (1 - s.aim); if (low > 0.01) { this._add('spine', -0.16 * low, 0, 0); this._add('chest', -0.34 * low, 0, 0); this._add('neck', -0.26 * low, 0, 0); this._add('head', -0.12 * low, 0, 0); for (const S of ['L', 'R']) for (const b of LIMB) this._add(`${b}.${S}`, -0.30 * low, 0, 0); }
    // struck: away from the blow, and most of all the part it landed on
    const J = this.jolt; if (J && hurt > 0.01) {
      const f = hurt * (J.k ?? 1), hd = J.part === 'head' ? 1 : 0.25, arm = J.part === 'arm' ? J.side * 0.5 : 0; this._add('spine', J.z * 0.16 * f, 0, -J.x * 0.16 * f); this._add('chest', J.z * 0.36 * f, (arm + J.x * 0.22) * f, -J.x * 0.34 * f); this._add('neck', J.z * (0.36 + hd * 0.3) * f, J.x * 0.3 * f, -J.x * 0.4 * f); this._add('head', J.z * (0.36 + hd * 0.6) * f, J.x * 0.5 * f, -J.x * (0.4 + hd * 0.4) * f);
      if (J.part === 'leg') { this.duck = Math.max(this.duck, 0.2 * f); this._add('hips', 0.1 * f, 0, J.side * 0.14 * f); }
    }
    // At a run the pelvis turns with the leg that is going forward, and the back comes up out of the lean the
    // recording has: it was made over a few metres of floor, by people still gathering speed.
    const fast = dead ? 0 : a * Math.max(0, Math.min(1, (this.v - 2.8) / 2.6)) * (1 - low) * (this.aloft ? 0 : 1); if (fast > 0.01) {
      const d = _t.copy(DOWN).applyQuaternion(T['thigh.L']).z - _t.copy(DOWN).applyQuaternion(T['thigh.R']).z; this._add('hips', -0.03 * fast, -0.1 * d * fast, 0); this._add('spine', -0.05 * fast, -0.03 * d * fast, 0); this._add('chest', -0.075 * fast, 0, 0); this._add('neck', -0.05 * fast, 0, 0);
    }
    if (!dead) this._waits(dt, a, low);
    if (limp) { this._add('thigh.L', limp * 0.12 * a, 0, 0); this._add('shin.L', -limp * 0.16 * a, 0, 0); }
    const gape = dead ? 0.07 + 0.05 * Math.max(0, br) + s.lunge * 0.3 : s.jaw || s.gasp || 0; T.jaw.copy(T.head).multiply(_q.setFromAxisAngle(X, gape));
    const reach = Math.max(s.reach, s.lunge); if (reach > 0.01) this._reach(reach);

    // ---- the weight: hips as recorded, then as this stride and this ground want them
    const h = this.bones.hips, leg = this.leg; h.position.set(P[0] * leg + (dead ? 0 : (this.shift || 0)), this.hipY + P[1] * leg, this.hipZ + P[2] * leg);
    if (this.way) { const c = Math.cos(this.way), n = Math.sin(this.way), x = h.position.x, z = P[2] * leg; h.position.x = x * c + z * n; h.position.z = this.hipZ + z * c - x * n; }
    this._plant(dt); this.grasp?.(dt);
    this.mesh.rotation.set(this.tilt.x, 0, this.tilt.z);
  }

  // one more turn on top of the recorded one, in the body's own space
  _add(b, x, y, z) { if (x || y || z) this.turn[b].premultiply(_q.setFromEuler(_e.set(x, y, z, 'YXZ'))); }

  // hands out for you
  _reach(k) {
    const s = this.s, T = this.turn;
    for (const S of ['L', 'R']) {
      const sg = S === 'L' ? 1 : -1, f = -1.42 + sg * 0.12 + Math.sin(s.t * 3.1 + sg) * 0.07, el = 0.42 + Math.sin(s.t * 2.3 + sg * 2) * 0.1 - s.lunge * 0.2, side = sg * (0.02 - s.lunge * 0.12);
      T[`arm.${S}`].slerp(_p.setFromAxisAngle(X, f).multiply(_q.setFromAxisAngle(Z, this.drop[S] + side)).premultiply(T.chest), k);
      T[`fore.${S}`].slerp(_p.setFromAxisAngle(X, f - el).multiply(_q.setFromAxisAngle(Z, this.dropF[S] + side * 0.5)).premultiply(T.chest), k);
      _p.copy(T[`fore.${S}`]).multiply(_q.setFromAxisAngle(Z, sg * 0.14)); T[`hand.${S}`].slerp(_p, k); T[`thumb.${S}`].slerp(_p, k);
      T[`grip.${S}`].slerp(_p.multiply(_q.setFromAxisAngle(Z, -sg * 0.5)), k); T[`tips.${S}`].slerp(_p.multiply(_q.setFromAxisAngle(Z, -sg * 0.75)), k);
    }
  }

  // where a joint is, following the turns down from another whose place is known
  _joint(out, from, a, b) { const p = this.at[a], q = this.at[b]; return out.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]).applyQuaternion(this.turn[a]).add(from); }

  // Both feet on whatever is under them. The hips come down to the lower foot, the higher
  // one folds its knee, and a foot that is down stays where it was put until it lifts.
  _plant(dt) {
    const h = this.bones.hips.position, r = this.rise, k = 1 - Math.exp(-dt * 16), near = this.terrain && !this.aloft;
    let under = Infinity;
    for (const S of ['L', 'R']) { const f = FEET[S]; this._joint(f.hip, h, 'hips', `thigh.${S}`); this._joint(f.knee, f.hip, `thigh.${S}`, `shin.${S}`); this._joint(f.ankle, f.knee, `shin.${S}`, `foot.${S}`); this._joint(f.ball, f.ankle, `foot.${S}`, `toe.${S}`); f.low = Math.min(f.ankle.y - this.at[`foot.${S}`][1], f.ball.y - this.at[`toe.${S}`][1]); under = Math.min(under, f.low); }
    // a stride made longer, or a leg not quite the shape it was recorded on: never through the floor, never off it for no reason
    // At a run the hips keep the path they were recorded on, one smooth rise and fall to a step, and the legs make
    // up the difference. Following whichever foot was lowest jerked the whole body down and up again at every step.
    const air = this.aloft ? Infinity : this.s.amp * Math.max(0, this.v - 2.5) * 0.03, runs = this.s.amp * Math.max(0, Math.min(1, (this.v - 0.45) / 0.6)) * (this.aloft ? 0 : 1), now = under < 0 ? -under : under > air ? air - under : 0;
    this.even = dt > 0 ? (this.even ?? now) + (now - (this.even ?? now)) * (1 - Math.exp(-dt * (runs > 0.5 ? 2.2 : 30))) : now; const fix = now + (this.even - now) * runs; h.y += fix;
    // How fast each foot is going over the ground says which is swinging and which is standing;
    // how high it is does not, once a stride is short. One that swung and now stands is a step.
    const c = Math.cos(this.group.rotation.y), n = Math.sin(this.group.rotation.y), g = this.group.position, z = this.group.scale.y;
    for (const S of ['L', 'R']) {
      const f = FEET[S], K = this.lock[S], x = f.ball.x * z, q = f.ball.z * z; f.wx = g.x + x * c + q * n; f.wz = g.z - x * n + q * c; f.up = f.low + fix;
      const pace = Math.hypot(f.wx - K.px, f.wz - K.pz) / Math.max(dt, 1e-3); K.px = f.wx; K.pz = f.wz; K.pace += (pace - K.pace) * Math.min(1, dt * 45);
      f.swings = K.pace > this.v * 0.62 + 0.3 || f.up > 0.075; f.stands = !f.swings && f.up < 0.045 && K.pace < this.v * 0.5 + 0.25;
      if (f.swings) this.up[S] = true; else if (f.stands && this.up[S]) { this.up[S] = false; if (this.s.amp > 0.25 && !this.aloft) this.onStep?.(S); }
    }
    let L = 0, R = 0;
    if (near) {
      const most = this.leg * 0.29;
      for (const S of ['L', 'R']) {
        const f = FEET[S], K = this.lock[S], { wx, wz } = f;
        if (f.swings) K.on = K.spent = false; else if (f.stands && !K.on && !K.spent) { K.on = true; K.x = wx + K.ox; K.z = wz + K.oz; }
        if (K.on && (Math.hypot(f.ankle.x - f.hip.x, f.ankle.z - f.hip.z) > this.leg * 0.62 || (runs > 0.5 && this._spent(f, K, wx, wz, c, n, z)))) { K.on = false; K.spent = true; }      // the leg has run out: up comes the heel
        if (K.on) {
          K.ox = K.x - wx; K.oz = K.z - wz; const d = Math.hypot(K.ox, K.oz);
          if (d > 0.8) { K.ox = K.oz = 0; K.x = wx; K.z = wz; } else if (d > most) { K.ox *= most / d; K.oz *= most / d; K.x = wx + K.ox; K.z = wz + K.oz; }
        } else { const e = Math.exp(-dt * 13); K.ox *= e; K.oz *= e; }
        const y = this.terrain(wx + K.ox, wz + K.oz); f.want = y === null || Math.abs(y - g.y) > 0.5 ? 0 : (y - g.y) / z;
        f.dx = (K.ox * c - K.oz * n) / z; f.dz = (K.ox * n + K.oz * c) / z;
      }
      L = FEET.L.want; R = FEET.R.want;
    } else { this.lock.L.on = this.lock.R.on = false; this.lock.L.ox = this.lock.L.oz = this.lock.R.ox = this.lock.R.oz = 0; FEET.L.dx = FEET.L.dz = FEET.R.dx = FEET.R.dz = 0; }
    r.L += (L - r.L) * k; r.R += (R - r.R) * k; const sink = Math.min(r.L, r.R, 0) + Math.max(0, Math.min(r.L, r.R)); r.hips += (sink - r.hips) * k;
    const duck = this.duck; if (!near && duck < 0.004 && Math.abs(r.L) + Math.abs(r.R) + Math.abs(r.hips) < 0.004) return;
    // a leg can only be so long: the hips give rather than the foot let go
    let give = 0; for (const S of ['L', 'R']) { const f = FEET[S], far = Math.hypot(f.ankle.x + f.dx - f.hip.x, f.ankle.z + f.dz - f.hip.z), len = this.leg * 0.995, tall = f.hip.y + r.hips - f.ankle.y - r[S]; give = Math.max(give, tall - Math.sqrt(Math.max(0.01, len * len - far * far))); } give = Math.min(0.11, give) * (1 - runs);
    h.y += r.hips - give - duck;
    for (const S of ['L', 'R']) { const f = FEET[S], up = fix + r.hips - give - duck; f.hip.y += up; f.knee.y += up; _t.copy(f.ankle); _t.y += fix + r[S] + runs * Math.max(0, -(f.low + fix)); _t.x += f.dx; _t.z += f.dz; f.ankle.y += up; this._bend(`thigh.${S}`, `shin.${S}`, f.hip, f.knee, f.ankle, _t); }
  }

  // a foot held where it was put, on a leg with no more length to give: time to push off
  _spent(f, K, wx, wz, c, n, z) { const x = K.x - wx, q = K.z - wz, dx = (x * c - q * n) / z, dz = (x * n + q * c) / z, len = this.leg * 0.985; return (f.ankle.x + dx - f.hip.x) ** 2 + (f.ankle.z + dz - f.hip.z) ** 2 + (f.hip.y - f.ankle.y) ** 2 > len * len; }

  // Two bones and where the end of them should be: fold the middle joint to the right length,
  // then swing the whole limb round to point there. The hand or foot keeps the turn it had.
  _bend(up, low, A, B, C, goal) {
    const l1 = _u.copy(B).sub(A).length(), l2 = _v.copy(C).sub(B).length(), d = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(l1 + l2 - 0.004, _g.copy(goal).sub(A).length()));
    _n.crossVectors(_u, _v); if (_n.lengthSq() < 1e-8) _n.set(1, 0, 0); _n.normalize();
    const now = Math.acos(Math.max(-1, Math.min(1, _u.dot(_v) / (l1 * l2)))), want = Math.PI - Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2))));
    _q.setFromAxisAngle(_n, want - now); _v.applyQuaternion(_q); this.turn[low].premultiply(_q);
    _v.add(_u).normalize(); _g.normalize(); _q.setFromUnitVectors(_v, _g); this.turn[up].premultiply(_q); this.turn[low].premultiply(_q);
  }

  // Put a hand somewhere, in the body's own space; `turn` is how to hold it there.
  hand(S, goal, k = 1, turn = null) {
    const h = this.bones.hips.position; this._joint(_j0, h, 'hips', 'spine'); this._joint(_j1, _j0, 'spine', 'chest'); this._joint(_j0, _j1, 'chest', `clav.${S}`); this._joint(_j1, _j0, `clav.${S}`, `arm.${S}`); this._joint(_j2, _j1, `arm.${S}`, `fore.${S}`); this._joint(_j3, _j2, `fore.${S}`, `hand.${S}`);
    if (goal) { _t.copy(_j3).lerp(goal, k); this._bend(`arm.${S}`, `fore.${S}`, _j1, _j2, _j3, _t); }
    if (turn) { _p.copy(this.turn[`hand.${S}`]).invert(); this.turn[`hand.${S}`].slerp(turn, k); _p.premultiply(this.turn[`hand.${S}`]); for (const b of ['grip', 'tips', 'thumb']) this.turn[`${b}.${S}`].premultiply(_p); }
    return _j3;
  }

  _fall(t) {
    const T = this.turn, buckle = ease(Math.min(1, t / 0.38)), over = ease(Math.max(0, Math.min(1, (t - 0.2) / 0.62)));
    const sg = this.quirk.fall ?? 1;                     // on the face, or on the back
    const tip = over * (Math.PI / 2) * sg, kn = buckle * (1 - over);
    const settle = over >= 1 ? 0 : Math.sin(over * Math.PI) * 0.1;
    _p.setFromAxisAngle(X, tip);
    const lay = (n, x, y, z, k = over) => { _q.setFromEuler(_e.set(x, y, z, 'YXZ')); T[n].slerp(_p.clone().multiply(_q), Math.max(k, buckle * 0.8)); };
    lay('hips', 0, 0.1 * sg, 0); lay('spine', 0.05 * sg, 0.12, 0.05); lay('chest', 0.03 * sg - settle, 0.16, 0.08);
    lay('neck', -0.1 * sg, 0.5, 0.1); lay('head', -0.1 * sg, 0.95, 0.12); T.jaw.copy(T.head).multiply(_q.setFromAxisAngle(X, 0.25));
    for (const S of ['L', 'R']) {
      const q = S === 'L' ? 1 : -1, far = S === 'L' ? 1.15 : 0.35;
      lay(`clav.${S}`, 0, 0, 0);
      lay(`arm.${S}`, 0.12 * sg, 0, this.drop[S] + q * far); lay(`fore.${S}`, sg > 0 ? this.hang[S] + 0.1 : 0.1, 0, this.dropF[S] + q * (far + (S === 'L' ? 0.8 : -0.1)));
      for (const n of ['hand', 'grip', 'tips', 'thumb']) T[`${n}.${S}`].copy(T[`fore.${S}`]);
      const k = kn * 1.5;
      lay(`thigh.${S}`, -k * 0.62 * sg - (sg < 0 && S === 'L' ? 0.42 * over : 0), 0, -q * (S === 'L' ? 0.2 : 0.07) * over);
      lay(`shin.${S}`, k * 0.9 + 0.05 + (sg < 0 && S === 'L' ? 0.5 * over : 0), 0, -q * 0.08);
      lay(`foot.${S}`, over * 0.9 * (sg > 0 ? 1 : 0.3), 0, 0); T[`toe.${S}`].copy(T[`foot.${S}`]);
    }
    const h = this.bones.hips;
    h.position.z = this.hipZ + over * 0.35 * sg;
  }

  // Wherever the joints have ended up, the lowest of them is resting on the ground.
  // Arms are thrown out by the fall and stopped by the ground: turn each from the shoulder
  // until the hand lies on the floor instead of under it.
  _restArms(floor, k) {
    if (k <= 0) return;
    const at = this._at, a = this._a ??= new THREE.Vector3(), b = this._b ??= new THREE.Vector3(), q = this._qa ??= new THREE.Quaternion();
    for (const S of ['L', 'R']) {
      const from = at[`arm.${S}`]; a.copy(at[`tips.${S}`]).sub(from);
      const reach = a.length(), y = THREE.MathUtils.clamp((floor + 0.065 - from.y) / reach, -0.95, 0.95), flat = Math.hypot(a.x, a.z) || 1, r = Math.sqrt(1 - y * y);
      b.set(a.x / flat * r, y, a.z / flat * r);
      q.identity().slerp(_q.setFromUnitVectors(a.normalize(), b), k);
      for (const n of ['arm', 'fore', 'hand', 'grip', 'tips', 'thumb']) this.turn[`${n}.${S}`].premultiply(q);
    }
  }
  _lowest() {
    let low = Infinity;
    const at = this._at ??= {};
    for (const b of this.meta.bones) {
      const v = at[b.name] ??= new THREE.Vector3();
      if (b.parent < 0) v.set(0, 0, 0); else {
        const P = this.meta.bones[b.parent];
        v.set(b.at[0] - P.at[0], b.at[1] - P.at[1], b.at[2] - P.at[2]).applyQuaternion(this.turn[P.name]).add(at[P.name]);
      }
      const r = THICK[b.name.split('.')[0]];
      if (r) low = Math.min(low, v.y - r - (b.name === 'chest' && this.s.fall > 0 && (this.quirk.fall ?? 1) > 0 ? 0.05 : 0));
    }
    return low;
  }

  // Walk by the ground covered: the feet land where the body has actually got to.
  walk(dist, dt) {
    const s = this.s, k = 1 - Math.exp(-dt * 9), v = Math.min(9, dist / Math.max(dt, 1e-4)), dead = this.kind === 'infected' || this.kind === 'eco';
    this.v += (v - this.v) * k;
    s.amp += (THREE.MathUtils.smoothstep(this.v, 0.06, 0.55) - s.amp) * k;
    s.run += (THREE.MathUtils.smoothstep(this.v, 2.4, 5.6) - s.run) * k;
    let rate = gait(dead ? 'dead' : 'alive', this.v, this, this.gait).rate; if (s.crouch > 0.01) rate += (gait('low', this.v, this, this.low).rate - rate) * s.crouch;
    s.phase += rate * dt * 6.283185 * (this.astern ? -1 : 1);
  }

  // The same body as a silhouette: it shares these bones, so it is always in step.
  shade(material) {
    const m = new THREE.SkinnedMesh(this.mesh.geometry, material);
    m.bind(this.mesh.skeleton, this.mesh.bindMatrix);
    m.boundingSphere = this.mesh.boundingSphere;
    return this.ghost = m;
  }

  // The tail or braid, as a weight on a string: it lags behind the head, streams out in a run,
  // swings past when she stops, and leans over in a gust. Never through her own back.
  _hair(dt) {
    const K = this.tail, look = this.mesh.userData.look; if (!K || this.mesh.geometry === this.far) return;
    const S = look.swing, o = this.lock0, h = this.bones.hips.position, g = this.group.position, z = this.group.scale.y, c = Math.cos(this.group.rotation.y), n = Math.sin(this.group.rotation.y); look.swung.copy(S);
    this._joint(_j0, h, 'hips', 'spine'); this._joint(_j1, _j0, 'spine', 'chest'); this._joint(_j0, _j1, 'chest', 'neck'); this._joint(_j1, _j0, 'neck', 'head'); _j1.add(_t.copy(K.knot).applyQuaternion(this.turn.head));
    const x = g.x + (_j1.x * c + _j1.z * n) * z, y = g.y + _j1.y * z, q = g.z + (_j1.z * c - _j1.x * n) * z, L = K.long;
    const gust = gustAt(x, q), blow = (0.7 + 8.5 * wind.force * (0.3 + 0.7 * gust)) * wind.open, T = wind.at, wob = 1 + 0.3 * Math.sin(T * 3.1 + K.lag), side = 0.28 * Math.sin(T * 2.3 + K.lag * 2);
    const ax = (FROM_SEA.x * wob - FROM_SEA.y * side) * blow, az = (FROM_SEA.y * wob + FROM_SEA.x * side) * blow, most = 0.78 * L, drag = 0.021 * K.loose;
    const rest = (vx, vz) => { let ex = (ax - vx) * drag, ez = (az - vz) * drag; const e = Math.hypot(ex, ez); if (e > most) { ex *= most / e; ez *= most / e; } return [ex, ez]; };
    if (wind.held || !o.on || dt <= 0 || Math.hypot(x - o.x, y - o.y, q - o.z) > 1.2) { [o.sx, o.sz] = rest(0, 0); o.vx = o.vy = o.vz = o.ux = o.uz = 0; o.on = dt > 0; } else {
      const t = Math.min(dt, 0.05), k = Math.min(1, t * 30), vx = (x - o.x) / dt, vy = (y - o.y) / dt, vz = (q - o.z) / dt, lim = (v) => Math.max(-32, Math.min(32, v)), nx = o.vx + (vx - o.vx) * k, ny = o.vy + (vy - o.vy) * k, nz = o.vz + (vz - o.vz) * k;
      const pull = 14.7 / L * Math.max(0.35, Math.min(2.4, 1 + lim((ny - o.vy) / t) / 9.8)), damp = 2 * K.stiff * Math.sqrt(14.7 / L), [ex, ez] = rest(nx, nz), jx = lim((nx - o.vx) / t) * K.loose, jz = lim((nz - o.vz) / t) * K.loose; o.vx = nx; o.vy = ny; o.vz = nz;
      const N = Math.ceil(t / 0.009), d = t / N; for (let i = 0; i < N; i++) { o.ux += (-pull * (o.sx - ex) - damp * o.ux - jx) * d; o.uz += (-pull * (o.sz - ez) - damp * o.uz - jz) * d; o.sx += o.ux * d; o.sz += o.uz * d; }
    }
    o.x = x; o.y = y; o.z = q;
    let lx = o.sx * c - o.sz * n, lz = o.sx * n + o.sz * c; if (lz > 0) { lz *= 0.12; const u = o.ux * n + o.uz * c; if (u > 0) { o.ux -= u * n; o.uz -= u * c; } o.sx = lx * c + lz * n; o.sz = lz * c - lx * n; }
    const wide = 0.55 * L; if (Math.abs(lx) > wide) lx = Math.sign(lx) * wide; const e = Math.hypot(lx, lz); if (e > most) { lx *= most / e; lz *= most / e; }
    const down = 1 - Math.min(1, this.s.fall * 1.5); S.set(lx * down, (L - Math.sqrt(L * L - Math.min(e, most) ** 2)) * down, lz * down, (0.0012 + 0.0011 * blow + 0.0006 * Math.min(6, this.v)) * K.loose * down);
  }

  _apply() {
    for (const b of this.meta.bones) {
      const o = this.bones[b.name], q = this.turn[b.name];
      if (b.parent < 0) o.quaternion.copy(q);
      else o.quaternion.copy(_q.copy(this.turn[this.meta.bones[b.parent].name]).invert()).multiply(q);
    }
    if (this.gone) this.bones[`arm.${this.gone}`].scale.setScalar(0.001);
  }

  // hang something on a bone, placed in the body's own space as modelled
  attach(name, object, x = 0, y = 0, z = 0) {
    const at = this.meta.bones.find((b) => b.name === name).at;
    object.position.set(x - at[0], y - at[1], z - at[2]);
    this.bones[name].add(object);
    return object;
  }
}
