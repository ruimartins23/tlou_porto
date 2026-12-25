import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const run = async (label, q) => {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  await p.goto(`${process.env.CINZA_URL || 'http://127.0.0.1:5188'}/${q}`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
  await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('bolhao'));
  await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));
  const r = await p.evaluate(async () => {
    const g = window.__game;
    g.enemies.forEach((e) => e.setActive(true));
    let worstCalls = 0;
    const t0 = performance.now();
    while (performance.now() - t0 < 7000) {
      await new Promise((r2) => requestAnimationFrame(r2));
      g.player.yaw += 0.01;
      worstCalls = Math.max(worstCalls, window.__THREE_GAME_DIAGNOSTICS__.renderer.calls);
    }
    const c = window.__THREE_GAME_DIAGNOSTICS__.state.cpuMs;
    return { cpuMedian: c.median, cpuP95: c.p95, worstCalls };
  });
  console.log(`${label.padEnd(26)} CPU/frame ${String(r.cpuMedian).padEnd(5)}ms median, ${String(r.cpuP95).padEnd(5)}ms p95   worst draw calls in sweep: ${r.worstCalls}`);
  await p.close();
};
await run('unmerged scene (?nobake)', '?nobake');
await run('merged (shipping)', '');
await b.close();
