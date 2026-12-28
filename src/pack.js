// CINZA — what Inês carries on her back: a canvas rucksack that was a hiker's once, a blanket
// rolled on top of it, and straps that go round her the way straps do.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { texture, positionGeometry, normalGeometry, uv, vec2, vec3, mix, smoothstep, float, abs, sign, step, fract, select, max, normalize, transformNormalToView, positionWorld, normalWorldGeometry, uniform, bool, screenCoordinate, interleavedGradientNoise } from 'three/tsl';
import { NOISE, skySeen } from './engine/materials.js';
import { tex } from './engine/assets.js';
import { thread } from './engine/thread.js';

const V = (...a) => new THREE.Vector3(...a);

// let through grain by grain as she is when the lens is against her, its shadow staying (engine/follow.js)
const THIN = uniform(0), sheer = (m) => { m.maskNode = THIN.lessThan(interleavedGradientNoise(screenCoordinate.xy.add(thread.mul(5.588238))).mul(0.98).add(0.01)); m.maskShadowNode = bool(true); return m; };

// Scanned cloth, laid on in centimetres by which way the surface faces: red and green lean the
// light, blue is how light the thread is. Faded where the sun gets it, dark where hands and rain
// do. uv.x says how much of the light a fold lets in (see `bag`); on a strap uv is the place on
// it, so that a line of stitches can follow each edge.
function cloth(scan, base, faded, { size, lean = 1, thread = 1, rough = 0.94, sewn = false }) {
  const m = new THREE.MeshStandardNodeMaterial(), P = positionGeometry, N = normalize(normalGeometry).toVar(), an = abs(N).toVar(), side = an.x.greaterThan(max(an.y, an.z)), top = an.y.greaterThan(max(an.x, an.z));
  const at = select(side, P.zy, select(top, P.xz, P.xy)).div(size), T = select(side, vec3(0, 0, 1), vec3(1, 0, 0)), B = select(top, vec3(0, 0, 1), vec3(0, 1, 0)), W = texture(tex(scan), at).toVar();
  const n = texture(NOISE, vec2(P.x.add(P.z), P.y).div(0.31)), f = texture(NOISE, vec2(P.x.sub(P.z), P.y).div(0.07));
  const sun = smoothstep(-0.2, 0.9, N.y).mul(0.6).add(smoothstep(0.45, 0.75, n.r).mul(0.5)).clamp(0, 1), grime = smoothstep(0.5, 0.8, n.g.mul(0.6).add(f.b.mul(0.4)));
  let c = mix(vec3(...base), vec3(...faded), sun).mul(W.b.sub(0.5).mul(2 * thread).add(1).max(0.15)).mul(mix(float(1), float(0.5), grime.mul(0.75))).mul(f.r.mul(0.35).add(0.82));
  if (sewn) { const p = uv(), line = smoothstep(0.10, 0.04, abs(abs(p.x).sub(0.74))).mul(step(fract(p.y.div(0.0062)), 0.62)); c = mix(c, vec3(0.30, 0.25, 0.17), line.mul(0.75)); }
  else { const lit = uv().x; c = c.mul(mix(float(0.32), float(1), lit)); m.aoNode = lit.mul(skySeen(positionWorld, normalize(normalWorldGeometry))); }
  m.colorNode = c; m.roughnessNode = float(rough).sub(W.b.sub(0.5).mul(0.15)); m.metalnessNode = float(0);
  const w = W.rg.mul(2).sub(1).mul(lean); m.normalNode = transformNormalToView(normalize(N.add(T.mul(w.x)).add(B.mul(w.y)))); return sheer(m);
}

// smooth noise in space, -1 to 1: where cloth has creased
const H = (x, y, z) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); };
function crease(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), s = (t) => t * t * (3 - 2 * t), u = s(x - X), v = s(y - Y), w = s(z - Z), l = (a, b, t) => a + (b - a) * t;
  return l(l(l(H(X, Y, Z), H(X + 1, Y, Z), u), l(H(X, Y + 1, Z), H(X + 1, Y + 1, Z), u), v), l(l(H(X, Y, Z + 1), H(X + 1, Y, Z + 1), u), l(H(X, Y + 1, Z + 1), H(X + 1, Y + 1, Z + 1), u), v), w) * 2 - 1;
}
// folds: sharp along the ridge, soft between
const folds = (x, y, z) => { const a = crease(x * 9, y * 24, z * 9), b = crease(x * 31 + 7, y * 47, z * 31); return (1 - Math.abs(a) * 2.2) * 0.75 + (1 - Math.abs(b) * 2) * 0.3; };

