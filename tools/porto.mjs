// Turns the real map of Porto into the game's city.
//   node tools/porto.mjs <openstreetmap.json> <elevation.tif>
// Reads building outlines, streets, stairs, walls, trees and the river from OpenStreetMap
// (© OpenStreetMap contributors, ODbL) and the hills from the Copernicus 30 m elevation
// model, and writes public/porto.bin (shapes) and public/ground.bin (height and kind of
// ground). One metre is one metre; the origin is Praça da Ribeira, x is east, z is south.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { Elevation } from './elevation.mjs';

const [osmPath, demPath] = process.argv.slice(2);
export const LAT0 = 41.14072, LON0 = -8.61298, MX = 83840, MZ = 111060;
const X = (lon) => (lon - LON0) * MX, Z = (lat) => -(lat - LAT0) * MZ;
const BOX = { x1: -580, x2: 830, z1: -1240, z2: 680 };
const E = JSON.parse(fs.readFileSync(osmPath)).elements, dem = new Elevation(demPath);
const node = new Map(), way = new Map();
for (const e of E) { if (e.type === 'node') node.set(e.id, { x: X(e.lon), z: Z(e.lat), t: e.tags }); else if (e.type === 'way') way.set(e.id, e); }
const line = (w) => w.nodes.map((i) => node.get(i)).filter(Boolean);
const inBox = (p, m = 0) => p.x > BOX.x1 - m && p.x < BOX.x2 + m && p.z > BOX.z1 - m && p.z < BOX.z2 + m;
const area2 = (p) => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += (p[j].x - p[i].x) * (p[j].z + p[i].z); return s; };
const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i].z > z) !== (p[j].z > z) && x < ((p[j].x - p[i].x) * (z - p[i].z)) / (p[j].z - p[i].z) + p[i].x) c = !c; return c; };
const num = (s) => { const v = parseFloat(String(s ?? '').replace(',', '.')); return Number.isFinite(v) ? v : null; };

// closed rings of a multipolygon, joined end to end
function rings(rel, role) {
  const parts = rel.members.filter((m) => m.type === 'way' && (m.role || 'outer') === role).map((m) => way.get(m.ref)?.nodes).filter(Boolean).map((n) => [...n]), out = [];
  while (parts.length) {
    const r = parts.shift();
    for (let hit = true; hit && r[0] !== r.at(-1);) {
      hit = false;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i]; if (p[0] === r.at(-1)) r.push(...p.slice(1)); else if (p.at(-1) === r.at(-1)) r.push(...p.reverse().slice(1)); else continue;
        parts.splice(i, 1); hit = true; break;
      }
    }
    out.push(r.map((i) => node.get(i)).filter(Boolean));
  }
  return out;
}
// drop the closing point, points on top of each other and points on a straight line
function tidy(p, tol = 0.22, open = false) {
  p = p.filter((v, i) => i === 0 || Math.hypot(v.x - p[i - 1].x, v.z - p[i - 1].z) > 0.12);
  if (p.length > 1 && !open && Math.hypot(p[0].x - p.at(-1).x, p[0].z - p.at(-1).z) < 0.12) p.pop();
  for (let again = true; again && p.length > 3;) {
    again = false;
    for (let i = open ? 1 : 0; i < p.length - (open ? 1 : 0) && p.length > 3; i++) {
      const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length], L = Math.hypot(c.x - a.x, c.z - a.z) || 1;
      if (Math.abs((c.x - a.x) * (a.z - b.z) - (a.x - b.x) * (c.z - a.z)) / L < tol) { p.splice(i, 1); i--; again = true; }
    }
  }
  return p;
}

// ------------------------------------------------------------------ buildings
const B = [];
const addB = (ring, t) => {
  let p = tidy(ring); if (p.length < 3) return;
  const a = area2(p) / 2; if (Math.abs(a) < 9) return;
  if (a < 0) p = p.reverse();                              // walking the ring, the inside is always on the same hand
  const c = { x: p.reduce((s, v) => s + v.x, 0) / p.length, z: p.reduce((s, v) => s + v.z, 0) / p.length };
  if (!inBox(c, -4)) return;
  const kind = t.building, name = t.name || '';
  const lv = num(t['building:levels']); let h = num(t.height);
  if (h === null && lv !== null) h = lv * 3.1 + 0.8;
  B.push({ p, c, area: Math.abs(a), h, kind, name, ruin: kind === 'ruins' || kind === 'collapsed', roof: t['roof:shape'] || '' });
};
for (const e of E) {
  const t = e.tags; if (!t?.building || ['no', 'roof', 'construction'].includes(t.building) || (num(t.layer) ?? 0) < 0 || t.location === 'underground') continue;
  if (e.type === 'way') addB(line(e), t); else if (e.type === 'relation') for (const r of rings(e, 'outer')) addB(r, t);
}
// ------------------------------------------------------------------ places built by hand
// Halls and cellars you can walk into are modelled, not extruded. Each has its own drawing
// board: `a` on the board lands on `o` in the city, turned by `yaw`. What stood there on the
// map makes way, the ground is levelled, and the rest of the building is put back round it.
export const SITES = {
  shelter: { a: [-52, 0, 12.4], o: [-51.2, 36.9], y: 9.4, yaw: 0.13, flat: [[-59, -45, 3, 17]], tall: [[-58, -46, 4, 12.4, 10]], add: [[[-58.6, 27.6], [-46.6, 26], [-47.2, 12.4], [-57.6, 14.2]], 16.3] },
  station: { a: [49.6, 22, -130], o: [201, -538.5], y: 57.8, yaw: -0.121, flat: [[44, 232, -150.5, -109.5]], sunk: [[52, 88, -146, -114]], tall: [[49, 91, -149, -111, 16]],
    add: [[[204, -575.5], [246, -572], [245, -558], [203, -560.4]], 13, [[246, -572], [292, -567.8], [291, -553.6], [245, -558]], 9, [[292, -567.8], [338, -563.7], [337, -549.3], [291, -553.6]], 9, [[338, -563.7], [383, -559.6], [382, -545], [337, -549.3]], 9, [[198, -517.4], [240, -511.6], [238, -495], [197, -502]], 13, [[240, -511.6], [286, -506.2], [283, -491], [238, -495]], 9, [[286, -506.2], [332, -500.9], [328, -487], [283, -491]], 9, [[332, -500.9], [378, -495.5], [372, -483], [328, -487]], 9] },
  market: { a: [13, 22, -163.8], o: [467, -893.6], y: 79.8, yaw: -0.303, flat: [[-14, 40, -199.5, -161]], tall: [[-12, 38, -198, -192, 9], [-12, -6, -198, -170, 9], [32, 38, -198, -170, 9]], add: [[[454.6, -936.4], [502.2, -921.4], [513, -943], [535, -998], [541, -1015], [489, -1031]], 10.5] },
  se: { a: [80.7, 28, -60], o: [114.2, -230], y: 76, yaw: 0, flat: [[70, 115, -80, -40], [63, 70, -70, -42]], tall: [[82, 114, -77, -43, 22], [81, 90, -78, -68, 34], [81, 90, -52, -42, 34]], add: [[[147.6, -241], [151, -241], [151, -249], [166, -247], [165, -240], [182, -240], [182, -224], [164, -223], [165, -215], [151, -213], [151, -222], [147.6, -222]], 13] },
  caves: { a: [62.5, 0, 121.6], o: [-54.5, 437.4], y: 3.5, yaw: 0.102, flat: [[38, 87, 116, 148]], tall: [[40, 85, 122, 146, 11]], add: [[[-68, 466.4], [-34, 462.8], [-15, 488], [-11, 498], [-30, 506], [-57, 513]], 10] },
};
const toW = (s, x, z) => { const c = Math.cos(s.yaw), n = Math.sin(s.yaw), dx = x - s.a[0], dz = z - s.a[2]; return { x: s.o[0] + dx * c + dz * n, z: s.o[1] - dx * n + dz * c }; };
const toL = (s, x, z) => { const c = Math.cos(s.yaw), n = Math.sin(s.yaw), dx = x - s.o[0], dz = z - s.o[1]; return [s.a[0] + dx * c - dz * n, s.a[2] + dx * n + dz * c]; };
const inRect = ([x1, x2, z1, z2], [x, z], m = 0) => x > x1 - m && x < x2 + m && z > z1 - m && z < z2 + m;
for (const [id, s] of Object.entries(SITES)) {
  const hit = (b) => s.flat.some((r) => { const n = b.p.length; for (let i = 0; i < n; i++) for (let t = 0; t < 1; t += 0.1) { const q = b.p[(i + 1) % n]; if (inRect(r, toL(s, b.p[i].x + (q.x - b.p[i].x) * t, b.p[i].z + (q.z - b.p[i].z) * t), -0.8)) return true; } for (let u = 0.1; u < 1; u += 0.2) for (let v = 0.1; v < 1; v += 0.2) { const w = toW(s, r[0] + (r[1] - r[0]) * u, r[2] + (r[3] - r[2]) * v); if (inside(b.p, w.x, w.z)) return true; } return false; });
  for (let i = B.length - 1; i >= 0; i--) if (hit(B[i])) { console.log('   ', id, 'takes the place of', B[i].name || B[i].kind, Math.round(B[i].area) + ' m²'); B.splice(i, 1); }
  for (let i = 0; i < s.add.length; i += 2) addB(s.add[i].map(([x, z]) => ({ x, z })), { building: 'yes', height: String(s.add[i + 1]) });
}
const inSite = (x, z, m = 0) => { for (const s of Object.values(SITES)) if (s.flat.some((r) => inRect(r, toL(s, x, z), m))) return s; return null; };

