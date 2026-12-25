// Experiment harness: open the game, reach a named state, optionally run some JS in
// the page, then screenshot. Lets a render question be answered by A/B instead of
// by reading shader code and hoping.
//
//   node artifacts/probe.mjs --state combat --out a.png --eval "__game.grade.enabled=false"
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const args = process.argv.slice(2);
const get = (k, d = null) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : d;
};

const url = get('url', (process.env.CINZA_URL || 'http://127.0.0.1:5188'));
const state = get('state', 'active-play');
const out = get('out', 'artifacts/probe.png');
const js = get('eval', null);
const afterFile = get('after-file', null);
const after = afterFile ? fs.readFileSync(afterFile, 'utf8') : get('after', null);
const wait = Number(get('wait', '0'));

// channel:'chromium' — the default headless shell ships no GPU backend and silently
// falls back to SwiftShader, which makes every frame-time number meaningless.
const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(url, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('canvas', { state: 'visible' });
await page.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 20000 });

if (js) await page.evaluate((code) => eval(code), js);
await page.evaluate(async (s) => window.__THREE_GAME_TEST_HOOKS__.setState(s), state);
if (after) await page.evaluate((code) => eval(code), after);
if (wait) await page.waitForTimeout(wait);
await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(true));
await page.waitForTimeout(250);

const probe = await page.evaluate(() => ({
  diag: window.__THREE_GAME_DIAGNOSTICS__.state,
  render: (() => { const r = window.__THREE_GAME_DIAGNOSTICS__.renderer; return { calls: r.calls, tris: r.triangles, geo: r.geometries, tex: r.textures, programs: r.programs }; })(),
  probe: window.__probeResult ?? null,
}));

await page.locator('canvas').first().screenshot({ path: out });
console.log(JSON.stringify({ out, errors, ...probe }, null, 2));
await browser.close();
