// Do chasing enemies walk through walls? moveToward resolves collisions by clamping to
// the nearest point on each solid, which is undefined when the centre is already inside
// one — so a fast chaser that steps into a wall may keep going straight through it.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188'), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));

const r = await p.evaluate(async () => {
  const g = window.__game;
  g.enemies.forEach((e) => e.setActive(false));
  g.player.health = 1e6;                       // survive the experiment
  // stand in the Largo and haul every nearby enemy at us from the far side of the block
  g.player.teleport(2, 12, -72, 0);
  await new Promise((r2) => requestAnimationFrame(r2));
  const near = g.enemies.filter((e) => !e.dead &&
    e.group.position.distanceTo(g.player.position) < 70).slice(0, 14);
  near.forEach((e) => { e.setActive(true); e.suspicion = 1; e.state = 'chase'; e.lastSeenT = 0; });
  let insideEvents = 0, worstDepth = 0, sampled = 0;
  const offenders = new Set();
  const t0 = performance.now();
  while (performance.now() - t0 < 9000) {
    await new Promise((r2) => requestAnimationFrame(r2));
    g.player.health = 1e6;
    for (const e of near) {
      if (e.dead) continue;
      const q = e.group.position;
      sampled++;
      if (g.world.insideSolid(q.x, q.y + 0.9, q.z)) {
        insideEvents++;
        offenders.add(near.indexOf(e));
        // how deep into the wall
        for (const s of g.world.solids) {
          if (q.x < s.x1 || q.x > s.x2 || q.z < s.z1 || q.z > s.z2) continue;
          if (q.y + 0.9 < s.y1 || q.y + 0.9 > s.y2) continue;
          worstDepth = Math.max(worstDepth, Math.min(q.x - s.x1, s.x2 - q.x, q.z - s.z1, s.z2 - q.z));
        }
      }
    }
  }
  return { tracked: near.length, sampled, insideEvents,
    pctFramesInsideWalls: +(100 * insideEvents / sampled).toFixed(2),
    enemiesThatPhased: offenders.size, worstDepth: +worstDepth.toFixed(2) };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
