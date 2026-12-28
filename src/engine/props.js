// CINZA engine — scanned things that stand about: lamps, cars under their covers, casks,
// doors, boulders. One geometry and one material each, however many of them there are.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { texture, normalMap, vec2, vec3, float, mix, smoothstep, attribute, positionWorld, normalWorldGeometry, normalize, normalView, positionViewDirection, abs, pow, dot, uv } from 'three/tsl';

// The game's own clock, set once a frame. Fire and dust stop when the game does.
export const time = shared(0);
import { tex, track, BASE } from './assets.js';
import { facing } from './press.js';
import { NOISE, skySeen, shared } from './materials.js';

const DATA = {}, GEO = new Map(), MAT = new Map();

export async function loadProps() {
  const list = await track(fetch(`${BASE}props/props.json`).then((r) => r.json()));
  await Promise.all(Object.entries(list).map(async ([id, meta]) => {
    const b = await track(fetch(`${BASE}props/${id}.bin`).then((r) => r.arrayBuffer())), n = meta.verts, f = (at, k) => new Float32Array(b, at * n * 4, n * k);
    DATA[id] = { ...meta, pos: f(0, 3), nor: f(3, 3), uv: f(6, 2), ind: new Uint32Array(b, n * 32, meta.indices) };
  }));
}

// The geometry of one part, on its own. `paint` colours the whole of it.
export function propGeometry(id, part, paint = null) {
  const key = `${id}|${part}|${paint}`;
  if (GEO.has(key)) return GEO.get(key);
  // painted, it is the same thing with a dye to it
  if (paint) { const g = new THREE.BufferGeometry(), b = propGeometry(id, part), c = new THREE.Color(paint).toArray(); for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, b.attributes[k]); g.setIndex(b.index); g.setAttribute('color', new THREE.Float32BufferAttribute(Float32Array.from({ length: b.attributes.position.count * 3 }, (_, i) => c[i % 3]), 3)); g.userData.dye = c; GEO.set(key, g); return g; }
  const D = DATA[id], { from, count } = D.parts[part], map = new Map(), P = [], N = [], U = [], I = [];
  for (let i = from; i < from + count; i++) {
    const v = D.ind[i]; let k = map.get(v);
    if (k === undefined) { map.set(v, k = P.length / 3); P.push(D.pos[v * 3], D.pos[v * 3 + 1], D.pos[v * 3 + 2]); N.push(D.nor[v * 3], D.nor[v * 3 + 1], D.nor[v * 3 + 2]); U.push(D.uv[v * 2], D.uv[v * 2 + 1]); }
    I.push(k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I); GEO.set(key, g);
  return g;
}
export const partSize = (id, part) => DATA[id].parts[part];

export function propMaterial(id, { painted = false, moss = 0, gain = 1, dust = 0.3 } = {}) {
  const key = `${id}|${painted}|${moss}|${gain}`;
  if (MAT.has(key)) return MAT.get(key);
  const m = new THREE.MeshStandardNodeMaterial(); m.name = id;
  const t = (k, srgb) => { const x = tex(`props/${id}_${k}`, srgb); x.wrapS = x.wrapT = THREE.RepeatWrapping; return texture(x); };
  const arm = DATA[id].arm, A = t('a'), N = normalize(normalWorldGeometry);
  let c = t('d', true).rgb.mul(gain), rough = A.g;
  // cloth is dyed: keep the folds of the scan and take the colour from the dye
  if (painted) c = id === 'covered_car' ? attribute('color', 'vec3').mul(pow(dot(c, vec3(0.3, 0.6, 0.1)).add(0.004), 0.55).mul(1.5)) : c.mul(attribute('color', 'vec3'));
  const n = texture(NOISE, positionWorld.xz.add(positionWorld.yy).div(1.7));
  // what eight years lay on anything that faces up
  const lie = smoothstep(0.35, 0.95, N.y).mul(smoothstep(0.3, 0.62, n.r)).mul(dust);
  c = mix(c, vec3(0.105, 0.092, 0.074), lie); rough = mix(rough, float(0.95), lie);
  if (moss) { const k = smoothstep(0.1, 0.8, N.y).mul(smoothstep(0.45, 0.66, n.b)).mul(moss); c = mix(c, vec3(0.05, 0.066, 0.022), k); }
  m.colorNode = c; m.roughnessNode = rough; m.metalnessNode = arm ? A.b : float(0);
  m.normalNode = normalMap(facing(t('n')).mul(0.5).add(0.5), vec2(1, -1));
  m.aoNode = (arm ? A.r : float(1)).mul(skySeen(positionWorld, N));
  if (painted) m.userData.painted = true;
  MAT.set(key, m);
  return m;
}

