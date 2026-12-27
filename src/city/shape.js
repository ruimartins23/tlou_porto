// CINZA — what the map says about each building and wall, worked out the same way by the
// page (which needs to know what stops a body) and by the workers (which draw it).

export const TILE = 64;

// The hills, as plain numbers: the same two triangles per square everywhere.
export class Heights {
  constructor({ h, W, D, G, box }) { Object.assign(this, { h, W, D, G, box }); }
  at(x, z) {
    const { W, D, G, box, h } = this, u = Math.max(0, Math.min(W - 1.001, (x - box.x1) / G)), v = Math.max(0, Math.min(D - 1.001, (z - box.z1) / G)), i = u | 0, j = v | 0, p = u - i, q = v - j, n = j * W + i;
    return p + q < 1 ? h[n] + (h[n + 1] - h[n]) * p + (h[n + W] - h[n]) * q : h[n + W + 1] + (h[n + W] - h[n + W + 1]) * (1 - p) + (h[n + 1] - h[n + W + 1]) * (1 - q);
  }
}

const STONE = /church|chapel|cathedral|public|civic|government|monastery|train_station|military|bank|religious|university|theatre|place_of_worship/;

// what to draw a building as, when it is not a house. The avenue was built all of a piece in
// granite, so there everything tall is.
const HOLY = (k, n, a) => (/church|chapel/.test(k) || /^(Igreja|Capela)/.test(n)) && !/Serra do Pilar|Hospital/.test(n) && a > 28 && a < 1900;
const GRAND = (k, n, a, x, z, h) => a > 90 && (STONE.test(k) || /Pal[aá]ci|Palacete|Teatro|Coliseu|Bolsa|Hospital|Estação|Banco|Museu|Convento|Mosteiro|Paço|Tribunal|Cadeia|Serra do Pilar/.test(n) || (x > 85 && x < 215 && z > -1060 && z < -610 && h > 9));

// Surveyed outlines run a hand's breadth into each other, and then two fronts stand on one
// plane and flicker. Draw in one of every such pair by a centimetre or two, as much as it
// takes for nothing on the one to lie where something on the other does.
const PROUD = [0, 0.035, 0.06, 0.07, 0.09, 0.13];
const clash = (d) => PROUD.some((a) => PROUD.some((b) => Math.abs(d + a - b) < 0.009));
export function separate(map) {
  if (map.apart) return map; map.apart = true;
  const G = 16, grid = new Map(), list = map.buildings, drawn = new Float32Array(list.length);
  list.forEach((raw, i) => {
    const q = raw[0], n = q.length / 2, P = (k) => [q[(k % n) * 2] / 20, q[(k % n) * 2 + 1] / 20], mine = [], with_ = [];
    for (let k = 0; k < n; k++) {
      const a = P(k), c = P(k + 1), L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.3) continue; const nx = (c[1] - a[1]) / L, nz = -(c[0] - a[0]) / L, e = { i, a, c, L, nx, nz, shared: raw[2][k] === '0' }; mine.push(e);
      const x1 = Math.floor((Math.min(a[0], c[0]) - 0.3) / G), x2 = Math.floor((Math.max(a[0], c[0]) + 0.3) / G), z1 = Math.floor((Math.min(a[1], c[1]) - 0.3) / G), z2 = Math.floor((Math.max(a[1], c[1]) + 0.3) / G); e.cells = [];
      for (let x = x1; x <= x2; x++) for (let z = z1; z <= z2; z++) { const id = `${x}|${z}`; e.cells.push(id); for (const o of grid.get(id) || []) {
        if (o.nx * nx + o.nz * nz < 0.995) continue; const s = (p) => ((p[0] - a[0]) * (c[0] - a[0]) + (p[1] - a[1]) * (c[1] - a[1])) / L, u = s(o.a), v = s(o.c); if (Math.min(Math.max(u, v), L) - Math.max(Math.min(u, v), 0) < 0.01) continue;
        const m = (Math.max(0, Math.min(u, v)) + Math.min(L, Math.max(u, v))) / 2 / L, x0 = a[0] + (c[0] - a[0]) * m, z0 = a[1] + (c[1] - a[1]) * m, d = (x0 - o.a[0]) * o.nx + (z0 - o.a[1]) * o.nz; if (Math.abs(d) < 0.32) with_.push([d, o.i]);
      } }
    }
    let k = 0; if (with_.length) while (k < 14 && with_.some(([d, j]) => clash(d - k * 0.01 + drawn[j]))) k++; drawn[i] = k < 14 ? k * 0.01 : 0.02; if (k) raw[7] = drawn[i];
    for (const e of mine) for (const id of e.cells) { if (!grid.has(id)) grid.set(id, []); grid.get(id).push(e); }
  });
  return map;
}
// the outline drawn in by d all round
function drawIn(p, d) {
  const n = p.length; let s = 0; for (let i = 0; i < n; i++) { const a = p[i], c = p[(i + 1) % n]; s += a[0] * c[1] - c[0] * a[1]; } const g = Math.sign(s) || 1;
  return p.map((b, i) => { const a = p[(i + n - 1) % n], c = p[(i + 1) % n], l1 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, l2 = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1, u = [(b[0] - a[0]) / l1, (b[1] - a[1]) / l1], v = [(c[0] - b[0]) / l2, (c[1] - b[1]) / l2], k = 1 + u[0] * v[0] + u[1] * v[1]; if (k < 0.12) return b; return [b[0] - ((u[1] + v[1]) / k) * d * g, b[1] + ((u[0] + v[0]) / k) * d * g]; });
}

