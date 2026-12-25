// Can the player ever end up unable to move? Sample walkable ground across the whole
// city, try to walk out in eight directions, and fail if none of them work.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
await p.goto('http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));

const r = await p.evaluate(async () => {
  const g = window.__game, w = g.world;
  g.enemies.forEach((e) => e.setActive(false));
  const keep = setInterval(() => { g.player.health = g.player.maxHealth; }, 120);
  // walkable ground on a coarse grid, biased toward tight places by keeping points that
  // sit close to a solid
  const spots = [];
  for (let x = -110; x <= 120; x += 6) {
    for (let z = -195; z <= 115; z += 6) {
      const y = w.groundAt(x, z, 60);
      if (y === null) continue;
      // Standing inside a wall is not a situation play can produce, and sampling it
      // just measures the push-out. Keep points that are beside a solid, not in one.
      if (w.insideSolid(x, y + 0.9, z)) continue;
      if (!w.nav.reachable(x, y, z)) continue;            // sealed off: nobody can be there
      let nearWall = false;
      for (const s of w.solids) {
        if (x > s.x1 - 1.8 && x < s.x2 + 1.8 && z > s.z1 - 1.8 && z < s.z2 + 1.8 &&
            y + 1.2 > s.y1 && y < s.y2) { nearWall = true; break; }
      }
      spots.push({ x, y, z, nearWall });
    }
  }
  const tight = spots.filter((s) => s.nearWall);
  const sample = tight.length > 90 ? tight.filter((_, i) => i % Math.ceil(tight.length / 90) === 0) : tight;
  const stuck = [];
  for (const s of sample) {
    let moved = 0;
    for (let a = 0; a < 8; a++) {
      g.player.teleport(s.x, s.y, s.z, (a / 8) * Math.PI * 2);
      g.player.velY = 0;
      g.ui.endDialogue();
      await new Promise((r2) => requestAnimationFrame(r2));
      const from = g.player.position.clone();
      g.player.keys.KeyW = true;
      const t0 = performance.now();
      while (performance.now() - t0 < 420) await new Promise((r2) => requestAnimationFrame(r2));
      g.player.keys.KeyW = false;
      const d = Math.hypot(g.player.position.x - from.x, g.player.position.z - from.z);
      moved = Math.max(moved, d);
      if (moved > 0.9) break;
    }
    if (moved < 0.5) stuck.push({ x: s.x, z: s.z, y: +s.y.toFixed(1), best: +moved.toFixed(2) });
  }
  clearInterval(keep);
  return { candidates: spots.length, tightSpots: tight.length, tested: sample.length,
    stuck: stuck.length, examples: stuck.slice(0, 6) };
});
console.log(`${r.tested} tight spots tested (of ${r.tightSpots} beside walls, ${r.candidates} walkable)`);
console.log(`stuck: ${r.stuck}`);
if (r.stuck) console.log(JSON.stringify(r.examples, null, 1));
console.log('errors:', errors.length ? errors.slice(0, 3) : 'none');
await b.close();
process.exit(r.stuck ? 1 : 0);