export function prop(id, part, o = {}) {
  const m = new THREE.Mesh(propGeometry(id, part, o.paint), propMaterial(id, { ...o, painted: !!o.paint }));
  m.castShadow = m.receiveShadow = true;
  return m;
}

// Masonry that has come down: a squared block with its edges knocked off. Radius about 1.
const BLOCKS = [];
export function brokenBlock(i, small = false) {
  const key = i + (small ? 100 : 0);
  if (BLOCKS[key]) return BLOCKS[key];
  let r = 91 + i * 7919; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647); for (let k = 0; k < 5; k++) rnd();
  const a = 0.78 + rnd() * 0.3, b = 0.46 + rnd() * 0.22, c = 0.56 + rnd() * 0.26;
  const g = (small ? new THREE.BoxGeometry(2, 2, 2, 2, 1, 2) : new THREE.BoxGeometry(2, 2, 2, 4, 3, 4)), P = g.attributes.position, v = new THREE.Vector3();
  const cuts = Array.from({ length: 4 }, () => ({ n: new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize(), d: 1.02 + rnd() * 0.25 }));
  const wob = [rnd() * 9, rnd() * 9, rnd() * 9];
  for (let k = 0; k < P.count; k++) {
    v.fromBufferAttribute(P, k);
    const round = v.clone().normalize().multiplyScalar(1.32); v.lerp(round, 0.16);
    for (const { n, d } of cuts) { const over = v.dot(n) - d; if (over > 0) v.addScaledVector(n, -over); }      // a corner struck off
    v.x += Math.sin(v.y * 3.1 + wob[0]) * 0.035 + Math.sin(v.z * 5.3 + wob[1]) * 0.03;
    v.y += Math.sin(v.x * 4.3 + wob[2]) * 0.05; v.z += Math.sin(v.x * 3.7 + v.y * 2.9 + wob[1]) * 0.04;
    P.setXYZ(k, v.x * a, v.y * b, v.z * c);
  }
  return BLOCKS[key] = toCreasedNormals(g, 0.55);
}

// The low bed of crushed stone and tile a heap of blocks lies in.
export function rubbleBed(radius, height, seed) {
  const pos = [], uvs = [], ind = [], R = 5, S = 22;
  const h = (x, z) => Math.sin(x * 3.1 + seed) * 0.5 + Math.sin(z * 4.7 + seed * 2.3) * 0.35 + Math.sin((x + z) * 7.9 + seed) * 0.15;
  for (let i = 0; i <= R; i++) for (let j = 0; j < S; j++) {
    const t = j / S * Math.PI * 2, k = i / R * (1 + 0.16 * Math.sin(t * 3 + seed) + 0.09 * Math.sin(t * 7 + seed * 1.7)), x = Math.cos(t) * k * radius, z = Math.sin(t) * k * radius;
    pos.push(x, i === R ? -0.06 : height * (1 - (i / R) ** 2) * (0.8 + 0.3 * h(x, z)), z); uvs.push(x, z);
    if (i < R) { const a = i * S + j, b = i * S + (j + 1) % S; ind.push(a, b, a + S, b, b + S, a + S); }
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); o.setIndex(ind); o.computeVertexNormals();
  return o;
}

