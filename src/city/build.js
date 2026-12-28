// CINZA — the builder. Runs in workers: given the map and the hills, draws one square of the
// city either as you see it from a doorstep or as you see it from across the river.
import { WHITE as PALE, dyes, slopes } from './bytes.js';
import { gnarled } from './plane.js';
import earcut from 'three/src/extras/lib/earcut.js';
import { Quads, Face } from '../engine/quads.js';
import { facade, opening, washing, mark, MARK, rng, fitted, WALLS, WOODS, lin } from './front.js';
import { Heights, building, archway, wallRuns, churchFront, flights, span, TILE } from './shape.js';
import { Pen, front, flank, palace, WHITE, DOORS } from './sacred.js';
import { Creep, FERN } from './creep.js';
import { Relief } from './relief.js';

const mat = (uuid, painted = false) => ({ uuid, userData: { painted } });
const M = { wall: mat('wall', true), tiles: [0, 1, 2, 3].map((i) => mat('tiles' + i)), slabs: mat('slabs'), stone: mat('stone'), plinth: mat('plinth'), roof: mat('roof', true), iron: mat('iron'), planks: mat('planks'), zinc: mat('zinc'), paint: mat('paint', true), glass: mat('glass', true), dark: mat('dark', true), rail: mat('rail'), far: mat('far', true), rubble: mat('rubble'), steps: mat('steps'), bark: mat('bark'), bough: mat('bough'), leaf: mat('leaf', true), wash: mat('wash', true), tuft: mat('tuft', true), creep: mat('creep', true), mark: mat('mark', true), ashlar: mat('ashlar'), azul: mat('azul') };
const TILED = ['#5f7ba6', '#7f9a7c', '#6d86a4', '#7f9bb0'].map((c) => lin(c)), CARDS = new Set(['rail', 'leaf', 'tuft', 'bough', 'wash', 'mark', 'creep']), PANES = new Set(['glass', 'dark']);
let land, list, walls, trees, stairs, spots, cells, green;

self.onmessage = ({ data }) => {
  if (data.map) return setup(data);
  const q = new Quads(Infinity); q.look = [];
  draw(q, data.x, data.z, data.near);
  const r = pack(q); self.postMessage({ id: data.id, ...r }, r.move);
};

function setup({ map, heights }) {
  land = new Heights(heights); cells = new Map();
  const put = (x, z, k, v) => { const id = `${Math.floor(x / TILE)}|${Math.floor(z / TILE)}`; let c = cells.get(id); if (!c) cells.set(id, c = { b: [], w: [], t: [], s: [], v: [], h: [], g: [], m: [] }); c[k].push(v); };
  map.buildings.forEach((raw, i) => { const b = building(raw, i, land); put(b.cx, b.cz, 'b', b); });
  for (const w of map.walls) for (const r of wallRuns(w, land)) put(r.x1, r.z1, 'w', r);
  for (let i = 0; i < map.trees.length; i += 2) { const x = map.trees[i] / 20, z = map.trees[i + 1] / 20; put(x, z, 't', [x, z]); }
  if (map.wild) { const w = map.wild; for (let i = 0; i < w.trees.length; i += 3) put(w.trees[i], w.trees[i + 1], 't', w.trees.slice(i, i + 3)); for (const [k, l] of [['v', w.vines], ['h', w.shrubs], ['g', w.grass]]) for (const p of l) put(p[0], p[1], k, p); for (const p of w.mats || []) put(p[0], p[2], 'm', p); }
  green = new Creep(land, heights.relief ? new Relief(land, heights.relief) : null, map.wild?.bank, M.creep);
  for (const f of flights(map, land)) put(f.x, f.z, 's', f);
}

function draw(q, tx, tz, near) {
  green.field(q, tx, tz, TILE, near); const c = cells.get(`${tx}|${tz}`); if (!c) return;
  for (const b of c.b) house(q, b, near);
  for (const w of c.w) wall(q, w, near);
  for (const t of c.t) tree(q, t, near);
  for (const v of c.v) vine(q, v, near);
  for (const h of c.h) shrub(q, h, near);
  for (const m of c.m) green.rock(q, m, near);
  if (near) for (const g of c.g) grass(q, g);
  if (near) for (const s of c.s) steps(q, s);
}

// ------------------------------------------------------------------ houses
// Blue from the plinth to the eaves, bare granite, or lime: as they stand in the real streets.
const BLUE = /Ildefonso|Congregados|Almas|do Carmo|do Terço|Piedade|Trindade$/, GRANITE = /Clérigos|São Francisco|Misericórdia|Santa Clara|São Lourenço|Vitória|Trindade|São José das Taipas|Marinha|Verdades|Lada/, SPIRE = /Lourenço|Ildefonso|Congregados|Marinha/;
function temple(q, b, near) {
  const r = rng(b.i * 5.77 + 9), n = b.p.length, zero = [0, 0, 0, 0, 0, 0, 0, 0], pen = new Pen(q, M, near ? null : (a, c, d, e, kind, color) => quadFar(q, a, c, d, e, kind, zero, color)), { y, H } = b;
  const azul = BLUE.test(b.name), skin = !azul && (GRANITE.test(b.name) || r() < 0.25) ? 'ashlar' : 'wall', o = { skin, azul, color: WHITE, door: DOORS[Math.floor(r() * 3)] }, f = churchFront(b, land);
  for (let k = 0; k < n; k++) { const a = b.p[k], c = b.p[(k + 1) % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.05) continue; const N = [(c[1] - a[1]) / L, 0, -(c[0] - a[0]) / L], F = new Face(pen, [c[0], y, c[1]], [N[2], 0, -N[0]], N); if (b.edges[k] === '0') F.rect(skin, 0, -0.6, L, H, 0, skin === 'wall' ? { color: WHITE } : {}); else flank(F, L, (u) => { const p = F.at(u, 0, 0.7); return land.at(p[0], p[2]) - y; }, H, near, { ...o, azul: azul && b.edges[k] === '2' && /Almas|do Carmo|Ildefonso/.test(b.name) }); }
  roof(q, b, near, r);
  if (f) { const N = [f.D[0], 0, f.D[1]], U = [N[2], 0, -N[0]], F = new Face(pen, [f.o[0] + N[0] * 0.02, y, f.o[1] + N[2] * 0.02], U, N); front(F, f.w, f.door - y, Math.max(H, f.hi - y + 6), near, { ...o, low: f.lo - y - 0.5, spire: SPIRE.test(b.name), plainTop: r() < 0.3 && !azul }); }
}
function house(q, b, near) {
  if (b.style === 'church') return temple(q, b, near);
  if (b.lift) { arches(q, b, near); return house(q, { ...b, y: b.y + b.lift, H: Math.max(2.6, b.H - b.lift), lift: 0, raised: true }, near); }
  const r = rng(b.i * 7.31 + 3), n = b.p.length, m = M;
  const grand = b.style === 'grand', limed = grand && (/Bolsa|Bispo|Episcopal|São João|Artes/.test(b.name) || (b.stone && r() < 0.35)), pen = near && grand ? new Pen(q, M) : null, big = { color: limed ? WHITE : null, wood: DOORS[Math.floor(r() * 3)], r };
  const color = limed ? WHITE : b.stone || grand ? [0.50, 0.47, 0.41] : WALLS[Math.floor(r() * WALLS.length)], wood = WOODS[Math.floor(r() * WOODS.length)];
  const tiles = !b.ruin && !b.stone && !grand && r() < 0.36 ? Math.floor(r() * 4) : -1, stoneGround = r() < 0.6, shut = r();
  const shown = tiles >= 0 ? TILED[tiles] : color, pale = shown.map((v) => v * 0.8 + 0.07), { y, H } = b, bare = b.skin = skinOf(b, limed ? WHITE : pale);
  // Where each stretch of wall meets the street, all the way round, before any of it is built: the floors behind it are
  // level, and hang from the eaves so that the lowest doorstep has a ground floor of the usual height
  const cuts = [], doors = []; if (!b.raised) for (let k = 0; k < n; k++) {
    const a = b.p[k], c = b.p[(k + 1) % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.05 || b.edges[k] === '0') continue;
    const ux = (a[0] - c[0]) / L, uz = (a[1] - c[1]) / L, g = (u) => land.at(c[0] + ux * u + ((c[1] - a[1]) / L) * 0.7, c[1] + uz * u - ((c[0] - a[0]) / L) * 0.7);
    let rise = 0; for (let u = 0; u < L; u += 2) rise = Math.max(rise, Math.abs(g(u) - g(Math.min(L, u + 2))) * L / 2);
    const m = L < 3 ? 1 : Math.max(1, Math.min(Math.floor(L / 2.6), Math.max(Math.ceil(rise / 1.5), Math.round(L / 11)))), w = L / m;
    cuts[k] = Array.from({ length: m }, (_, i) => { let top = -1e9; for (let s = 0; s <= 4; s++) top = Math.max(top, g(i * w + (w * (s + 0.02)) / 4.04)); return Math.max(0, Math.min(H, top - y)); });
    doors.push([b.edges[k] === '2' ? 0 : 1, Math.min(...cuts[k])]);
  }
  const low = doors.length ? Math.min(...doors.filter((d) => d[0] === Math.min(...doors.map((v) => v[0]))).map((d) => d[1])) : 0, tall = grand ? 3.9 : 3, room = H - low - (grand ? 5 : 3.5), storeys = b.raised ? 0 : Math.max(0, Math.round(room / tall)), fh = storeys ? room / storeys : 0;
  const irons = rng(b.i * 9.17 + 2), iron = Array.from({ length: storeys + 6 }, (_, f) => irons() < (f === storeys - 1 ? 0.75 : 0.5));
  for (let k = 0; k < n; k++) {
    const a = b.p[k], c = b.p[(k + 1) % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.05) continue;
    const N = [(c[1] - a[1]) / L, 0, -(c[0] - a[0]) / L], U = [-(c[0] - a[0]) / L, 0, -(c[1] - a[1]) / L], e = b.edges[k];
    const F = new Face(q, [c[0], y, c[1]], U, N);
    // a wall shared with next door is blank, but only as far as next door goes
    if (e === '0') {
      const blank = (u, v) => { if (v - u >= 0.02) party(q, b, F, u, v, near, bare, wood); };
      let u = 0; for (const [from, to] of b.open[k] || []) { blank(u, from); side(q, b, k, F, U, N, from, to, near, bare.color, wood, stoneGround); u = to; } blank(u, L); continue;
    }
    // the street climbs along the wall: each stretch has its own doorstep
    const g = (u, d) => { const p = F.at(u, 0, d); return land.at(p[0], p[2]); }, cut = cuts[k] || [0], parts = cut.length, level = { fh, floors: storeys, iron: parts > 1 ? iron : undefined };
    for (let i = 0; i < parts; i++) {
      const w = L / parts, u0 = i * w, P = new Face(q, F.at(u0, 0, 0), U, N), base = cut[i], street = !b.raised && H - base > 2.4;
      if (b.ruin) { if (near) facade(m, P, w, H, { r, color, wood, tiles: -1, gutted: true, stone: m.stone, stoneGround, base, street, plain: true, ...level }); else windows(q, P, w, H, base, color, e === '2', 0.9, { fh }); continue; }
      if (pen) palace(new Face(pen, P.o, U, N), w, H, base, { ...big, grand: e === '2', fh });
      else if (near) facade(m, P, w, H, { r, color: e === '2' ? color : pale, wood, tiles: e === '2' ? tiles : -1, gutted: false, stone: m.stone, stoneGround: b.stone || stoneGround, base, street, plain: e === '1', bays: b.stone ? Math.max(1, Math.round(w / 3)) : undefined, sills: b.stone ? null : (b.sills ||= []), ...level });
      else windows(q, P, w, H, base, e === '2' ? shown : pale, e === '2' && !b.raised, shut, { fh, least: grand ? 4.25 : 2.75, bays: grand ? Math.max(1, Math.round(w / 3.3)) : b.stone ? Math.max(1, Math.round(w / 3)) : undefined });
    }
    if (near && e === '2' && !b.ruin) { F.block(m.stone, 0, H - 0.34, L, H - 0.02, 0, 0.22); if (!b.raised) weeds(q, F, L, r, g); }
    // a house that stands empty is climbed from its corners, a ruin more than the rest; some streets have it on every other wall and others on none
    if (!b.raised && !grand && L > 2.2) { const s = rng(b.i * 13.7 + k * 5.1 + 7), zone = green.zone(b.cx, b.cz), p = b.ruin ? 0.55 : zone * (e === '2' ? 0.34 : 0.5); for (const left of [true, false]) if (s() < p) green.climb(q, F, L, H, Math.max(0, g(left ? 0.6 : L - 0.6, 0.5) - y), s, near, left); }
  }
  if (b.ruin) return shell(q, b, near, r);
  if (b.sills) { const s = rng(b.i * 3.7 + 41); if (s() < 0.34) for (const [F, a, z, v] of b.sills) if (s() < 0.3) washing(m, F, a, z, v, s); b.sills = null; }
  roof(q, b, near, r);
}

