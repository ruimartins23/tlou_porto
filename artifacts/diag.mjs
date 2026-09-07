import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 30000 });
await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));

await p.keyboard.down('KeyC');
await p.waitForTimeout(500);
console.log('crouch:', JSON.stringify(await p.evaluate(() => {
  const g = window.__game;
  return { keyC: !!g.player.keys['KeyC'], canControl: g.player.canControl,
    grounded: g.player.grounded, crouching: g.player.crouching, focusing: g.player.focusing };
})));
await p.keyboard.up('KeyC');

console.log('patrol:', JSON.stringify(await p.evaluate(async () => {
  const g = window.__game;
  const sample = g.enemies.filter((e) => !e.dead).slice(0, 12);
  sample.forEach((e) => e.setActive(true));
  const near = sample.map((e) => +e.group.position.distanceTo(g.player.position).toFixed(1));
  const start = sample.map((e) => e.group.position.clone());
  const t0 = performance.now();
  while (performance.now() - t0 < 4000) await new Promise((r) => requestAnimationFrame(r));
  return { dist: near, states: sample.map((e) => e.state),
    active: sample.map((e) => e.active),
    moved: sample.map((e, i) => +e.group.position.distanceTo(start[i]).toFixed(2)) };
}), null, 1));
await b.close();
