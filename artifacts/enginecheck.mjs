// The engine's own claims, checked against the running game: that the map it grew from
// the shelter reaches everything the story needs, that nobody is posted somewhere they
// cannot walk from, and that asking it questions is cheap enough to do every frame.
import { chromium } from '@playwright/test';

const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
await p.addInitScript(() => { window.__simOnly = true; });      // this measures the map, not the picture
await p.goto(process.env.URL || 'http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 60000 }).catch(() => {});
if (errors.length) { console.log(errors.join('\n')); process.exit(1); }

const r = await p.evaluate(() => {
  const g = window.__game, nav = g.world.nav, P = g.world.physics;
  const out = { cells: nav.count, colliders: P.colliders.length, tris: P.tris.length, missing: [] };
  const want = (label, x, y, z, reach) => {
    if (nav.near(x, y, z, reach, 1.4) < 0) out.missing.push(`${label} (${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)})`);
  };
  for (const it of g.story.interactables) want(`item ${it.id}`, it.pos.x, g.world.groundAt(it.pos.x, it.pos.z, it.pos.y) ?? it.pos.y, it.pos.z, Math.min(2, it.radius));
  for (const t of g.story.triggers) want(`beat ${t.id}`, t.pos.x, t.pos.y, t.pos.z, 3);
  g.enemies.forEach((e, i) => e.waypoints.forEach((w, k) => want(`enemy ${i} ${e.type} wp${k}`, w.x, w.y, w.z, 1)));
  for (const c of g.world.coverPoints || []) want('cover', c.pos.x, c.pos.y ?? 28, c.pos.z, 1);
  // storeys: how much of each one the map covers
  out.levels = {};
  for (let i = 0; i < nav.count; i++) { const k = Math.round(nav.y[i]); out.levels[k] = (out.levels[k] || 0) + 1; }
  // cost
  const time = (n, f) => { const t = performance.now(); for (let i = 0; i < n; i++) f(i); return +((performance.now() - t) / n).toFixed(4); };
  const spots = [[-24, 0, 18], [5, 12, -66], [20, 22, -120], [66, 22, -130], [70, 28, -52], [114, 6, 60]];
  out.fieldMs = time(18, (i) => { nav.fieldAge = 1; nav.goal = -1; const s = spots[i % 6]; nav.updateField(s[0], s[1], s[2], 1); });
  out.pathMs = time(6, () => nav.path(-24, 0, 18, 66, 22, -130, 400000));
  out.rayMs = time(20000, (i) => P.raycast(-24, 1.5, 18, Math.sin(i), 0, Math.cos(i), 40, 4));
  out.moveMs = time(20000, (i) => P.move({ x: -24 + (i % 40), y: 0, z: 14, r: 0.36, h: 1.78, step: 0.42, nx: 0, nz: 0 }, 0.1, 0.05));
  const route = nav.path(-52, 0, 10, 63, 0, 139, 1000000);
  out.wholeGame = route ? Math.round(route.reduce((a, q, i) => a + (i ? Math.hypot(q.x - route[i - 1].x, q.z - route[i - 1].z) : 0), 0)) : null;
  return out;
});
await b.close();
console.log(JSON.stringify({ ...r, missing: r.missing.slice(0, 30) }, null, 1));
const bad = [];
if (errors.length) bad.push(...errors);
if (r.missing.length) bad.push(`${r.missing.length} places off the map`);
if (!r.wholeGame) bad.push('no walking route from the shelter to Dr. Amélia');
if (r.fieldMs > 8) bad.push(`flow field too slow: ${r.fieldMs}ms`);
console.log(bad.length ? 'FAIL\n' + bad.join('\n') : `PASS  shelter to the caves is ${r.wholeGame}m on foot`);
process.exit(bad.length ? 1 : 0);
