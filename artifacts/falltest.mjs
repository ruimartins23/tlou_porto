// Can you walk off the world? Stand on the ground beside every hole, face it, and walk.
// Teleporting into a hole proves nothing — it makes the player's own last-safe position
// unsafe, which is not a situation real play can produce.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));
const r = await p.evaluate(async () => {
  const g = window.__game, w = g.world;
  g.enemies.forEach((e) => e.setActive(false));
  const STEP = 0.5;
  const edges = [];
  for (let x = -120; x < 130; x += STEP) {
    for (let z = -200; z < 120; z += STEP) {
      if (w.groundAt(x, z, 60) !== null) continue;
      let inSolid = false;
      for (const s of w.solids) {
        if (x >= s.x1 - 0.3 && x <= s.x2 + 0.3 && z >= s.z1 - 0.3 && z <= s.z2 + 0.3) { inSolid = true; break; }
      }
      if (inSolid) continue;
      for (const [dx, dz] of [[STEP, 0], [-STEP, 0], [0, STEP], [0, -STEP]]) {
        const gy = w.groundAt(x + dx, z + dz, 60);
        if (gy === null) continue;
        // stand 1.2m back on solid ground, facing the hole
        edges.push({ sx: x + dx * 2.4, sz: z + dz * 2.4, y: gy, tx: x, tz: z });
        break;
      }
    }
  }
  const stride = Math.max(1, Math.floor(edges.length / 130));
  const out = [];
  for (let i = 0; i < edges.length; i += stride) {
    const e = edges[i];
    if (w.groundAt(e.sx, e.sz, 60) === null) continue;      // start must be real ground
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
console.log(JSON.stringify(r, null, 1));
await b.close();