// Dock, growing out of any joint that holds a handful of soil.
let DOCK = null;
export function dock() {
  if (DOCK) return DOCK;
  // where each leaf lies in the scan: from stem to tip, and across
  const leaf = [[0.86, 0.13, 0.48, 0.73], [1.0, 0.34, 0.77, 1.0], [0.85, 0.235, 0.0, 0.265]];
  const p = [], u = [], ix = []; let r = 17; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + rnd() * 0.5, len = 0.26 + rnd() * 0.2, w = len * 0.17, base = p.length / 3, dead = i === 4, L = leaf[i % 3]; let up = 1.25 - i * 0.07, x = 0.01, y = 0;
    for (let k = 0; k <= 4; k++) {
      for (const s of [-1, 1]) {
        p.push(Math.cos(a) * x - Math.sin(a) * w * s, y + Math.abs(s) * w * 0.18, Math.sin(a) * x + Math.cos(a) * w * s);
        if (dead) u.push(s < 0 ? 0.0 : 0.26, 0.11 + 0.47 * k / 4); else u.push(L[0] + (L[1] - L[0]) * k / 4, s < 0 ? L[2] : L[3]);
      }
      if (k < 4) { const q = base + k * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
      x += Math.cos(up) * len / 4; y += Math.sin(up) * len / 4; up -= 0.42;
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals();
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.45 }); m.name = 'dock';
  const D = texture(tex('props/dock_d', true));
  m.colorNode = D.rgb.mul(vec3(0.74, 0.76, 0.66)); m.opacityNode = D.a; m.roughnessNode = float(0.72);
  return DOCK = { g, m };
}

// Dusty light standing in the air under a hole: brightest through its middle, gone at its
// edge, thinning towards the floor.
let SHAFT = null;
export function lightShaft(r, h) {
  if (!SHAFT) {
    const m = SHAFT = new THREE.MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide, fog: false });
    const face = abs(dot(normalView, positionViewDirection)), drift = texture(NOISE, vec2(positionWorld.x.add(positionWorld.z).div(3.1), positionWorld.y.div(9).add(time.mul(0.008)))).r;
    m.colorNode = vec3(1.0, 0.86, 0.66).mul(face.pow(2.4)).mul(smoothstep(0, 0.35, uv().y)).mul(smoothstep(0.86, 1.0, uv().y).oneMinus()).mul(drift.mul(0.9).add(0.35)).mul(0.085);
  }
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r * 1.12, h, 28, 1, true), SHAFT);
  o.userData.dynamic = true; o.renderOrder = 3;
  return o;
}

// Fire: a sheet of it that always faces you, its shape pulled about by rising noise.
export function flame(w, h, seed = 0) {
  const m = new THREE.SpriteNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const y = uv().y, small = w < 0.1, rise = time.mul(small ? 0.5 : 0.85).add(seed * 3.7);
  const n = texture(NOISE, vec2(uv().x.mul(0.42).add(seed * 0.37), y.mul(0.36).sub(rise.mul(0.42)))).r.sub(0.5), n2 = texture(NOISE, vec2(uv().x.mul(0.9).add(seed), y.mul(0.7).sub(rise.mul(0.8)))).g.sub(0.5);
  const x = uv().x.sub(0.5).add(n.mul(y).mul(small ? 0.35 : 1.1)).add(n2.mul(y).mul(small ? 0.1 : 0.45));
  const half = smoothstep(0, 0.16, y).mul(y.oneMinus().max(0).pow(0.75)).mul(small ? 0.3 : 0.36).add(0.001);
  const body = smoothstep(0, 0.75, float(1).sub(abs(x).div(half))).toVar(), core = body.pow(2.2).mul(smoothstep(0.1, 0.85, y).oneMinus());
  m.colorNode = mix(vec3(1.0, 0.20, 0.03), vec3(1.0, 0.68, 0.26), core).mul(body).mul(core.mul(2.6).add(0.7)).mul(smoothstep(0, 0.12, y));
  const o = new THREE.Sprite(m); o.center.set(0.5, 0.06); o.scale.set(w, h, 1);
  return o;
}