// the street goes through under the house: piers and an arch of cut stone at each end, boards and beams overhead
function arches(q, b, near) {
  const { y, lift } = b, top = y + lift, stone = near ? M.stone : M.far, grey = [0.47, 0.44, 0.39];
  for (const f of archway(b)) {
    for (const p of f.piers) box(q, stone, p.x, p.z, f.ux, f.uz, p.hu, p.hv, y - 0.6, top, grey);
    const P = (u, v, d) => [f.a[0] + f.ux * u - f.nx * d, y + v, f.a[1] + f.uz * u - f.nz * d], put = (A, B, C, D, o) => { near ? q.quad(o ? M.stone : M.slabs, A, B, C, D) : quadFar(q, A, B, C, D, 0, [0, 0, 0, 0, 0, 0, 0, 0], grey); }, N = near ? 12 : 4;
    const turn = f.ux * f.nz - f.uz * f.nx < 0, face = (A, B, C, D, o) => (turn ? put(B, A, D, C, o) : put(A, B, C, D, o)), at = (i) => { const t = -Math.cos((Math.PI * i) / N); return [f.L / 2 + f.half * t, f.spring + f.rise * Math.sqrt(Math.max(0, 1 - t * t))]; };
    for (let i = 0; i < N; i++) {
      const [u1, v1] = at(i), [u2, v2] = at(i + 1), r1 = Math.min(lift, v1 + 0.34), r2 = Math.min(lift, v2 + 0.34);
      for (const [d, back] of [[-0.012, 0], [f.T, 1]]) { const F = (A, B, C, D, o) => (back ? face(B, A, D, C, o) : face(A, B, C, D, o)); F(P(u1, v1, d), P(u2, v2, d), P(u2, r2, d), P(u1, r1, d), 1); if (lift - Math.min(r1, r2) > 0.01) F(P(u1, r1, d), P(u2, r2, d), P(u2, lift, d), P(u1, lift, d), 0); }
      face(P(u1, v1, f.T), P(u2, v2, f.T), P(u2, v2, -0.012), P(u1, v1, -0.012), 1);
    }
  }
  const t = earcut(b.p.flat()), wood = near ? M.planks : M.far; for (let i = 0; i < t.length; i += 3) { let [a, c, e] = [b.p[t[i]], b.p[t[i + 1]], b.p[t[i + 2]]]; if ((c[0] - a[0]) * (e[1] - a[1]) - (c[1] - a[1]) * (e[0] - a[0]) < 0) [c, e] = [e, c]; const v = (s) => [s[0], top - 0.02, s[1]]; if (near) q.quad(wood, v(a), v(c), v(e), v(e), { cast: false }); else quadFar(q, v(a), v(c), v(e), v(e), 0, [0, 0, 0, 0, 0, 0, 0, 0], [0.2, 0.16, 0.12]); }
  if (!near || b.p.length !== 4) return; const k = b.edges[0] === '0' ? 1 : 0, [A, B, C, D] = [0, 1, 2, 3].map((i) => b.p[(i + k) % 4]), n = Math.max(2, Math.round(Math.hypot(D[0] - A[0], D[1] - A[1]) / 1.1));
  for (let i = 1; i < n; i++) { const s = i / n, x1 = A[0] + (D[0] - A[0]) * s, z1 = A[1] + (D[1] - A[1]) * s, x2 = B[0] + (C[0] - B[0]) * s, z2 = B[1] + (C[1] - B[1]) * s, l = Math.hypot(x2 - x1, z2 - z1), ux = (x2 - x1) / l, uz = (z2 - z1) / l, P = (a, c) => [(x1 + x2) / 2 + ux * a - uz * c, top - 0.24, (z1 + z2) / 2 + uz * a + ux * c]; box(q, M.planks, (x1 + x2) / 2, (z1 + z2) / 2, ux, uz, l / 2, 0.09, top - 0.24, top - 0.02); q.quad(M.planks, P(-l / 2, -0.09), P(l / 2, -0.09), P(l / 2, 0.09), P(-l / 2, 0.09), { cast: false }); }
}

// What the front of a house is painted has nothing to do with its sides. Nobody was meant to see
// those: grey or yellowed render, or corrugated iron nailed on against the rain.
const BARE = ['#a39b8b', '#b8ad97', '#8f8c86', '#c2b59b', '#9c8f7c', '#7d7a74', '#b3a99c'].map((c) => lin(c));
function skinOf(b, pale) { const s = rng(b.i * 5.77 + 11), c = BARE[Math.floor(s() * BARE.length)], k = 0.12 + s() * 0.16; return { color: c.map((v, i) => v * (1 - k) + pale[i] * k), iron: !b.stone && !b.ruin && !b.style && s() < 0.3 }; }
const RUST = [0.36, 0.30, 0.26];

// Whoever stands within reach of a house, and how high they come where its wall is.
function neighbours(b) {
  if (b.near) return b.near; const xs = b.p.map((v) => v[0]), zs = b.p.map((v) => v[1]), x1 = Math.min(...xs) - 2, x2 = Math.max(...xs) + 2, z1 = Math.min(...zs) - 2, z2 = Math.max(...zs) + 2, out = [];
  for (let i = Math.floor(x1 / TILE) - 1; i <= Math.floor(x2 / TILE) + 1; i++) for (let j = Math.floor(z1 / TILE) - 1; j <= Math.floor(z2 / TILE) + 1; j++) for (const o of cells.get(`${i}|${j}`)?.b || []) if (o !== b && o.p.some((v) => v[0] > x1 - 30 && v[0] < x2 + 30 && v[1] > z1 - 30 && v[1] < z2 + 30)) out.push(o);
  return (b.near = out);
}
function inPlan(p, x, z) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }

// A wall shared with next door. What stands clear of their roof is seen from half the city.
function party(q, b, F, from, to, near, skin, wood) {
  const { H, y } = b, all = neighbours(b), top = (u) => { let t = -0.6; for (const d of [0.3, 1.1]) { const [x, , z] = F.at(u, 0, d); for (const o of all) if (o.y + o.H - y > t && inPlan(o.p, x, z)) t = o.y + (o.ruin ? 0 : o.H) - y; } return t; };
  const n = Math.max(1, Math.round((to - from) / 0.8)), runs = []; for (let i = 0; i < n; i++) { const a = from + (to - from) * i / n, z = from + (to - from) * (i + 1) / n, t = top((a + z) / 2), l = runs[runs.length - 1]; if (l && Math.abs(l[2] - t) < 0.3) l[1] = z; else runs.push([a, z, t]); }
  const s = rng(b.i * 9.1 + from * 3.3 + 17);
  for (const [a, z, t] of runs) {
    const w = z - a, v = Math.max(-0.6, t), clear = H - v, iron = skin.iron && clear > 1.6 && w > 1.5;
    if (!near) { const v1 = iron ? v + 0.3 : H; far(q, F, a, -0.6, z, v1, 0, 0, 1, 0, 1, skin.color); if (iron) far(q, F, a, v1, z, H, 0, 0, 1, 0, 1, RUST); continue; }
    const c = { color: skin.color }, wall = (u1, v1, u2, v2) => F.rect(M.wall, u1, v1, u2, v2, 0, c);
    if (iron) { wall(a, -0.6, z, H); F.rect(M.zinc, a, v + 0.3, z, H, 0.06, {}); F.block(M.planks, a, v + 0.2, z, v + 0.34, 0, 0.09); continue; }
    // a small window on the stairs, well above their ridge, and the flue of a hearth
    const lo = v + 2.3 + s() * 0.6, hi = lo + 0.95, m = a + w * (0.25 + s() * 0.5), win = !b.stone && !b.style && w > 3.4 && hi < H - 0.35 && s() < 0.6;
    if (win) { const l = m - 0.33, r = m + 0.33; wall(a, -0.6, z, lo); wall(a, hi, z, H); wall(a, lo, l, hi); wall(r, lo, z, hi); opening(M, F, l, lo, r, hi, { r: s, door: false, wood, ground: false, S: M.stone, gutted: b.ruin }); } else wall(a, -0.6, z, H);
    if (!b.ruin && !b.style && w > 3 && clear > 1.8 && s() < 0.5) { const u = a + w * (win ? (m > a + w / 2 ? 0.16 : 0.84) : 0.3 + s() * 0.4), e = 0.34 + s() * 0.14, [x, , zz] = F.at(u, 0, 0.02); const foot = Math.min(v, ...[-e - 0.3, 0, e + 0.3].flatMap((o) => [[o, 0.1], [o, 0.6]]).map(([o, d]) => { const [fx, , fz] = F.at(u + o, 0, d); let t = -0.6; for (const nb of neighbours(b)) if (inPlan(nb.p, fx, fz)) t = Math.max(t, nb.y + (nb.ruin ? 0 : nb.H) - y); return t; })); box(q, M.wall, x, zz, F.u[0], F.u[2], e, 0.24, y + foot - 0.4, y + H + 1.5 + s() * 0.9, skin.color, true); }
  }
}

// the part of a shared wall that nobody ever built against: fewer windows than a front has,
// and now and then a skin of corrugated iron against the rain
function side(q, b, k, F, U, N, from, to, near, color, wood, stoneGround) {
  const r = rng(b.i * 3.17 + k * 1.9 + 5), { H, y } = b, parts = Math.max(1, Math.round((to - from) / 9)), w = (to - from) / parts, iron = !b.stone && !b.ruin && r() < 0.28;
  for (let i = 0; i < parts; i++) {
    const u0 = from + i * w, P = new Face(q, F.at(u0, 0, 0), U, N); let top = -1e9; for (let s = 0; s <= 4; s++) { const p = F.at(u0 + (w * s) / 4, 0, 0.7); top = Math.max(top, land.at(p[0], p[2])); }
    const base = Math.max(0, Math.min(H, top - y)), street = H - base > 2.4, bays = Math.max(1, Math.round(w / 3.1)), clad = iron && H - base > 7.4, up = clad ? base + 3.5 + 3 * Math.floor((H - base - 3.5) / 6) : H;
    if (near) facade(M, P, w, up, { r, color, wood, tiles: -1, gutted: b.ruin, stone: M.stone, stoneGround: b.stone || stoneGround, base, street, plain: true, bays });
    else windows(q, P, w, up, base, color, false, 0.4, { bays });
    if (!clad) continue; if (near) { P.rect(M.zinc, 0, up - 0.12, w, H, 0.06, {}); P.block(M.planks, 0, up - 0.2, w, up - 0.08, 0, 0.09); } else far(q, P, 0, up, w, H, 0, 0, 1, 0, 1, [0.36, 0.30, 0.26]);
  }
}

// the same wall from a long way off: rows and bays for a shader to cut windows into
function windows(q, F, W, H, base, color, front, seed, { bays = Math.max(1, Math.min(6, Math.round(W / 1.85))), fh = 0, least = 2.75 } = {}) {
  if (base > 0.02) far(q, F, 0, -0.6, W, base, 0, 0, 1, 0, 1, [0.42, 0.40, 0.36]);
  const street = H - base > 2.4, floors = fh ? (street ? fitted(H - base, fh, least) : 0) : Math.max(0, Math.round((H - base - (street ? Math.min(3.5, H - base) : 0)) / 3)), ground = !street ? 0 : fh ? H - base - floors * fh : Math.min(3.5, H - base), shop = ground > 4.4 ? (least > 3 ? 4.2 : 3) : ground;
  if (ground) far(q, F, 0, base, W, base + shop, front ? 2 : 1, 0, bays, 0, 1, color, seed); if (ground > shop) far(q, F, 0, base + shop, W, base + ground, ground - shop > 1.3 ? 1 : 0, 0, bays, 0, 1, color, seed);
  if (floors) far(q, F, 0, base + ground, W, H, least > 3 ? 4 : 1, 0, bays, 0, floors, color, seed); else if (H - base - ground > 0.05) far(q, F, 0, base + ground, W, H, 0, 0, 1, 0, 1, color);
}
function far(q, F, u1, v1, u2, v2, kind, a, b, c, d, color, seed = 0) { quadFar(q, F.at(u1, v1), F.at(u2, v1), F.at(u2, v2), F.at(u1, v2), kind, [a, c, b, c, b, d, a, d], color, seed); }
function quadFar(q, A, B, C, D, kind, uv, color, seed = 0) { q.quad(M.far, A, B, C, D, { color }); const k = q._bucket(M.far, A[0], A[2], true); k.uv.length -= 8; k.uv.push(...uv); (k.look ||= []).push(kind, seed, kind, seed, kind, seed, kind, seed); }

// ------------------------------------------------------------------ roofs
// Move every wall inwards by its own amount and see where they meet.
function inset(p, d) {
  const n = p.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], da = d((i + n - 1) % n), db = d(i);
    const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, l2 = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1, u1 = [(b[0] - a[0]) / l1, (b[1] - a[1]) / l1], u2 = [(c[0] - b[0]) / l2, (c[1] - b[1]) / l2];
    const n1 = [-u1[1], u1[0]], n2 = [-u2[1], u2[0]], P = [b[0] + n1[0] * da, b[1] + n1[1] * da], Q = [b[0] + n2[0] * db, b[1] + n2[1] * db], x = u1[0] * u2[1] - u1[1] * u2[0];
    if (Math.abs(x) < 0.12) { const k = da > db ? P : Q; out.push(Math.abs(da - db) < 0.01 ? [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2] : k); continue; }
    const t = ((Q[0] - P[0]) * u2[1] - (Q[1] - P[1]) * u2[0]) / x; out.push([P[0] + u1[0] * t, P[1] + u1[1] * t]);
  }
  return out;
}
const fits = (p, o) => { const n = p.length; let turned = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = p[j][0] - p[i][0], az = p[j][1] - p[i][1], bx = o[j][0] - o[i][0], bz = o[j][1] - o[i][1], l = Math.hypot(ax, az); if (l > 0.3 && ax * bx + az * bz < -0.02 * l) turned++; } return !turned; };
// the ridge of a roof is over its own house: at a sharp corner the lines can meet out in the street
const strays = (p, o) => o.some(([x, z]) => { if (inPlan(p, x, z)) return false; let m = Infinity; for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length], u = c[0] - a[0], v = c[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v || 1))); m = Math.min(m, Math.hypot(a[0] + u * t - x, a[1] + v * t - z)); } return m > 0.25; });
const size = (p) => { let s = 0; for (let i = 0, n = p.length; i < n; i++) { const a = p[i], c = p[(i + 1) % n]; s += a[0] * c[1] - c[0] * a[1]; } return s / 2; };

// How old the tiles are: most have faded to orange, some have greyed, a few are black with lichen, a few were laid
// the year before. One to a house.
export function tilesOf(b) { const r = rng(b.i * 3.31 + 1.7), t = r(), k = 0.84 + r() * 0.26, v = t < 0.5 ? [0.98, 1.12, 1.30] : t < 0.8 ? [0.72, 0.90, 1.28] : t < 0.93 ? [0.46, 0.62, 0.98] : [1.14, 1.20, 1.30]; return v.map((c) => c * k); }
// half a pipe of clay over every edge where two slopes meet
function ridge(q, A, B, color, w = 0.15, h = 0.085) {
  const l = Math.hypot(B[0] - A[0], B[2] - A[2]); if (l < 0.35) return; const s = [(B[2] - A[2]) / l, -(B[0] - A[0]) / l], at = (P, o, u) => [P[0] + s[0] * o, P[1] + u, P[2] + s[1] * o], o = { color };
  for (const [a, c, u, v] of [[-w, -w * 0.45, -0.055, h * 0.8], [-w * 0.45, w * 0.45, h * 0.8, h * 0.8], [w * 0.45, w, h * 0.8, -0.055]]) q.quad(M.roof, at(B, a, u), at(A, a, u), at(A, c, v), at(B, c, v), o);
}

