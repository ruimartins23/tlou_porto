// CINZA — the city itself: six thousand real buildings, raised by workers in the background.
//
// All of it stands from the start, drawn plainly. The streets round the player are drawn
// again with their doors, balconies, broken panes and weeds, a square at a time, and put
// back when the player has gone.
import { girth } from './plane.js';
import * as THREE from 'three';
import { mats, blueTiles } from '../houses.js';
import { surface, farCity, roofing, foliage, creeper, bark, turf, washing, painted } from '../engine/materials.js';
import { LAYER } from '../engine/shadows.js';
import { building, archway, wallRuns, churchFront, span, TILE } from './shape.js';
import { Batch } from './batch.js';
import { Arena, PLACE, SLOPE, DYE, SPOT } from './arena.js';
import { WHITE } from './bytes.js';
import { BODY, SHOT, SIGHT, ALL } from '../engine/physics.js';

const NEAR = 105, KEEP = 140;        // metres from the player to the edge of a detailed square

const bound = (g, b) => { g.boundingBox = new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); };

// Bytes come four to a corner (bytes.js), anything else as many as it takes.
const known = (a, n) => (a.BYTES_PER_ELEMENT === 1 ? new THREE.BufferAttribute(a, 4, true) : new THREE.BufferAttribute(a, n));

export class City {
  constructor(scene, land, world, { batched = true } = {}) {
    this.batched = batched;
    this.land = land; this.world = world; this.root = new THREE.Group(); this.root.name = 'city'; this.root.matrixAutoUpdate = false;
    this.root.userData.city = this.root.userData.dynamic = this.root.userData.baked = true; scene.add(this.root);
    const m = mats(world);
    this.mats = {
      wall: m.wall, tiles0: m.tiles[0], tiles1: m.tiles[1], tiles2: m.tiles[2], tiles3: m.tiles[3], slabs: m.slabs, stone: m.stone, plinth: m.plinth, roof: roofing(), iron: m.iron, planks: m.planks, zinc: m.zinc, paint: m.paint, glass: m.glass, dark: m.dark, rail: m.rail, railTrace: m.railTrace,
      far: farCity(), rubble: world.mats.retaining, steps: surface({ scan: 'white_plaster_02', size: 2.2, name: 'steps', tint: '#a5a29a', speckle: 0.5, moss: 0.45, wet: 0.35, bump: 1.4, gray: 0.6 }),
      bark: bark(), bough: bark(true), leaf: foliage(), creep: creeper(), wash: washing(), tuft: turf(), mark: painted(), ashlar: world.mats.ashlar, azul: blueTiles(),
    };
    this.shape = new THREE.MeshBasicNodeMaterial({ fog: false }); this.shape.name = 'city shape';
    this.tiles = new Map(); this.jobs = new Map(); this.next = 0; this.ready = []; this.queue = []; this.detail = 1;
    this.stats = { near: 0, far: 0, built: 0 }; this.sorted = new THREE.Vector3(1e9, 0, 0);
  }