// [points x20, height x10, edges, ruin, kind, name, open runs of shared walls x10] -> something to build
export function building(raw, i, land) {
  const [q, h10, edges, ruin, kind, name, bare, inward, arch] = raw, n = q.length / 2; let p = [];
  for (let k = 0; k < n; k++) p.push([q[k * 2] / 20, q[k * 2 + 1] / 20]); if (inward) p = drawIn(p, inward);
  let cx = 0, cz = 0, lo = Infinity, hi = -Infinity, fs = 0, fn = 0, area = 0, dip = Infinity;
  for (let k = 0; k < n; k++) {
    const a = p[k], c = p[(k + 1) % n], g = land.at(a[0], a[1]); cx += a[0]; cz += a[1]; lo = Math.min(lo, g); hi = Math.max(hi, g); area += a[0] * c[1] - c[0] * a[1];
    if (edges[k] === '2') { fs += g + land.at(c[0], c[1]); fn += 2; }
    // the hill can dip between two corners, and the foundations go down to the lowest of it
    const m = Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / 1.4); for (let s = 1; s < m; s++) dip = Math.min(dip, land.at(a[0] + ((c[0] - a[0]) * s) / m, a[1] + ((c[1] - a[1]) * s) / m));
  }
  area = Math.abs(area / 2);
  const mean = fn ? fs / fn : (lo + hi) / 2, y = Math.min(lo, dip) - 0.05, top = Math.max(mean + h10 / 10, Math.min(hi + 3, mean + h10 / 10 + 3.5));
  const k = kind || '', nm = name || '', style = ruin ? '' : HOLY(k, nm, area) ? 'church' : GRAND(k, nm, area, cx / n, cz / n, h10 / 10) ? 'grand' : '';
  // a wall is measured from its first corner and drawn from its second
  const open = []; if (bare) for (let j = 0; j < bare.length; j += 3) { const k = bare[j], a = p[k], c = p[(k + 1) % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]); (open[k] ||= []).unshift([Math.max(0, L - bare[j + 2] / 10), Math.min(L, L - bare[j + 1] / 10)]); }
  return { i, p, edges, open, style, ruin: !!ruin, kind: k, name: nm, stone: STONE.test(kind || ''), cx: cx / n, cz: cz / n, y, H: (top - y) * (ruin ? 0.52 : 1), area, lift: arch ? hi + arch / 10 - y : 0 };
}

