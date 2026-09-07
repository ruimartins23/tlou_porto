import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));
console.log(JSON.stringify(await p.evaluate(async () => {
  const g = window.__game;
  g.enemies.forEach((e) => e.setActive(false));
  g.player.health = g.player.maxHealth;
  const e = g.enemies.find((x) => x.type === 'errante' && !x.dead);
  e.setActive(true);
  const ep = e.group.position;
  g.player.teleport(ep.x, ep.y, ep.z + 1.2, 0);
  const trace = [];
  const t0 = performance.now();
  while (performance.now() - t0 < 3000) {
    await new Promise((r) => requestAnimationFrame(r));
    if (trace.length < 14 && (performance.now() - t0) > trace.length * 200) {
      trace.push({ t: Math.round(performance.now() - t0), state: e.state,
        susp: +e.suspicion.toFixed(2), windT: +e.windT.toFixed(3),
        attackT: +e.attackT.toFixed(2),
        d: +e.group.position.distanceTo(g.player.position).toFixed(2),
        range: e.cfg.attackRange, hp: Math.round(g.player.health) });
    }
  }
  return trace;
}), null, 0));
await b.close();
