// Can the player ever end up unable to move? Sample walkable ground across the whole
// city, try to walk out in eight directions, and fail if none of them work.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188'), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));

const r = await p.evaluate(async () => {
  const g = window.__game, w = g.world;
  g.enemies.forEach((e) => e.setActive(false)); g.story.update = () => {};
  const keep = setInterval(() => { g.player.health = g.player.maxHealth; }, 120);
  // ground close to something solid, in every quarter the story crosses
  const sample = []; let candidates = 0, tight = 0;
  for (const [cx, cz] of [[-52, 32], [-14, -13], [-93, -214], [22, -410], [60, -330], [166, -542], [219, -536], [146, -640], [470, -905], [-126, -541], [108, -226], [262, -60], [333, 327], [-57, 439]]) {
    const here = []; g.player.teleport(cx, w.groundNear(cx, cz, w.land.at(cx, cz), 3, 8) ?? w.land.at(cx, cz), cz, 0); await new Promise((ok) => setTimeout(ok, 2600));   // the walking map follows the player
    for (let x = cx - 26; x <= cx + 26; x += 1.7) for (let z = cz - 26; z <= cz + 26; z += 1.7) {
      const y = w.groundNear(x, z, w.land.at(x, z), 1.5, 4); if (y === null || w.insideSolid(x, y + 0.9, z)) continue; if (!w.nav.reachable(x, y, z)) continue; candidates++;
      let near = 0; for (let k = 0; k < 8; k++) if (w.insideSolid(x + Math.cos(k * 0.785) * 0.8, y + 0.9, z + Math.sin(k * 0.785) * 0.8)) near++;
      if (near >= 2) here.push({ x, y, z, near });
    }
    tight += here.length; here.sort((a, b) => b.near - a.near); sample.push(...here.slice(0, 10));
  }
  const stuck = [];
  for (const s of sample) {
    let moved = 0;
    for (let a = 0; a < 16; a++) {                     // on foot, and then over whatever is in the way
      g.player.teleport(s.x, s.y, s.z, (a / 8) * Math.PI * 2); g.player.stamina = 100;
      g.player.velY = 0;
      g.ui.endDialogue();
      await new Promise((r2) => requestAnimationFrame(r2));
      const from = g.player.position.clone();
      g.player.keys.KeyW = true; if (a >= 8) g.player.jumpWanted = 0.3;
      const t0 = performance.now();
      while (performance.now() - t0 < (a < 8 ? 420 : 900)) await new Promise((r2) => requestAnimationFrame(r2));
      g.player.keys.KeyW = false;
      const d = Math.hypot(g.player.position.x - from.x, g.player.position.z - from.z);
      moved = Math.max(moved, d);
      if (moved > 0.9) break;
    }
    if (moved < 0.5) stuck.push({ x: s.x, z: s.z, y: +s.y.toFixed(1), best: +moved.toFixed(2) });
  }
  clearInterval(keep);
  return { candidates, tightSpots: tight, tested: sample.length,
    stuck: stuck.length, examples: stuck.slice(0, 6) };
});
console.log(`${r.tested} tight spots tested (of ${r.tightSpots} beside walls, ${r.candidates} walkable)`);
console.log(`stuck: ${r.stuck}`);
if (r.stuck) console.log(JSON.stringify(r.examples, null, 1));
console.log('errors:', errors.length ? errors.slice(0, 3) : 'none');
await b.close();
process.exit(r.stuck ? 1 : 0);