// A house that stands over a street: the ground floor is an arch at either end, on a pier each side.
// Where each front is, how wide the piers are, and where the arch springs from them.
export function archway(b) {
  const out = [], T = 0.55; if (!b.lift) return out; const n = b.p.length;
  for (let k = 0; k < n; k++) {
    if (b.edges[k] === '0') continue; const c = b.p[k], a = b.p[(k + 1) % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 2.6) continue;
    const ux = (c[0] - a[0]) / L, uz = (c[1] - a[1]) / L, nx = uz, nz = -ux, s = Math.sign((b.cx - a[0]) * nx + (b.cz - a[1]) * nz) || 1, pier = L > 5.2 ? Math.min(1.5, (L - 4.2) / 2) : 0.35, half = L / 2 - pier, rise = Math.min(half * 0.62, b.lift * 0.32);
    out.push({ a, ux, uz, nx: -nx * s, nz: -nz * s, L, T, pier, half, rise, spring: b.lift - 0.45 - rise, piers: [pier / 2, L - pier / 2].map((u) => ({ x: a[0] + ux * u + nx * s * T / 2, z: a[1] + uz * u + nz * s * T / 2, hu: pier / 2, hv: T / 2 })) });
  }
  return out;
}

// A wall as straight runs with a height for each.
const HIGH = { cordon: 4.4, wall: 1.7, retaining_wall: 0.95, city_wall: 1.3, fence: 1.15, hedge: 1.2 };
// Eight years ago the army closed the city with whatever stood in the way and concrete for the
// rest. It runs just inside the edge of the map, from house to house and down to the water.
export function cordon(land, inset = 9) {
  const { box, map } = land; if (map.sealed) return map.sealed; const S = 4, x1 = box.x1 + inset, x2 = box.x2 - inset, z1 = box.z1 + inset, z2 = box.z2 - inset, near = [];
  for (const [q] of map.buildings) { let edge = false; for (let i = 0; i < q.length && !edge; i += 2) { const x = q[i] / 20, z = q[i + 1] / 20; edge = Math.min(x - box.x1, box.x2 - x, z - box.z1, box.z2 - z) < inset + 40; } if (edge) near.push(q); }
  const inside = (x, z) => near.some((q) => { let c = false; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) { const ax = q[i] / 20, az = q[i + 1] / 20, bx = q[j] / 20, bz = q[j + 1] / 20; if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c; } return c; });
  const out = [];
  for (const [a, b] of [[[x1, z1], [x2, z1]], [[x2, z1], [x2, z2]], [[x2, z2], [x1, z2]], [[x1, z2], [x1, z1]]]) {
    const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / S), P = Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]), wet = P.map(([x, z]) => land.at(x, z) < 1.2), shut = P.map((p) => inside(...p)); let run = [];
    const end = () => { if (run.length >= 4) out.push([run, 'cordon', 0]); run = []; };
    for (let i = 0; i < n; i++) { if ((shut[i] && shut[i + 1]) || (wet[i] && wet[i + 1])) { end(); continue; } if (!run.length) run.push(Math.round(P[i][0] * 20), Math.round(P[i][1] * 20)); run.push(Math.round(P[i + 1][0] * 20), Math.round(P[i + 1][1] * 20)); } end();
  }
  map.walls.push(...out); return map.sealed = { x1, x2, z1, z2, runs: out.length };
}

