// What does the frame actually cost on a Retina display? The playtest measured CPU
// milliseconds; the GPU side at 2x pixel ratio with bloom and SMAA is what a laptop
// screen sees. Measure real frames per second per pixel ratio and preset.
import { chromium } from '@playwright/test';
const browser = await chromium.launch({ channel: 'chromium', args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] });
for (const dpr of [2, 1.5, 1]) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: dpr });
  const p = await ctx.newPage();
  await p.goto('http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
  await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('combat'));
  await p.evaluate(() => { const g = window.__game; g.enemies.forEach((e) => e.setActive(false)); g.ui.endDialogue(); });
  const measure = async (label) => {
    await p.waitForTimeout(800);
    const r = await p.evaluate(async () => {
      let n = 0; const t0 = performance.now();
      await new Promise((res) => { const step = () => { if (++n >= 120) res(); else requestAnimationFrame(step); }; requestAnimationFrame(step); });
      const ms = (performance.now() - t0) / 120;
      const d = window.__THREE_GAME_DIAGNOSTICS__;
      return { frameMs: +ms.toFixed(2), fps: +(1000 / ms).toFixed(1), cpuMs: d.state.cpuMs, calls: d.renderer.calls, tris: d.renderer.triangles, px: [window.__game.renderer.domElement.width, window.__game.renderer.domElement.height] };
    });
    console.log(`dpr ${dpr} ${label.padEnd(22)} ${JSON.stringify(r)}`);
  };
  await measure('high');
  await p.evaluate(() => { window.__settings.quality = 'medium'; window.__game.applyAll?.(); document.querySelector('.qbtn[data-q="medium"]')?.click(); });
  await measure('medium');
  await p.evaluate(() => { document.querySelector('.qbtn[data-q="low"]')?.click(); });
  await measure('low');
  await p.evaluate(() => { document.querySelector('.qbtn[data-q="high"]')?.click(); });
  await ctx.close();
}
await browser.close();