const CELL = 24, idx = new Map(), key = (x, z) => Math.floor(x / CELL) * 9973 + Math.floor(z / CELL);
B.forEach((b, i) => {
  const xs = b.p.map((v) => v.x), zs = b.p.map((v) => v.z); b.bb = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  for (let x = Math.floor(b.bb[0] / CELL); x <= Math.floor(b.bb[1] / CELL); x++) for (let z = Math.floor(b.bb[2] / CELL); z <= Math.floor(b.bb[3] / CELL); z++) { const k = x * 9973 + z; idx.has(k) ? idx.get(k).push(i) : idx.set(k, [i]); }
});
const buildingAt = (x, z, not = -1) => { for (const i of idx.get(key(x, z)) || []) { const b = B[i]; if (i !== not && x >= b.bb[0] && x <= b.bb[1] && z >= b.bb[2] && z <= b.bb[3] && inside(b.p, x, z)) return i; } return -1; };
// two outlines on the same ground: the smaller one is a detail of the larger
const drop = new Set(); B.forEach((b, i) => { const j = buildingAt(b.c.x, b.c.z, i); if (j >= 0 && B[j].area > b.area && b.p.every((v) => inside(B[j].p, v.x * 0.98 + b.c.x * 0.02, v.z * 0.98 + b.c.z * 0.02))) drop.add(i); });
for (const i of drop) B[i].gone = true;
for (const l of idx.values()) for (let k = l.length - 1; k >= 0; k--) if (B[l[k]].gone) l.splice(k, 1);

// ------------------------------------------------------------------ streets
const WIDE = { primary: 10, secondary: 9, tertiary: 7.5, residential: 5.5, living_street: 5, pedestrian: 6, service: 3.6, footway: 2.4, path: 1.6, steps: 2.6, track: 2.6, unclassified: 5, secondary_link: 6, primary_link: 6, cycleway: 2.4, road: 5 };
const S = [], squares = [];
for (const e of E) {
  const t = e.tags; if (e.type !== 'way' || !t?.highway || !(t.highway in WIDE)) continue;
  if (['yes', 'culvert', 'covered'].includes(t.tunnel) || (num(t.layer) ?? 0) < 0 || t.indoor === 'yes') continue;
  const p = line(e); if (p.length < 2 || !p.some((q) => inBox(q, 30))) continue;
  if (t.area === 'yes' && e.nodes[0] === e.nodes.at(-1)) { squares.push({ p: tidy(p), t }); }
  S.push({ p, ids: e.nodes.filter((i) => node.has(i)), kind: t.highway, w: Math.min(16, num(t.width) ?? WIDE[t.highway]), name: t.name || '', surface: t.surface || '', up: (num(t.layer) ?? 0) > 0 || !!t.bridge, ring: t.area === 'yes', steps: num(t.step_count) });
}

// ------------------------------------------------------------------ the river, parks, walls, trees
const polys = (test) => { const out = []; for (const e of E) { if (!e.tags || !test(e.tags)) continue; if (e.type === 'way' && e.nodes[0] === e.nodes.at(-1)) out.push(line(e)); else if (e.type === 'relation') out.push(...rings(e, 'outer')); } return out.filter((p) => p.length > 2); };
const water = polys((t) => t.natural === 'water' && (t.water === 'river' || t.name?.includes('Douro')) || t.waterway === 'riverbank');
const green = polys((t) => ['garden', 'park', 'common'].includes(t.leisure) || ['grass', 'meadow', 'village_green', 'orchard', 'farmland', 'allotments'].includes(t.landuse) || ['grassland', 'scrub', 'wood', 'heath'].includes(t.natural));
const walls = E.filter((e) => e.type === 'way' && ['wall', 'retaining_wall', 'city_wall', 'fence', 'hedge'].includes(e.tags?.barrier)).map((e) => ({ p: line(e), kind: e.tags.barrier, h: num(e.tags.height) })).filter((w) => w.p.length > 1 && w.p.some((q) => inBox(q)));
for (const e of E) if (e.type === 'way' && e.tags?.historic === 'citywalls') walls.push({ p: line(e), kind: 'city_wall', h: num(e.tags.height) });
const trees = [...node.values()].filter((n) => n.t?.natural === 'tree' && inBox(n, -3)), lamps = [...node.values()].filter((n) => n.t?.highway === 'street_lamp' && inBox(n, -3));
console.log({ buildings: B.length - drop.size, streets: S.length, squares: squares.length, water: water.map((p) => p.length), green: green.length, walls: walls.length, trees: trees.length, lamps: lamps.length });

const G = 2, W = Math.round((BOX.x2 - BOX.x1) / G) + 1, D = Math.round((BOX.z2 - BOX.z1) / G) + 1, gx = (i) => BOX.x1 + i * G, gz = (j) => BOX.z1 + j * G;