export function wallRuns(raw, land) {
  const [q, kind, h10] = raw, out = [], h = h10 ? h10 / 10 : HIGH[kind] ?? 1.5, t = kind === 'cordon' ? 0.34 : kind === 'city_wall' ? (h > 5 ? 1.6 : 0.7) : kind === 'fence' ? 0.05 : 0.38;
  // the map has a few leftover scraps of railing, a stride long, standing in the road by themselves
  if (kind === 'fence') { let all = 0; for (let k = 0; k + 3 < q.length; k += 2) all += Math.hypot(q[k + 2] - q[k], q[k + 3] - q[k + 1]) / 20; if (all < 4) return out; }
  if (h < 0.3) return out; const own = ((Math.abs(q[0] * 7 + q[1] * 13) % 6) | 0) * 0.011;      // where two walls meet, one is a finger higher
  for (let k = 0; k + 3 < q.length; k += 2) {
    const ax = q[k] / 20, az = q[k + 1] / 20, bx = q[k + 2] / 20, bz = q[k + 3] / 20, L = Math.hypot(bx - ax, bz - az); if (L < 0.25) continue;
    const rail = kind === 'fence', n = Math.max(1, Math.round(L / (rail ? 1.2 : 4))), nx = -(bz - az) / L, nz = (bx - ax) / L;
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n, x1 = ax + (bx - ax) * a, z1 = az + (bz - az) * a, x2 = ax + (bx - ax) * b, z2 = az + (bz - az) * b;
      let lo = Infinity, hi = -Infinity; for (const [x, z] of [[x1, z1], [x2, z2]]) for (const s of [-0.7, 0.7]) { const g = land.at(x + nx * s, z + nz * s); lo = Math.min(lo, g); hi = Math.max(hi, g); }
      // a wall is built up from the low side to stand over the high one; a railing just follows the ground it is let into
      // the end of a bridge: five metres of stone from the street up to the deck, in steps where the hill behind it falls away
      if (kind === 'abutment') {
        const T = 5, m = Math.max(1, Math.round(L / n / 2)); for (let j = 0; j < m; j++) {
          const P = (f, o) => [x1 + (x2 - x1) * f + nx * o, z1 + (z2 - z1) * f + nz * o]; let top = -Infinity, foot = Infinity; for (const f of [j / m, (j + 0.5) / m, (j + 1) / m]) { for (const o of [2.2, 3.2, 4.2, 5.2]) top = Math.max(top, land.at(...P(f, o))); for (const o of [-0.2, -1]) foot = Math.min(foot, land.at(...P(f, o))); }
          const run = (o) => { const a = P(j / m, o), b = P((j + 1) / m, o); return { x1: a[0], z1: a[1], x2: b[0], z2: b[1] }; }, one = { kind, nx, nz, L: L / n / m, y1: foot - 0.8, b1: top, b2: top, h };
          out.push({ ...one, ...run(T / 2), t: T, y2: top + 0.03 }); if (!raw[5]) out.push({ ...one, ...run(0.2), kind: 'parapet', y1: top - 0.2, t: 0.4, y2: top + h });
        } continue;
      }
      // over a real drop: the ground comes down in a slope, so the wall stands out over the top of it, filled behind and level with the road
      if (raw[4]) {
        const s = raw[4], by = (o) => ({ x1: x1 + nx * s * o, z1: z1 + nz * s * o, x2: x2 + nx * s * o, z2: z2 + nz * s * o }); let top = -Infinity, foot = Infinity; for (const [x, z] of [[x1, z1], [x2, z2], [(x1 + x2) / 2, (z1 + z2) / 2]]) { for (const o of [0.2, 0.9]) top = Math.max(top, land.at(x - nx * s * o, z - nz * s * o)); foot = Math.min(foot, land.at(x + nx * s * 1.9, z + nz * s * 1.9)); }
        const one = { kind, nx, nz, L: L / n, y1: foot - 0.6, post: i % 2 === 0, last: k + 5 >= q.length && i === n - 1, b1: top, b2: top, h }; out.push({ ...one, ...by(0.5), t: 1.3, y2: top + 0.03 }, { ...one, ...by(1), t: 0.38, y2: top + h + own }); continue;
      }
      const b1 = land.at(x1, z1) - 0.03, b2 = land.at(x2, z2) - 0.03; out.push({ kind, x1, z1, x2, z2, nx, nz, L: L / n, t, y1: lo - 0.6, post: i % 2 === 0, last: k + 5 >= q.length && i === n - 1, y2: rail ? Math.max(b1, b2) + h : hi + h + own, b1, b2, h });
    }
  }
  return out;
}

