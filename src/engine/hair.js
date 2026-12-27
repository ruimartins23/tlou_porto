// CINZA engine — hair that is more than a shell: which of it hangs free, and the strands that
// never stay with the rest. Worked out from the model when it is loaded.
import * as THREE from 'three';

// from: how far above the head joint the tie is; back: how far behind it; loose: 1 a tail, less for a braid
const STYLE = { ponytail01: { from: 0.05, back: 0.1, loose: 1, stiff: 0.2, wisps: 30, fringe: 1 }, braid01: { from: -0.045, back: 0.05, loose: 0.62, stiff: 0.3, wisps: 28, fringe: 0 }, bob01: { wisps: 44 }, short01: { wisps: 0 }, short02: { wisps: 34 }, short03: { wisps: 20 }, short04: { wisps: 20 } };
const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// Where a sheet of hair ends on the forehead it was given a rolled edge, a millimetre tall. The hair dips into the skin
// just before it, so all that showed was a wire lying on the face, apart from the hair. It goes.
export function trim(g) {
  const P = g.attributes.position, U = g.attributes.uv, I = g.index, ids = new Map(), id = (i) => { const k = `${P.getX(i)},${P.getY(i)},${P.getZ(i)}`; if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k); }, edges = new Map(), key = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const hair = (i) => U.getX(i) < 0.4999 && U.getY(i) > 0.5, tris = []; for (let t = 0; t < I.count; t += 3) { const v = [I.getX(t), I.getX(t + 1), I.getX(t + 2)]; if (!hair(v[0])) continue; const w = v.map(id), e = [0, 1, 2].map((k) => key(w[k], w[(k + 1) % 3])); for (const k of e) edges.set(k, (edges.get(k) || 0) + 1);
    if (P.getZ(v[0]) < 0.06) continue; a.fromBufferAttribute(P, v[0]); b.fromBufferAttribute(P, v[1]).sub(a); c.fromBufferAttribute(P, v[2]).sub(a); const long = Math.max(b.length(), c.length(), b.distanceTo(c)), tall = b.clone().cross(c).length() / long; if (tall < 0.0013 && long > 0.004) tris.push({ t, e }); }
  const rim = new Set(tris.filter((o) => o.e.some((k) => edges.get(k) === 1)).flatMap((o) => o.e)), gone = new Set(tris.filter((o) => o.e.some((k) => rim.has(k))).map((o) => o.t)); if (!gone.size) return;
  const out = []; for (let t = 0; t < I.count; t += 3) if (!gone.has(t)) out.push(I.getX(t), I.getX(t + 1), I.getX(t + 2)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(out), 1));
}

