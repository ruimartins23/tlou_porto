// CINZA — what Inês carries on her back: a canvas rucksack that was a hiker's once, a blanket
// rolled on top of it, and straps that go round her the way straps do.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { texture, positionGeometry, normalGeometry, vec2, vec3, mix, smoothstep, float, abs, sin } from 'three/tsl';
import { NOISE } from './engine/materials.js';

const V = (...a) => new THREE.Vector3(...a);

// woven cloth: a thread you can see close to, faded where the sun gets it, dark where hands and rain do
function cloth(base, faded, thread = 900) {
  const m = new THREE.MeshStandardNodeMaterial(), P = positionGeometry, N = normalGeometry;
  const n = texture(NOISE, vec2(P.x.add(P.z), P.y).div(0.31)), f = texture(NOISE, vec2(P.x.sub(P.z), P.y).div(0.07));
  const weave = sin(P.x.add(P.z).mul(thread)).mul(sin(P.y.mul(thread))).mul(0.5).add(0.5);
  const sun = smoothstep(-0.2, 0.9, N.y).mul(0.6).add(smoothstep(0.45, 0.75, n.r).mul(0.5)).clamp(0, 1), grime = smoothstep(0.5, 0.8, n.g.mul(0.6).add(f.b.mul(0.4)));
  m.colorNode = mix(vec3(...base), vec3(...faded), sun).mul(weave.mul(0.22).add(0.86)).mul(mix(float(1), float(0.5), grime.mul(0.75))).mul(f.r.mul(0.35).add(0.82));
  m.roughnessNode = float(0.94); m.metalnessNode = float(0); return m;
}

// a box with all the corners gone soft, bulging where it is full
function bag(w, h, d, soft = 3.4, bulge = 0.1, seg = 18) {
  const g = new THREE.SphereGeometry(1, seg * 2, seg), p = g.attributes.position, e = 2 / soft, sg = (v, k) => Math.sign(v) * Math.abs(v) ** k;
  for (let i = 0; i < p.count; i++) { const x = sg(p.getX(i), e), y = sg(p.getY(i), e), z = sg(p.getZ(i), e), full = 1 + bulge * (1 - Math.abs(y)) * (1 - Math.abs(x)); p.setXYZ(i, (x * w) / 2, (y * h) / 2, (z * d * full) / 2); }
  g.computeVertexNormals(); return g;
}
// a flat strap along a path, lying on whatever the path lies on
function strap(points, outward, width, thick) {
  const curve = new THREE.CatmullRomCurve3(points), n = points.length * 5, pos = [], ind = [], uv = [], T = V(), S = V(), O = V();
  for (let i = 0; i <= n; i++) {
    const u = i / n, p = curve.getPoint(u), j = Math.min(points.length - 2, Math.floor(u * (points.length - 1))), f = u * (points.length - 1) - j; curve.getTangent(u, T); O.copy(outward[j]).lerp(outward[j + 1], f).normalize(); S.crossVectors(T, O).normalize(); O.crossVectors(S, T).normalize();
    for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(p.x + S.x * a * width / 2 + O.x * b * thick, p.y + S.y * a * width / 2 + O.y * b * thick, p.z + S.z * a * width / 2 + O.z * b * thick); uv.push(a, u); }
    if (i) for (let k = 0; k < 4; k++) { const a = (i - 1) * 4 + k, b = (i - 1) * 4 + ((k + 1) % 4); ind.push(a, b, a + 4, b, b + 4, a + 4); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind); const o = g.toNonIndexed(); o.computeVertexNormals(); return o;
}
const weld = (list, mat) => { const m = new THREE.Mesh(mergeGeometries(list.map((g) => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'uv'].includes(k)) o.deleteAttribute(k); return o; })), mat); m.castShadow = m.receiveShadow = true; return m; };