// Which end of a church is its face, and the slab of wall that stands there: a little wider
// than deep, square to the nave, whatever the plan does behind it.
const FACES = { 'Igreja e Torre dos Clérigos': [1, 0], 'Igreja de São Francisco': [-1, 0], 'Igreja de São Lourenço': [-1, 0.3] };
export function churchFront(b, land) {
  const { p, edges } = b, n = p.length, dot = (v, d) => v[0] * d[0] + v[1] * d[1]; let best = null;
  for (let i = 0; i < n; i++) { const a = p[i], c = p[(i + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < 1.5) continue; const d = [(c[0] - a[0]) / l, (c[1] - a[1]) / l], e = [-d[1], d[0]], s = p.map((v) => dot(v, d)), t = p.map((v) => dot(v, e)), w = Math.max(...s) - Math.min(...s), h = Math.max(...t) - Math.min(...t); if (!best || w * h < best.a) best = w > h ? { a: w * h, d, e, w, h } : { a: w * h, d: e, e: d, w: h, h: w }; }
  if (!best) return null;
  const want = FACES[b.name], street = (D) => { let s = 0; for (let i = 0; i < n; i++) { if (edges[i] !== '2') continue; const a = p[i], c = p[(i + 1) % n]; const k = (c[1] - a[1]) * D[0] - (c[0] - a[0]) * D[1]; if (k > 0) s += k; } return s; };
  let D = null, top = 0; for (const [v, k] of [[best.d, 1.7], [[-best.d[0], -best.d[1]], 1.7], [best.e, 1], [[-best.e[0], -best.e[1]], 1]]) { const s = want ? dot(v, want) + 2 : Math.min(street(v), 16) * k; if (s > top + 0.01) { top = s; D = v; } } if (!D) return null;
  const far = Math.max(...p.map((v) => dot(v, D))), T = [D[1], -D[0]], at = far - 1.5, cut = []; for (let i = 0; i < n; i++) { const a = p[i], c = p[(i + 1) % n], u = dot(a, D) - at, v = dot(c, D) - at; if (u > 0 !== v > 0) { const k = u / (u - v); cut.push(dot([a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k], T)); } } if (cut.length < 2) return null;
  let t1 = Math.min(...cut), t2 = Math.max(...cut); if (t2 - t1 > 21) { const m = (t1 + t2) / 2; t1 = m - 10.5; t2 = m + 10.5; } if (t2 - t1 < 3) return null; const out = far + 0.22, P = (t) => [D[0] * out + T[0] * t, D[1] * out + T[1] * t];
  let hi = -1e9, lo = 1e9; for (let i = 0; i <= 8; i++) { const q = P(t1 + ((t2 - t1) * i) / 8), g = land.at(q[0] + D[0] * 0.7, q[1] + D[1] * 0.7); hi = Math.max(hi, g); lo = Math.min(lo, g); }
  const mid = P((t1 + t2) / 2); return { o: P(t1), mid, D, T, w: t2 - t1, hi, lo, door: land.at(mid[0] + D[0] * 0.7, mid[1] + D[1] * 0.7) };
}

// On the map a stairway runs on to the middle of the street it comes out in. The stairs
// themselves stop at the kerb: this is the part of a flight that is not in the road.
const ROAD = /^(primary|secondary|tertiary|residential|living_street|unclassified|service)/;
function offRoad(roads, x1, z1, x2, z2) {
  const near = roads.filter(([a, b, c, d, w]) => Math.min(a, c) - w < Math.max(x1, x2) && Math.max(a, c) + w > Math.min(x1, x2) && Math.min(b, d) - w < Math.max(z1, z2) && Math.max(b, d) + w > Math.min(z1, z2)); if (!near.length) return [x1, z1, x2, z2];
  const inside = (x, z) => near.some(([a, b, c, d, w]) => { const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1))); return Math.hypot(a + u * t - x, b + v * t - z) < w; });
  const n = Math.max(2, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 0.25)), at = (i) => [x1 + (x2 - x1) * i / n, z1 + (z2 - z1) * i / n]; let i = 0, j = n; while (i < j && inside(...at(i))) i++; while (j > i && inside(...at(j))) j--;
  return j > i ? [...at(i), ...at(j)] : null;
}