// a box with all the corners gone soft, bulging where it is full, creased, and pulled in where a
// strap goes over it. `ties`: across the bag at these x, this deep
function bag(w, h, d, { soft = 3.4, bulge = 0.1, seg = 18, at = [0, 0, 0], crumple = 0.0035, ties = [], pull = 0.007 } = {}) {
  const g = new THREE.SphereGeometry(1, seg * 2, seg), p = g.attributes.position, e = 2 / soft, sg = (v, k) => Math.sign(v) * Math.abs(v) ** k;
  for (let i = 0; i < p.count; i++) {
    const x = sg(p.getX(i), e), y = sg(p.getY(i), e), z = sg(p.getZ(i), e), full = 1 + bulge * (1 - Math.abs(y)) * (1 - Math.abs(x)), low = 1 + 0.035 * (0.4 - y); let q = [(x * w * low) / 2, (y * h) / 2, (z * d * full * low) / 2];
    const l = Math.hypot(q[0] / w, q[1] / h, q[2] / d) || 1, o = [q[0] / w / w / l, q[1] / h / h / l, q[2] / d / d / l], k = Math.hypot(...o) || 1; let push = folds(q[0] + at[0], q[1] + at[1], q[2] + at[2]) * crumple; for (const t of ties) push -= pull * Math.exp(-(((q[0] - t) / 0.017) ** 2)) * (1 - 0.6 * Math.abs(o[0] / k));
    p.setXYZ(i, q[0] + (o[0] / k) * push + at[0], q[1] + (o[1] / k) * push + at[1], q[2] + (o[2] / k) * push + at[2]);
  }
  g.computeVertexNormals(); g.userData.solid = (X, Y, Z) => (Math.abs((X - at[0]) * 2 / w) ** soft + Math.abs((Y - at[1]) * 2 / h) ** soft + Math.abs((Z - at[2]) * 2 / d) ** soft); return g;
}
// How much light gets to each point of a pile of bags: feel around it for the others.
function shade(list, more = []) {
  const D = []; for (let i = 0; i < 14; i++) { const y = 1 - (i + 0.5) / 7, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996; D.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
  for (const g of list) {
    const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { let sum = 0, all = 0; for (const d of D) { const k = d[0] * n.getX(i) + d[1] * n.getY(i) + d[2] * n.getZ(i); if (k < 0.1) continue; all += k; let hit = 0; for (const r of [0.008, 0.02, 0.045]) { const X = p.getX(i) + n.getX(i) * 0.003 + d[0] * r, Y = p.getY(i) + n.getY(i) * 0.003 + d[1] * r, Z = p.getZ(i) + n.getZ(i) * 0.003 + d[2] * r; if (list.some((o) => o !== g && o.userData.solid(X, Y, Z) < 1) || more.some((f) => f(X, Y, Z))) { hit = 1 - r * 9; break; } } sum += k * (1 - hit); } t.setXY(i, all ? sum / all : 1, 0); }
  }
}
// the bound edge of a bag: a cord round it at depth z
function piping(w, h, d, z, [x0, y0, z0], { soft = 3.4, r = 0.0026, n = 72 } = {}) {
  const k = (1 - Math.abs((z * 2) / d) ** soft) ** (1 / soft) * 1.012; w *= k; h *= k;
  const pts = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / soft; return new THREE.Vector3(x0 + Math.sign(c) * Math.abs(c) ** e * w / 2 * (1 + 0.035 * (0.4 - Math.sign(s) * Math.abs(s) ** e)), y0 + Math.sign(s) * Math.abs(s) ** e * h / 2, z0 + z); });
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), n, r, 5, true);
}
// a flat strap along a path, lying on whatever the path lies on
export function strap(points, outward, width, thick) {
  const curve = new THREE.CatmullRomCurve3(points), n = points.length * 5, long = curve.getLength(), pos = [], ind = [], uv = [], T = V(), S = V(), O = V();
  for (let i = 0; i <= n; i++) {
    const u = i / n, p = curve.getPoint(u), j = Math.min(points.length - 2, Math.floor(u * (points.length - 1))), f = u * (points.length - 1) - j; curve.getTangent(u, T); O.copy(outward[j]).lerp(outward[j + 1], f).normalize(); S.crossVectors(T, O).normalize(); O.crossVectors(S, T).normalize();
    for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(p.x + S.x * a * width / 2 + O.x * b * thick, p.y + S.y * a * width / 2 + O.y * b * thick, p.z + S.z * a * width / 2 + O.z * b * thick); uv.push(a, u * long); }
    if (i) for (let k = 0; k < 4; k++) { const a = (i - 1) * 4 + k, b = (i - 1) * 4 + ((k + 1) % 4); ind.push(a, b, a + 4, b, b + 4, a + 4); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind); const o = g.toNonIndexed(); o.computeVertexNormals(); return o;
}
const weld = (list, mat) => { const m = new THREE.Mesh(mergeGeometries(list.map((g) => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'uv'].includes(k)) o.deleteAttribute(k); return o; })), mat); m.castShadow = m.receiveShadow = true; return m; };