// ------------------------------------------------------------------ how high the streets lie
// The satellite saw roofs. Take away what the houses add, then settle the street network
// between a handful of heights that are known, never steeper than a street can be.
const share = (x, z) => { let n = 0, h = 0, m = 0; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const b = buildingAt(x + i * 9, z + j * 9); n++; if (b >= 0) { m++; h += B[b].h ?? 13; } } return h / n * 0.95; };
const prior = (x, z) => Math.max(3, dem.at(LAT0 - z / MZ, LON0 + x / MX) - share(x, z));
const KNOWN = [     // lat, lon, metres, reach
  [41.14055, -8.61178, 4.2, 26], [41.14072, -8.61298, 5.5, 22], [41.14050, -8.61420, 4.6, 24], [41.14062, -8.61035, 5.0, 26], [41.14160, -8.61525, 17, 24], [41.14281, -8.61505, 33, 18],
  [41.14599, -8.61089, 58, 26], [41.14276, -8.61150, 76, 30], [41.14352, -8.61314, 36, 14], [41.14592, -8.61299, 73, 14], [41.14565, -8.61500, 85, 30], [41.14690, -8.61440, 84, 22], [41.14630, -8.61130, 70, 30],
  [41.14920, -8.61085, 84, 34], [41.14910, -8.60800, 82, 14], [41.14562, -8.60719, 88, 28], [41.14740, -8.60650, 90, 20], [41.15038, -8.60557, 98, 20], [41.13780, -8.61350, 4.5, 40], [41.13770, -8.61050, 5.0, 24],
  [41.13765, -8.60900, 60, 24], [41.141936, -8.61007, 61, 12], [41.138379, -8.608901, 61, 10], [41.139045, -8.609163, 9.5, 12], [41.13838, -8.60808, 72, 24], [41.14190, -8.60925, 62, 14],
].map(([a, o, y, r]) => ({ x: X(o), z: Z(a), y, r }));
const V = [], byId = new Map(), link = [];
const vert = (x, z) => { V.push({ x, z, h: 0, p: 0, w: 0.02, pin: null }); return V.length - 1; };
for (const s of S) {
  if (s.up) continue;
  let last = -1, k = 0; s.v = [];
  for (let i = 0; i < s.p.length; i++) {
    const id = s.ids[i]; let v = byId.get(id); if (v === undefined) byId.set(id, v = vert(s.p[i].x, s.p[i].z));
    if (last >= 0) {
      const a = V[last], b = V[v], L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.round(L / 5)); let q = last;
      for (let j = 1; j <= n; j++) { const m = j === n ? v : vert(a.x + (b.x - a.x) * j / n, a.z + (b.z - a.z) * j / n); if (m !== q) { link.push([q, m, Math.max(0.3, L / n), s.kind === 'steps' ? 0.60 : s.kind === 'footway' || s.kind === 'path' ? 0.22 : 0.17]); s.v.push(m); } q = m; }
    } else s.v.push(v);
    last = v; k++;
  }
}
for (const v of V) { v.p = prior(v.x, v.z); for (const k of KNOWN) { const d = Math.hypot(v.x - k.x, v.z - k.z); if (d < k.r) { v.pin = k.y; } } v.h = v.pin ?? v.p; }
const nb = V.map(() => []); for (const [a, b, L] of link) { nb[a].push([b, 1 / L]); nb[b].push([a, 1 / L]); }
const settle = (rounds) => { for (let it = 0; it < rounds; it++) {
  for (let i = 0; i < V.length; i++) {
    const v = V[i]; if (v.pin !== null) { v.h += (v.pin - v.h) * 0.5; continue; }
    let s = v.w * v.p, w = v.w; for (const [j, k] of nb[i]) { s += V[j].h * k; w += k; } v.h = s / w;
  }
  // no street is steeper than people build them, no stair steeper than people climb
  for (let r = 0; r < 3; r++) for (const [a, b, L, m] of link) { const d = V[b].h - V[a].h, o = Math.abs(d) - m * L; if (o > 0) { const c = Math.sign(d) * o * 0.5; if (V[a].pin === null) V[a].h += c; if (V[b].pin === null) V[b].h -= c; } }
} };
// where a known height and a slope cannot both be true, the slope wins
const yieldTo = () => { for (let r = 0; r < 2500; r++) { let bad = 0; for (const [a, b, L, m] of link) { const d = V[b].h - V[a].h, o = Math.abs(d) - m * L; if (o > 0.002) { const c = Math.sign(d) * o * 0.52; V[a].h += c; V[b].h -= c; bad++; } } if (!bad) break; } };
settle(900);
// Two paths across the same open ground are the same ground. Once the hills have found their
// height, ways that pass close by with nothing between them are made to agree: no house, no
// wall, no stair, and not where one runs along the top of a drop and the other at its foot.
{
  const stair = new Set(), cell = new Map(), key = (x, z) => `${Math.floor(x / 14)},${Math.floor(z / 14)}`, bars = new Map(), cut = (a, b, c, d) => { const o = (p, q, r) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
  for (const s of S) if (s.v && s.kind === 'steps') for (const v of s.v) stair.add(v);
  for (const w of walls) for (let i = 0; i + 1 < w.p.length; i++) { const [a, b] = [w.p[i], w.p[i + 1]], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 7) || 1; for (const k of new Set(Array.from({ length: n + 1 }, (_, t) => key(a.x + (b.x - a.x) * t / n, a.z + (b.z - a.z) * t / n)))) (bars.get(k) || bars.set(k, []).get(k)).push([a, b]); }
  V.forEach((v, i) => { if (!stair.has(i)) { const k = key(v.x, v.z); (cell.get(k) || cell.set(k, []).get(k)).push(i); } });
  // and a footway along the edge of a street is its pavement, whatever the satellite thought
  const lane = new Float32Array(V.length), walk = new Set(); for (const s of S) if (s.v) for (const v of s.v) { if (['footway', 'path', 'pedestrian', 'steps', 'corridor', 'track'].includes(s.kind)) walk.add(v); else lane[v] = Math.max(lane[v], s.w / 2 + 2.5); }
  const kerb = (i, j, L) => (lane[i] && walk.has(j) && !lane[j] && L < lane[i]) || (lane[j] && walk.has(i) && !lane[i] && L < lane[j]); let raised = 0; const where = [], doubt = [], first = link.length;
  let n = 0; const around = (m, v) => { const out = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) out.push(...(m.get(key(v.x + i * 14, v.z + j * 14)) || [])); return out; };
  V.forEach((v, i) => { if (stair.has(i)) return; const near = new Set(nb[i].map((e) => e[0])), wall = around(bars, v); for (const j of around(cell, v)) { if (j <= i || near.has(j)) continue; const u = V[j], L = Math.hypot(u.x - v.x, u.z - v.z); if (L > 13 || L < 0.5 || Math.abs(u.h - v.h) > (kerb(i, j, L) ? 14 : Math.min(3.2, 0.5 * L + 0.4))) continue;
    let open = true; for (let t = 0.15; t < 0.9 && open; t += 0.17) if (buildingAt(v.x + (u.x - v.x) * t, v.z + (u.z - v.z) * t) >= 0) open = false; if (!open || wall.some(([a, b]) => cut(v, u, a, b))) continue;
    if (Math.abs(u.h - v.h) > Math.min(3.2, 0.5 * L + 0.4)) { raised++; if (!where.some((q) => Math.hypot(q[0] - v.x, q[1] - v.z) < 30)) where.push([v.x, v.z, Math.abs(u.h - v.h)]); }
    (Math.abs(u.h - v.h) > Math.min(3.2, 0.5 * L + 0.4) ? doubt : link).push([i, j, L, 0.12]); n++; } });
  console.log('pavements brought to their street', raised, 'at', where.map((q) => `${q[0].toFixed(0)},${q[1].toFixed(0)}(${q[2].toFixed(1)})`).join(' '));
  console.log('paths over the same ground, joined', n);
  // some of those footways do run along the foot of a wall nobody drew. They give themselves
  // away: joined to the road above, something near them comes out steeper than can be walked.
  const start = V.map((v) => v.h), sure = link.slice(first), old = nb.map((q) => q.length), tie = ([i, j, L]) => { nb[i].push([j, 1.5 / L]); nb[j].push([i, 1.5 / L]); };
  let keep = doubt; for (let round = 0; ; round++) {
    link.length = first; for (const q of sure) link.push(q); for (const q of keep) link.push(q); nb.forEach((q, i) => { q.length = old[i]; }); sure.forEach(tie); keep.forEach(tie); V.forEach((v, i) => { v.h = start[i]; }); settle(500); yieldTo();
    const bad = link.filter(([a, b, L, m]) => Math.abs(V[b].h - V[a].h) / L / m > 1.1).map(([a]) => V[a]); console.log('  round', round, 'doubtful pavements', keep.length, 'too steep', bad.length); if (!bad.length || round > 5) break;
    keep = keep.filter(([i]) => !bad.some((b) => Math.hypot(b.x - V[i].x, b.z - V[i].z) < 30 + round * 25));
  }
}
const steep = link.map(([a, b, L, m]) => Math.abs(V[b].h - V[a].h) / L / m).sort((a, b) => b - a);
console.log('street points', V.length, 'steepest over limit', steep.slice(0, 5).map((v) => v.toFixed(2)).join(' '), '| over', steep.filter((v) => v > 1.1).length);
for (const [n, a, o] of [['Ribeira', 41.14072, -8.61298], ['S. Domingos', 41.14281, -8.61505], ['Flores mid', 41.1440, -8.6136], ['Garrett', 41.14599, -8.61089], ['Sé', 41.14276, -8.6115], ['Codeçal', 41.14133, -8.60995], ['Clérigos', 41.14565, -8.61464], ['Bolhão', 41.1491, -8.608], ['Batalha', 41.14562, -8.60719], ['Barredo', 41.14101, -8.61216]]) { let b = null, bd = 1e9; for (const v of V) { const d = Math.hypot(v.x - X(o), v.z - Z(a)); if (d < bd) { bd = d; b = v; } } console.log('  ', n.padEnd(12), b.h.toFixed(1), 'm'); }