export function hairOf(g, meta) {
  const how = STYLE[meta.hair], P = g.attributes.position, U = g.attributes.uv, N = g.attributes.normal, I = g.index, n = P.count, none = { g, dress: (o) => o, tail: null }; if (!how) return none;
  const hair = (i) => U.getX(i) < 0.4999 && U.getY(i) > 0.5, head = meta.bones.findIndex((b) => b.name === 'head'), H = meta.bones[head].at;
  // which corners belong to one lock: whatever is joined by triangles
  const par = new Int32Array(n).map((_, i) => i), root = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  for (let t = 0; t < I.count; t += 3) { const a = I.getX(t); if (hair(a)) { par[root(a)] = root(I.getX(t + 1)); par[root(a)] = root(I.getX(t + 2)); } }
  const low = new Map(); let bottom = 9; for (let i = 0; i < n; i++) if (hair(i)) { const r = root(i), y = P.getY(i); low.set(r, Math.min(low.get(r) ?? 9, y)); bottom = Math.min(bottom, y); }
  const sway = new Float32Array(n * 2), top = H[1] + (how.from || 0), long = top - bottom, phase = (r) => (Math.sin(r * 12.9898) * 43758.5453) % 1;
  if (how.loose) for (let i = 0; i < n; i++) if (hair(i) && P.getZ(i) < H[2] - how.back && low.get(root(i)) < top - long * 0.5) { sway[i * 2] = Math.max(0, Math.min(1, (top - P.getY(i)) / long)); sway[i * 2 + 1] = phase(root(i)); }

  // ---- strays: single hairs that stand off the head, bend over and come down
  const r = rng(n), from = []; for (let i = 0; i < n; i++) if (hair(i) && low.get(root(i)) > H[1] - 0.13 && P.getY(i) > H[1] - 0.05 && P.getZ(i) < H[2] + 0.055) from.push(i);
  const pos = [], nor = [], uv = [], sw = [], ind = [], K = 7, lo = [9, 9, 9], hi = [-9, -9, -9]; for (const i of from) { const p = [P.getX(i), P.getY(i), P.getZ(i)]; for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a]); hi[a] = Math.max(hi[a], p[a]); } }
  const C = lo.map((v, a) => (v + hi[a]) / 2), Q = lo.map((v, a) => (hi[a] - v) / 2 || 1), knot = [0, how.loose ? top : H[1] - 0.06, H[2] - (how.back || 0.08)];
  const strand = (p, d, out, len, wide, curl, give, U0, id, lift = 0) => {      // from p, setting off along d, `out` is away from the head; `lift`: it follows the head, and leaves it by so much
    const base = n + pos.length / 3, q = [...p], v = [...d], s = len / K; let w = [out[1] * v[2] - out[2] * v[1], out[2] * v[0] - out[0] * v[2], out[0] * v[1] - out[1] * v[0]]; const l = Math.hypot(...w) || 1; w = w.map((e) => e / l); const bend = [(r() - 0.5) * curl, -0.55 - r() * 0.35, (r() - 0.5) * curl];
    for (let k = 0; k <= K; k++) {
      const u = k / K, t = wide * (1 - u * 0.75); for (const e of [-1, 1]) { pos.push(q[0] + w[0] * t * e, q[1] + w[1] * t * e, q[2] + w[2] * t * e); nor.push(w[0] * e, w[1] * e, w[2] * e); uv.push(U0[0] + e * 0.0012, U0[1] + (u - 0.5) * 0.02); sw.push(give * u * u, 2 + id); }         // two and over: a single hair. Its normal says which way it is wide: people.js keeps it as wide as a point of the picture
      if (k < K) { const a = base + k * 2; ind.push(a, a + 1, a + 3, a, a + 3, a + 2); }
      for (let a = 0; a < 3; a++) { q[a] += v[a] * s; v[a] += bend[a] * s * (lift ? 5 : 14); } if (lift) { const o = q.map((e, a) => (e - C[a]) / Q[a] ** 2), ol = Math.hypot(...o) || 1, t = knot.map((e, a) => e - q[a]), tl = Math.hypot(...t) || 1, f = o.reduce((e, w, a) => e + (w / ol) * (t[a] / tl), 0); for (let a = 0; a < 3; a++) v[a] = v[a] * 0.5 + (t[a] / tl - (o[a] / ol) * f) * 0.5 + (o[a] / ol) * lift * u; } const m = Math.hypot(...v) || 1; for (let a = 0; a < 3; a++) v[a] /= m;
      // it lies on the head where it would go into it
      const o = q.map((e, a) => e - C[a]), R = Math.hypot(...o.map((e, a) => e / Q[a])), least = (lift ? 1.02 : 0.98) + lift * 0.1 * u; if (R < least && R > 0.2) for (let a = 0; a < 3; a++) q[a] = C[a] + o[a] * (least / R);
    }
  };
  if (from.length && how.wisps) {
    for (let k = 0; k < how.wisps; k++) {
      const i = from[Math.floor(r() * from.length)], o = [N.getX(i), N.getY(i), N.getZ(i)], p = [P.getX(i), P.getY(i), P.getZ(i)], a = [p[0] - C[0], p[1] - C[1], p[2] - C[2]], l = Math.hypot(...a) || 1; if (o[0] * a[0] + o[1] * a[1] + o[2] * a[2] < 0) for (let e = 0; e < 3; e++) o[e] = a[e] / l;
      // it sets off the way the rest is combed, towards the tie, and only a little away from it
      const to = knot.map((e, a) => e - p[a]), tl = Math.hypot(...to) || 1, up = 0.25 + r() * 0.9, f = to.reduce((e, v, a) => e + (v / tl) * o[a], 0), d = to.map((e, a) => e / tl - o[a] * f + o[a] * 0.1 + (r() - 0.5) * 0.7), m = Math.hypot(...d) || 1; strand(p, d.map((e) => e / m), o, 0.03 + r() * 0.045, 0.00026 + r() * 0.00016, 2.4, 0.1, [U.getX(i), U.getY(i)], r(), up * 0.6);
    }
    // and a few that have come out of the tie, before each ear
    if (how.fringe) for (const side of [-1, 1]) {
      let best = -1, near = 9; for (const i of from) { const d = Math.hypot(P.getX(i) - side * 0.07, P.getY(i) - (H[1] + 0.075), P.getZ(i) - (H[2] + 0.034)); if (d < near) { near = d; best = i; } }
      const p = [P.getX(best), P.getY(best), P.getZ(best)], id = r(), O = [side, 0.1, 0.35], l = Math.hypot(...O); for (let k = 0; k < 7; k++) { const u = (r() - 0.5) * 0.012, w = (r() - 0.5) * 0.004; strand([p[0] + w, p[1] + (r() - 0.5) * 0.012, p[2] + u], [side * (0.5 + r() * 0.3), -0.75, -0.10 + r() * 0.35], O.map((e) => e / l), 0.05 + r() * 0.04, 0.00034 + r() * 0.0002, 0.7, 0.5, [U.getX(best), U.getY(best)], id); }
    }
  }
  const more = pos.length / 3, all = n + more, far = new Float32Array(all * 2); far.set(sway); far.set(sw, n * 2);
  const grown = new THREE.BufferGeometry(), join = (name, T, add, norm, size) => { const a = g.attributes[name], A = new T(all * size); A.set(a.array.subarray(0, n * size)); A.set(add, n * size); grown.setAttribute(name, new THREE.BufferAttribute(A, size, norm)); };
  join('position', Float32Array, pos, false, 3); join('normal', Float32Array, nor, false, 3); join('uv', Uint16Array, uv.map((v) => Math.round(v * 65535)), true, 2);
  join('skinIndex', Uint8Array, Array.from({ length: more * 4 }, (_, i) => (i % 4 ? 0 : head)), false, 4); join('skinWeight', Uint8Array, Array.from({ length: more * 4 }, (_, i) => (i % 4 ? 0 : 255)), true, 4);
  grown.setAttribute('sway', new THREE.BufferAttribute(far, 2)); const J = new Uint16Array(I.count + ind.length); J.set(I.array); J.set(ind, I.count); grown.setIndex(new THREE.BufferAttribute(J, 1)); grown.userData.own = I.count; grown.boundingSphere = g.boundingSphere; grown.boundingBox = g.boundingBox;
  return {
    g: grown, dress: (o) => { const f = new THREE.BufferGeometry(); for (const k of Object.keys(grown.attributes)) f.setAttribute(k, grown.attributes[k]); f.setIndex(o.index); f.boundingSphere = o.boundingSphere; f.boundingBox = o.boundingBox; return f; },
    tail: how.wisps ? { knot: new THREE.Vector3(0, top - H[1], -how.back || -0.05), long: how.loose ? long : 0.2, loose: how.loose || 0.5, stiff: how.stiff || 0.3, lag: r() * 6 } : null,
  };
}