  // Start the builders and raise the whole city once, plainly.
  async raise(count = Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4) - 2))) {
    const { map, land } = { map: this.land.map, land: this.land };
    this.workers = Array.from({ length: count }, () => { const w = new Worker(new URL('./build.js', import.meta.url), { type: 'module' }); w.onmessage = (e) => this._done(w, e.data); w.onerror = (e) => { console.error('city builder', e.message); }; w.postMessage({ map: { buildings: map.buildings, walls: map.walls, trees: map.trees, streets: map.streets, wild: map.wild }, heights: { h: land.h, W: land.W, D: land.D, G: land.G, box: land.box, relief: land.relief?.mask } }); w.busy = 0; return w; });
    const all = [];
    for (let x = Math.floor(land.box.x1 / TILE); x <= Math.floor(land.box.x2 / TILE); x++) for (let z = Math.floor(land.box.z1 / TILE); z <= Math.floor(land.box.z2 / TILE); z++) {
      const t = { x, z, cx: (x + 0.5) * TILE, cz: (z + 0.5) * TILE, far: null, near: null, want: false, asked: false }; this.tiles.set(`${x}|${z}`, t);
      all.push(this._ask(t, false).then((d) => { if (this.batched) return { t, d }; t.far = this._mesh(d, t, false); if (t.far) this.root.add(t.far); }));
    }
    const got = await Promise.all(all); if (this.batched) this._pack(got);
  }

  // Raising a city takes every hand there is. For somebody on foot one is plenty: a square is drawn in a fortieth of a
  // second, and each of them keeps a hundred megabytes about the place.
  dismiss(keep = 1) { while (this.workers.length > keep) { const k = this.workers.findIndex((w) => !w.busy); if (k < 0) return; this.workers.splice(k, 1)[0].terminate(); } }

  // Every square's plain version, laid end to end.
  _pack(got) {
    const B = this.batch = new Batch(), join = (list, key, k) => { let n = 0; for (const d of list) n += d[key].length; const a = new (list[0]?.[key].constructor || Float32Array)(n); let o = 0; for (const d of list) { a.set(d[key], o); o += d[key].length; } return known(a, k); };
    const put = (attrs, items, mat, layer, cast) => { if (!items.length) return; const o = B.mesh(attrs, items, mat); o.userData.own = o.userData.baked = o.userData.city = true; if (layer !== null) o.layers.set(layer); o.castShadow = cast; o.receiveShadow = true; o.renderOrder = 4; this.root.add(o); return o; };
    for (const { d } of got) if (d.p.length && !d.uv) { d.uv = new Float32Array((d.p.length / 3) * 2); d.look = new Float32Array((d.p.length / 3) * 2); }
    const L = got.filter((g) => g.d.p.length), D = L.map((g) => g.d), P = join(D, 'p', 3), N = join(D, 'n', 3), full = { position: P, normal: N, color: join(D, 'c', 3), uv: join(D, 'uv', 2), look: join(D, 'look', 2) }, lists = new Map(); let base = 0;
    const move = (i, b) => { const o = new Uint32Array(i.length); for (let k = 0; k < i.length; k++) o[k] = i[k] + b; return o; };
    for (const { t, d } of L) { const box = Batch.box(d.p), to = (k, i) => { if (!i.length) return; if (!lists.has(k)) lists.set(k, []); lists.get(k).push({ t, box, i: move(i, base) }); }; for (const p of d.parts) to(p.mat, p.i); to('#shape', d.shape); to('#flat', d.flat); base += d.p.length / 3; }
    for (const [k, items] of lists) if (k === '#shape') put({ position: P, normal: N }, items, this.shape, LAYER.CITY, true); else if (k === '#flat') put({ position: P, normal: N }, items, this.shape, LAYER.FLAT, false); else put(full, items, this.mats[k], null, false);
    const loose = new Map(); for (const { t, d } of got) for (const c of d.loose) { if (!loose.has(c.mat)) loose.set(c.mat, []); loose.get(c.mat).push({ t, c }); }
    for (const [mat, l] of loose) { const C = l.map((x) => x.c); let b = 0; const items = l.map(({ t, c }) => { const it = { t, box: Batch.box(c.p), i: move(c.i, b) }; b += c.p.length / 3; return it; }), cast = mat !== 'tuft'; put({ position: join(C, 'p', 3), normal: join(C, 'n', 3), uv: join(C, 'uv', 2), color: C.every((c) => c.c) ? join(C, 'c', 3) : null }, items, this.mats[mat], null, cast).layers.enable(cast ? LAYER.CITY : LAYER.FLAT); }
    this.stats.verts = base;
  }

  // Room for the detailed squares, made while the curtain is still down: what half of the city needs all round it is two
  // and a half million corners, and the thick of it twice that. More is made when it is wanted.
  arenas(renderer) {
    if (!this.batched) return; const m = this.mats, solid = {}, only = (l) => (q) => q.set(l), also = (l) => (q) => q.enable(l), lit = () => {}, bare = ['position', 'normal'];
    for (const k of ['wall', 'tiles0', 'tiles1', 'tiles2', 'tiles3', 'slabs', 'stone', 'plinth', 'roof', 'iron', 'planks', 'zinc', 'paint', 'rubble', 'steps', 'bark', 'ashlar', 'azul']) solid[k] = { mat: m[k], layers: lit };
    const plain = { '#shape': { mat: this.shape, uses: bare, layers: only(LAYER.CITY), cast: true }, '#flat': { mat: this.shape, uses: bare, layers: only(LAYER.FLAT) } }; Object.assign(solid, plain);
    this.solid = new Arena(renderer, this.root, { layout: { position: PLACE, normal: SLOPE, color: DYE }, kinds: solid, verts: 1e6, pages: 3 });
    this.panes = new Arena(renderer, this.root, { layout: { position: PLACE, normal: SLOPE, color: PLACE }, kinds: { glass: { mat: m.glass, layers: lit }, dark: { mat: m.dark, layers: lit }, ...plain }, verts: 3e5 });
    this.cards = new Arena(renderer, this.root, { layout: { position: PLACE, normal: SLOPE, uv: SPOT, color: DYE }, verts: 5e5, per: 2.15, pages: 2, kinds: {
      rail: { mat: m.rail, uses: [...bare, 'uv'], layers: lit }, '#rail': { mat: m.railTrace, uses: [...bare, 'uv'], layers: only(LAYER.CITY), cast: true }, leaf: { mat: m.leaf, layers: also(LAYER.CITY), cast: true }, creep: { mat: m.creep, layers: also(LAYER.CITY), cast: true }, wash: { mat: m.wash, layers: also(LAYER.CITY), cast: true }, bough: { mat: m.bough, uses: [...bare, 'uv'], layers: also(LAYER.CITY), cast: true }, tuft: { mat: m.tuft, layers: also(LAYER.FLAT) }, mark: { mat: m.mark, layers: lit } } });
  }

  // One detailed square, ready to be written in.
  _plot(d) {
    const cube = (b) => new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])), all = [];
    if (d.p.length) { const draws = d.parts.filter((p) => p.i.length).map((p) => [p.mat, p.from, p.i.length]); if (d.shape.length) draws.push(['#shape', 0, d.shape.length]); if (d.flat.length) draws.push(['#flat', d.shape.length, d.flat.length]); all.push(this.solid.plan({ position: d.p, normal: d.n, color: d.c }, d.ix, draws, cube(d.box))); }
    for (const c of d.loose) if (!c.uv) all.push(this.panes.plan({ position: c.p, normal: c.n, color: c.c }, c.i, [[c.mat, 0, c.i.length], [c.cast ? '#shape' : '#flat', 0, c.i.length]], cube(c.box))); else all.push(this.cards.plan({ position: c.p, normal: c.n, uv: c.uv, color: c.c || new Uint8Array((c.p.length / 3) * 4).fill(WHITE) }, c.i, c.mat === 'rail' ? [['rail', 0, c.i.length], ['#rail', 0, c.i.length]] : [[c.mat, 0, c.i.length]], cube(c.box)));
    // the big pieces one a frame, the odds and ends together
    const [first, ...rest] = all, small = rest.flatMap((a) => a.steps), steps = d.p.length ? [...first.steps, () => small.forEach((s) => s())] : [() => all.forEach((a) => a.steps.forEach((s) => s()))];
    return { steps, show: () => all.forEach((a) => a.show()), drop: () => all.forEach((a) => a.drop()) };
  }

  _plain(t, on) { t.hidden = !on; if (t.far) t.far.visible = on; }

  _ask(t, near) {
    const id = ++this.next, w = this.workers.reduce((a, b) => (b.busy < a.busy ? b : a)); w.busy++;
    return new Promise((ok) => { this.jobs.set(id, ok); w.postMessage({ id, x: t.x, z: t.z, near }); });
  }
  _done(w, d) { w.busy--; const ok = this.jobs.get(d.id); this.jobs.delete(d.id); ok(d); }

  _mesh(d, t, near) {
    if (!d.p.length && !d.loose.length) return null;
    const g = new THREE.Group(); g.matrixAutoUpdate = false; g.userData.geos = [];
    const add = (geo, mat, layer, cast) => { const o = new THREE.Mesh(geo, mat); o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; o.userData.own = o.userData.baked = o.userData.city = true; if (layer !== null) o.layers.set(layer); o.castShadow = cast; o.receiveShadow = true; g.userData.geos.push(geo); g.add(o); return o; };
    if (d.p.length) {
      const P = known(d.p, 3), N = known(d.n, 3), C = known(d.c, 3), UV = d.uv && new THREE.BufferAttribute(d.uv, 2), L = d.look && new THREE.BufferAttribute(d.look, 2);
      const base = new THREE.BufferGeometry(); base.setAttribute('position', P); bound(base, d.box);
      const cut = (i, extra) => { const o = new THREE.BufferGeometry(); o.setAttribute('position', P); o.setAttribute('normal', N); if (extra) { o.setAttribute('color', C); if (UV) { o.setAttribute('uv', UV); o.setAttribute('look', L); } } o.setIndex(new THREE.BufferAttribute(i, 1)); o.boundingSphere = base.boundingSphere; o.boundingBox = base.boundingBox; return o; };
      for (const p of d.parts) add(cut(p.i, true), this.mats[p.mat], null, false);
      if (d.shape.length) add(cut(d.shape, false), this.shape, LAYER.CITY, true);
      if (d.flat.length) add(cut(d.flat, false), this.shape, LAYER.FLAT, false);
    }
    for (const c of d.loose) {
      const o = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', c.p, 3], ['normal', c.n, 3], ['uv', c.uv, 2], ['color', c.c, 3]]) if (a) o.setAttribute(k, known(a, n)); o.setIndex(new THREE.BufferAttribute(c.i, 1)); bound(o, c.box);
      if (!c.uv) { add(o, this.mats[c.mat], null, false); add(o, this.shape, c.cast ? LAYER.CITY : LAYER.FLAT, c.cast); continue; }
      if (c.mat === 'rail') { add(o, this.mats.rail, null, false); add(o, this.mats.railTrace, LAYER.CITY, true); continue; }
      const cast = c.mat !== 'tuft'; add(o, this.mats[c.mat], null, cast).layers.enable(cast ? LAYER.CITY : LAYER.FLAT);
    }
    if (near) this.stats.built++;
    return g;
  }

  _drop(g) { if (g.drop) return g.drop(); g.removeFromParent(); for (const o of g.userData.geos) o.dispose(); }

  _far(t, p) { const h = TILE / 2; return Math.hypot(Math.max(0, Math.abs(p.x - t.cx) - h), Math.max(0, Math.abs(p.z - t.cz) - h)); }

  // Keep the detailed squares round the player. One is put up or taken down per frame.
  update(p, shadows) {
    this.batch?.sort(p); this.land.batch?.sort(p); this.world.crags?.sort(p); this.world.fleet?.sort(p);
    if (this.solid && (this.fresh || this.sorted.distanceToSquared(p) > 150)) { this.fresh = false; this.sorted.copy(p); this.solid.sort(p); this.cards.sort(p); this.panes.sort(p); }
    for (const t of this.tiles.values()) {
      const d = this._far(t, p);
      if (d < NEAR * this.detail && !t.want) { t.want = true; this.queue.push(t); }
      else if (d > KEEP * this.detail && t.want) { t.want = false; if (t.near) this.ready.push([t, null]); }
    }
    if (this.queue.length) {
      this.queue = this.queue.filter((t) => t.want && !t.near && !t.asked); this.queue.sort((a, b) => this._far(a, p) - this._far(b, p));
      while (this.queue.length && this.jobs.size < this.workers.length) { const t = this.queue.shift(); t.asked = true; this._ask(t, true).then((d) => { t.asked = false; this.ready.push([t, d]); }); }
    }
    // what was asked for and is no longer wanted costs nothing and must not pile up
    const R = this.ready; while (R.length && !(R[0][1] ? R[0][0].want : R[0][0].near && !R[0][0].want)) { this.putting?.drop(); this.putting = null; R.shift(); }
    if (!R.length) return;
    // a square is written in over a few frames, and shown when all of it is there
    if (this.solid && R[0][1]) {
      const [t, d] = R[0], plot = this.putting ||= d.p.length || d.loose.length ? this._plot(d) : { steps: [], empty: true };
      if (plot.steps.length) { plot.steps.shift()(); if (plot.steps.length) return; }
      R.shift(); this.putting = null; if (plot.empty) return; plot.show(); this.fresh = true; this.stats.built++; t.near = plot; this._plain(t, false);
      if (shadows) for (const r of shadows.rings.slice(2)) r.seen.set(1e6, 0, 0); return;
    }
    const next = R.shift();
    const [t, d] = next;
    if (d && t.want) { t.near = this._mesh(d, t, true); if (t.near) { this.root.add(t.near); this._plain(t, false); } }
    else if (t.near && !t.want) { this._drop(t.near); t.near = null; this._plain(t, true); }
    if (shadows) for (const r of shadows.rings.slice(2)) r.seen.set(1e6, 0, 0);
  }

  // Everything round a point in full, now: for loading, and for pictures.
  async settle(p, engine) { for (let i = 0; i < 2000; i++) { this.update(p, engine?.shadows); if (!this.queue.length && !this.jobs.size && !this.ready.length) return; await new Promise((ok) => setTimeout(ok, this.ready.length ? 0 : 4)); } }

  // One scrap of everything a detailed square can be made of, for the rehearsal.
  samples() {
    const made = (mat, keys) => { const g = new THREE.BufferGeometry(); for (const [k, a, n] of keys) g.setAttribute(k, known(new a(3 * n), n)); g.setIndex([0, 1, 2]); const o = new THREE.Mesh(g, mat); o.receiveShadow = true; o.frustumCulled = false; return o; };
    const P = ['position', Float32Array, 3], N = ['normal', Int8Array, 4], C = ['color', Uint8Array, 4], R = ['color', Float32Array, 3], U = ['uv', Float32Array, 2], out = [];
    for (const [k, m] of Object.entries(this.mats)) {
      if (k === 'far') continue; const card = k === 'mark' || k === 'leaf' || k === 'creep' || k === 'wash' || k === 'tuft' || k === 'bough', rail = k === 'rail' || k === 'railTrace' || k === 'bough', o = made(m, card && !rail ? [P, N, U, C] : rail ? [P, N, U] : [P, N, k === 'glass' || k === 'dark' ? R : C]); out.push(o);
      if (k === 'railTrace') { o.layers.set(LAYER.CITY); o.castShadow = true; } else if (card) { o.layers.enable(k === 'tuft' ? LAYER.FLAT : LAYER.CITY); o.castShadow = k !== 'tuft'; }
    }
    return out;
  }

  // What stops a body, a bullet or a glance.
  solids(physics) {
    const { map } = this.land;
    map.buildings.forEach((raw, i) => { const b = building(raw, i, this.land); physics.addPrism(b.p.flat(), b.lift ? b.y + b.lift : b.y - 1, b.y + b.H + 0.4, ALL); for (const f of archway(b)) for (const p of f.piers) physics.addBox(p.x, p.z, p.hu, p.hv, b.y - 1, b.y + b.lift, -Math.atan2(f.uz, f.ux), ALL); if (b.style !== 'church') return;
      const f = churchFront(b, this.land); if (f) physics.addBox(f.mid[0] - f.D[0] * 0.75, f.mid[1] - f.D[1] * 0.75, f.w / 2, 0.75, f.lo - 0.5, b.y + b.H, Math.atan2(f.D[0], f.D[1]), ALL); });
    // the stone under a stair, where its side stands higher than a step: nobody walks in under the treads
    for (const f of this.land.flights) if (!f.steep && f.side > 0.6) for (let i = 0; i < f.n; i++) {
      const t0 = f.ts[i], t1 = f.ts[i + 1], at = (t, sd) => { const s = sd * Math.max(0, span(f, t, sd) - 0.03); return [f.x1 + f.ux * t - f.uz * s, f.z1 + f.uz * t + f.ux * s]; }; if (t1 - t0 < 0.02) continue;
      const ring = [...at(t0, -1), ...at(t1, -1), ...at(t1, 1), ...at(t0, 1)]; physics.addPrism(ring, f.ys[i] - 4, f.ys[i] - 0.4).stair = true;
    }
    for (const w of map.walls) for (const r of wallRuns(w, this.land)) physics.addBox((r.x1 + r.x2) / 2, (r.z1 + r.z2) / 2, r.L / 2, r.t / 2, r.y1, r.y2, -Math.atan2(r.z2 - r.z1, r.x2 - r.x1), r.kind === 'fence' ? BODY : ALL);
    for (let i = 0; i < map.trees.length; i += 2) { const x = map.trees[i] / 20, z = map.trees[i + 1] / 20, y = this.land.at(x, z); physics.made('wood', () => physics.addCylinder(x, z, girth(x, z), y - 0.5, y + 3)); }
  }
}
