import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
for (const cell of [56, 96, 160]) {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  await p.goto(`${process.env.CINZA_URL || 'http://127.0.0.1:5188'}/?cell=${cell}`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 30000 });
  await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('bolhao'));
  await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));
  const r = await p.evaluate(async () => {
    const g = window.__game;
    g.enemies.forEach((e) => e.setActive(true));
    // sweep the camera so culling and shader warm-up are exercised, not one static view
    const times = [];
    let last = performance.now(); const t0 = last;
    while (performance.now() - t0 < 6000) {
      await new Promise((r2) => requestAnimationFrame(r2));
      g.player.yaw += 0.012;
      const now = performance.now(); times.push(now - last); last = now;
    }
    times.sort((a, c) => a - c);
    const at = (q) => times[Math.min(times.length - 1, Math.floor(times.length * q))];
    const d = window.__THREE_GAME_DIAGNOSTICS__.renderer;
    const cpu = window.__THREE_GAME_DIAGNOSTICS__.state.cpuMs;
    return { median: +at(0.5).toFixed(2), p99: +at(0.99).toFixed(2),
      cpuMedian: cpu.median, cpuP95: cpu.p95,
      n: times.length, calls: d.calls, tris: d.triangles };
  });
  console.log(`cell=${String(cell).padEnd(4)} CPU/frame median ${String(r.cpuMedian).padEnd(5)}ms  p95 ${String(r.cpuP95).padEnd(5)}ms   (delta ${r.median}ms, vsync-capped)  calls ${r.calls}  tris ${r.tris}`);
  await p.close();
}
await b.close();
