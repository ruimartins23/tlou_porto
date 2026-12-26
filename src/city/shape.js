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
  const [q, h10, edges, ruin, kind, name, bare, inward] = raw, n = q.length / 2; let p = [];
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
  return { i, p, edges, open, style, ruin: !!ruin, kind: k, name: nm, stone: STONE.test(kind || ''), cx: cx / n, cz: cz / n, y, H: (top - y) * (ruin ? 0.52 : 1), area };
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