// A lodge, a market, a workshop: too wide for one roof, so it has a row of them side by side, each with its own gable
// on the street. Cut the plan into strips and fold each along its middle.
const MODERN = /retail|parking|office|apartments|hotel|commercial|garage|hospital|school|university/, wideHall = (b) => !b.style && !b.raised && b.area > 420 && !MODERN.test(b.kind);
function clip(p, ax, az, d, keep) { const out = [], f = (v) => (v[0] * ax + v[1] * az - d) * keep; for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length], s = f(a), t = f(c); if (s >= 0) out.push(a); if (s >= 0 !== t >= 0) { const k = s / (s - t); out.push([a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k]); } } return out; }
function sheds(q, b, near) {
  const { p } = b, n = p.length, y = b.y + b.H, zero = [0, 0, 0, 0, 0, 0, 0, 0], clay = tilesOf(b); let best = 0, ux = 1, uz = 0; for (let i = 0; i < n; i++) { const a = p[i], c = p[(i + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l > best) { best = l; ux = (c[0] - a[0]) / l; uz = (c[1] - a[1]) / l; } }
  // ridges run the way the longest wall does, unless that makes one endless roof of it
  const ext = (x, z) => { const t = p.map((v) => v[0] * x + v[1] * z); return [Math.min(...t), Math.max(...t)]; }; let ax = -uz, az = ux, [lo, hi] = ext(ax, az); if (hi - lo < 13 && best > 26) { ax = ux; az = uz; [lo, hi] = ext(ax, az); }
  const m = Math.max(1, Math.round((hi - lo) / 9.6)), w = (hi - lo) / m, k = 0.46, up = (v) => { const f = (v[0] * ax + v[1] * az - lo) / w, g = f - Math.floor(f + 1e-6); return Math.max(0, 0.5 - Math.abs(g - 0.5)) * w * k; };
  for (let i = 0; i < m * 2; i++) {
    const s = clip(clip(p, ax, az, lo + (i * w) / 2, 1), ax, az, lo + ((i + 1) * w) / 2, -1); if (s.length < 3) continue; const t = earcut(s.flat()), v = (j) => [s[j][0], y + up(s[j]) + 0.05, s[j][1]];
    for (let j = 0; j < t.length; j += 3) { let [a, c, e] = [t[j], t[j + 1], t[j + 2]]; const A = (s[c][0] - s[a][0]) * (s[e][1] - s[a][1]) - (s[c][1] - s[a][1]) * (s[e][0] - s[a][0]); if (Math.abs(A) < 0.01) continue; if (A > 0) [c, e] = [e, c]; if (near) q.quad(M.roof, v(a), v(c), v(e), v(e), { color: clay }); else quadFar(q, v(a), v(c), v(e), v(e), 3, zero, clay); }
  }
  if (near) for (let i = 0; i < m; i++) {      // along the top of each
    const d = lo + (i + 0.5) * w, at = []; for (let j = 0; j < n; j++) { const a = p[j], c = p[(j + 1) % n], s = a[0] * ax + a[1] * az - d, t = c[0] * ax + c[1] * az - d; if (s >= 0 !== t >= 0) { const f = s / (s - t); at.push([a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f]); } }
    at.sort((a, c) => (a[0] - c[0]) * -az + (a[1] - c[1]) * ax); const h = y + 0.5 * w * k + 0.05; for (let j = 0; j + 1 < at.length; j += 2) ridge(q, [at[j][0], h, at[j][1]], [at[j + 1][0], h, at[j + 1][1]], clay);
  }
  // the gables: the wall goes on up behind the edge of the roof, with a course of stone along the top
  const skin = (b.skin || { color: [0.55, 0.52, 0.45] }).color, sg = Math.sign(size(p)) || 1; for (let i = 0; i < n; i++) {
    const a = p[i], c = p[(i + 1) % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.2) continue; const ta = a[0] * ax + a[1] * az - lo, tc = c[0] * ax + c[1] * az - lo, cut = [0, 1], nx = ((c[1] - a[1]) / L) * sg, nz = (-(c[0] - a[0]) / L) * sg; for (let j = Math.ceil(Math.min(ta, tc) / (w / 2)); j <= Math.max(ta, tc) / (w / 2); j++) { const f = (j * w / 2 - ta) / (tc - ta || 1); if (f > 0.001 && f < 0.999) cut.push(f); } cut.sort((x, z) => x - z);
    for (let j = 0; j + 1 < cut.length; j++) {
      const P = (f) => [a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f], A = P(cut[j]), C = P(cut[j + 1]), mid = P((cut[j] + cut[j + 1]) / 2), e = 1e-3, hA = up([A[0] + (mid[0] - A[0]) * e, A[1] + (mid[1] - A[1]) * e]), hC = up([C[0] + (mid[0] - C[0]) * e, C[1] + (mid[1] - C[1]) * e]), v = (s, h, o = 0) => [s[0] + nx * o, y + h, s[1] + nz * o], par = 0.32;
      // a finger behind the wall under it, whose top it overlaps
      const front = [v(C, -0.02, -0.02), v(A, -0.02, -0.02), v(A, hA + par, -0.02), v(C, hC + par, -0.02)]; if (!near) { quadFar(q, ...front, 0, zero, skin); continue; }
      q.quad(M.wall, ...front, { color: skin }); q.quad(M.wall, v(A, hA, -0.3), v(C, hC, -0.3), v(C, hC + par, -0.3), v(A, hA + par, -0.3), { color: skin });
      q.quad(M.stone, v(C, hC + par, 0.05), v(A, hA + par, 0.05), v(A, hA + par + 0.1, 0.05), v(C, hC + par + 0.1, 0.05)); q.quad(M.stone, v(C, hC + par + 0.1, 0.05), v(A, hA + par + 0.1, 0.05), v(A, hA + par + 0.1, -0.33), v(C, hC + par + 0.1, -0.33)); q.quad(M.stone, v(A, hA + par, -0.33), v(C, hC + par, -0.33), v(C, hC + par + 0.1, -0.33), v(A, hA + par + 0.1, -0.33));
    }
  }
}

function roof(q, b, near, r) {
  if (wideHall(b)) return sheds(q, b, near);
  const holy = b.style === 'church', { p, edges } = b, n = p.length, flat = !holy && (b.area > 1100 || b.H < 3.6), y = b.y + b.H, k = flat ? 0.10 : 0.46 + r() * 0.1, over = near ? 0.42 : 0.3;
  const slope = (i) => edges[i] !== '0', any = [...edges].some((e) => e !== '0'), sg = Math.sign(size(p)) || 1;
  const dIn = (d) => (i) => (slope(i) || !any ? d * sg : 0);
  let lo = 0, hi = flat ? 1.2 : holy ? 13 : 7; for (let t = 0; t < 11; t++) { const d = (lo + hi) / 2, o = inset(p, dIn(d)); if (fits(p, o) && Math.sign(size(o)) === sg && !strays(p, o)) lo = d; else hi = d; }
  const d = lo * 0.985, I = inset(p, dIn(d)), O = inset(p, (i) => (slope(i) ? -over * sg : 0)), yo = y - over * k + 0.05, yi = y + d * k + 0.05 + (b.i % 3) * 0.011, tint = tilesOf(b), clay = { color: tint }, uv0 = [0, 0, 0, 0, 0, 0, 0, 0];
  const put = (A, B, C, D) => { if (near) q.quad(M.roof, A, B, C, D, clay); else quadFar(q, A, B, C, D, 3, uv0, tint); };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (slope(i) || !any) {
      put([O[j][0], yo, O[j][1]], [O[i][0], yo, O[i][1]], [I[i][0], yi, I[i][1]], [I[j][0], yi, I[j][1]]);
      if (near && slope(i) && Math.hypot(O[i][0] - p[i][0], O[i][1] - p[i][1]) > 0.1) {
        const e = 0.13; q.quad(M.roof, [O[j][0], yo - e, O[j][1]], [O[i][0], yo - e, O[i][1]], [O[i][0], yo, O[i][1]], [O[j][0], yo, O[j][1]], clay);
        q.quad(M.planks, [O[i][0], yo - e, O[i][1]], [O[j][0], yo - e, O[j][1]], [p[j][0], y - 0.03, p[j][1]], [p[i][0], y - 0.03, p[i][1]], { cast: false });
      }
    } else if (d > 0.05) { const A = [p[j][0], y, p[j][1]], B = [p[i][0], y, p[i][1]], C = [I[i][0], yi, I[i][1]], D = [I[j][0], yi, I[j][1]]; const { color, iron } = b.skin || { color: [0.5, 0.46, 0.4], iron: false };
      if (!near) { quadFar(q, A, B, C, D, 0, uv0, iron ? RUST : color); continue; }
      const l = Math.hypot(p[j][0] - p[i][0], p[j][1] - p[i][1]) || 1, nx = (p[j][1] - p[i][1]) / l, nz = -(p[j][0] - p[i][0]) / l, off = (P, w, v = 0) => [P[0] + nx * w, P[1] + v, P[2] + nz * w], w = iron ? 0.06 : 0; q.quad(iron ? M.zinc : M.wall, off(A, w), off(B, w), off(C, w), off(D, w), iron ? undefined : { color });
      // the tiles that close the edge of the roof
      for (const [P, Q] of [[B, C], [D, A]]) if (Math.hypot(Q[0] - P[0], Q[2] - P[2]) > 0.4) { const e = w + 0.05; q.quad(M.roof, off(P, e, -0.1), off(Q, e, -0.1), off(Q, e, 0.05), off(P, e, 0.05), clay); q.quad(M.roof, off(P, e, 0.05), off(Q, e, 0.05), off(Q, -0.12, 0.05), off(P, -0.12, 0.05), clay); }
    }
  }
  if (Math.abs(size(I)) > 0.8) {
    const t = earcut(I.flat());
    for (let i = 0; i < t.length; i += 3) { let [a, c, e] = [I[t[i]], I[t[i + 1]], I[t[i + 2]]]; if ((c[0] - a[0]) * (e[1] - a[1]) - (c[1] - a[1]) * (e[0] - a[0]) > 0) [c, e] = [e, c]; const v = (s) => [s[0], yi, s[1]]; put(v(a), v(c), v(e), v(e)); }
  }
  if (near && !flat) {
    for (let i = 0; i < n; i++) if ((slope(i) && slope((i + n - 1) % n)) || !any) { const e = [p[(i + n - 1) % n], p[i], p[(i + 1) % n]], x = (e[1][0] - e[0][0]) * (e[2][1] - e[1][1]) - (e[1][1] - e[0][1]) * (e[2][0] - e[1][0]); if (x * sg > 0.4) ridge(q, [O[i][0], yo + 0.01, O[i][1]], [I[i][0], yi, I[i][1]], tint, 0.13, 0.075); }      // not in a valley
    // where the slopes have met there is a line left of the plan, there and back: once along it is enough
    let len = 0; for (let i = 0; i < n; i++) len += Math.hypot(I[(i + 1) % n][0] - I[i][0], I[(i + 1) % n][1] - I[i][1]); if (Math.abs(size(I)) / Math.max(0.1, len) < 0.22) { let far = 0, A = null, B = null; for (let i = 0; i < n; i++) { const a = I[i], c = I[(i + 1) % n], l = Math.hypot(a[0] - c[0], a[1] - c[1]); if (l > far) { far = l; A = a; B = c; } } if (far > 0.5) ridge(q, [A[0], yi, A[1]], [B[0], yi, B[1]], tint); }
  }
  if (flat || holy || r() < 0.25) return;
  // chimneys on the party wall, where the hearths are
  for (let c = r() < 0.3 ? 2 : 1; c > 0; c--) {
    const i = Math.floor(r() * n), j = (i + 1) % n, t = 0.3 + r() * 0.4, x0 = p[i][0] + (p[j][0] - p[i][0]) * t, z0 = p[i][1] + (p[j][1] - p[i][1]) * t, x = x0 + (b.cx - x0) * 0.25, z = z0 + (b.cz - z0) * 0.25, l = Math.hypot(p[j][0] - p[i][0], p[j][1] - p[i][1]) || 1;
    const half = 0.36 + r() * 0.3, up = 0.75 + r() * 0.6; if (!inPlan(p, x, z)) continue;      // the middle of a house with a yard is the yard
    box(q, near ? M.wall : M.far, x, z, (p[j][0] - p[i][0]) / l, (p[j][1] - p[i][1]) / l, half, 0.27, y - 0.3, y + d * k + up, [0.62, 0.57, 0.49], near);
  }
}