export function pack(B) {
  const G = new THREE.Group(), at = B.at, canvas = cloth('canvas', [0.075, 0.070, 0.046], [0.150, 0.138, 0.098], { size: 0.27, lean: 2.0, thread: 1.15 }), hide_ = { size: 0.16, lean: 2.2, thread: 1.3, rough: 0.7 }, leather = cloth('leather', [0.060, 0.034, 0.019], [0.150, 0.088, 0.050], { ...hide_, sewn: true }), wool = cloth('wool', [0.085, 0.040, 0.034], [0.150, 0.082, 0.066], { size: 0.12, lean: 2.4, thread: 2.5, rough: 1 });
  const metal = sheer(new THREE.MeshStandardNodeMaterial({ color: 0x8a7a55, roughness: 0.45, metalness: 0.85 }));
  // the jacket, felt from outside, so everything lies on it (and not on a stray hair)
  B.full.setDrawRange(0, B.full.userData.own ?? Infinity); const skin = new THREE.Mesh(B.full, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster();
  const touch = (o, d, near = 0) => { ray.set(o, d.clone().normalize()); ray.near = near; ray.far = 1; const h = ray.intersectObject(skin, false); return h.length ? h[0].point : null; };
  const y0 = at.chest[1] + 0.02, back = Math.min(...[-0.06, 0, 0.06].map((x) => touch(V(x, y0 + 0.06, -0.7), V(0, 0, 1))?.z ?? -0.12)), W = 0.30, H = 0.40, D = 0.155, cy = y0 - 0.005, cz = back - D / 2 + 0.012;
  const ties = [-0.072, 0.072], main = bag(W, H, D, { seg: 60, at: [0, cy, cz], ties, bulge: 0.12, crumple: 0.0085, pull: 0.009 }), flap = bag(W * 1.03, 0.17, D * 1.12, { soft: 3.2, bulge: 0.05, seg: 36, at: [0, cy + H / 2 - 0.055, cz - 0.004], ties, crumple: 0.0065, pull: 0.009 });
  const pocket = bag(0.19, 0.17, 0.075, { bulge: 0.16, seg: 40, at: [0, cy - 0.085, cz - D / 2 - 0.018], crumple: 0.0065 }), lid = bag(0.198, 0.062, 0.082, { soft: 3, bulge: 0.04, seg: 24, at: [0, cy - 0.026, cz - D / 2 - 0.021], crumple: 0.004, ties: [0], pull: 0.006 });
  const side = [-1, 1].flatMap((s) => [bag(0.07, 0.19, 0.115, { soft: 3, seg: 24, at: [s * (W / 2 + 0.018), cy - 0.08, cz + 0.004], crumple: 0.006 }), bag(0.077, 0.05, 0.123, { soft: 3, bulge: 0.02, seg: 18, at: [s * (W / 2 + 0.019), cy - 0.004, cz + 0.004], crumple: 0.0015 })]);
  // the blanket, with its spiral showing at the ends, cinched where it is tied on
  const ry = cy + H / 2 + 0.052, tube = new THREE.CapsuleGeometry(0.062, 0.27, 8, 40, 56).rotateZ(Math.PI / 2), tp = tube.attributes.position;
  for (let i = 0; i < tp.count; i++) { const x = tp.getX(i), y = tp.getY(i), z = tp.getZ(i), r = Math.hypot(y, z) || 1, end = Math.max(0, Math.abs(x) - 0.12) / 0.075, wrap = Math.atan2(z, y); let k = 1 + folds(x * 0.7, wrap * 0.05, 3) * 0.13 * (1 - end); for (const t of ties) k -= 0.16 * Math.exp(-(((x - t) / 0.02) ** 2)); if (wrap > 1.9 && wrap < 2.15) k -= 0.05; tp.setXYZ(i, x, y * k, z * k); }
  tube.computeVertexNormals(); tube.translate(0, ry, cz + 0.004); tube.userData.solid = (X, Y, Z) => (Math.abs(X) > 0.19 ? 2 : Math.hypot(Y - ry, Z - cz - 0.004) / 0.06);
  const cases = [main, flap, pocket, lid, ...side]; shade([...cases, tube]); G.add(weld(cases, canvas));
  const roll = [tube], lit = (g) => { const t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, 0.8, 0); return g; }; for (const s of [-1, 1]) for (let r = 0.018; r < 0.06; r += 0.013) roll.push(lit(new THREE.TorusGeometry(r, 0.0052, 6, 22).rotateY(Math.PI / 2).translate(s * (0.196 - r * 0.25), ry, cz + 0.004))); G.add(weld(roll, wool));
  const hide = [], brass = [], Zm = V(0, 0, -1);
  for (const s of [-1, 1]) {
    const x = s * 0.072, z = cz - D / 2;
    hide.push(strap([V(x, cy + H / 2 + 0.118, cz + 0.01), V(x, cy + H / 2 + 0.085, cz - 0.058), V(x, cy + H / 2 + 0.01, z - 0.012), V(x, cy + 0.10, z - 0.018), V(x, cy + 0.045, z - 0.013)], [V(0, 1, 0), V(0, 0.6, -0.8), Zm, Zm, Zm], 0.021, 0.004));
    brass.push(new THREE.TorusGeometry(0.0125, 0.0021, 6, 4).rotateZ(Math.PI / 4).translate(x, cy + 0.088, z - 0.024));
    // over the shoulder, down the front, under the arm, and back to the bottom of the bag
    const path = [V(s * 0.075, cy + 0.15, back - 0.004)], out = [V(0, 0.2, -1)], put = (p, o) => { if (!p) return; path.push(p.addScaledVector(o, 0.017)); out.push(o.clone()); };
    for (const a of [-0.95, -0.55, -0.15, 0.25, 0.65]) { const d = V(0, Math.cos(a), Math.sin(a)), o = V(s * (0.092 + a * 0.012), at['arm.L'][1] - 0.10, -0.01); put(touch(o.clone().addScaledVector(d, 0.45), d.clone().negate()), d); }
    { const row = []; for (let y1 = 0.205; y1 > -0.06; y1 -= 0.0325) { const x1 = 0.103 + (0.205 - y1) * 0.112, z = Math.max(...[-0.021, -0.01, 0, 0.01, 0.021].flatMap((w) => [-0.008, 0.008].map((h) => touch(V(s * (x1 + w), y0 + y1 + h, 0.6), V(0, 0, -1))?.z ?? -1))); row.push([x1, y1, z]); }
      const taut = row.map(([, y, z], i) => { let m = z; for (let j = 0; j < i; j++) for (let k = i + 1; k < row.length; k++) m = Math.max(m, row[j][2] + (row[k][2] - row[j][2]) * (y - row[j][1]) / (row[k][1] - row[j][1])); return m; }); row.forEach(([x, y], i) => { path.push(V(s * x, y0 + y, taut[i] + 0.0035)); out.push(V(s * 0.12, 0.05, 1).normalize()); }); }
    for (const [a, y1] of [[0.62, -0.095], [0.05, -0.12], [-0.55, -0.14]]) { const d = V(s * Math.cos(a), 0, Math.sin(a)), o = V(0, y0 + y1, 0); ray.set(o, d); ray.near = 0; ray.far = 0.24; const h = ray.intersectObject(skin, false); if (h.length) put(h.at(-1).point.clone(), d); }
    path.push(V(s * 0.13, cy - H / 2 + 0.05, cz + 0.035)); out.push(V(s, 0, -0.3).normalize());
    hide.push(strap(path, out, 0.044, 0.010));
    brass.push(new THREE.TorusGeometry(0.018, 0.0026, 6, 4).rotateZ(Math.PI / 4).translate(path[12]?.x ?? 0, path[12]?.y ?? y0, (path[12]?.z ?? 0.1) + 0.012));
  }
  // bound edges, the pocket's strap, a loop to hang it by
  const cord = [piping(W, H, D, -D * 0.30, [0, cy, cz]), piping(0.19, 0.17, 0.075, -0.021, [0, cy - 0.085, cz - D / 2 - 0.018], { n: 48 })].map(lit), band = cloth('leather', [0.045, 0.030, 0.020], [0.10, 0.068, 0.044], hide_); G.add(weld(cord, band));
  { const z = cz - D / 2 - 0.018 - 0.041; hide.push(strap([V(0, cy + 0.008, z + 0.012), V(0, cy - 0.02, z - 0.004), V(0, cy - 0.055, z - 0.006), V(0, cy - 0.082, z - 0.004)], [Zm, Zm, Zm, Zm], 0.018, 0.0035)); brass.push(new THREE.TorusGeometry(0.0115, 0.002, 6, 4).rotateZ(Math.PI / 4).translate(0, cy - 0.062, z - 0.011)); }
  hide.push(strap([V(-0.026, ry - 0.01, back + 0.004), V(-0.02, ry + 0.052, back - 0.004), V(0.02, ry + 0.052, back - 0.004), V(0.026, ry - 0.01, back + 0.004)], [Zm, Zm, Zm, Zm], 0.016, 0.004));
  G.add(weld(hide, leather), weld(brass, metal));
  B.attach('chest', G, 0, 0, 0); G.name = 'pack';
  B.full.setDrawRange(0, Infinity);
  return { group: G, cy, cz, W, H, D, thin: THIN, cloth: { leather, band, metal }, dark: sheer(new THREE.MeshStandardNodeMaterial({ color: 0x0b0908, roughness: 1, metalness: 0 })) };
}
