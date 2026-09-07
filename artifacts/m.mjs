import { chromium } from '@playwright/test';
import { PNG } from 'pngjs';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
for (const st of ['active-play','combat','bolhao']) {
  await p.evaluate(async (s) => { const h = window.__THREE_GAME_TEST_HOOKS__;
    await h.seed(7); await h.setReducedMotion(true); await h.setState(s);
    h.setPausedForScreenshot(true); }, st);
  await p.waitForTimeout(400);
  const png = PNG.sync.read(await p.locator('canvas').first().screenshot());
  let sum=0,n=0; const d=png.data;
  for (let i=0;i<d.length;i+=4){ sum += 0.299*d[i]+0.587*d[i+1]+0.114*d[i+2]; n++; }
  console.log(st, 'luminance', (sum/n).toFixed(1));
  await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));
}
await b.close();