// ------------------------------------------------------------------ the ground between them
// Streets are held where they are and the rest is a skin stretched over them.
const N = W * D, H = new Float32Array(N), held = new Uint8Array(N), wsum = new Float32Array(N);
const put = (x, z, h, r) => { for (let j = Math.max(0, Math.ceil((z - r - BOX.z1) / G)); j <= Math.min(D - 1, (z + r - BOX.z1) / G); j++) for (let i = Math.max(0, Math.ceil((x - r - BOX.x1) / G)); i <= Math.min(W - 1, (x + r - BOX.x1) / G); i++) { const d = (gx(i) - x) ** 2 + (gz(j) - z) ** 2; if (d > r * r) continue; const n = j * W + i, k = 1 / (d + 0.3) ** 1.5; H[n] += h * k; wsum[n] += k; } };
for (const s of S) if (s.v) for (const v of s.v) put(V[v].x, V[v].z, V[v].h, Math.max(2.9, s.w / 2 + 1.4));
for (let n = 0; n < N; n++) if (wsum[n]) { H[n] /= wsum[n]; held[n] = 1; }
{
  // coarse to fine: fill from a grid eight times wider first, so the skin settles quickly
  let lv = [[H, held, W, D]]; while (lv.at(-1)[2] > 24) { const [h, f, w, d] = lv.at(-1), w2 = Math.ceil(w / 2), d2 = Math.ceil(d / 2), h2 = new Float32Array(w2 * d2), f2 = new Uint8Array(w2 * d2); for (let j = 0; j < d2; j++) for (let i = 0; i < w2; i++) { let s = 0, c = 0; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const x = i * 2 + a, y = j * 2 + b; if (x < w && y < d && f[y * w + x]) { s += h[y * w + x]; c++; } } if (c) { h2[j * w2 + i] = s / c; f2[j * w2 + i] = 1; } } lv.push([h2, f2, w2, d2]); }
  for (let l = lv.length - 1; l >= 0; l--) {
    const [h, f, w, d] = lv[l], up = lv[l + 1];
    if (up) for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) if (!f[j * w + i]) h[j * w + i] = up[0][(j >> 1) * up[2] + (i >> 1)];
    for (let it = 0; it < (up ? 60 : 400); it++) for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const n = j * w + i; if (!f[n]) h[n] = (h[j * w + Math.max(0, i - 1)] + h[j * w + Math.min(w - 1, i + 1)] + h[Math.max(0, j - 1) * w + i] + h[Math.min(d - 1, j + 1) * w + i]) / 4; }
  }
}
// paviours leave no lumps: the skin is worked smooth, the squares most of all
for (let it = 0; it < 7; it++) { const was = H.slice(); for (let j = 1; j < D - 1; j++) for (let i = 1; i < W - 1; i++) { const n = j * W + i, m = (was[n - 1] + was[n + 1] + was[n - W] + was[n + W]) / 4; H[n] += (m - was[n]) * (it < 3 ? 0.7 : 0.45); } }
const road = new Uint8Array(N);
// A street is level from house to house, whatever the hill does behind them: what lies
// between the kerb and a front that looks onto it belongs to the street, and so does the
// doorstep. Where nothing is built the ground is let go soon after the kerb.
{
  const num = new Float32Array(N), den = new Float32Array(N), out = new Float32Array(N).fill(99), EASE = 3.6, YARD = 9;
  for (const s of S) if (s.v) { const r = Math.max(3.3, s.w / 2 + 2), yard = ['footway', 'path', 'steps', 'track', 'corridor'].includes(s.kind) ? 0 : YARD, R = r + yard + EASE; for (let e = 0; e + 1 < s.v.length; e++) {
    const a = V[s.v[e]], b = V[s.v[e + 1]], dx = b.x - a.x, dz = b.z - a.z, LL = dx * dx + dz * dz || 1;
    for (let j = Math.max(0, Math.ceil((Math.min(a.z, b.z) - R - BOX.z1) / G)); j <= Math.min(D - 1, (Math.max(a.z, b.z) + R - BOX.z1) / G); j++) for (let i = Math.max(0, Math.ceil((Math.min(a.x, b.x) - R - BOX.x1) / G)); i <= Math.min(W - 1, (Math.max(a.x, b.x) + R - BOX.x1) / G); i++) {
      const x = gx(i) - a.x, z = gz(j) - a.z, t = Math.max(0, Math.min(1, (x * dx + z * dz) / LL)), fx = x - dx * t, fz = z - dz * t, d = Math.hypot(fx, fz); if (d > R) continue;
      const n = j * W + i, h = a.h + (b.h - a.h) * t; let o = Math.max(0, d - r);
      if (o > 0 && yard && Math.abs(H[n] - h) < 5) { let f = 0; for (; f <= YARD; f += 1.5) if (buildingAt(a.x + dx * t + fx / d * (r + f), a.z + dz * t + fz / d * (r + f)) >= 0) break; if (f <= YARD) o = Math.max(0, o - f); }
      if (o > EASE) continue; const k = 1 / (d + 0.4) ** 2; num[n] += h * k; den[n] += k; out[n] = Math.min(out[n], o); if (yard && d <= r) road[n] = 1;
    }
  } }
  // how much of each point is street, with the corners taken off
  let k = new Float32Array(N), T = new Float32Array(N); for (let n = 0; n < N; n++) { T[n] = den[n] ? num[n] / den[n] : H[n]; const q = den[n] ? Math.max(0, 1 - out[n] / EASE) : 0; k[n] = q * q * (3 - 2 * q); }
  const core = k.slice(); for (let it = 0; it < 3; it++) { const was = k.slice(); for (let j = 1; j < D - 1; j++) for (let i = 1; i < W - 1; i++) { const n = j * W + i; if (!den[n] || out[n] === 0 && core[n] === 1 && was[n - 1] + was[n + 1] + was[n - W] + was[n + W] > 3.2) continue; k[n] = (was[n] * 2 + was[n - 1] + was[n + 1] + was[n - W] + was[n + W]) / 6; } }
  for (let n = 0; n < N; n++) if (den[n]) H[n] += (T[n] - H[n]) * k[n];
}
// A square is one surface from edge to edge, however many paths the map draws across it, and
// it meets the streets that run through it or past it at the height they are
for (const q of squares) {
  const xs = q.p.map((v) => v.x), zs = q.p.map((v) => v.z), i0 = Math.max(1, Math.floor((Math.min(...xs) - BOX.x1) / G)), i1 = Math.min(W - 2, Math.ceil((Math.max(...xs) - BOX.x1) / G)), j0 = Math.max(1, Math.floor((Math.min(...zs) - BOX.z1) / G)), j1 = Math.min(D - 2, Math.ceil((Math.max(...zs) - BOX.z1) / G)), own = [];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (!road[j * W + i] && inside(q.p, gx(i), gz(j))) own.push(j * W + i);
  for (let it = 0; it < 260; it++) for (const n of own) H[n] += ((H[n - 1] + H[n + 1] + H[n - W] + H[n + W]) / 4 - H[n]) * 1.6;
}
for (let it = 0; it < 2; it++) { const was = H.slice(); for (let j = 1; j < D - 1; j++) for (let i = 1; i < W - 1; i++) { const n = j * W + i; H[n] += ((was[n - 1] + was[n + 1] + was[n - W] + was[n + W]) / 4 - was[n]) * 0.4; } }
// the floors of the halls, and the ground eased up to them
for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
  const n = j * W + i, x = gx(i), z = gz(j);
  for (const s of Object.values(SITES)) for (const f of s.flat) {
    const [u, v] = toL(s, x, z), d = Math.hypot(Math.max(f[0] - u, u - f[1], 0), Math.max(f[2] - v, v - f[3], 0)); if (d > 7) continue;
    const k = d <= 1.6 ? 1 : 1 - (d - 1.6) / 5.4; H[n] += (s.y - H[n]) * k * k * (3 - 2 * k);
    if (s.sunk?.some((r) => inRect(r, [u, v]))) H[n] = s.y - 0.4;
  }
}
// the avenue that leads off the south end of the bridge, on its embankment
for (const [x1, z1, y1, x2, z2, y2, r] of [[333, 222, 61.2, 341, 254, 61.2, 6], [341, 254, 61.2, 352, 300, 60.4, 7], [352, 300, 60.4, 346, 338, 60, 8], [246, -137, 61.2, 236, -178, 62, 6]]) for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
  const x = gx(i), z = gz(j), L = (x2 - x1) ** 2 + (z2 - z1) ** 2, t = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (z - z1) * (z2 - z1)) / L)), d = Math.hypot(x - x1 - (x2 - x1) * t, z - z1 - (z2 - z1) * t); if (d > r + 9) continue;
  const k = d <= r ? 1 : 1 - (d - r) / 9, y = y1 + (y2 - y1) * t; H[j * W + i] += (y - H[j * W + i]) * k * k * (3 - 2 * k);
}
const landAt = (x, z) => { const u = Math.max(0, Math.min(W - 1.001, (x - BOX.x1) / G)), v = Math.max(0, Math.min(D - 1.001, (z - BOX.z1) / G)), i = u | 0, j = v | 0, a = u - i, b = v - j, n = j * W + i; return (H[n] * (1 - a) + H[n + 1] * a) * (1 - b) + (H[n + W] * (1 - a) + H[n + W + 1] * a) * b; };

