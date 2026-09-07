import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium', args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));
console.log(JSON.stringify(await p.evaluate(async () => {
  const g = window.__game, a = g.audio;
  const D = () => window.__THREE_GAME_DIAGNOSTICS__.state;
  const s0 = D().simT, sp0 = a.spotT, z0 = a.zone;
  const t0 = performance.now();
  while (performance.now() - t0 < 2000) await new Promise((r) => requestAnimationFrame(r));
  return { simAdvanced: +(D().simT - s0).toFixed(3), paused: D().paused, frozen: D().frozen,
    spotBefore: sp0, spotAfter: a.spotT, spotMoved: a.spotT !== sp0,
    zoneBefore: z0, zoneAfter: a.zone, hasTick: typeof a.tick,
    bedGains: Object.fromEntries(Object.entries(a.beds).map(([k, v]) => [k, +v.gain.gain.value.toFixed(4)])),
    bedTargets: Object.fromEntries(Object.entries(a.beds).map(([k, v]) => [k, v.target])) };
}), null, 1));
await b.close();