export function pack(B) {
  const G = new THREE.Group(), at = B.at, canvas = cloth([0.075, 0.070, 0.046], [0.150, 0.138, 0.098]), leather = cloth([0.075, 0.046, 0.028], [0.155, 0.098, 0.060], 300), wool = cloth([0.085, 0.040, 0.034], [0.150, 0.082, 0.066], 620);
  const metal = new THREE.MeshStandardMaterial({ color: 0x8a7a55, roughness: 0.45, metalness: 0.85 });
  // the jacket, felt from outside, so everything lies on it (and not on a stray hair)
  B.full.setDrawRange(0, B.full.userData.own ?? Infinity); const skin = new THREE.Mesh(B.full, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster();
  const touch = (o, d, near = 0) => { ray.set(o, d.clone().normalize()); ray.near = near; ray.far = 1; const h = ray.intersectObject(skin, false); return h.length ? h[0].point : null; };
  const y0 = at.chest[1] + 0.02, back = Math.min(...[-0.06, 0, 0.06].map((x) => touch(V(x, y0 + 0.06, -0.7), V(0, 0, 1))?.z ?? -0.12)), W = 0.30, H = 0.40, D = 0.155, cy = y0 - 0.005, cz = back - D / 2 + 0.012;
  const main = bag(W, H, D).translate(0, cy, cz), flap = bag(W * 1.03, 0.17, D * 1.12, 3.2, 0.05).translate(0, cy + H / 2 - 0.055, cz - 0.004), pocket = bag(0.19, 0.17, 0.075, 3.4, 0.14).translate(0, cy - 0.085, cz - D / 2 - 0.018), side = [-1, 1].map((s) => bag(0.07, 0.19, 0.115, 3, 0.1).translate(s * (W / 2 + 0.018), cy - 0.08, cz + 0.004));
  G.add(weld([main, flap, pocket, ...side], canvas));
  // the blanket, with its spiral showing at the ends
  const roll = [new THREE.CapsuleGeometry(0.062, 0.27, 8, 26).rotateZ(Math.PI / 2).translate(0, cy + H / 2 + 0.052, cz + 0.004)]; for (const s of [-1, 1]) for (let r = 0.018; r < 0.06; r += 0.013) roll.push(new THREE.TorusGeometry(r, 0.0052, 6, 22).rotateY(Math.PI / 2).translate(s * (0.196 - r * 0.25), cy + H / 2 + 0.052, cz + 0.004)); G.add(weld(roll, wool));
  const hide = [], brass = [], Zm = V(0, 0, -1);
  for (const s of [-1, 1]) {
    const x = s * 0.072, z = cz - D / 2;
    hide.push(strap([V(x, cy + H / 2 + 0.118, cz + 0.01), V(x, cy + H / 2 + 0.085, cz - 0.058), V(x, cy + H / 2 + 0.01, z - 0.012), V(x, cy + 0.10, z - 0.018), V(x, cy + 0.045, z - 0.013)], [V(0, 1, 0), V(0, 0.6, -0.8), Zm, Zm, Zm], 0.021, 0.004));
    brass.push(new THREE.TorusGeometry(0.0125, 0.0021, 6, 4).rotateZ(Math.PI / 4).translate(x, cy + 0.088, z - 0.024));
    // over the shoulder, down the front, under the arm, and back to the bottom of the bag
    const path = [V(s * 0.075, cy + 0.15, back - 0.004)], out = [V(0, 0.2, -1)], put = (p, o) => { if (!p) return; path.push(p.addScaledVector(o, 0.017)); out.push(o.clone()); };
    for (const a of [-0.95, -0.55, -0.15, 0.25, 0.65]) { const d = V(0, Math.cos(a), Math.sin(a)), o = V(s * (0.092 + a * 0.012), at['arm.L'][1] - 0.10, -0.01); put(touch(o.clone().addScaledVector(d, 0.45), d.clone().negate()), d); }
    for (const [x1, y1] of [[0.112, 0.055], [0.122, 0.0], [0.132, -0.055]]) { const d = V(s * 0.12, 0.05, 1).normalize(); put(touch(V(s * x1, y0 + y1, 0.6), V(0, 0, -1)), d); }
    for (const [a, y1] of [[0.62, -0.095], [0.05, -0.12], [-0.55, -0.14]]) { const d = V(s * Math.cos(a), 0, Math.sin(a)), o = V(0, y0 + y1, 0); ray.set(o, d); ray.near = 0; ray.far = 0.24; const h = ray.intersectObject(skin, false); if (h.length) put(h.at(-1).point.clone(), d); }
    path.push(V(s * 0.13, cy - H / 2 + 0.05, cz + 0.035)); out.push(V(s, 0, -0.3).normalize());
    hide.push(strap(path, out, 0.044, 0.010));
    brass.push(new THREE.TorusGeometry(0.018, 0.0026, 6, 4).rotateZ(Math.PI / 4).translate(path[7]?.x ?? 0, path[7]?.y ?? y0, (path[7]?.z ?? 0.1) + 0.012));
  }
  G.add(weld(hide, leather), weld(brass, metal));
  B.attach('chest', G, 0, 0, 0); G.name = 'pack';
  B.full.setDrawRange(0, Infinity);
  return { group: G, cy, cz, W, H, D };
}