// Every flight of steps in the city: where each tread lies, for whoever draws it and for whoever
// walks on it. A stairway is one steady climb from its foot to its head, however the ground rolls
// under it: equal risers, treads as deep as the hill allows, a landing where it is level. It stands
// clear of the bank on its upper side and comes down to the ground where it meets a street.
export const RISER = 0.165;
export function flights(map, land) {
  const out = [], roads = [], meet = new Map(), key = (x, z) => `${x.toFixed(1)}|${z.toFixed(1)}`, D = 0.1;
  for (const s of map.streets) if (!s[4] && ROAD.test(s[1])) for (let k = 0; k + 3 < s[0].length; k += 2) roads.push([s[0][k] / 20, s[0][k + 1] / 20, s[0][k + 2] / 20, s[0][k + 3] / 20, s[2] / 20]);
  roads.push([264, -22.5, 270, -21, 4.5]);      // a foot of the high bridge stands on the Escadas do Codeçal: the stairs stop either side of it
  const all = [];
  // where a path comes to a stair, or goes over it, the two are level: nobody should have to climb onto the first step
  const paths = new Map(); for (const s of map.streets) if (s[1] !== 'steps' && !s[4]) for (let k = 0; k < s[0].length; k += 2) { const x = s[0][k] / 20, z = s[0][k + 1] / 20, c = `${Math.floor(x / 4)}|${Math.floor(z / 4)}`; if (!paths.has(c)) paths.set(c, []); const ways = []; for (const o of [-2, 2]) if (k + o >= 0 && k + o < s[0].length) { const dx = s[0][k + o] / 20 - x, dz = s[0][k + o + 1] / 20 - z, L = Math.hypot(dx, dz); if (L > 0.05) ways.push([dx / L, dz / L]); } paths.get(c).push([x, z, ways, Math.min(1.7, s[2] / 20)]); }
  // and one that comes from the side finds the stair beginning at its edge, not in the middle of it
  const aside = (p, q) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ux = (q[0] - p[0]) / L, uz = (q[1] - p[1]) / L; let cut = 0; for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const [x, z, ways, half] of paths.get(`${Math.floor(p[0] / 4) + u}|${Math.floor(p[1] / 4) + v}`) || []) if (Math.hypot(x - p[0], z - p[1]) < 0.7) for (const [dx, dz] of ways) if (dx * ux + dz * uz > -0.75) cut = Math.max(cut, half * Math.min(1, Math.abs(dx * uz - dz * ux) + 0.25) + 0.1); return cut; };
  const shorten = (r) => { const len = (l) => l.reduce((m, p, i) => (i ? m + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0), trim = (l, d) => { const o = [...l]; while (o.length > 1) { const [a, c] = o, L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L > d) { o[0] = [a[0] + ((c[0] - a[0]) * d) / L, a[1] + ((c[1] - a[1]) * d) / L]; return o; } d -= L; o.shift(); } return l; }; const S = len(r), a = Math.min(S * 0.3, aside(r[0], r[1])), c = Math.min(S * 0.3, aside(r.at(-1), r.at(-2))); if (a) r = trim(r, a); if (c) r = trim([...r].reverse(), c).reverse(); return [r, a > 0, c > 0]; };
  const joins = (r, at0) => { const o = []; for (let i = 1; i < r.length; i++) { const [ax, az] = r[i - 1], L = at0[i] - at0[i - 1]; if (L < 0.05) continue; const ux = (r[i][0] - ax) / L, uz = (r[i][1] - az) / L, seen = new Set(); for (let t = 0; t <= L + 2; t += 2) for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) seen.add(`${Math.floor((ax + ux * Math.min(t, L)) / 4) + u}|${Math.floor((az + uz * Math.min(t, L)) / 4) + v}`); for (const c of seen) for (const [x, z] of paths.get(c) || []) { const t = (x - ax) * ux + (z - az) * uz; if (t > -1.5 && t < L + 1.5 && Math.abs((x - ax) * uz - (z - az) * ux) < 1.5) o.push(at0[i - 1] + Math.max(0, Math.min(L, t))); } } return o; };
  const rise = (x, z) => { let m = -1e9; for (let a = 0; a < 8; a++) m = Math.max(m, land.at(x + Math.cos(a * 0.785) * 1.2, z + Math.sin(a * 0.785) * 1.2)); return Math.max(0, Math.min(0.6, m - land.at(x, z))); };
  for (const s of map.streets) {
    if (s[1] !== 'steps' || s[4] || !s[6]) continue;
    // what is left of the way between the streets it crosses, cut where it turns to go down again
    const runs = []; let run = []; const cut = () => { if (run.length > 1) runs.push(run); run = []; };
    for (let k = 0; k + 3 < s[0].length; k += 2) { const a = [s[0][k] / 20, s[0][k + 1] / 20], c = [s[0][k + 2] / 20, s[0][k + 3] / 20], f = offRoad(roads, ...a, ...c); if (!f) { cut(); continue; } if (Math.hypot(c[0] - a[0], c[1] - a[1]) < 0.05) continue; if (f[0] !== a[0] || f[1] !== a[1]) cut(); if (!run.length) run.push([f[0], f[1]]); run.push([f[2], f[3]]); if (f[2] !== c[0] || f[3] !== c[1]) cut(); } cut();
    for (let q = 0; q < runs.length; q++) { const r = runs[q], h = r.map((p) => land.at(...p)); let dir = 0, top = 0; for (let i = 1; i < r.length; i++) { const d = h[i] - h[top]; if (!dir) { if (Math.abs(d) > 0.5) { dir = Math.sign(d); top = i; } } else if (d * dir >= 0) top = i; else if (d * dir < -0.7) { runs.splice(q, 1, r.slice(0, top + 1), r.slice(top)); q--; break; } } }
    // a tread longer than a stride is not a stair, it is a slope: leave it paved
    for (const r of runs) { let S = 0; for (let i = 1; i < r.length; i++) S += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]); const a = r[0], c = r[r.length - 1], up = Math.abs(land.at(...a) - land.at(...c)); if (up < 0.15 || up / S < 0.2) continue; all.push([s, ...shorten(r)]); for (const p of [a, c]) meet.set(key(...p), (meet.get(key(...p)) || 0) + 1); }
  }
  {
    for (let [s, r, low, high] of all) {
      let a = r[0], c = r[r.length - 1], ends = [meet.get(key(...a)) > 1, meet.get(key(...c)) > 1]; if (land.at(...a) > land.at(...c)) { r = [...r].reverse(); ends = ends.reverse(); [a, c] = [c, a]; [low, high] = [high, low]; }
      const hw = s[2] / 20, at0 = [0]; for (let i = 1; i < r.length; i++) at0.push(at0[i - 1] + Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1])); const S = at0[at0.length - 1], N = Math.max(2, Math.ceil(S / D)), step = S / N, met = joins(r, at0); if (low || met.some((t) => t < 0.8)) { ends[0] = false; met.push(0); } if (high || met.some((t) => t > S - 0.8)) { ends[1] = false; met.push(S); }
      const ya = land.at(...a) + (ends[0] ? rise(...a) : 0) + 0.012, yb = land.at(...c) + (ends[1] ? rise(...c) : 0) + 0.012; if (yb - ya < 0.05) continue;
      const mid = new Float32Array(N + 1); let y = new Float32Array(N + 1); for (let n = 0, i = 1, m = -1e9; n <= N; n++) { const t = n * step; while (i < r.length - 1 && t > at0[i]) i++; const L = at0[i] - at0[i - 1] || 1, ux = (r[i][0] - r[i - 1][0]) / L, uz = (r[i][1] - r[i - 1][1]) / L, d = t - at0[i - 1], g = (o) => land.at(r[i - 1][0] + ux * d - uz * o, r[i - 1][1] + uz * d + ux * o); mid[n] = g(0) + 0.012; const up = Math.max(g(hw), g(-hw), g(hw / 2), g(-hw / 2)) + 0.03 - mid[n]; m = Math.max(m, mid[n] + Math.max(0, Math.min(1.1, up, ya - mid[0] + 0.07 + t * 0.35, yb - mid[N] + 0.07 + (S - t) * 0.35, ...met.map((j) => 0.05 + Math.max(0, Math.abs(t - j) - 0.6) * 0.35)))); y[n] = Math.max(ya, Math.min(yb, m)); }
      for (let k = 0; k < 2; k++) { const w = y.slice(), R = 6; for (let n = 1; n < N; n++) { let v = 0; for (let o = -R; o <= R; o++) v += w[Math.max(0, Math.min(N, n + o))]; y[n] = v / (2 * R + 1); } } for (let n = 0, m = ya; n <= N; n++) { m = Math.max(m, Math.min(yb, mid[n])); y[n] = Math.max(y[n], m); } y[N] = yb;
      const P = (t) => { const u = Math.max(0, Math.min(N - 1e-4, t / step)), i = u | 0; return y[i] + (y[i + 1] - y[i]) * (u - i); };
      for (let i = 1, last = null; i < r.length; i++) {
        const L = at0[i] - at0[i - 1]; if (L < 0.05) continue; const x1 = r[i - 1][0], z1 = r[i - 1][1], ux = (r[i][0] - x1) / L, uz = (r[i][1] - z1) / L, y0 = P(at0[i - 1]), y1 = P(at0[i]), n = Math.max(1, Math.round((y1 - y0) / RISER)), h = (y1 - y0) / n, ts = new Float32Array(n + 1), ys = new Float32Array(n);
        for (let k = 0, t = 0; k < n; k++) { while (k && t < L && P(at0[i - 1] + t) < y0 + h * k - 1e-4) t += 0.02; ts[k] = Math.min(t, L); ys[k] = y0 + h * (k + 1); } ts[n] = L;
        let side = 0; for (let k = 0; k < n; k++) for (const o of [hw, -hw]) for (const t of [ts[k], ts[k + 1]]) side = Math.max(side, ys[k] - land.at(x1 + ux * t - uz * o, z1 + uz * t + ux * o));
        const f = { x: x1, z: z1, x1, z1, ux, uz, L, n, hw, ts, ys, y0, side, steep: (y1 - y0) / L > 1.3, bend: null, a: null, b: null };
        if (last) { const c = Math.max(0.15, 1 + last.ux * ux + last.uz * uz); f.a = [-uz * last.ux + ux * last.uz, c]; last.b = [-last.uz * ux + last.ux * uz, c]; const x = last.ux * uz - last.uz * ux; if (Math.abs(x) > 0.004 || last.ux * ux + last.uz * uz < 0) f.bend = { ux: last.ux, uz: last.uz, side: x > 0 ? -1 : 1 }; } out.push(f); last = f;
      }
    }
  }
  return out;
}

