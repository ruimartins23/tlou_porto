// CINZA — what the player carries. Each model points down -z with its origin near the
// trigger, and brings the hands that hold it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { texture, positionGeometry, normalGeometry, vec3, vec2, mix, smoothstep, float, abs } from 'three/tsl';
import { Hand } from './engine/hands.js';
import { NOISE, surface } from './engine/materials.js';

let M = null;
function mats() {
  if (M) return M;
  // blued steel gone brown where hands have been, bright where the finish has worn off
  const steel = (base, rust) => {
    const m = new THREE.MeshStandardNodeMaterial();
    const P = positionGeometry, n = texture(NOISE, P.zy.div(0.07).add(P.x.mul(9))), s = texture(NOISE, vec2(P.z.div(0.35), P.y.add(P.x).div(0.012)));
    const old = smoothstep(0.5, 0.95, n.b.mul(0.6).add(s.r.mul(0.4))).mul(rust), worn = smoothstep(0.6, 0.85, n.g).mul(0.5);
    m.colorNode = mix(mix(vec3(...base), vec3(0.30, 0.29, 0.28), worn.mul(0.45)), vec3(0.10, 0.055, 0.032), old);
    m.metalnessNode = float(0.92).sub(old.mul(0.7));
    m.roughnessNode = float(0.34).add(s.g.mul(0.16)).add(old.mul(0.38));
    return m;
  };
  M = {
    steel: steel([0.075, 0.08, 0.09], 0.55), dark: steel([0.035, 0.037, 0.042], 0.35),
    brass: new THREE.MeshStandardMaterial({ color: 0xa27a34, roughness: 0.38, metalness: 0.9 }),
    walnut: surface({ scan: 'wood_planks_grey', name: 'walnut', size: 0.24, tint: '#6a3f22', gain: 0.75, vary: 0.3, bump: 0.35, rough: 0.72, local: 1 }),
    plank: surface({ scan: 'weathered_planks', name: 'plank', size: 0.62, tint: '#8a857b', vary: 0.3, bump: 1.2, local: 1 }),
    cloth: new THREE.MeshStandardMaterial({ color: 0x4a4335, roughness: 0.98 }),
    nail: new THREE.MeshStandardMaterial({ color: 0x6b5a4c, roughness: 0.6, metalness: 0.75 }),
  };
  return M;
}

// A side profile (x forward, y up) given a thickness and a rounded edge.
function side(points, width, bevel = 0.002, smooth = false) {
  const s = new THREE.Shape();
  if (smooth) { const c = new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y)).concat(new THREE.Vector2(...points[0]))); s.setFromPoints(c.getPoints(points.length * 7)); }
  else { s.moveTo(...points[0]); for (const p of points.slice(1)) s.lineTo(...p); s.closePath(); }
  const d = Math.max(0.0005, width - bevel * 2);
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelOffset: -bevel * 0.8, bevelSegments: 4, curveSegments: 10 }).translate(0, 0, -d / 2).rotateY(Math.PI / 2);
}
const rod = (r, len, x, y, from, seg = 24, r2 = r) => new THREE.CylinderGeometry(r2, r, len, seg).rotateX(-Math.PI / 2).translate(x, y, -(from + len / 2));
const ring = (r, t, x, y, fwd, sy = 1) => new THREE.TorusGeometry(r, t, 8, 26).scale(1, sy, 1).rotateY(Math.PI / 2).translate(x, y, -fwd);
const weld = (list, mat) => {
  const m = new THREE.Mesh(mergeGeometries(list.map((g) => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'uv'].includes(k)) o.deleteAttribute(k); return o; })), mat);
  m.frustumCulled = false; return m;
};

const FIST = [[0.45, 0.7, 0.5], [1.02, 1.28, 0.8], [1.08, 1.34, 0.85], [1.12, 1.36, 0.85], [1.16, 1.34, 0.8]];
const TRIGGER = [[0.42, 0.72, 0.55], [0.42, 0.72, 0.42], [1.02, 1.36, 0.85], [1.08, 1.38, 0.85], [1.14, 1.34, 0.8]];
const CRADLE = [[0.05, 0.22, 0.2], [0.62, 0.92, 0.5], [0.66, 0.98, 0.55], [0.7, 1.0, 0.55], [0.74, 0.98, 0.5]];

