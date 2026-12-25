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

// [points x20, height x10, edges, ruin, kind, name, open runs of shared walls x10] -> something to build
export function building(raw, i, land) {
  const [q, h10, edges, ruin, kind, name, bare] = raw, n = q.length / 2, p = [];
  for (let k = 0; k < n; k++) p.push([q[k * 2] / 20, q[k * 2 + 1] / 20]);
  let cx = 0, cz = 0, lo = Infinity, hi = -Infinity, fs = 0, fn = 0, area = 0;
  for (let k = 0; k < n; k++) {
    const a = p[k], c = p[(k + 1) % n], g = land.at(a[0], a[1]); cx += a[0]; cz += a[1]; lo = Math.min(lo, g); hi = Math.max(hi, g); area += a[0] * c[1] - c[0] * a[1];
    if (edges[k] === '2') { fs += g + land.at(c[0], c[1]); fn += 2; }
  }
  area = Math.abs(area / 2);
  const mean = fn ? fs / fn : (lo + hi) / 2, y = lo - 0.05, top = Math.max(mean + h10 / 10, Math.min(hi + 3, mean + h10 / 10 + 3.5));
  const k = kind || '', nm = name || '', style = ruin ? '' : HOLY(k, nm, area) ? 'church' : GRAND(k, nm, area, cx / n, cz / n, h10 / 10) ? 'grand' : '';
  // a wall is measured from its first corner and drawn from its second
  const open = []; if (bare) for (let j = 0; j < bare.length; j += 3) { const k = bare[j], a = p[k], c = p[(k + 1) % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]); (open[k] ||= []).unshift([Math.max(0, L - bare[j + 2] / 10), Math.min(L, L - bare[j + 1] / 10)]); }
  return { i, p, edges, open, style, ruin: !!ruin, kind: k, name: nm, stone: STONE.test(kind || ''), cx: cx / n, cz: cz / n, y, H: (top - y) * (ruin ? 0.52 : 1), area };
}

// A wall as straight runs with a height for each.
const HIGH = { wall: 1.7, retaining_wall: 0.95, city_wall: 1.3, fence: 1.15, hedge: 1.2 };
export function wallRuns(raw, land) {
  const [q, kind, h10] = raw, out = [], h = h10 ? h10 / 10 : HIGH[kind] ?? 1.5, t = kind === 'city_wall' ? (h > 5 ? 1.6 : 0.7) : kind === 'fence' ? 0.05 : 0.38;
  if (h < 0.3) return out;
  for (let k = 0; k + 3 < q.length; k += 2) {
    const ax = q[k] / 20, az = q[k + 1] / 20, bx = q[k + 2] / 20, bz = q[k + 3] / 20, L = Math.hypot(bx - ax, bz - az); if (L < 0.25) continue;
    const n = Math.max(1, Math.round(L / 4)), nx = -(bz - az) / L, nz = (bx - ax) / L;
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n, x1 = ax + (bx - ax) * a, z1 = az + (bz - az) * a, x2 = ax + (bx - ax) * b, z2 = az + (bz - az) * b;
      let lo = Infinity, hi = -Infinity; for (const [x, z] of [[x1, z1], [x2, z2]]) for (const s of [-0.7, 0.7]) { const g = land.at(x + nx * s, z + nz * s); lo = Math.min(lo, g); hi = Math.max(hi, g); }
      out.push({ kind, x1, z1, x2, z2, nx, nz, L: L / n, t, y1: lo - 0.6, y2: hi + h });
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