// Kinds of ground, every half metre: 0 setts, 1 slabs, 2 asphalt, 3 earth, 4 grass, 5 river
const F = 0.5, FW = Math.round((BOX.x2 - BOX.x1) / F), FD = Math.round((BOX.z2 - BOX.z1) / F), kind = new Uint8Array(FW * FD).fill(3), fx = (i) => BOX.x1 + (i + 0.5) * F, fz = (j) => BOX.z1 + (j + 0.5) * F;
// fill a polygon row by row
const fill = (p, k, keep = 5) => { const z1 = Math.min(...p.map((v) => v.z)), z2 = Math.max(...p.map((v) => v.z)); for (let j = Math.max(0, Math.floor((z1 - BOX.z1) / F)); j <= Math.min(FD - 1, Math.ceil((z2 - BOX.z1) / F)); j++) { const z = fz(j), c = []; for (let a = 0, b = p.length - 1; a < p.length; b = a++) if ((p[a].z > z) !== (p[b].z > z)) c.push(((p[b].x - p[a].x) * (z - p[a].z)) / (p[b].z - p[a].z) + p[a].x); c.sort((a, b) => a - b); for (let q = 0; q + 1 < c.length; q += 2) for (let i = Math.max(0, Math.ceil((c[q] - BOX.x1) / F - 0.5)); i <= Math.min(FW - 1, Math.floor((c[q + 1] - BOX.x1) / F - 0.5)); i++) if (kind[j * FW + i] !== keep) kind[j * FW + i] = k; } };
for (const p of water) fill(p, 5, -1);
const isWet = (x, z) => { const i = Math.floor((x - BOX.x1) / F), j = Math.floor((z - BOX.z1) / F); return i >= 0 && j >= 0 && i < FW && j < FD && kind[j * FW + i] === 5; };
for (const p of green) fill(p, 4);
const what = (s) => (/asphalt|concrete/.test(s.surface) ? 2 : /paving|flag|slab/.test(s.surface) ? 1 : /grass|dirt|compacted|ground/.test(s.surface) ? 3 : ['primary', 'secondary'].includes(s.kind) && !s.surface ? 2 : 0);
for (const s of squares) fill(s.p, what({ surface: s.t.surface || '', kind: 'pedestrian' }));
const band = (s, r, f) => { for (let q = 1; q < s.p.length; q++) { const a = s.p[q - 1], b = s.p[q], ux = b.x - a.x, uz = b.z - a.z, L = ux * ux + uz * uz || 1; for (let j = Math.max(0, Math.floor((Math.min(a.z, b.z) - r - BOX.z1) / F)); j <= Math.min(FD - 1, (Math.max(a.z, b.z) + r - BOX.z1) / F); j++) for (let i = Math.max(0, Math.floor((Math.min(a.x, b.x) - r - BOX.x1) / F)); i <= Math.min(FW - 1, (Math.max(a.x, b.x) + r - BOX.x1) / F); i++) { const x = fx(i), z = fz(j), t = Math.max(0, Math.min(1, ((x - a.x) * ux + (z - a.z) * uz) / L)); if (Math.hypot(x - a.x - ux * t, z - a.z - uz * t) < r && kind[j * FW + i] !== 5) f(j * FW + i); } } };
// paving runs from wall to wall: whatever is not garden beside a street is pavement
for (const s of S) if (!s.up && !s.ring && s.kind !== 'path' && s.kind !== 'track') band(s, s.w / 2 + 5, (n) => { if (kind[n] === 3) kind[n] = 1; });
// nobody paves a bank: past a slope you could stand a table on, grass takes it, then bare earth
{ let turf = 0; for (let j = 0; j < FD; j++) for (let i = 0; i < FW; i++) { const n = j * FW + i; if (kind[n] > 2) continue; const x = fx(i), z = fz(j), e = 1.2, s = Math.hypot(landAt(x + e, z) - landAt(x - e, z), landAt(x, z + e) - landAt(x, z - e)) / (2 * e); if (s > 0.36) { kind[n] = s > 0.95 ? 3 : 4; turf++; } } console.log('paving given back to the hillside', Math.round(turf * F * F), 'm²'); }
// a way on foot over ground that is already paved has no paving of its own unless the map says so
for (const s of S) if (!s.up && !s.ring) { const bare = !s.surface && ['footway', 'path', 'pedestrian', 'corridor', 'track'].includes(s.kind), k = what(s); band(s, s.w / 2, (n) => { if (!bare || kind[n] > 2) kind[n] = k; }); }
// and that goes for the edge of a street as well: where it falls away it is a bank, not a road
{ let lost = 0; for (let j = 0; j < FD; j++) for (let i = 0; i < FW; i++) { const n = j * FW + i; if (kind[n] > 2) continue; const x = fx(i), z = fz(j), e = 1.2, s = Math.hypot(landAt(x + e, z) - landAt(x - e, z), landAt(x, z + e) - landAt(x, z - e)) / (2 * e); if (s > 0.4) { kind[n] = s > 0.8 ? 3 : 4; lost++; } } console.log('street edges given back to the bank', Math.round(lost * F * F), 'm²'); }
for (const s of S) if (s.kind === 'steps' && !s.up) band(s, s.w / 2 + 0.3, (n) => { kind[n] = 1; });

