import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 30000 });
await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));
console.log(JSON.stringify(await p.evaluate(async () => {
  const g = window.__game;
  g.enemies.forEach((e) => e.setActive(false));
  g.story.setStage(7);
  const it = g.story.interactables.find((x) => x.id === 'note3');
  const a = it.pos;
  const insideAnchor = g.world.insideSolid(a.x, a.y + 0.9, a.z);
  // approach from each side and see how close the player can actually stand
  const tries = [];
  for (const [dx, dz] of [[0,0],[2,0],[-2,0],[0,2],[0,-2],[3,3],[-3,-3]]) {
    g.player.teleport(a.x + dx, a.y, a.z + dz, 0);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const pp = g.player.position;
    tries.push({ from: [dx, dz], landed: [+pp.x.toFixed(2), +pp.z.toFixed(2)],
      d: +Math.hypot(pp.x - a.x, pp.z - a.z).toFixed(2) });
  }
  return { anchor: [a.x, +a.y.toFixed(2), a.z], insideAnchor,
    closest: Math.min(...tries.map((t) => t.d)), needed: it.radius + 0.6, tries };
}), null, 1));
await b.close();
