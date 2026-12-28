// CINZA — where Inês carries what is not in her hand: a holster on the strap of the rucksack, a
// scabbard from the belt under her jacket down the right thigh, two loops at the side of the bag.
// Each is cut round the thing that goes in it, in that thing's own measure (see arms.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { strap } from './pack.js';
import { side } from './arms.js';

const V = (...a) => new THREE.Vector3(...a), X = V(1, 0, 0);
// one mesh of many pieces; `lit`: plain leather, open to the light
const weld = (list, mat) => { const m = new THREE.Mesh(mergeGeometries(list.map((g) => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'uv'].includes(k)) o.deleteAttribute(k); return o; })), mat); m.castShadow = m.receiveShadow = true; return m; };
const lit = (g, k = 0.9) => { const t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, k, 0); return g; };
// [forward, up] of the gun to a place on it, `x` to the side
const on = ([f, u], x) => V(x, u, -f);
// a seam: a narrow sewn strip along points of the outline, on both faces
const seam = (points, x, w = 0.011) => [-1, 1].map((s) => strap(points.map((p) => on(p, s * x)), points.map(() => V(s, 0, 0)), w, 0.0012));
// a band right round the outside: half the width, from `lo` to `hi`
const band = (f, x, lo, hi, w, inner = 0) => { const r = 0.007, pts = [], out = []; for (const [sx, y, a] of [[1, hi, 0.25], [-1, hi, 0.75], [-1, lo, 1.25], [1, lo, 1.75]]) for (const k of [-0.17, 0, 0.17]) { const c = Math.cos((a + k) * Math.PI), n = Math.sin((a + k) * Math.PI), e = sx < 0 ? x + inner : x; pts.push(V(sx * (e - r) + c * r, y - Math.sign(n) * r + n * r, -f)); out.push(V(c, n, 0)); } pts.push(pts[0].clone(), pts[1].clone()); out.push(out[0].clone(), out[1].clone()); return strap(pts, out, w, 0.0026); };
// what is seen of the inside when it is empty
const mouth = (f, lo, hi, x) => { const s = new THREE.Shape(), h = (hi - lo) / 2; s.absellipse(0, 0, x, h, 0, Math.PI * 2); return new THREE.ShapeGeometry(s, 20).translate(0, lo + h, -f + 0.0009); };

export function gear(weapons, draw, pack) {
  const { band: hide, leather, metal } = pack.cloth, dark = pack.dark, out = {};
  const like = (k) => { const g = new THREE.Group(), [node, p, q] = draw.place(k); g.position.copy(p); g.quaternion.copy(q); g.scale.copy(weapons.models[k].scale); g.name = `gear ${k}`; node.add(g); return (out[k] = g); };

  { const g = like('revolver');
    const drum = side([[0.006, 0.050], [0.010, 0.064], [0.062, 0.065], [0.082, 0.060], [0.082, 0.008], [0.060, -0.006], [0.030, -0.012], [0.012, -0.008], [0.006, 0.010]], 0.051, 0.015), pipe = side([[0.05, 0.060], [0.10, 0.063], [0.176, 0.066], [0.184, 0.060], [0.184, 0.024], [0.176, 0.018], [0.10, 0.008], [0.05, 0.0]], 0.033, 0.011), welt = side([[0.018, 0.004], [0.018, -0.018], [0.060, -0.014], [0.110, 0.000], [0.180, 0.010], [0.180, 0.03]], 0.007, 0.0018);
    g.add(weld([drum, pipe, welt].map((o) => lit(o)).concat(lit(band(0.107, 0.0205, 0.006, 0.068, 0.017, 0.013)), lit(band(0.155, 0.0195, 0.012, 0.070, 0.017, 0.013))), hide)); g.add(weld(seam([[0.024, -0.011], [0.060, -0.0075], [0.110, 0.0055], [0.176, 0.0155]], 0.0036), leather)); g.add(weld([mouth(0.0058, 0.006, 0.054, 0.0195)], dark));
    g.add(weld([1].map((s) => new THREE.CylinderGeometry(0.0042, 0.0046, 0.0024, 14).rotateZ(Math.PI / 2).translate(s * 0.0262, 0.052, -0.030)), metal)); }

  { const g = like('shotgun');
    const case_ = side([[0.046, 0.046], [0.052, 0.0505], [0.20, 0.0505], [0.348, 0.049], [0.357, 0.042], [0.357, 0.018], [0.348, 0.011], [0.222, 0.004], [0.198, -0.010], [0.150, -0.018], [0.090, -0.016], [0.058, -0.008], [0.046, 0.004]], 0.058, 0.015), welt = side([[0.060, 0.0], [0.060, -0.022], [0.095, -0.029], [0.155, -0.031], [0.210, -0.020], [0.235, -0.008], [0.350, 0.000], [0.350, 0.02]], 0.007, 0.0018);
    g.add(weld([case_, welt].map((o) => lit(o)).concat(lit(band(0.085, 0.0300, -0.018, 0.0525, 0.022)), lit(band(0.300, 0.0300, 0.009, 0.052, 0.018))), hide)); g.add(weld(seam([[0.066, -0.0165], [0.098, -0.0225], [0.153, -0.0245], [0.206, -0.0145], [0.235, -0.0025], [0.345, 0.0055]], 0.0036), leather)); g.add(weld([mouth(0.0458, -0.002, 0.045, 0.0235)], dark));
    // the skirt it is sewn to goes up under the jacket, to the belt nobody sees
    const node = draw.place('shotgun')[0], skirt = new THREE.Group(); skirt.position.copy(draw.origin('hook')).negate(); node.add(skirt); const edge = [[0.060, 0.860], [0.062, 0.780], [0.052, 0.690], [0.032, 0.610], [0.006, 0.575], [-0.022, 0.600], [-0.044, 0.680], [-0.052, 0.780], [-0.048, 0.860]];
    const sheet = new THREE.Shape(new THREE.SplineCurve(edge.map(([z, y]) => new THREE.Vector2(z, y))).getPoints(48)); const flat = new THREE.ExtrudeGeometry(sheet, { depth: 0.003, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.001, bevelSegments: 2 }).rotateY(-Math.PI / 2), p = flat.attributes.position;
    const lean = (y) => -0.2325 + Math.max(0, y - 0.775) * 0.36; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + lean(p.getY(i))); flat.computeVertexNormals(); skirt.add(weld([lit(flat)], hide)); skirt.add(weld([strap(edge.map(([z, y]) => V(lean(y) - 0.0042, y + (y < 0.62 ? 0.009 : 0), z + (z > 0.01 ? -0.009 : z < -0.01 ? 0.009 : 0))), edge.map(() => V(-1, 0, 0)), 0.011, 0.001)], leather)); g.userData.with = skirt; }

  { const g = like('plank'), T = -0.95, loops = [0.115, 0.375].map((f) => band(f, 0.0185, -0.0465, 0.0465, 0.024).rotateZ(T)); g.add(weld(loops, leather)); }
  return out;
}