// how far the stair reaches to one side (1 or -1) at `t`: where it turns, the two flights share the
// corner along the line that halves it, and neither runs in under the other
export function span(f, t, sd) {
  let r = f.hw; if (f.a && sd * f.a[0] < 0) r = Math.min(r, (Math.max(0, t) * f.a[1]) / Math.abs(f.a[0])); if (f.b && sd * f.b[0] > 0) r = Math.min(r, (Math.max(0, f.L - t) * f.b[1]) / Math.abs(f.b[0])); return r;
}

// how high the stair is `t` metres along it: the tread, with a hand's breadth of slope at each riser
export function climb(f, t) {
  let a = 0, b = f.n - 1; while (a < b) { const m = (a + b + 1) >> 1; if (f.ts[m] <= t) a = m; else b = m - 1; } const y = f.ys[a], lo = a ? f.ys[a - 1] : f.y0, hi = a < f.n - 1 ? f.ys[a + 1] : y, e = Math.min(0.16, (f.ts[a + 1] - f.ts[a]) / 2) || 0.01, d = t - f.ts[a], u = f.ts[a + 1] - t;
  return d < e ? (lo + y) / 2 + ((y - lo) / 2) * (d / e) : u < e ? (hi + y) / 2 - ((hi - y) / 2) * (u / e) : y;
}