// Paving is laid in runs, not in patches: smooth the edges between kinds, then give every
// scrap too small to have been anybody's intention to whatever surrounds it.
{
  const R = 2; for (let pass = 0; pass < 3; pass++) { const src = kind.slice(); for (let j = R; j < FD - R; j++) for (let i = R; i < FW - R; i++) { const n = j * FW + i; if (src[n] > 2) continue; const c = [0, 0, 0]; for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) { const k = src[n + a * FW + b]; if (k < 3) c[k]++; } const top = c[0] >= c[1] && c[0] >= c[2] ? 0 : c[1] >= c[2] ? 1 : 2; if (c[top] > c[src[n]]) kind[n] = top; } }
  const seen = new Uint8Array(FW * FD), st = []; let gone = 0; for (let n0 = 0; n0 < FW * FD; n0++) { if (seen[n0] || kind[n0] > 2) continue; const k = kind[n0], cells = [], rim = [0, 0, 0, 0, 0, 0]; st.push(n0); seen[n0] = 1; while (st.length) { const n = st.pop(); cells.push(n); const i = n % FW; for (const m of [i ? n - 1 : -1, i < FW - 1 ? n + 1 : -1, n - FW, n + FW]) { if (m < 0 || m >= FW * FD) continue; if (kind[m] !== k) rim[kind[m]]++; else if (!seen[m]) { seen[m] = 1; st.push(m); } } }
    if (cells.length * F * F < 60) { const to = rim[0] >= rim[1] && rim[0] >= rim[2] ? 0 : rim[1] >= rim[2] ? 1 : 2; if (rim[to]) { for (const n of cells) kind[n] = to; gone++; } } }
  console.log('scraps of paving taken up', gone);
}
// Where two carriageways run side by side, or one stops short of the next, a sliver of slabs is
// left lying up the middle of the road. A pavement has a house or open ground on one side of it:
// slabs with road on both sides and no room to stand between belong to the road. The other way
// round as well, but only for a crack: a lane a cart wide is a lane.
{
  const roof = new Uint8Array(FW * FD), hold = kind.slice(); for (const b of B) if (!b.gone) fill(b.p, 9, -1); for (let n = 0; n < roof.length; n++) roof[n] = kind[n] === 9 ? 1 : 0; kind.set(hold);
  const run = (s, d, r, any) => { const o = new Uint8Array(s.length); for (let j = r; j < FD - r; j++) for (let i = r; i < FW - r; i++) { const n = j * FW + i; let v = any ? 0 : 1; for (let k = -r; k <= r; k++) if (!!s[n + d * k] === any) { v = any ? 1 : 0; break; } o[n] = v; } return o; };
  const open = (s, r) => run(run(run(run(s, 1, r, false), FW, r, false), 1, r, true), FW, r, true);
  const road = (k) => k === 0 || k === 2; let m = 0;
  for (const [mine, r] of [[(k) => k === 1, 2], [road, 1]]) {
    const wide = open(kind.map((k, n) => (roof[n] || k > 2 || mine(k) ? 1 : 0)), r), src = kind.slice();
    for (let j = 4; j < FD - 4; j++) for (let i = 4; i < FW - 4; i++) { const n = j * FW + i; if (roof[n] || !mine(src[n]) || wide[n]) continue; const c = [0, 0, 0]; for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const k = src[n + a * FW + b]; if (k < 3 && !mine(k)) c[k]++; } const to = c[0] >= c[1] && c[0] >= c[2] ? 0 : c[1] >= c[2] ? 1 : 2; if (c[to]) { kind[n] = to; m++; } }
  }
  console.log('slivers of paving given to what lies either side', Math.round(m * F * F), 'm²');
}
// How much of the paving round each point is pavement rather than carriageway, 0 to 255.
// Where it crosses the middle is the kerb, and that line is straight at any angle.
const side = new Uint8Array(FW * FD);
{
  let num = new Float32Array(FW * FD), den = new Float32Array(FW * FD); for (let n = 0; n < FW * FD; n++) if (kind[n] < 3) { den[n] = 1; num[n] = kind[n] === 1 ? 1 : 0; }
  const box = (a) => { const R = 2, b = new Float32Array(a.length), c = new Float32Array(a.length); for (let j = 0; j < FD; j++) { let s = 0; const o = j * FW; for (let i = -R; i < FW; i++) { if (i + R < FW) s += a[o + i + R]; if (i - R - 1 >= 0) s -= a[o + i - R - 1]; if (i >= 0) b[o + i] = s; } } for (let i = 0; i < FW; i++) { let s = 0; for (let j = -R; j < FD; j++) { if (j + R < FD) s += b[(j + R) * FW + i]; if (j - R - 1 >= 0) s -= b[(j - R - 1) * FW + i]; if (j >= 0) c[j * FW + i] = s; } } return c; };
  num = box(box(num)); den = box(box(den)); const src = kind.slice();
  for (let n = 0; n < FW * FD; n++) { const s = den[n] > 0.01 ? num[n] / den[n] : 0; side[n] = Math.max(0, Math.min(255, Math.round(s * 255))); if (kind[n] > 2) continue; if (side[n] > 127) kind[n] = 1; else if (kind[n] === 1) { let c0 = 0, c2 = 0; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const k = src[n + a * FW + b]; if (k === 0) c0++; else if (k === 2) c2++; } kind[n] = c2 > c0 ? 2 : 0; } }
}

// distance to the bank, positive on land: the quay wall is cut along its zero line
const sd = new Float32Array(N).fill(99);
{
  const edge = []; for (const p of water) for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; if (inBox(a, 20) || inBox(b, 20)) edge.push([a, b]); }
  const wetN = new Uint8Array(N); for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) wetN[j * W + i] = isWet(gx(i), gz(j)) ? 1 : 0;
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    const n = j * W + i, k = wetN[n]; let near = false; for (let a = -3; a <= 3 && !near; a++) for (let b = -3; b <= 3; b++) { const q = Math.min(D - 1, Math.max(0, j + a)) * W + Math.min(W - 1, Math.max(0, i + b)); if (wetN[q] !== k) { near = true; break; } }
    if (!near) { sd[n] = k ? -99 : 99; continue; }
    const x = gx(i), z = gz(j); let d = 1e9; for (const [a, b] of edge) { if (Math.min(Math.abs(a.x - x), Math.abs(b.x - x)) > 160) continue; const ux = b.x - a.x, uz = b.z - a.z, L = ux * ux + uz * uz || 1, t = Math.max(0, Math.min(1, ((x - a.x) * ux + (z - a.z) * uz) / L)); d = Math.min(d, Math.hypot(x - a.x - ux * t, z - a.z - uz * t)); } sd[n] = k ? -d : d;
  }
}
const kindAt = (x, z) => { const i = Math.floor((x - BOX.x1) / F), j = Math.floor((z - BOX.z1) / F); return i >= 0 && j >= 0 && i < FW && j < FD ? kind[j * FW + i] : 3; };

// ------------------------------------------------------------------ what each wall looks at
const nearStreet = (x, z, nx, nz) => { for (let d = 1.2; d < 15; d += 1.2) { const px = x + nx * d, pz = z + nz * d; if (buildingAt(px, pz) >= 0) return d < 2.5 ? 0 : 1; if (kindAt(px, pz) < 3) return 2; } return 1; };
// houses the high deck of the bridge passes over stop short of it; the ones too tall to are
// the ones it was built through
{ const O = [278, 7], Y = 0.2325, UP = 61.6; let cut = 0, gone = 0; for (const b of B) { if (b.gone) continue; let hit = false; for (let z = -149; z <= 237 && !hit; z += 1) for (let x = -4.8; x <= 4.8 && !hit; x += 1.2) { const X = O[0] + z * Math.sin(Y) + x * Math.cos(Y), Z = O[1] + z * Math.cos(Y) - x * Math.sin(Y); hit = X >= b.bb[0] && X <= b.bb[1] && Z >= b.bb[2] && Z <= b.bb[3] && inside(b.p, X, Z); } if (!hit) continue;
  const hi = Math.max(...b.p.map((v) => landAt(v.x, v.z))), room = UP - 6.5 - hi; if (room < 3) { b.gone = true; gone++; } else if ((b.h ?? 20) > room) { b.h = room; cut++; } }
  for (const l of idx.values()) for (let k = l.length - 1; k >= 0; k--) if (B[l[k]].gone) l.splice(k, 1); console.log('under the high deck: lowered', cut, 'cleared', gone); }