export function plank() {
  const m = mats(), g = new THREE.Group();
  const TURN = -0.95;                                // broad side towards the eye
  let r = 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  // sawn at one end, torn off at the other
  const top = [], bot = [];
  for (let i = 0; i <= 7; i++) { const x = -0.1 + i * 0.094; top.push([x, 0.042 + (rnd() - 0.5) * 0.004]); bot.push([x, -0.042 + (rnd() - 0.5) * 0.004]); }
  const torn = [[0.60, 0.037], [0.575, 0.024], [0.628, 0.013], [0.585, 0.003], [0.612, -0.008], [0.566, -0.016], [0.594, -0.035]];
  const wood = side([...bot.slice(0, 7), ...torn.reverse(), ...top.slice(0, 7).reverse()], 0.028, 0.0025).rotateZ(TURN);
  g.add(weld([wood], m.plank));
  const nails = [];
  for (const [z, y, bend, out] of [[0.5, 0.012, 0.35, 1], [0.455, -0.014, -0.2, 1], [0.53, -0.012, 0.15, -1], [0.41, 0.016, 0.5, 1]]) {
    nails.push(new THREE.CylinderGeometry(0.0021, 0.0008, 0.062, 7).rotateZ(-Math.PI / 2 * out).rotateX(bend * 0.6).rotateY(bend).translate(out * 0.03, y, -z).rotateZ(TURN));
    nails.push(new THREE.CylinderGeometry(0.0055, 0.0055, 0.0016, 10).rotateZ(Math.PI / 2).translate(-out * 0.0152, y, -z).rotateZ(TURN));
  }
  g.add(weld(nails, m.nail));
  const wrap = [];
  for (let i = 0; i < 9; i++) wrap.push(new THREE.TorusGeometry(0.0285, 0.0062, 6, 20).scale(0.72, 1.5, 1).rotateZ(TURN).rotateX(0.16 + (rnd() - 0.5) * 0.1).translate(0, 0, 0.075 - i * 0.0118));
  g.add(weld(wrap, m.cloth));
  const h = new Hand('R').hold(...FIST).at(0.019, -0.012, 0.018, -0.98, 0, 0.0).elbow(0.30, -0.28, 0.92);
  g.add(h.group); g.userData.arm = { h, way: new THREE.Vector3(0.30, -0.28, 0.92).normalize() };
  g.userData.rest = { pos: new THREE.Vector3(0.30, -0.27, -0.42), rot: new THREE.Euler(0.64, -0.04, -0.12) };
  return g;
}

export function revolver() {
  const m = mats(), g = new THREE.Group();
  const frame = side([[-0.036, 0.046], [-0.026, 0.058], [0.058, 0.058], [0.064, 0.05], [0.064, 0.0], [0.05, -0.006], [0.0, -0.01], [-0.024, -0.004], [-0.05, 0.004], [-0.052, 0.026]], 0.021, 0.0035);
  const barrel = rod(0.0088, 0.108, 0, 0.0425, 0.062, 28, 0.0082), shroud = rod(0.0058, 0.066, 0, 0.0262, 0.06, 16), rib = side([[0.06, 0.0495], [0.168, 0.0495], [0.168, 0.0525], [0.06, 0.0525]], 0.007, 0.0008);
  const crown = new THREE.TorusGeometry(0.0066, 0.0019, 8, 24).translate(0, 0.0425, -0.17);
  g.add(weld([frame, barrel, shroud, rib, crown], m.steel));
  // the cylinder, with its flutes
  const c = new THREE.Shape(), N = 72; for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2, q = 0.0205 - 0.0036 * Math.pow(Math.max(0, Math.cos(a * 6)), 2.4); c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
  const drum = new THREE.ExtrudeGeometry(c, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.0014, bevelSegments: 2 }).translate(0, 0.027, -0.0525);
  const front = side([[0.146, 0.052], [0.169, 0.052], [0.162, 0.0625], [0.156, 0.0625]], 0.0032, 0.0005), notchL = side([[-0.022, 0.057], [-0.008, 0.057], [-0.008, 0.062], [-0.022, 0.063]], 0.004, 0.0005).translate(-0.0042, 0, 0), notchR = notchL.clone().translate(0.0084, 0, 0);
  const hammer = side([[-0.038, 0.03], [-0.026, 0.05], [-0.030, 0.058], [-0.05, 0.066], [-0.058, 0.0625], [-0.046, 0.054], [-0.05, 0.034]], 0.008, 0.0015, true);
  const trig = side([[0.012, -0.006], [0.018, -0.006], [0.0155, -0.018], [0.0185, -0.028], [0.0145, -0.028], [0.010, -0.018]], 0.006, 0.001, true);
  const bore = new THREE.CircleGeometry(0.0062, 18).rotateY(Math.PI).translate(0, 0.0425, -0.1702);
  g.add(weld([drum, front, notchL, notchR, hammer, trig, ring(0.0185, 0.0021, 0, -0.0165, 0.016, 0.86), bore], m.dark));
  g.add(weld([side([[-0.03, 0.002], [-0.014, -0.012], [-0.021, -0.045], [-0.030, -0.082], [-0.044, -0.097], [-0.066, -0.093], [-0.070, -0.075], [-0.060, -0.045], [-0.053, -0.016], [-0.053, 0.014]], 0.030, 0.009, true)], m.walnut));
  g.add(weld([new THREE.CylinderGeometry(0.0032, 0.0032, 0.0312, 12).rotateZ(Math.PI / 2).translate(0, -0.035, 0.043)], m.brass));
  const h = new Hand('R').hold(...TRIGGER).at(0.017, -0.030, 0.040, -0.30, 0.10, 0).elbow(0.17, -0.56, 0.82);
  g.add(h.group);
  g.scale.setScalar(1.12);
  g.userData.rest = { pos: new THREE.Vector3(0.135, -0.145, -0.36), rot: new THREE.Euler(0.02, 0.07, 0.03) };
  g.userData.aim = new THREE.Vector3(0, -0.0735, -0.43);
  g.userData.muzzle = new THREE.Vector3(0, 0.0425, -0.185);
  return g;
}