function box(q, mt, x, z, ux, uz, hu, hv, y1, y2, color, near) {
  const P = (a, b, y) => [x + ux * a * hu - uz * b * hv, y, z + uz * a * hu + ux * b * hv], c = [[-1, 1], [1, 1], [1, -1], [-1, -1]], uv = [0, 0, 0, 0, 0, 0, 0, 0];
  const put = (...v) => { if (mt === M.far) quadFar(q, ...v, 0, uv, color); else q.quad(mt, ...v, { color }); };
  for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; put(P(...a, y1), P(...b, y1), P(...b, y2), P(...a, y2)); }
  put(P(-1, 1, y2), P(1, 1, y2), P(1, -1, y2), P(-1, -1, y2));
  if (near && mt === M.wall) q.quad(M.dark, P(-0.7, 0.7, y2 + 0.01), P(0.7, 0.7, y2 + 0.01), P(0.7, -0.7, y2 + 0.01), P(-0.7, -0.7, y2 + 0.01));
}

// a house with its roof gone: broken wall heads, the inside of the walls, a black floor
function shell(q, b, near, r) {
  // a big one is down to the ground, and what fell in is under eight years of leaves
  const { p, y, H } = b, n = p.length, sg = Math.sign(size(p)) || 1, I = inset(p, () => 0.45 * sg), ok = fits(p, I), area = Math.abs(size(p)), low = area > 60, yf = low ? Math.min(y + H * 0.45, Math.max(...p.map((v) => land.at(v[0], v[1]))) + 0.15) : y + H * 0.45;
  const t = earcut(p.flat()), floor = near ? M.wall : M.far, soil = [0.150, 0.122, 0.082];
  for (let i = 0; i < t.length; i += 3) { let [a, c, e] = [p[t[i]], p[t[i + 1]], p[t[i + 2]]]; if ((c[0] - a[0]) * (e[1] - a[1]) - (c[1] - a[1]) * (e[0] - a[0]) > 0) [c, e] = [e, c]; const v = (s) => [s[0], yf, s[1]]; if (near) q.quad(floor, v(a), v(c), v(e), v(e), { color: soil }); else quadFar(q, v(a), v(c), v(e), v(e), 0, [0, 0, 0, 0, 0, 0, 0, 0], soil); }
  garden(q, b, yf, area, near, low);
  if (!ok) return;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, L = Math.hypot(p[j][0] - p[i][0], p[j][1] - p[i][1]); if (L < 0.3) continue;
    for (let u = 0; u < L;) {
      const w = Math.min(L - u, near ? 0.5 + r() * 1.1 : 2.5 + r() * 2), h = y + H + r() * r() * 2.4, a = u / L, c = (u + w) / L; u += w;
      const X = (P, s) => [P[i][0] + (P[j][0] - P[i][0]) * s, P[i][1] + (P[j][1] - P[i][1]) * s], A = X(p, c), B = X(p, a), C = X(I, a), D = X(I, c), v = (s, yy) => [s[0], yy, s[1]], cl = [0.42, 0.40, 0.36], z = [0, 0, 0, 0, 0, 0, 0, 0];
      const put = (...k) => { if (near) q.quad(M.plinth, ...k); else quadFar(q, ...k, 0, z, cl); };
      put(v(A, y + H), v(B, y + H), v(B, h), v(A, h)); put(v(A, h), v(B, h), v(C, h), v(D, h)); put(v(C, yf), v(D, yf), v(D, h), v(C, h)); if (near) { put(v(B, y + H), v(C, y + H), v(C, h), v(B, h)); put(v(D, y + H), v(A, y + H), v(A, h), v(D, h)); }
    }
  }
}

// Four walls and no roof: the tiles lie where they fell, a beam or two among them, and everything has seeded itself.
function garden(q, b, y, area, near, low) {
  const { p } = b, r = rng(b.i * 11.9 + 3), xs = p.map((v) => v[0]), zs = p.map((v) => v[1]), x1 = Math.min(...xs), x2 = Math.max(...xs), z1 = Math.min(...zs), z2 = Math.max(...zs), off = (x, z) => { let m = 1e9; for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length], u = c[0] - a[0], v = c[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v || 1))); m = Math.min(m, Math.hypot(a[0] + u * t - x, a[1] + v * t - z)); } return m; };
  const spot = (m) => { for (let t = 0; t < 9; t++) { const x = x1 + r() * (x2 - x1), z = z1 + r() * (z2 - z1); if (inPlan(p, x, z) && off(x, z) > m) return [x, z]; } return null; };
  if (near) for (let k = 0, n = Math.min(90, area * 0.3); k < n; k++) { const s = spot(0.7); if (!s) break; const t = r() * 3.14, w = 0.4 + r() * 0.9, l = 0.4 + r() * 1.1, a = (r() - 0.5) * 0.5, e = Math.cos(t), f = Math.sin(t), P = (i, j) => [s[0] + e * w * i - f * l * j, y + 0.12 + (i * w * a) + r() * 0.05, s[1] + f * w * i + e * l * j]; if (r() < 0.82) q.quad(M.roof, P(1, -1), P(-1, -1), P(-1, 1), P(1, 1), { color: tilesOf(b) }); else box(q, M.planks, s[0], s[1], e, f, 0.8 + r() * 1.3, 0.07, y + 0.05, y + 0.2); }
  green.yard(q, spot, y, area, r, near); if (low && area > 80) for (let k = 0; k < Math.min(5, area / 130); k++) { const s = spot(1.6); if (s) tree(q, [s[0], s[1], 0.5 + r() * 0.35], near); }
}

// ------------------------------------------------------------------ what stands about
// A long blank wall gets written on. Which side, what and where come from where the wall stands.
function scrawl(q, w, ux, uz, x, z) {
  let on = 0; const r = rng(w.x1 * 7.3 + w.z1 * 3.1); for (const s of [-1, 1]) {
    if (r() > (w.kind === 'cordon' ? 0.3 : 0.15) || w.L < 2.2) continue; const N = [-uz * s, 0, ux * s], g = land.at(x + N[0] * (w.t / 2 + 0.6), z + N[2] * (w.t / 2 + 0.6)), high = w.y2 - g; if (high < 1.2) continue;
    const size = Math.min(2.3, high * 0.92, w.L * 0.85) * (0.75 + r() * 0.25), k = [MARK.piece, MARK.piece, MARK.tags, MARK.theyHear, MARK.crow, MARK.shots, MARK.mother, MARK.river, MARK.keepOut][Math.floor(r() * 9)], F = new Face(q, [x + N[0] * w.t / 2, g, z + N[2] * w.t / 2], [N[2], 0, -N[0]], N);
    mark(M, F, k, (r() - 0.5) * (w.L - size) * 0.8, Math.min(high - size / 2 - 0.04, size / 2 + 0.12 + r() * 0.5), size, size, w.kind === 'cordon' ? 0.012 : 0.014, 1, (r() - 0.5) * 0.08); on |= s < 0 ? 1 : 2;
  }
  return on;
}

function wall(q, w, near) {
  const ux = (w.x2 - w.x1) / w.L, uz = (w.z2 - w.z1) / w.L, x = (w.x1 + w.x2) / 2, z = (w.z1 + w.z2) / 2;
  if (w.kind === 'fence') { if (!near) return; const a = [w.x1, w.b1, w.z1], b = [w.x2, w.b2, w.z2]; q.quad(M.rail, a, b, [b[0], b[1] + w.h, b[2]], [a[0], a[1] + w.h, a[2]], { us: Math.max(1, Math.round(w.L / 0.6)), vs: 1 });
    for (const [is, x, y, z] of [[w.post, ...a], [w.last, ...b]]) if (is) box(q, M.iron, x, z, ux, uz, 0.028, 0.028, y, y + w.h + 0.07);      // the posts it hangs on
    return; }
  const leafy = w.kind !== 'cordon' && w.kind !== 'abutment' && w.kind !== 'parapet';
  if (!near) { box(q, M.far, x, z, ux, uz, w.L / 2 + 0.02, w.t / 2, w.y1, w.y2, [0.36, 0.34, 0.30]); if (leafy) green.wall(q, w, false, 0); return; }
  const on = w.kind !== 'abutment' && w.kind !== 'parapet' ? scrawl(q, w, ux, uz, x, z) : 0; if (leafy) green.wall(q, w, true, on);
  if (w.kind === 'cordon') {      // three slabs of concrete dropped between posts, iron on top, sheets where it was mended
    const r = rng((w.x1 * 31 + w.z1 * 17) | 0), H = (w.y2 - w.y1) / 3, dull = [0.5, 0.49, 0.46];
    for (let k = 0; k < 3; k++) box(q, M.stone, x + (r() - 0.5) * 0.02, z + (r() - 0.5) * 0.02, ux, uz, w.L / 2, w.t / 2 - (k % 2) * 0.025 - 0.02, w.y1 + H * k, w.y1 + H * (k + 1) - 0.03);
    box(q, M.plinth, w.x1, w.z1, ux, uz, 0.16, w.t / 2 + 0.1, w.y1, w.y2 + 0.12); box(q, M.plinth, x, z, ux, uz, w.L / 2, w.t / 2 + 0.2, w.y1, Math.max(w.b1, w.b2) + 0.35);
    if (r() < 0.28) { const a = -0.3 + r() * 0.2, y = Math.max(w.b1, w.b2) + 0.5 + r() * 0.8; for (const s of [-1, 1]) box(q, M.zinc, x + ux * a - uz * s * (w.t / 2 + 0.03), z + uz * a + ux * s * (w.t / 2 + 0.03), ux, uz, 0.9 + r() * 0.7, 0.02, y, y + 1.7 + r()); }
    const a = [w.x1, w.y2, w.z1], b = [w.x2, w.y2, w.z2]; q.quad(M.rail, a, b, [b[0], b[1] + 0.62, b[2]], [a[0], a[1] + 0.62, a[2]], { us: Math.round(w.L / 0.6), vs: 1 }); return;
  }
  if (w.kind === 'abutment') {      // big squared stone, with a course standing proud every few metres
    box(q, M.slabs, x, z, ux, uz, w.L / 2, w.t / 2, w.y1, w.y2 - 0.01); const o = w.t / 2 + 0.16, P = (a, c, y) => [x + ux * a - uz * c, y, z + uz * a + ux * c];
    for (let y = 58.2; y > w.y1 + 3; y -= 8.6) if (y < w.y2 - 0.5) { box(q, M.stone, x, z, ux, uz, w.L / 2 + 0.015, o, y, y + 0.5); q.quad(M.stone, P(-w.L / 2, -o, y), P(w.L / 2, -o, y), P(w.L / 2, o, y), P(-w.L / 2, o, y), { cast: false }); }
    return;
  }
  const big = w.kind === 'city_wall' || w.kind === 'parapet';
  box(q, big ? M.slabs : M.rubble, x, z, ux, uz, w.L / 2 + 0.02, w.t / 2, w.y1, w.y2 - 0.12); box(q, M.stone, x, z, ux, uz, w.L / 2 + 0.02, w.t / 2 + 0.06, w.y2 - 0.12, w.y2);
  // the capping stones stand proud of the wall, and from the street you look up at the underside
  const e = w.L / 2 + 0.02, o = w.t / 2 + 0.06, P = (a, c) => [x + ux * a - uz * c, w.y2 - 0.12, z + uz * a + ux * c]; q.quad(M.stone, P(-e, -o), P(e, -o), P(e, o), P(-e, o), { cast: false });
}