let fronts = 0;
B.forEach((b, i) => {
  if (b.gone) return; b.e = [];
  for (let k = 0; k < b.p.length; k++) {
    const a = b.p[k], c = b.p[(k + 1) % b.p.length], L = Math.hypot(c.x - a.x, c.z - a.z), nx = (c.z - a.z) / L, nz = -(c.x - a.x) / L;
    let party = 0; for (const t of [0.12, 0.31, 0.5, 0.69, 0.88]) if (buildingAt(a.x + (c.x - a.x) * t + nx * 0.5, a.z + (c.z - a.z) * t + nz * 0.5, i) >= 0) party++;
    const f = party >= 3 ? 0 : L < 1.6 ? 1 : nearStreet((a.x + c.x) / 2, (a.z + c.z) / 2, nx, nz); b.e.push(f); if (f === 2) fronts++;      // 0 against a neighbour, 1 a back wall, 2 a street front
  }
  if (b.h === null) { const r = Math.abs(Math.sin(b.c.x * 12.9898 + b.c.z * 78.233) * 43758.5453) % 1; b.h = b.area < 25 ? 3.4 : /church|chapel|cathedral/.test(b.kind) ? Math.min(16.5, 5.2 + Math.sqrt(b.area) * 0.42) : (b.area > 900 ? 3 : 3 + Math.floor(r * 2.6)) * 3.1 + 0.8; }
});
// some are mapped twice, once as a part of the whole
{ let twice = 0; for (let i = 0; i < B.length; i++) if (!B[i].gone) for (let j = i + 1; j < B.length; j++) if (!B[j].gone && Math.hypot(B[i].c.x - B[j].c.x, B[i].c.z - B[j].c.z) < 1.5 && Math.abs(B[i].area - B[j].area) < B[i].area * 0.05) { B[j].gone = true; twice++; } console.log('mapped twice', twice); }
console.log('street fronts', fronts, 'mean height', (B.reduce((s, b) => s + b.h, 0) / B.length).toFixed(1));

// A wall never closes a street, a stair or the door of a hall: take out what is in the way.
function cutWalls() {
  const near = new Map(), put = (x, z, v) => { const k = Math.floor(x / 8) * 9973 + Math.floor(z / 8); near.has(k) ? near.get(k).push(v) : near.set(k, [v]); };
  for (const s of S) if (!s.up && !s.ring) for (let i = 1; i < s.p.length; i++) { const a = s.p[i - 1], b = s.p[i], L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(L / 0.7)); for (let t = 0; t <= n; t++) { const x = a.x + (b.x - a.x) * t / n, z = a.z + (b.z - a.z) * t / n; put(x, z, [x, z, Math.min(s.w / 2, 2.6) + 0.35]); } }
  const bad = (x, z) => { if (inSite(x, z, 9)) return true; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [a, b, r] of near.get((Math.floor(x / 8) + i) * 9973 + Math.floor(z / 8) + j) || []) if ((a - x) ** 2 + (b - z) ** 2 < r * r) return true; return false; };
  const out = [], seen = new Set();
  for (const w of walls) {
    let run = []; const flush = () => { const L = run.reduce((s, v, i) => s + (i ? Math.hypot(v.x - run[i - 1].x, v.z - run[i - 1].z) : 0), 0); if (L > 0.9) out.push({ ...w, p: tidy([...run], 0.08, true) }); run = []; };
    for (let i = 1; i < w.p.length; i++) {
      const a = w.p[i - 1], b = w.p[i], k = [a, b].map((v) => `${v.x.toFixed(1)},${v.z.toFixed(1)}`).sort().join(); if (seen.has(k)) { flush(); continue; } seen.add(k);      // mapped twice
      const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(L / 0.6)); for (let t = i === 1 || !run.length ? 0 : 1; t <= n; t++) { const v = { x: a.x + (b.x - a.x) * t / n, z: a.z + (b.z - a.z) * t / n }; if (bad(v.x, v.z)) flush(); else run.push(v); }
    }
    flush();
  }
  console.log('walls', walls.length, 'kept in', out.length, 'pieces'); return out;
}
const q = (v) => Math.round(v * 20), pts = (p) => p.flatMap((v) => [q(v.x), q(v.z)]);          // five centimetres
// A wall is called shared if a neighbour leans on some of it. The rest of it is still out in
// the open, and wants windows: [wall, from, to, ...] in tenths of a metre.
function openRuns(b) {
  const me = B.indexOf(b), out = [];
  b.p.forEach((a, k) => {
    if (b.e[k] !== 0 && b.e[k] !== '0') return; const c = b.p[(k + 1) % b.p.length], dx = c.x - a.x, dz = c.z - a.z, L = Math.hypot(dx, dz); if (L < 4) return; let from = null;
    const free = (u) => [0.5, 1.4, 2.6].every((d) => buildingAt(a.x + (dx * u + dz * d) / L, a.z + (dz * u - dx * d) / L, me) < 0);
    for (let u = 0.25; u < L + 0.5; u += 0.5) { const on = u < L && free(u); if (on && from === null) from = u - 0.25; else if (!on && from !== null) { const to = Math.min(L, u - 0.25); if (to - from >= 4) out.push(k, Math.round(from * 10), Math.round(to * 10)); from = null; } }
  });
  return out.length ? [out] : [];
}

const out = {
  credit: '© OpenStreetMap contributors · Copernicus DEM', box: BOX, grid: [W, D, G], kinds: [FW, FD, F], light: [Math.ceil(Math.round(BOX.x2 - BOX.x1) / 4), 10, Math.ceil(Math.round(BOX.z2 - BOX.z1) / 4), 4, 3],
  buildings: B.filter((b) => !b.gone).map((b) => [pts(b.p), Math.round(b.h * 10), b.e.join(''), b.ruin ? 1 : 0, b.kind === 'yes' ? 0 : b.kind, b.name || 0, ...openRuns(b)]),
  streets: S.filter((s) => !s.ring).map((s) => [pts(s.p), s.kind, Math.round(s.w * 10), s.name || 0, s.up ? 1 : 0, s.steps || 0, s.v ? s.p.map((_, i) => Math.round(V[byId.get(s.ids[i])].h * 20)) : 0]),
  walls: cutWalls().map((w) => [pts(w.p), w.kind, w.h ? Math.round(w.h * 10) : 0]), trees: pts(trees.filter((t) => !inSite(t.x, t.z, 2) && buildingAt(t.x, t.z) < 0)), lamps: pts(lamps.filter((t) => !inSite(t.x, t.z, 1))),
  outer: (() => { const n = 132, step = 47, x0 = BOX.x1 - 47 * 50, z0 = BOX.z1 - 47 * 45, h = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = x0 + i * step, z = z0 + j * step, e = dem.at(LAT0 - z / MZ, LON0 + x / MX); h.push(e < 3.5 || water.some((p) => inside(p, x, z)) ? -40 : Math.round((e - (inBox({ x, z }, 60) ? 9 : 2)) * 10)); } return { n, step, x0, z0, h }; })(),
  sites: Object.fromEntries(Object.entries(SITES).map(([k, s]) => [k, { a: s.a, o: [s.o[0], s.y, s.o[1]], yaw: s.yaw, rect: s.flat[0] }])),
};
fs.writeFileSync('public/porto.bin', zlib.gzipSync(JSON.stringify(out), { level: 9 }));
const gb = Buffer.alloc(N * 3 + FW * FD * 2); for (let n = 0; n < N; n++) { gb.writeUInt16LE(Math.max(0, Math.round((H[n] + 10) * 100)), n * 2); gb[N * 2 + n] = Math.max(0, Math.min(255, Math.round(128 + sd[n] * 16))); } gb.set(kind, N * 3); gb.set(side, N * 3 + FW * FD);
fs.writeFileSync('public/ground.bin', zlib.gzipSync(gb, { level: 9 }));