export function shotgun() {
  const m = mats(), g = new THREE.Group(), L = 0.29;
  const tubes = [], dark = [];
  for (const s of [-1, 1]) {
    tubes.push(rod(0.0122, L, s * 0.0122, 0.03, 0.05, 28, 0.0112), new THREE.TorusGeometry(0.0096, 0.0018, 8, 24).translate(s * 0.0122, 0.03, -0.05 - L));
    dark.push(new THREE.CircleGeometry(0.0088, 20).rotateY(Math.PI).translate(s * 0.0122, 0.03, -0.05 - L));
    // outside hammers, both back
    dark.push(side([[-0.022, 0.012], [-0.006, 0.02], [-0.012, 0.036], [-0.030, 0.052], [-0.042, 0.054], [-0.034, 0.044], [-0.026, 0.028]], 0.0065, 0.0014, true).translate(s * 0.0235, 0, 0));
    tubes.push(new THREE.CylinderGeometry(0.0075, 0.0075, 0.004, 16).rotateZ(Math.PI / 2).translate(s * 0.0205, 0.018, 0.012));
  }
  const receiver = side([[-0.052, 0.034], [-0.03, 0.043], [0.052, 0.043], [0.056, 0.036], [0.056, 0.0], [0.03, -0.006], [-0.03, -0.004], [-0.056, 0.006]], 0.039, 0.005);
  g.add(weld([...tubes, receiver, rod(0.0022, L - 0.004, 0, 0.0405, 0.05, 8)], m.steel));
  const lever = side([[-0.05, 0.043], [-0.012, 0.043], [-0.012, 0.047], [-0.044, 0.0485]], 0.008, 0.0012);
  for (const f of [0.012, -0.012]) dark.push(side([[f, -0.004], [f + 0.006, -0.004], [f + 0.003, -0.016], [f + 0.007, -0.027], [f + 0.003, -0.027], [f - 0.002, -0.016]], 0.005, 0.0009, true));
  dark.push(lever, ring(0.0215, 0.0023, 0, -0.018, 0.002, 0.84));
  g.add(weld(dark, m.dark));
  const stock = side([[-0.046, 0.034], [-0.034, 0.0], [-0.048, -0.036], [-0.070, -0.078], [-0.094, -0.098], [-0.120, -0.088], [-0.118, -0.066], [-0.094, -0.030], [-0.078, 0.004], [-0.066, 0.030]], 0.035, 0.0105, true);
  const fore = side([[0.062, 0.018], [0.062, 0.002], [0.09, -0.008], [0.15, -0.010], [0.192, -0.002], [0.200, 0.012], [0.196, 0.02]], 0.044, 0.010, true);
  g.add(weld([stock, fore], m.walnut));
  g.add(weld([new THREE.SphereGeometry(0.0026, 12, 8).translate(0, 0.0452, -0.335)], m.brass));
  const r = new Hand('R').hold(...TRIGGER).at(0.020, -0.026, 0.066, -0.42, 0.10, 0).elbow(0.22, -0.58, 0.80);
  const l = new Hand('L').hold(...CRADLE).at(-0.004, -0.0165, -0.138, 0.10, -0.62, 1.22).elbow(-0.34, -0.66, 0.67);
  g.add(r.group, l.group);
  g.scale.setScalar(1.05);
  g.userData.rest = { pos: new THREE.Vector3(0.125, -0.155, -0.33), rot: new THREE.Euler(0.03, 0.08, 0.03) };
  g.userData.aim = new THREE.Vector3(0, -0.056, -0.36);
  g.userData.muzzle = new THREE.Vector3(0, 0.03, -0.36);
  return g;
}