// A flight is built up from the hill in stone: whole treads, and where the ground falls away
// beside them a wall under their edge.
function steps(q, f) {
  const { x1, z1, ux, uz, L, n, hw, ts, ys: Y } = f, at = (t, s) => [x1 + ux * t - uz * s, z1 + uz * t + ux * s], v = (p, yy) => [p[0], yy, p[1]], g = (t, s) => { const p = at(t, s); return land.at(p[0], p[1]); };
  const edge = (P, R, y) => {      // the side of the stair from P to R: a tread's thickness of stone, and rough wall below it
    const p0 = Math.min(y - 0.42, land.at(...P) - 0.12), r0 = Math.min(y - 0.42, land.at(...R) - 0.12), h = y - 0.17; if (y - Math.max(p0, r0) < 0.75) { q.quad(M.steps, v(P, p0), v(R, r0), v(R, y), v(P, y)); return; }
    q.quad(M.steps, v(P, h), v(R, h), v(R, y), v(P, y)); q.quad(M.rubble, v(P, p0), v(R, r0), v(R, h), v(P, h));
  };
  // where the bank still comes over the end of a tread, the stair stops at a kerb that holds it back
  const T = 0.15, room = [-1, 1].map((sd) => { const r = Array.from({ length: n }, (_, i) => { let r = hw; while (r > 0.55 && Math.max(g(ts[i + 1], sd * r), g(ts[i], sd * r)) > Y[i] + 0.005) r -= 0.08; return r; }); return r.map((_, i) => Math.min(...[-2, -1, 0, 1, 2].map((o) => r[Math.max(0, Math.min(n - 1, i + o))]))); });
  for (let i = 0; i < n; i++) {
    const t0 = ts[i], t1 = ts[i + 1], y = Y[i]; if (t1 - t0 < 0.005) continue; const rA = room[1][i], rB = room[0][i], A = at(t0, Math.min(rA, span(f, t0, 1))), B = at(t0, -Math.min(rB, span(f, t0, -1))), C = at(t1, -Math.min(rB, span(f, t1, -1))), D = at(t1, Math.min(rA, span(f, t1, 1))), foot = (p) => Math.min(y - 0.42, land.at(p[0], p[1]) - 0.12);
    q.quad(M.steps, v(A, y), v(D, y), v(C, y), v(B, y)); q.quad(M.steps, v(B, foot(B)), v(A, foot(A)), v(A, y), v(B, y)); if (i === n - 1) q.quad(M.steps, v(D, foot(D)), v(C, foot(C)), v(C, y), v(D, y));
    for (const [P, R, sd, r] of [[A, D, 1, rA], [C, B, -1, rB]]) {
      if (r > hw - 0.04 || Math.min(span(f, t0, sd), span(f, t1, sd)) < r) { edge(P, R, y); continue; }
      const o = sd * (r + T), top = Math.max(y + 0.05, g(t0, o) + 0.06, g(t1, o) + 0.06), a = at(t0, sd * r), c = at(t1, sd * r), e = at(t0, o), k = at(t1, o), low = Math.min(y, g(t0, o), g(t1, o)) - 0.25, put = (...w) => q.quad(M.stone, ...(sd > 0 ? w : w.reverse()));
      put(v(e, top), v(k, top), v(c, top), v(a, top)); put(v(a, top), v(c, top), v(c, y - 0.05), v(a, y - 0.05)); put(v(k, top), v(e, top), v(e, low), v(k, low)); put(v(e, top), v(a, top), v(a, low), v(e, low)); put(v(c, top), v(k, top), v(k, low), v(c, low));
    }
  }
  // the corner where it turns: a landing on the outside of the bend
  if (f.bend) {
    const { side: sd } = f.bend, y = f.y0, V = [x1, z1], a = [x1 - f.bend.uz * sd * hw, z1 + f.bend.ux * sd * hw], c = [x1 - uz * sd * hw, z1 + ux * sd * hw], m = [(a[0] + c[0]) / 2 - x1, (a[1] + c[1]) / 2 - z1], l = Math.hypot(...m) || 1, k = [x1 + (m[0] / l) * hw, z1 + (m[1] / l) * hw];
    const w = sd > 0 ? [V, a, k, c] : [V, c, k, a]; q.quad(M.steps, ...w.map((p) => v(p, y))); edge(w[1], w[2], y); edge(w[2], w[3], y);
  }
}

// what grows where a wall meets the street
function weeds(q, F, L, r, g) {
  for (let i = 0, n = Math.round(L * 1.1); i < n; i++) {
    if (r() < 0.45) continue;
    const u = r() * L, d = 0.06 + r() * r() * 0.7, y = g(u, d) - 0.03 - F.o[1], h = 0.14 + r() * r() * 0.46, t = r() * 3.14, k = 0.7 + r() * 0.4, dry = r(), P = F.at(u, y, d); clump(q, P[0], P[1], P[2], h * 0.6 + 0.05, h, dry > 0.92 ? 3 : dry > 0.66 ? 2 : dry > 0.32 ? 1 : 0, t, [k, k, k * 0.92], (r() - 0.5) * 0.4);
  }
}

// a tapering round length of wood from `a` to `b`; `give`: how far each end leans in a gale, for wood that does
function limb(q, a, b, r1, r2, sides, give = null) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, w = d.map((v) => v / l), s = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  let e = [w[1] * s[2] - w[2] * s[1], w[2] * s[0] - w[0] * s[2], w[0] * s[1] - w[1] * s[0]]; const el = Math.hypot(...e); e = e.map((v) => v / el); const f = [w[1] * e[2] - w[2] * e[1], w[2] * e[0] - w[0] * e[2], w[0] * e[1] - w[1] * e[0]];
  const P = (o, R, t) => { const c = Math.cos(t) * R, n = Math.sin(t) * R; return [o[0] + e[0] * c + f[0] * n, o[1] + e[1] * c + f[1] * n, o[2] + e[2] * c + f[2] * n]; };
  for (let i = 0; i < sides; i++) { const t0 = (i / sides) * 6.2832, t1 = ((i + 1) / sides) * 6.2832; const n0 = P([0, 0, 0], 1, t0), n1 = P([0, 0, 0], 1, t1); q.quad(give ? M.bough : M.bark, P(a, r1, t0), P(a, r1, t1), P(b, r2, t1), P(b, r2, t0), { round: [n0, n1, n1, n0], uv: give ? [give[0], 0, give[0], 0, give[1], 0, give[1], 0] : undefined }); }
}