// ------------------------------------------------------------------ how much sky is seen from where
// Heights of everything, one metre apart; then rays from points stacked over the ground.
const TW = Math.round(BOX.x2 - BOX.x1), TD = Math.round(BOX.z2 - BOX.z1), top = new Float32Array(TW * TD), sold = new Uint8Array(TW * TD);
for (let j = 0; j < TD; j++) for (let i = 0; i < TW; i++) { const x = BOX.x1 + i + 0.5, z = BOX.z1 + j + 0.5; top[j * TW + i] = isWet(x, z) ? 0 : landAt(x, z); }
B.forEach((b) => { if (b.gone) return; b.y = Math.min(...b.p.map((v) => landAt(v.x, v.z))); const hi = Math.max(...b.p.map((v) => landAt(v.x, v.z))), t = Math.max(hi + 3, (b.y + hi) / 2 + b.h + 1); for (let j = Math.max(0, Math.floor(b.bb[2] - BOX.z1)); j <= Math.min(TD - 1, b.bb[3] - BOX.z1); j++) for (let i = Math.max(0, Math.floor(b.bb[0] - BOX.x1)); i <= Math.min(TW - 1, b.bb[1] - BOX.x1); i++) if (inside(b.p, BOX.x1 + i + 0.5, BOX.z1 + j + 0.5)) { top[j * TW + i] = Math.max(top[j * TW + i], t); sold[j * TW + i] = 1; } });
for (const s of Object.values(SITES)) for (const [a, b, c, d, h] of s.tall) for (let u = a; u <= b; u += 0.5) for (let v = c; v <= d; v += 0.5) { const w = toW(s, u, v), n = Math.floor(w.z - BOX.z1) * TW + Math.floor(w.x - BOX.x1); top[n] = Math.max(top[n], s.y + h); }
{ // the tower of the Clérigos, seventy-five metres of it, and the tower of the town hall
  for (const [x, z, r, h] of [[-138.6, -549, 3.6, 73], [193.6, -1041, 4, 66]]) { const y = landAt(x, z); for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const n = Math.floor(z + b - BOX.z1) * TW + Math.floor(x + a - BOX.x1); top[n] = Math.max(top[n], y + h); } }
}
// The sun does not move, so its shadow can be worked out once: over each square metre, the
// height above which you stand in the light.
const SX = -160, SY = 76, SZ = 95, SL = Math.hypot(SX, SZ), ux = SX / SL, uz = SZ / SL, fall = SY / SL, shade = new Float32Array(TW * TD).fill(-10);
{
  const order = Array.from({ length: TW }, (_, i) => i);                      // the sun is west and south: walk away from it
  for (let j = TD - 1; j >= 0; j--) for (const i of order) {
    let m = -10; const st = 1 / Math.max(Math.abs(ux), Math.abs(uz)), x = i + ux * st, z = j + uz * st, i0 = Math.floor(x + 1e-6), j0 = Math.floor(z + 1e-6), f = z - j0;
    if (i0 >= 0 && j0 >= 0 && i0 < TW && j0 < TD) { const a = Math.max(top[j0 * TW + i0], shade[j0 * TW + i0]), j1 = Math.min(TD - 1, j0 + 1), b = Math.max(top[j1 * TW + i0], shade[j1 * TW + i0]); m = a * (1 - f) + b * f - fall * st; }
    shade[j * TW + i] = m;
  }
}
const C = 4, LX = Math.ceil(TW / C), LZ = Math.ceil(TD / C), LY = 10, STEP = 3, rays = []; for (let i = 0; i < 40; i++) { const y = 1 - (i + 0.5) / 40 * 1.35, r = Math.sqrt(1 - y * y), t = i * 2.399963; rays.push([Math.cos(t) * r, y, Math.sin(t) * r]); }
const up = rays.filter((r) => r[1] > 0), vol = new Uint8Array(LX * LY * LZ * 4), good = new Uint8Array(LX * LZ), topAt = (x, z) => { const i = Math.floor(x - BOX.x1), j = Math.floor(z - BOX.z1); return i < 0 || j < 0 || i >= TW || j >= TD ? -1e3 : top[j * TW + i]; };
for (let j = 0; j < LZ; j++) for (let i = 0; i < LX; i++) {
  let x, z, ok = false; for (const [a, b] of [[2, 2], [1, 1], [3, 3], [1, 3], [3, 1], [2, 0.6], [0.6, 2]]) { x = BOX.x1 + i * C + a; z = BOX.z1 + j * C + b; if (x < BOX.x2 && z < BOX.z2 && !sold[Math.floor(z - BOX.z1) * TW + Math.floor(x - BOX.x1)]) { ok = true; break; } }
  if (!ok) { x = BOX.x1 + i * C + 2; z = BOX.z1 + j * C + 2; } good[j * LX + i] = ok ? 1 : 0;
  const g = landAt(x, z);
  for (let k = 0; k < LY; k++) {
    const y = g + 0.6 + k * STEP, n = ((j * LY + k) * LX + i) * 4; let sx = 0, sy = 0, sz = 0, s = 0, w = 0;
    for (const [dx, dy, dz] of up) { let t = 1.2, hit = false; for (let q = 0; q < 26; q++) { if (topAt(x + dx * t, z + dz * t) > y + dy * t) { hit = true; break; } t *= 1.17; t += 0.35; } const v = hit ? 0.16 : 1; w += dy; s += v * dy; sx += v * dx; sy += v * dy; sz += v * dz; }     // stone gives back a sixth of its light
    const v = s / w, m = up.length * 0.5; vol[n + 3] = Math.round(v * 31) * 8 + 4; const e = (q) => Math.max(0, Math.min(255, (Math.round((q / m * 0.5 + 0.5) * 31) * 8) + 4)); vol[n] = e(sx); vol[n + 1] = e(sy); vol[n + 2] = e(sz);
  }
}
// cells inside a house take their neighbours' light, so a wall is lit by its own street
for (let r = 0; r < 3; r++) { const was = good.slice(); for (let j = 0; j < LZ; j++) for (let i = 0; i < LX; i++) { if (was[j * LX + i]) continue; const l = []; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, z = j + b; if (x >= 0 && z >= 0 && x < LX && z < LZ && was[z * LX + x]) l.push([x, z]); } if (!l.length) continue; good[j * LX + i] = 1; for (let k = 0; k < LY; k++) for (let c = 0; c < 4; c++) { let s = 0; for (const [x, z] of l) s += vol[((z * LY + k) * LX + x) * 4 + c]; vol[((j * LY + k) * LX + i) * 4 + c] = s / l.length; } } }
const tops = Buffer.alloc(TW * TD); for (let n = 0; n < TW * TD; n++) tops[n] = Math.max(0, Math.min(255, Math.round((top[n] + 2) * 1.8)));
const shadeB = Buffer.alloc(TW * TD); for (let n = 0; n < TW * TD; n++) shadeB[n] = Math.max(0, Math.min(255, Math.round((shade[n] + 2) * 1.8)));
fs.writeFileSync('public/light.bin', zlib.gzipSync(Buffer.concat([Buffer.from(vol.buffer), tops, shadeB]), { level: 9 }));
console.log('light', LX, LY, LZ, 'tops', TW, TD);
for (const f of ['porto.bin', 'ground.bin', 'light.bin']) console.log(f, (fs.statSync('public/' + f).size / 1024).toFixed(0) + ' KB');
