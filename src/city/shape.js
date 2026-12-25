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

// [points x20, height x10, edges, ruin, kind, name] -> something to build
export function building(raw, i, land) {
  const [q, h10, edges, ruin, kind, name] = raw, n = q.length / 2, p = [];
  for (let k = 0; k < n; k++) p.push([q[k * 2] / 20, q[k * 2 + 1] / 20]);
  let cx = 0, cz = 0, lo = Infinity, hi = -Infinity, fs = 0, fn = 0, area = 0;
  for (let k = 0; k < n; k++) {
    const a = p[k], c = p[(k + 1) % n], g = land.at(a[0], a[1]); cx += a[0]; cz += a[1]; lo = Math.min(lo, g); hi = Math.max(hi, g); area += a[0] * c[1] - c[0] * a[1];
    if (edges[k] === '2') { fs += g + land.at(c[0], c[1]); fn += 2; }
  }
  area = Math.abs(area / 2);
  const mean = fn ? fs / fn : (lo + hi) / 2, y = lo - 0.05, top = Math.max(mean + h10 / 10, Math.min(hi + 3, mean + h10 / 10 + 3.5));
  return { i, p, edges, ruin: !!ruin, kind: kind || '', name: name || '', stone: STONE.test(kind || ''), cx: cx / n, cz: cz / n, y, H: (top - y) * (ruin ? 0.52 : 1), area };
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