// Wood as it grows: a round sweep along a bent line, every ring square to the way the line goes there and none of them
// twisted against the last. `lumps`: how far out of round it is, by angle and ring; `give`: how far each ring leans in a gale.
function sweep(q, path, radii, sides, give, lumps = null) {
  const n = path.length, P = []; let e = null;
  for (let j = 0; j < n; j++) {
    const a = path[Math.max(0, j - 1)], b = path[Math.min(n - 1, j + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, w = d.map((v) => v / l);
    e ||= Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; const k = e[0] * w[0] + e[1] * w[1] + e[2] * w[2]; e = e.map((v, i) => v - w[i] * k); const m = Math.hypot(...e) || 1; e = e.map((v) => v / m); const f = [w[1] * e[2] - w[2] * e[1], w[2] * e[0] - w[0] * e[2], w[0] * e[1] - w[1] * e[0]];
    P.push(Array.from({ length: sides }, (_, i) => { const t = (i / sides) * 6.2832, R = radii[j] * (lumps ? lumps(t, j) : 1), c = Math.cos(t) * R, s = Math.sin(t) * R; return [path[j][0] + e[0] * c + f[0] * s, path[j][1] + e[1] * c + f[1] * s, path[j][2] + e[2] * c + f[2] * s]; }));
  }
  const N = P.map((R, j) => R.map((_, i) => { const a = R[(i + sides - 1) % sides], b = R[(i + 1) % sides], c = P[Math.max(0, j - 1)][i], d = P[Math.min(n - 1, j + 1)][i], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...m) || 1; return m.map((k) => k / l); }));
  q.tube(M.bough, P, N, path.map((p) => give(p[1])));
}
// a point of a bow from a over b to c
const bow = (a, b, c, t) => a.map((v, i) => v * (1 - t) * (1 - t) + b[i] * 2 * t * (1 - t) + c[i] * t * t);

function tree(q, [x, z, size = 1], near) {
  const r = rng(x * 3.1 + z * 1.7), y = land.at(x, z) - 0.1, H = (6.5 + r() * 5.5) * size, trunk = H * (0.32 + r() * 0.08), lean = [(r() - 0.5) * 0.12, (r() - 0.5) * 0.12];
  // the whole tree leans in the wind, hardly at the foot and most at the crown. Leaves have to lean with
  // the branch they hang from: theirs is told by how much shorter than one their normal is
  const give = (h) => Math.min(0.45, 0.036 * H * Math.max(0, (h - y) / H) ** 1.7), wood = (a, b, r1, r2, n) => limb(q, a, b, r1, r2, n, [give(a[1]), give(b[1])]);
  const top = [x + lean[0] * trunk, y + trunk, z + lean[1] * trunk], R = 0.14 + H * 0.016, old = gnarled(x, z);
  if (near) {
    // the foot spreads into its roots, the trunk is never quite round, and where the boughs leave it swells and closes over
    const s = Math.sin(x * 7.13 + z * 3.71) * 3.14, big = 1 + old * 0.5, up = [[-0.3, 1.95], [0.02, 1.66], [0.16, 1.40], [0.36, 1.23], [0.7, 1.13], [1.15, 1.08], [1.7, 1.03], [2.2, 0.99]].filter(([h]) => h < trunk - 0.7), n0 = up.length;
    for (const h of [trunk - 0.45, trunk - 0.12]) up.push([h, h < trunk - 0.3 ? 0.88 : 0.96]); for (const [h, k] of [[0.35, 0.98], [0.8, 0.74], [1.05, 0.42], [1.12, 0.05]]) up.push([trunk + R * h, k]);
    // barrel, waist, barrel: as they were cut back, so they swelled
    const belly = (h) => 1 + old * (0.72 * Math.exp(-(((h - 0.95 - 0.4 * Math.sin(s)) / 0.62) ** 2)) + 0.42 * Math.exp(-(((h - trunk + 0.35) / 0.5) ** 2)));
    sweep(q, up.map(([h]) => [x + lean[0] * h, y + h, z + lean[1] * h]), up.map(([h, k]) => (R * k * belly(h)) / (h > trunk ? big * 0.6 + 0.4 : 1)), 14, give, (t, j) => { const h = up[j][0], foot = Math.max(0, 1 - Math.max(0, h) / 0.75) ** 2; return 1 + foot * (0.17 * Math.cos(5 * t + s) + 0.12 * Math.cos(3 * t + s * 2)) + (j < n0 + 3 ? 0.035 * Math.sin(3 * t + h * 2.1 + s) + 0.03 * Math.sin(2 * t - h * 1.3) + old * 0.13 * Math.sin(4 * t + h * 4.3 + s) * Math.sin(h * 3.1 + s * 3 + t) : 0); });
  } else wood([x, y - 0.2, z], top, R * 1.25 * (1 + old * 0.45), R * 0.85, 4);
  const tone = 0.75 + r() * 0.4, dry = r(), tips = [], arms = near ? (size < 0.85 ? 5 : 6) : 4, twigs = size < 0.85 ? 2 : 3;      // a young tree has fewer of everything
  for (let i = 0; i < arms; i++) {
    const t = (i / arms) * 6.28 + r(), out = H * (0.17 + r() * 0.11), up = H * (0.24 + r() * 0.28), b = [top[0] + Math.cos(t) * out, top[1] + up, top[2] + Math.sin(t) * out]; tips.push([b, 1]);
    // a bough goes out before it goes up, thick where it leaves and a different thickness each
    const thick = 0.50 + 0.22 * Math.abs(Math.sin(t * 5.7 + i)), root = [top[0] + Math.cos(t) * R * 0.2, top[1] - R * 0.25, top[2] + Math.sin(t) * R * 0.2], over = [top[0] + Math.cos(t) * out * 0.72, top[1] + up * 0.30, top[2] + Math.sin(t) * out * 0.72], along = (m) => bow(root, over, b, m);
    if (near) sweep(q, [0, 0.14, 0.32, 0.54, 0.78, 1].map(along), [1.12, 0.96, 0.84, 0.7, 0.54, 0.36].map((k) => R * thick * k), 7, give, (a, j) => 1 + 0.05 * Math.sin(3 * a + j * 1.7)); else wood(top, b, R * 0.6, R * 0.26, 3);
    if (near) for (let j = 0; j < twigs; j++) { const m = 0.45 + r() * 0.5, c = along(m), a2 = t + (r() - 0.5) * 2.4, l = H * (0.1 + r() * 0.1), e = [c[0] + Math.cos(a2) * l, c[1] + l * (0.3 + r() * 0.6), c[2] + Math.sin(a2) * l]; sweep(q, [c, [c[0] + (e[0] - c[0]) * 0.55, c[1] + (e[1] - c[1]) * 0.38, c[2] + (e[2] - c[2]) * 0.55], e], [R * 0.24, R * 0.17, R * 0.07], 4, give); tips.push([e, 0.8]); }
  }
  tips.push([[top[0], top[1] + H * 0.42, top[2]], 1.1]);
  const cards = near ? 24 : 9, S = (near ? 0.62 : 1.7) * Math.sqrt(size), mid = [top[0], top[1] + H * 0.24, top[2]], reach = H * 0.42;
  for (const [p, k] of tips) for (let i = 0; i < cards; i++) {
    const a = r() * 6.28, el = (r() - 0.35) * 1.6, d = r() ** 0.7 * H * (0.10 + 0.07 * ((Math.abs(p[0] * 7.3 + p[2] * 3.1)) % 1)) * k * (near ? 1.3 : 1), c = [p[0] + Math.cos(a) * Math.cos(el) * d, p[1] + Math.sin(el) * d, p[2] + Math.sin(a) * Math.cos(el) * d], s = S * (0.75 + r() * 0.5), t = r() * 3.14, tilt = (r() - 0.5) * 2.3;
    const u = [Math.cos(t) * s, 0, Math.sin(t) * s], v = [-Math.sin(t) * Math.sin(tilt) * s, Math.cos(tilt) * s, Math.cos(t) * Math.sin(tilt) * s];
    // how far out in the crown it hangs: the heart of a tree is dark
    const o = [c[0] - mid[0], (c[1] - mid[1]) * 1.15, c[2] - mid[2]], out = Math.hypot(...o) || 1, g = tone * (0.34 + 0.72 * Math.min(1, out / reach) ** 1.4) * (0.88 + r() * 0.24), cl = [(0.86 + dry * 0.3) * g, 0.92 * g, 0.8 * g];
    const turned = r() < dry * dry * 0.55, X = turned || r() < 0.5 ? 0.25 : 0, Y = turned ? 0 : X ? 0.5 : r() < 0.5 ? 0.5 : 0, n = [o[0] / out, o[1] / out + 0.35, o[2] / out], uv = [X, Y, X + 0.25, Y, X + 0.25, Y + 0.5, X, Y + 0.5];
    // lit as part of the crown, but each spray a little its own way
    const own = [-Math.sin(t) * Math.cos(tilt), -Math.sin(tilt), Math.cos(t) * Math.cos(tilt)], m = (near ? 0.42 : 0) * (own[0] * n[0] + own[1] * n[1] + own[2] * n[2] < 0 ? -1 : 1);
    const P = (i, j) => [c[0] + u[0] * i + v[0] * j, c[1] + u[1] * i + v[1] * j, c[2] + u[2] * i + v[2] * j], R = (i, j) => { const e = P(i, j), w = [(e[0] - mid[0]) / reach * 0.6 + n[0] * 0.6 + own[0] * m, (e[1] - mid[1]) / reach * 0.6 + n[1] * 0.6 + own[1] * m, (e[2] - mid[2]) / reach * 0.6 + n[2] * 0.6 + own[2] * m], l = (Math.hypot(...w) || 1) / (1 - give(e[1])); return w.map((q) => q / l); };
    q.quad(M.leaf, P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), { color: cl, uv, round: [R(-1, -1), R(1, -1), R(1, 1), R(-1, 1)] });
  }
}

// A spray of leaves hung at `c`, lit as part of something round about `mid`. The sheet holds
// four sprays for trees, three lengths of vine (green, gold, red) and one of scrub.
const VINE = [[0.5, 0.5], [0.75, 0.5], [0.5, 0]], SCRUB = [0.75, 0];
function spray(q, c, s, t, tilt, [X, Y], cl, mid, reach, flip = false, fold = 0) {
  const u = [Math.cos(t) * s, 0, Math.sin(t) * s], v = [-Math.sin(t) * Math.sin(tilt) * s, Math.cos(tilt) * s, Math.cos(t) * Math.sin(tilt) * s], a = flip ? X + 0.25 : X, b = flip ? X : X + 0.25;
  const P = (i, j) => [c[0] + u[0] * i + v[0] * j, c[1] + u[1] * i + v[1] * j, c[2] + u[2] * i + v[2] * j], R = (i, j) => { const e = P(i, j), w = [e[0] - mid[0], e[1] - mid[1] + reach * 0.35, e[2] - mid[2]], l = Math.hypot(...w) || 1; return w.map((k) => k / l); };
  if (!fold) { q.quad(M.leaf, P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), { color: cl, uv: [a, Y, b, Y, b, Y + 0.5, a, Y + 0.5], round: [R(-1, -1), R(1, -1), R(1, 1), R(-1, 1)] }); return; }
  // folded down the middle, so it stands out from the row and is never seen as a flat card
  const n = [(u[1] * v[2] - u[2] * v[1]) / s * fold, (u[2] * v[0] - u[0] * v[2]) / s * fold, (u[0] * v[1] - u[1] * v[0]) / s * fold], F = (j) => P(0, j).map((e, i) => e + n[i]), m = (a + b) / 2;
  q.quad(M.leaf, P(-1, -1), F(-1), F(1), P(-1, 1), { color: cl, uv: [a, Y, m, Y, m, Y + 0.5, a, Y + 0.5], round: [R(-1, -1), R(0, -1), R(0, 1), R(-1, 1)] }); q.quad(M.leaf, F(-1), P(1, -1), P(1, 1), F(1), { color: cl, uv: [m, Y, b, Y, b, Y + 0.5, m, Y + 0.5], round: [R(0, -1), R(1, -1), R(1, 1), R(0, 1)] });
}

