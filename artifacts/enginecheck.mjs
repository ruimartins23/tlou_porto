// The engine's own claims, checked against the running game: that the walking map redraws
// itself round the player wherever they go, and that asking it questions is cheap enough to
// do every frame. (Whether every place can be reached on foot is waycheck's to say.)
import { chromium } from '@playwright/test';

const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
await p.addInitScript(() => { window.__simOnly = true; });      // this measures the map, not the picture
await p.goto(process.env.URL || (process.env.CINZA_URL || 'http://127.0.0.1:5188'), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 60000 }).catch(() => {});
if (errors.length) { console.log(errors.join('\n')); process.exit(1); }

await p.evaluate(async () => { await window.__THREE_GAME_TEST_HOOKS__.setState('active-play'); const g = window.__game; g.story.update = () => {}; g.enemies.forEach((e) => e.setActive(false)); });
const r = await p.evaluate(async () => {
  const g = window.__game, W = g.world, P = W.physics, out = { colliders: P.colliders.length, tris: P.tris.length, windows: [] };
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  // walk the map's window through the city: how soon it is ready, and how much it holds
  for (const [name, x, y, z] of [['Ribeira', 10, 6, 8], ['Flores', 22, 53.4, -410], ['Aliados', 146, 70, -640], ['Bolhão', 470, 79.8, -905], ['Sé', 108, 76, -226], ['deck', 297, 61.24, 82], ['Gaia', -57, 3.5, 430]]) {
    const q = W.groundNear(x, z, y, 8, 14) ?? y; g.player.teleport(x, q, z, 0); const was = W.nav.now, t = performance.now();
    while (performance.now() - t < 9000 && !(W.nav.now && W.nav.now !== was && W.nav.near(x, q, z, 0.8, 0.7) >= 0)) await wait(50);
    out.windows.push([name, W.nav.now?.count ?? 0, Math.round(performance.now() - t), W.nav.near(x, q, z, 0.8, 0.7) >= 0]);
  }
  const N = W.nav.now, at = g.player.position, time = (n, f) => { const t = performance.now(); for (let i = 0; i < n; i++) f(i); return +((performance.now() - t) / n).toFixed(4); };
  out.fieldMs = time(18, (i) => { N.fieldAge = 1; N.goal = -1; N.updateField(at.x + (i % 6), at.y - 1.68, at.z, 1); });
  out.pathMs = time(6, () => N.path(at.x, at.y - 1.68, at.z, at.x + 30, at.y - 1.68, at.z, 400000));
  out.rayMs = time(20000, (i) => P.raycast(at.x, at.y, at.z, Math.sin(i), 0, Math.cos(i), 40, 4));
  out.moveMs = time(20000, (i) => P.move({ x: at.x + (i % 40) * 0.1, y: at.y - 1.68, z: at.z, r: 0.36, h: 1.78, step: 0.42, nx: 0, nz: 0 }, 0.1, 0.05));
  return out;
});
await b.close();
for (const [n, c, ms, ok] of r.windows) console.log(`${ok && c > 1500 ? 'PASS' : 'FAIL'}  ${n.padEnd(9)} ${c} squares of walking map in ${ms} ms`);
console.log(`field ${r.fieldMs} ms, path ${r.pathMs} ms, ray ${r.rayMs} ms, step ${r.moveMs} ms; ${r.colliders} solids`);
const bad = [...errors, ...r.windows.filter(([, c, ms, ok]) => !ok || c <= 1500).map((w) => `no walking map at ${w[0]}`)];
if (r.fieldMs > 8) bad.push(`flow field too slow: ${r.fieldMs}ms`);
if (r.moveMs > 0.05) bad.push(`steps too slow: ${r.moveMs}ms`);
console.log(bad.length ? 'FAIL\n' + bad.join('\n') : 'PASS  the walking map keeps up with the player everywhere');
process.exit(bad.length ? 1 : 0);
