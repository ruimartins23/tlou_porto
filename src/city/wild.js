// CINZA — what eight years without anybody did to the open ground on the south bank. The yards
// and slopes behind the lodges were gardens, orchards and vines: the posts still stand in their
// rows, and everything between them has been left to get on with it.
import { Dresser, nearRoute } from './dress.js';

const rng = (s) => { s = (Math.abs(Math.floor(s)) % 2147483646) + 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const dot = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };
const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (dot(i, j) * (1 - a) + dot(i + 1, j) * a) * (1 - b) + (dot(i, j + 1) * (1 - a) + dot(i + 1, j + 1) * a) * b; };
const SOUTH = 150, EARTH = 3, GRASS = 4;

// Bare earth does not stay bare: grass comes in from the edges, in patches.
export function greening(land) {
  const { box, kinds, KW, KD, K } = land;
  for (let j = Math.floor((SOUTH - box.z1) / K); j < KD; j++) for (let i = 0; i < KW; i++) { const n = j * KW + i; if (kinds[n] !== EARTH) continue; const x = box.x1 + i * K, z = box.z1 + j * K; if (noise(x / 13, z / 13) * 0.6 + noise(x / 4.1 + 9, z / 4.1) * 0.28 + noise(x / 1.3, z / 1.3 + 5) * 0.12 + (dot(i, j) - 0.5) * 0.16 + (noise(x / 2.2, z / 2.2 + 31) - 0.5) * 0.16 > 0.38) kinds[n] = GRASS; }
}

const FIELDS = [
  { x: -203, z: 616, r: 82, kind: 'vines' }, { x: 200, z: 610, r: 74, kind: 'vines' }, { x: 59, z: 584, r: 70, kind: 'orchard' }, { x: -54, z: 443, r: 30, kind: 'vines' }, { x: -335, z: 555, r: 34, kind: 'orchard' },
];

export function overgrow(world, land) {
  const P = world.physics, r = rng(4711), D = new Dresser(world, land), W = land.map.wild = { vines: [], trees: [], shrubs: [], grass: [] };
  const soft = (x, z) => { const k = land.kindAt(x, z); return k === EARTH || k === GRASS; };
  const clear = (x, z, R) => { if (!land.within(x, z) || !soft(x, z) || land.shore(x, z) < R + 1) return false; const y = land.at(x, z); if (P.inside(x, y + 0.7, z)) return false; for (let k = 0; k < 8; k++) { const a = k * 0.785, X = x + Math.cos(a) * R, Z = z + Math.sin(a) * R; if (!soft(X, Z) || P.inside(X, land.at(X, Z) + 0.7, Z)) return false; } return true; };
  // from the Morro you see the whole of Porto across the water: nothing tall may stand in the way
  const view = (x, z) => x > 236 && x < 480 && z < 352;
  const grow = (x, z, k) => { W.trees.push(x, z, k); const y = land.at(x, z); P.made('wood', () => P.addCylinder(x, z, 0.12 + 0.14 * k, y - 0.5, y + 3 * k)); };
  const used = (x, z) => FIELDS.some((f) => f.kind === 'vines' && Math.hypot(x - f.x, z - f.z) < f.r && noise(x / 29 + 3, z / 29) > 0.22);

  for (const f of FIELDS) {
    const gx = land.at(f.x + 14, f.z) - land.at(f.x - 14, f.z), gz = land.at(f.x, f.z + 14) - land.at(f.x, f.z - 14), g = Math.hypot(gx, gz) || 1, ux = -gz / g, uz = gx / g, step = f.kind === 'vines' ? 2.4 : 6.6;      // along the slope, as it was dug
    for (let v = -f.r; v <= f.r; v += step) {
      if (f.kind === 'orchard') { for (let u = -f.r; u <= f.r; u += step) { const x = f.x + ux * u - uz * v + (r() - 0.5) * 1.1, z = f.z + uz * u + ux * v + (r() - 0.5) * 1.1; if (Math.hypot(u, v) < f.r && r() > 0.2 && nearRoute(x, z) > 4 && clear(x, z, 1.8)) grow(x, z, 0.44 + r() * 0.2); } continue; }
      let a = null, last = null; const end = () => { if (a !== null && last - a >= 4) for (let s = a; s < last - 0.5; s += 4.8) { const e = Math.min(last, s + 4.8), at = (u) => [f.x + ux * u - uz * v, f.z + uz * u + ux * v]; W.vines.push([...at(s), ...at(e)]); } a = null; };
      for (let u = -f.r; u <= f.r; u += 0.8) { const x = f.x + ux * u - uz * v, z = f.z + uz * u + ux * v; if (Math.hypot(u, v) < f.r && used(x, z) && nearRoute(x, z) > 3 && clear(x, z, 1.1)) { a ??= u; last = u; } else end(); } end();
    }
  }

  const { x1, x2, z2 } = land.map.sealed || land.box;
  for (let gz = SOUTH; gz < z2 - 1; gz += 5) for (let gx = x1 + 1; gx < x2 - 1; gx += 5) {
    const x = gx + r() * 5, z = gz + r() * 5, thick = noise(x / 36, z / 36) * 0.7 + noise(x / 11, z / 11) * 0.3, a = r(), b = r(), c = r(); if (!clear(x, z, 0.7)) continue; const way = nearRoute(x, z), rows = used(x, z);
    if (r() < 0.62 + thick * 0.6) W.grass.push([x, z, 9 + Math.floor(thick * 22), clear(x, z, 2.7) ? 2.6 : 0.6, (land.kindAt(x, z) === GRASS ? 1 : 0.72) * (0.7 + thick * 0.7)]);
    if (rows) continue;
    if (way > 4.5 && a < 0.045 + Math.max(0, thick - 0.45) * 0.5 && !(view(x, z) && (z < 300 || a > 0.03)) && clear(x, z, 2.1)) grow(x, z, 0.55 + b * 0.5);
    else if (way > 2.6 && b < 0.1 + Math.max(0, thick - 0.4) * 1.5 && clear(x, z, 1.1)) { const R = (0.7 + c * 1.1) * (view(x, z) ? 0.65 : 1); W.shrubs.push([x, z, R, R * (0.75 + a * 0.5)]); }
  }

  // casks rolled out to the end of the rows and never fetched
  for (const [x, z, n] of [[-168, 588, 5], [-226, 566, 3], [168, 596, 5], [226, 572, 4], [40, 548, 3], [-40, 452, 3]]) for (let k = 0, t = 0; k < n && t < 40; t++) { const X = x + (r() - 0.5) * 9, Z = z + (r() - 0.5) * 9; if (nearRoute(X, Z) < 2.5 || !D.room(X, Z, 0.55, 0.3)) continue; D.put('wine_barrel_01', X, Z, r() * 6.28, { part: 'barrel', lie: r() < 0.45 ? 'x' : null, tilt: true, sink: 0.05, dust: 0.6 }); k++; }
  return W;
}
