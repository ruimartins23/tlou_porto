import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 30000 });
await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));
console.log(JSON.stringify(await p.evaluate(async () => {
  const g = window.__game;
  const D = () => window.__THREE_GAME_DIAGNOSTICS__.state;
  const trace = [];
  g.weapons.onHit(true, false);
  trace.push({ tag: 'right after onHit', hitstop: D().hitstop, simT: D().simT });
  for (let i = 0; i < 6; i++) {
    await new Promise((r) => requestAnimationFrame(r));
    trace.push({ tag: 'frame ' + i, hitstop: D().hitstop, simT: D().simT });
  }
  // enemy punch
  const e = g.enemies.find((x) => !x.dead);
  e.setActive(true);
  const pt = [];
  e.takeHit(1, new g.THREE.Vector3(0, 0, 1), {});
  pt.push({ f: 'set', punch: e.hitPunch, sx: +e.group.scale.x.toFixed(3), state: e.state, active: e.active, dead: e.dead });
  for (let i = 0; i < 5; i++) {
    await new Promise((r) => requestAnimationFrame(r));
    pt.push({ f: i, punch: +e.hitPunch.toFixed(3), sx: +e.group.scale.x.toFixed(3), stun: +e.stunT.toFixed(2) });
  }
  return { trace, pt, dist: +e.group.position.distanceTo(g.player.position).toFixed(1) };
}), null, 1));
await b.close();
