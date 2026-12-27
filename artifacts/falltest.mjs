// Can you walk off the world? Stand on the ground beside every hole, face it, and walk.
// Teleporting into a hole proves nothing — it makes the player's own last-safe position
// unsafe, which is not a situation real play can produce.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188'), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));
const r = await p.evaluate(async () => {
  const g = window.__game, w = g.world;
  g.enemies.forEach((e) => e.setActive(false)); g.story.update = () => {};
  // every place where the ground drops away beside somewhere you can stand
  const edges = [];
  for (const [cx, cz, cy] of [[-14, -13, 9], [-52, 32, 9.4], [10, 8, 5.5], [108, -226, 76], [96, -245, 76], [262, -60, 61.24], [280, 20, 61.24], [297, 82, 61.24], [320, 182, 61.24], [333, 327, 60], [-57, 425, 3.5], [-141, -269, 44.7], [451, -916, 83.4], [200, -538, 57.8]]) {
    for (let x = cx - 24; x <= cx + 24; x += 1) for (let z = cz - 24; z <= cz + 24; z += 1) {
      const y = w.groundNear(x, z, cy, 3, 6); if (y === null || w.insideSolid(x, y + 0.9, z) || w.insideSolid(x, y + 0.3, z)) continue;
      for (const [dx, dz] of [[1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]]) { const q = w.groundNear(x + dx, z + dz, y, 0.6, 40); if (q === null || y - q > 4) { edges.push({ sx: x, sz: z, y, tx: x + dx, tz: z + dz }); break; } }
    }
  }
  const stride = Math.max(1, Math.floor(edges.length / 130));
  const out = [];
  for (let i = 0; i < edges.length; i += stride) {
    const e = edges[i];
    g.player.health = 1e6;
    g.player.teleport(e.sx, e.y, e.sz, Math.atan2(-(e.tx - e.sx), -(e.tz - e.sz)));
    g.player.velY = 0;
    await new Promise((r2) => requestAnimationFrame(r2));
    const startY = g.player.position.y;
    g.player.keys.KeyW = true;
    const t0 = performance.now();
    while (performance.now() - t0 < 1400) await new Promise((r2) => requestAnimationFrame(r2));
    g.player.keys.KeyW = false;
    await new Promise((r2) => setTimeout(r2, 250));
    const q = g.player.position;
    out.push({ at: [e.tx, e.tz], drop: +(startY - q.y).toFixed(1), grounded: g.player.grounded });
  }
  const bad = out.filter((o) => o.drop > 4 || !o.grounded);
  return { holes: edges.length, walked: out.length, bad: bad.length,
    worstDrop: +Math.max(...out.map((o) => o.drop)).toFixed(1), examples: bad.slice(0, 6) };
});
console.log(JSON.stringify(r));
console.log(r.bad || r.walked < 20 ? 'FAIL' : `PASS  ${r.walked} edges walked at, worst drop ${r.worstDrop} m`);
await b.close();
process.exit(r.bad || r.walked < 20 ? 1 : 0);
