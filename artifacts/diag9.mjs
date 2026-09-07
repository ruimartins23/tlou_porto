import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium', args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));
console.log(JSON.stringify(await p.evaluate(async () => {
  const g = window.__game, a = g.audio;
  const out = [];
  for (const [x, y, z, label] of [[-24,0,18,'quay'],[70,22,-130,'station'],[114,6,56,'bridge'],[16,22,-182,'bolhao']]) {
    g.player.teleport(x, y, z, 0);
    const t0 = performance.now();
    while (performance.now() - t0 < 1800) await new Promise((r) => requestAnimationFrame(r));
    const pp = g.player.position;
    out.push({ label, asked: [x, y, z],
      at: [+pp.x.toFixed(1), +pp.y.toFixed(2), +pp.z.toFixed(1)],
      audioZone: a.zone, diagZone: window.__THREE_GAME_DIAGNOSTICS__.state.zone });
  }
  return out;
}), null, 1));
await b.close();
