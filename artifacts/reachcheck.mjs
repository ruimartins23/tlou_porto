// Every interactable must be readable: the player has to be able to stand inside its
// prompt radius. Burial checks at prop height miss the ones tucked under geometry.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 30000 });
await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));
const r = await p.evaluate(async () => {
  const g = window.__game;
  g.enemies.forEach((e) => e.setActive(false));
  g.story.setStage(7);
  const bad = [];
  let n = 0;
  for (const it of g.story.interactables) {
    if (!it.pos || !it.when()) continue;
    n++;
    // walk in from the outside so collision resolves the way it would in play
    const a = it.pos;
    let best = Infinity;
    for (const [dx, dz] of [[0,0],[1.5,0],[-1.5,0],[0,1.5],[0,-1.5]]) {
      g.player.teleport(a.x + dx, a.y, a.z + dz, 0);
      await new Promise((r2) => requestAnimationFrame(() => requestAnimationFrame(r2)));
      const pp = g.player.position;
      best = Math.min(best, Math.hypot(pp.x - a.x, pp.z - a.z));
    }
    if (best > it.radius + 0.6) bad.push({ id: it.id, closest: +best.toFixed(2), need: it.radius + 0.6 });
  }
  return { n, bad };
});
console.log(`${r.n - r.bad.length}/${r.n} interactables reachable`);
if (r.bad.length) console.log('UNREACHABLE:', JSON.stringify(r.bad, null, 1));
await b.close();
process.exit(r.bad.length ? 1 : 0);
