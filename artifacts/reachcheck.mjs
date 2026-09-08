// Is the city actually connected? A bot bumping into walls cannot answer that — it only
// tells you the bot failed. This builds the real thing: every square metre of walkable
// floor in Porto becomes a node, two nodes join when a body can step between them
// (0.35m rise, no solid in the way), and a flood fill from the shelter says what a player
// can and cannot reach on foot. Anything the story needs that is not in the fill is a
// barrier, and the fill is what found the sealed Mercado do Bolhão.
import { chromium } from '@playwright/test';

const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
await p.goto('http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));

const r = await p.evaluate(() => {
  const g = window.__game, T = g.THREE;
  const R = 0.42, EYE = 1.68, STEP = 0.35, GRID = 1;
  const X0 = -118, X1 = 136, Z0 = -200, Z1 = 146;   // wide enough for the Gaia bank props

  const solids = g.world.solids;
  const blocked = (x, z, fy) => {
    const head = fy + EYE + 0.1;
    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (fy + STEP > s.y2 || head < s.y1) continue;
      const cx = Math.max(s.x1, Math.min(x, s.x2)), cz = Math.max(s.z1, Math.min(z, s.z2));
      const dx = x - cx, dz = z - cz;
      if (dx * dx + dz * dz < R * R) return true;
    }
    return false;
  };

  // every walkable surface in each column, not just the topmost: the city stacks
  const ray = new T.Raycaster();
  ray.far = 200;
  const down = new T.Vector3(0, -1, 0);
  const cols = new Map();                      // "ix,iz" -> [y, ...]
  const nx = Math.round((X1 - X0) / GRID), nz = Math.round((Z1 - Z0) / GRID);
  for (let ix = 0; ix <= nx; ix++) {
    for (let iz = 0; iz <= nz; iz++) {
      const x = X0 + ix * GRID, z = Z0 + iz * GRID;
      ray.set(new T.Vector3(x, 70, z), down);
      const hits = ray.intersectObjects(g.world.walkables, false);
      if (!hits.length) continue;
      const ys = [];
      for (const h of hits) {
        const y = h.point.y;
        // Merge only surfaces that are genuinely the same slab. At 0.4m this erased the
        // São João ramp exactly where it runs under the largo floor, inventing a 0.6m
        // step at the top and reporting half the city unreachable.
        if (ys.length && Math.abs(ys[ys.length - 1] - y) < 0.06) continue;
        if (blocked(x, z, y)) continue;
        ys.push(y);
      }
      if (ys.length) cols.set(`${ix},${iz}`, ys);
    }
  }

  const key = (ix, iz, k) => `${ix},${iz},${k}`;
  const nodes = new Map();
  for (const [ck, ys] of cols) {
    const [ix, iz] = ck.split(',').map(Number);
    ys.forEach((y, k) => nodes.set(key(ix, iz, k), { ix, iz, y }));
  }
  // A ramp is not a step. On a one-metre grid the Escadas do Codeçal descend 0.55m per
  // cell, which looks exactly like a 0.55m ledge — but a player walks it without
  // noticing, because the limit is per contact, not per metre. So when two cells differ
  // by more than a step, look halfway between them: a floor there that is a short step
  // from both ends means it is a slope, and nothing there means it is a real ledge.
  const midCache = new Map();
  const floorsAt = (x, z) => {
    const ck = `${x.toFixed(2)},${z.toFixed(2)}`;
    let v = midCache.get(ck);
    if (v) return v;
    ray.set(new T.Vector3(x, 70, z), down);
    v = [];
    for (const h of ray.intersectObjects(g.world.walkables, false)) {
      const y = h.point.y;
      if (v.length && Math.abs(v[v.length - 1] - y) < 0.06) continue;
      if (blocked(x, z, y)) continue;
      v.push(y);
    }
    midCache.set(ck, v);
    return v;
  };
  const neighbours = (n) => {
    const out = [];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ck = `${n.ix + dx},${n.iz + dz}`;
      const ys = cols.get(ck);
      if (!ys) continue;
      for (let k = 0; k < ys.length; k++) {
        const dy = ys[k] - n.y;
        if (Math.abs(dy) <= STEP) { out.push(key(n.ix + dx, n.iz + dz, k)); continue; }
        if (Math.abs(dy) > 1.6) continue;                       // a real drop or wall
        // walk the metre in quarters: every quarter must be a short step, which a slope
        // always is and a ledge never is
        const x0 = X0 + n.ix * GRID, z0 = Z0 + n.iz * GRID;
        const x1 = x0 + dx * GRID, z1 = z0 + dz * GRID;
        let cur = n.y, ok = true;
        for (let i = 1; i <= 4 && ok; i++) {
          const t = i / 4;
          const fs = i === 4 ? [ys[k]] : floorsAt(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t);
          let best = null;
          for (const f of fs) {
            if (Math.abs(f - cur) <= STEP && (best === null || Math.abs(f - cur) < Math.abs(best - cur))) best = f;
          }
          if (best === null) ok = false; else cur = best;
        }
        if (ok) out.push(key(n.ix + dx, n.iz + dz, k));
      }
    }
    return out;
  };

  // flood fill from where the game actually starts you
  const start = (() => {
    const sx = Math.round((-52 - X0) / GRID), sz = Math.round((8 - Z0) / GRID);
    for (let rad = 0; rad < 12; rad++) {
      for (let a = -rad; a <= rad; a++) for (let c = -rad; c <= rad; c++) {
        const ys = cols.get(`${sx + a},${sz + c}`);
        if (ys) return key(sx + a, sz + c, 0);
      }
    }
    return null;
  })();
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const cur = nodes.get(queue.pop());
    for (const nk of neighbours(cur)) if (!seen.has(nk)) { seen.add(nk); queue.push(nk); }
  }

  // can a player stand at this place and is it in the fill?
  // Can a player stand somewhere near this and did the fill get there? Ask about every
  // candidate spot on the same storey, not just the single closest one — a prop beside a
  // stairwell has a node on the floor below it that is nearer in metres and useless.
  const reach = (v) => {
    const ix = Math.round((v.x - X0) / GRID), iz = Math.round((v.z - Z0) / GRID);
    let found = false, ok = false;
    for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) {
      const ys = cols.get(`${ix + a},${iz + c}`);
      if (!ys) continue;
      ys.forEach((y, k) => {
        if (Math.abs(y - v.y) > 1.6) return;          // a different storey entirely
        found = true;
        if (seen.has(key(ix + a, iz + c, k))) ok = true;
      });
    }
    return { found, reachable: ok };
  };

  // where the fill actually stops — the frontier tells you which junction failed
  let hiY = -1e9, minZ = 1e9, frontierHi = null, frontierZ = null;
  for (const k of seen) {
    const n = nodes.get(k);
    if (!n) continue;
    if (n.y > hiY) { hiY = n.y; frontierHi = n; }
    const z = Z0 + n.iz * GRID;
    if (z < minZ) { minZ = z; frontierZ = n; }
  }
  const asWorld = (n) => n ? [X0 + n.ix * GRID, +n.y.toFixed(2), Z0 + n.iz * GRID] : null;
  const probes = {};
  for (const [nm, v] of Object.entries({ 'quay at the ramp foot': [11, 0, -18], 'ramp halfway': [11, 6, -38],
    'ramp top': [11, 12, -57], 'largo middle': [2, 12, -72] })) {
    const ix = Math.round((v[0] - X0) / GRID), iz = Math.round((v[2] - Z0) / GRID);
    const ys = cols.get(`${ix},${iz}`) || [];
    probes[nm] = { floors: ys.map((q) => +q.toFixed(2)),
      inFill: ys.map((q, k) => seen.has(key(ix, iz, k))) };
  }

  const places = {};
  for (const [name, v] of Object.entries(g.world.locations)) places[name] = { ...reach(v), at: [v.x, v.y, v.z].map((q) => +q.toFixed(1)) };
  // and every prop the story needs you to touch
  const props = {};
  for (const [id, pr] of Object.entries(g.story.props || {})) {
    const v = pr.anchor || pr.glow?.position;
    if (v) props[id] = { ...reach(v), at: [v.x, v.y, v.z].map((q) => +q.toFixed(1)) };
  }
  return { columns: cols.size, nodes: nodes.size, reachable: seen.size, places, props,
    frontier: { highest: asWorld(frontierHi), furthestNorth: asWorld(frontierZ) }, probes };
});

