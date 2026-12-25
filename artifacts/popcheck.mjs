// "They appear out of nowhere on top of me." Define it and measure it: a frame in which
// an enemy's position jumps further than its own speed allows, or an enemy that goes
// from far and unseen to inside attack range without ever being visible on screen.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188'), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));

const r = await p.evaluate(async () => {
  const g = window.__game, T = g.THREE;
  g.player.health = 1e6;
  g.enemies.forEach((e) => e.setActive(true));
  const last = new Map();
  const jumps = [];
  const frustum = new T.Frustum(), mat = new T.Matrix4();
  const seenOnScreen = new Map();
  const ambushes = [];
  const walk = [[2, 12, -72], [12, 12, -60], [26, 15, -96], [27, 19, -110], [50, 22, -124],
    [70, 22, -130], [16, 22, -172], [16, 22, -186], [62, 28, -50], [78, 28, -62]];
  for (const [x, y, z] of walk) {
    g.player.teleport(x, y, z, 0);
    const t0 = performance.now();
    while (performance.now() - t0 < 3500) {
      await new Promise((r2) => requestAnimationFrame(r2));
      g.player.health = 1e6;
      g.player.yaw += 0.02;                       // sweep so things enter the view
      mat.multiplyMatrices(g.camera.projectionMatrix, g.camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(mat);
      for (const e of g.enemies) {
        if (e.dead || !e.active) continue;
        const q = e.group.position;
        const d = q.distanceTo(g.player.position);
        const prev = last.get(e);
        if (prev) {
          const moved = q.distanceTo(prev.pos);
          // 0.4m in one frame is already double the fastest legal step at 60fps
          if (moved > 0.6) jumps.push({ moved: +moved.toFixed(2), d: +d.toFixed(1), state: e.state });
        }
        last.set(e, { pos: q.clone() });
        if (frustum.containsPoint(q) && d < 60) seenOnScreen.set(e, true);
        if (d < 2.5 && !seenOnScreen.get(e)) {
          ambushes.push({ d: +d.toFixed(2), state: e.state, type: e.type });
          seenOnScreen.set(e, true);              // report each enemy once
        }
      }
    }
  }
  return { jumps: jumps.slice(0, 8), jumpCount: jumps.length,
    unseenArrivals: ambushes.length, examples: ambushes.slice(0, 6) };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
