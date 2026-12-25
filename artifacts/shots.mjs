// Capture arbitrary UI states at arbitrary viewports: screens that are not gameplay
// (title, pause, settings) need their own evidence.
import { chromium } from '@playwright/test';
const args = process.argv.slice(2);
const get = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const url = get('url', (process.env.CINZA_URL || 'http://127.0.0.1:5188') + '/');
const wait = +get('wait', '6500');
const click = get('click', null);
const sizes = get('sizes', '1440x900,1024x700').split(',');
const tag = get('tag', 'shot');
const b = await chromium.launch({ channel: 'chromium' });
for (const s of sizes) {
  const [w, h] = s.split('x').map(Number);
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('canvas', { state: 'visible' });
  await p.waitForTimeout(wait);
  if (click) { for (const sel of click.split('|')) { await p.click(sel); await p.waitForTimeout(900); } }
  const out = `artifacts/${tag}-${w}x${h}.png`;
  await p.screenshot({ path: out });
  console.log(out);
  await p.close();
}
await b.close();