console.log(`walkable columns ${r.columns}, nodes ${r.nodes}, reachable from the shelter ${r.reachable} (${(r.reachable / r.nodes * 100).toFixed(1)}%)\n`);
console.log('fill frontier: highest point ' + JSON.stringify(r.frontier.highest) +
  ', furthest north ' + JSON.stringify(r.frontier.furthestNorth));
for (const [nm, v] of Object.entries(r.probes)) console.log(`  ${nm.padEnd(24)} floors ${JSON.stringify(v.floors)} in fill ${JSON.stringify(v.inFill)}`);
console.log('');
const bad = [];
const show = (title, obj) => {
  console.log(title);
  for (const [name, v] of Object.entries(obj)) {
    const ok = v.found && v.reachable;
    if (!ok) bad.push(name);
    console.log(`  ${ok ? 'reachable  ' : 'UNREACHABLE'} ${name.padEnd(18)} ${JSON.stringify(v.at)}${v.found ? '' : '  (no walkable floor there)'}`);
  }
};
show('story locations:', r.places);
show('\nstory props:', r.props);
console.log(`\n${bad.length ? `UNREACHABLE ON FOOT: ${bad.join(', ')}` : 'every story location and prop is reachable on foot from the shelter'}`);
console.log(`errors: ${errors.length ? errors.slice(0, 2).join(' | ') : 'none'}`);
await b.close();
process.exit(bad.length || errors.length ? 1 : 0);
