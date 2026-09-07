import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const probe = async (url) => {
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e).split('\n')[0]));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); });
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('canvas', { state: 'visible', timeout: 30000 });
  await p.waitForTimeout(6000);
  const r = await p.evaluate(() => ({
    game: !!window.__game, hooks: !!window.__THREE_GAME_TEST_HOOKS__,
    diag: !!window.__THREE_GAME_DIAGNOSTICS__, settings: !!window.__settings,
    canvas: (() => { const c = document.querySelector('canvas'); return c ? [c.width, c.height] : null; })(),
  }));
  await p.close();
  return { url, ...r, errors: errs };
};
console.log(JSON.stringify(await probe('http://127.0.0.1:5199/'), null, 1));
console.log(JSON.stringify(await probe('http://127.0.0.1:5199/?qa'), null, 1));
await b.close();