// One length of a row of vines between two granite posts. Nobody has pruned it for eight
// years: some plants died, the rest run along the wire and hang over on both sides of it.
function vine(q, [x1, z1, x2, z2], near) {
  const r = rng(x1 * 7.7 + z1 * 3.3), L = Math.hypot(x2 - x1, z2 - z1), ux = (x2 - x1) / L, uz = (z2 - z1) / L, at = (u, d = 0) => { const x = x1 + ux * u - uz * d, z = z1 + uz * u + ux * d; return [x, land.at(x, z), z]; }, season = r(), row = Math.atan2(uz, ux);
  const look = () => { const s = season * 0.6 + r() * 0.4; return VINE[s > 0.66 ? 2 : s > 0.36 ? 1 : 0]; }, tone = () => { const k = 0.78 + r() * 0.4; return [k * (0.95 + r() * 0.1), k, k * (0.92 + r() * 0.1)]; };
  if (!near) { for (let u = 0.6; u < L; u += 1.05) { if (r() < 0.16) continue; const p = at(u); spray(q, [p[0], p[1] + 1.05, p[2]], 0.8, row + (r() - 0.5) * 0.3, (r() - 0.5) * 0.3, look(), tone(), [p[0], p[1] + 0.8, p[2]], 1, r() < 0.5); } return; }
  { const p = at(0), h = 1.55 + r() * 0.35; box(q, M.stone, p[0], p[2], ux, uz, 0.065, 0.055, p[1] - 0.4, p[1] + h); }
  for (let u = 0.5 + r() * 0.4; u < L; u += 1.1 + r() * 0.35) {
    if (r() < 0.16) continue; const d0 = (r() - 0.5) * 0.12, p = at(u, d0), h = 0.72 + r() * 0.2;
    // the stock, thick and crooked, and the canes that run from its head along the wire
    let a = [p[0], p[1] - 0.1, p[2]], R0 = 0.05 + r() * 0.012; for (const [k, w] of [[0.3, 0.82], [0.66, 0.7], [1, 0.62]]) { const e = at(u + (r() - 0.5) * 0.17, d0 * (1 - k) + (r() - 0.5) * 0.11), b = [e[0], p[1] + h * k, e[2]]; limb(q, a, b, R0, 0.055 * w, 6); a = b; R0 = 0.055 * w; }
    for (const s of [-1, 1]) { const l = 0.3 + r() * 0.2, e = at(u + s * l, (r() - 0.5) * 0.12), f = at(u + s * l * (1.7 + r() * 0.4), (r() - 0.5) * 0.2), b = [e[0], a[1] + 0.1 + r() * 0.12, e[2]]; limb(q, a, b, 0.017, 0.011, 4); limb(q, b, [f[0], a[1] - 0.12 + r() * 0.2, f[2]], 0.011, 0.005, 3); }
    const n = 10 + Math.floor(r() * 5); for (let i = 0; i < n; i++) {
      const side = i & 1 ? 1 : -1, low = i > 8 && r() < 0.5, d = side * (low ? 0.06 + r() * 0.1 : 0.05 + r() * 0.2), e = at(u + ((i + r()) / n - 0.5) * 1.5, d), y = low ? 0.42 + r() * 0.2 : 0.72 + r() * r() * 0.95, S = 0.27 + r() * 0.12, k = tone(), g = low ? 0.7 : 0.8 + 0.25 * Math.min(1, y - 0.6);
      spray(q, [e[0], e[1] + y, e[2]], S, row + (r() - 0.5) * 1.3 + (side < 0 ? Math.PI : 0), 0.08 + r() * 0.42, look(), k.map((v) => v * g), [p[0], p[1] + 0.95, p[2]], 0.8, r() < 0.5, -(0.25 + r() * 0.3));
    }
  }
}

// brambles, broom and whatever seeded itself: a heap of leaves, dark at the heart
function shrub(q, [x, z, R, H], near) {
  const r = rng(x * 5.1 + z * 9.7), y = land.at(x, z), dry = r(), n = near ? Math.round(24 + 38 * R) : 5, mid = [x, y + H * 0.25, z];
  for (let i = 0; i < n; i++) { const a = r() * 6.283, e = Math.acos(r()), d = near ? 0.45 + 0.55 * Math.sqrt(r()) : 0.4, c = [x + Math.cos(a) * Math.sin(e) * R * d, 0, z + Math.sin(a) * Math.sin(e) * R * d]; c[1] = land.at(c[0], c[2]) + 0.12 + Math.cos(e) * H * d; const k = (0.5 + 0.6 * d) * (0.75 + r() * 0.4); spray(q, c, near ? 0.3 + r() * 0.22 : R * 0.85, r() * 3.14, (r() - 0.5) * 2, SCRUB, [(0.85 + dry * 0.55) * k, (0.92 + dry * 0.08) * k, 0.66 * k], mid, R, r() < 0.5); }
}

// A clump of long grass: two pictures of one, crossed, and leaning a little. `kind` 0 green,
// 1 turning, 2 straw, 3 gone to seed. In place of a normal it carries its height, for the wind.
const FOOT = [0, 0, 0];
function clump(q, x, y, z, w, h, kind, t, cl, lean = 0) {
  const X = kind & 1 ? 0.5 : 0, Y = kind > 1 ? 0 : 0.5;
  for (const s of [t, t + 1.2 + lean]) { const e = Math.cos(s) * w, f = Math.sin(s) * w, lx = -f / w * lean * h, lz = e / w * lean * h; q.quad(M.tuft, [x - e, y, z - f], [x + e, y, z + f], [x + e + lx, y + h, z + f + lz], [x - e + lx, y + h, z - f + lz], { color: cl, uv: [X, Y, X + 0.5, Y, X + 0.5, Y + 0.5, X, Y + 0.5], round: [FOOT, FOOT, [0, h, 0], [0, h, 0]] }); }
}
function grass(q, [x, z, n, w, tall]) {
  const r = rng(x * 11.3 + z * 2.9), drift = r(); n = Math.round(n * 1.9);
  for (let i = 0; i < n; i++) {
    const X = x + (r() - 0.5) * 2.2 * w, Z = z + (r() - 0.5) * 2.2 * w, big = r(), h = (0.2 + big * big * 0.66) * tall, k = 0.8 + r() * 0.34, m = drift * 0.5 + r() * 0.5, kind = m > 0.84 ? 3 : m > 0.62 ? 2 : m > 0.33 ? 1 : 0, wide = h * (0.5 + r() * 0.35) + 0.1, turn = r() * 3.14, warm = r(), lean = (r() - 0.5) * 0.6; if (h < 0.3) continue;      // what is shorter than that is drawn blade by blade (meadow.js)
    clump(q, X, land.at(X, Z) - 0.04, Z, wide, h, kind, turn, [k * (0.94 + warm * 0.12), k, k * 0.96], lean);
  }
}

// ------------------------------------------------------------------ handing it over
// Everything solid shares one set of corners; each material, and the plain shape that casts
// the shadows, is a list of which corners it uses. Slopes and colours are a byte to a number (bytes.js). Only what one
// looks into has a list of its own: where its colour would be, it says which room is behind it (engine/interior.js).
function pack(q) {
  // what casts a shadow comes first, so that its plain copy is one stretch of the same list
  const all = [...q.buckets.values()], solid = all.filter((b) => !CARDS.has(b.mat.uuid) && !PANES.has(b.mat.uuid)).sort((a, b) => !!b.cast - !!a.cast), cards = all.filter((b) => CARDS.has(b.mat.uuid) || PANES.has(b.mat.uuid)), move = [], parts = [];
  const n = solid.reduce((s, b) => s + b.p.length / 3, 0), p = new Float32Array(n * 3), nr = new Int8Array(n * 4), c = new Uint8Array(n * 4).fill(PALE); let uv = null, look = null, at = 0;
  const ix = new Uint32Array(solid.reduce((s, b) => s + b.i.length, 0)); let si = 0, casts = 0;
  for (const b of solid) {
    p.set(b.p, at * 3); slopes(b.n, nr, at * 4); if (b.c.length) dyes(b.c, c, at * 4);
    if (b.mat.uuid === 'far') { uv ||= new Float32Array(n * 2); look ||= new Float32Array(n * 2); uv.set(b.uv, at * 2); look.set(b.look, at * 2); }
    const from = si; for (const k of b.i) ix[si++] = k + at; if (b.cast) casts = si;
    parts.push({ mat: b.mat.uuid, from, i: ix.subarray(from, si) }); at += b.p.length / 3;
  }
  move.push(p.buffer, nr.buffer, c.buffer, ix.buffer); if (uv) move.push(uv.buffer, look.buffer);
  const loose = cards.map((b) => {
    const pane = PANES.has(b.mat.uuid), o = { mat: b.mat.uuid, cast: !!b.cast, p: new Float32Array(b.p), n: slopes(b.n, undefined, 0, b.mat.uuid === 'tuft' ? 63.5 : 127), uv: pane ? null : new Float32Array(b.uv), c: pane ? new Float32Array(b.c) : b.c.length ? dyes(b.c) : null, i: new Uint32Array(b.i) };
    for (const k of ['p', 'n', 'uv', 'c', 'i']) if (o[k]) move.push(o[k].buffer); return o;
  });
  // how big it is, measured here so the picture never has to wait for it
  const box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (let k = 0; k < p.length; k += 3) for (let a = 0; a < 3; a++) { const v = p[k + a]; if (v < box[a]) box[a] = v; if (v > box[a + 3]) box[a + 3] = v; }
  for (const o of loose) { const b = o.box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let k = 0; k < o.p.length; k += 3) for (let a = 0; a < 3; a++) { const v = o.p[k + a]; if (v < b[a]) b[a] = v; if (v > b[a + 3]) b[a + 3] = v; } }
  return { p, n: nr, c, uv, look, ix, shape: ix.subarray(0, casts), flat: ix.subarray(casts), parts, loose, box, move };
}
