// Visual regression over the states worth protecting. The game's own test hooks make
// this possible: setState reaches a named state, setPausedForScreenshot stops the
// simulation dead while rendering continues, and seed() makes randomness repeat — so
// two runs of the same state are the same frame, not two frames of a live scene.
import { test, expect } from '@playwright/test';
import { PNG } from 'pngjs';

const SEED = 7;

// Pixel diffing alone does not catch a global lighting or material regression: a change
// that shifts every pixel by less than the per-pixel threshold moves no pixel far enough
// to count, so the diff stays empty while the frame is visibly wrong. (Dropping the
// ambient fill from 1.25 to 0.4 — the exact class of bug this game shipped with — passed
// a 0.25-threshold baseline.) So each state also asserts the measured character of the
// frame, which is what a lighting change actually moves.
function frameMetrics(buffer) {
  const png = PNG.sync.read(buffer);
  const { width: w, height: h, data } = png;
  let sum = 0, n = 0;
  const lum = new Float64Array(w * h);
  const buckets = new Map();
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    lum[p] = l; sum += l; n++;
    const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
    buckets.set(key, (buckets.get(key) || 0) + 1);
  }
  // edge density: fraction of pixels with a strong neighbour gradient — the detail signal
  let edges = 0, tested = 0;
  for (let y = 1; y < h - 1; y += 2) {
    for (let x = 1; x < w - 1; x += 2) {
      const p = y * w + x;
      const gx = Math.abs(lum[p + 1] - lum[p - 1]);
      const gy = Math.abs(lum[p + w] - lum[p - w]);
      if (gx + gy > 28) edges++;
      tested++;
    }
  }
  const dominant = Math.max(...buckets.values()) / n;
  return {
    luminance: +(sum / n).toFixed(1),
    edgeDensity: +(edges / tested).toFixed(3),
    dominantShare: +dominant.toFixed(3),
    colourBuckets: buckets.size,
  };
}

// Two to five high-value states, plus the screens where layout regressions hide.
// Bands are set around the measured value with enough room for antialiasing and post
// variation, and tight enough that a lighting, material or texture regression breaks them.
const STATES = [
  { name: 'active-play', why: 'street level: cobbles, facades, HUD, weapon',
    lum: [74, 104], edge: [0.112, 0.196] },
  { name: 'combat', why: 'the Se in open light — granite, long shadows',
    lum: [64, 88], edge: [0.050, 0.092] },
  { name: 'bolhao', why: 'the densest interior in the game',
    lum: [70, 98], edge: [0.106, 0.186] },
  { name: 'bridge', why: 'silhouettes, deck, the herd',
    lum: [82, 111], edge: [0.058, 0.100] },
  { name: 'figures', why: 'all three enemy types close, in gameplay lighting',
    lum: [108, 146], edge: [0.068, 0.122] },
  { name: 'pause', why: 'overlay layout and the frozen frame behind it' },
  { name: 'settings', why: 'the longest text in the game; groups, switch, sliders' },
];

async function settle(page, state) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('canvas', { state: 'visible' });
  await page.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40_000 });
  const gpu = await page.evaluate(() => {
    const c = document.querySelector('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    const d = gl && gl.getExtension('WEBGL_debug_renderer_info');
    return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : '?';
  });
  expect(gpu, 'baselines taken on SwiftShader would not match a real GPU')
    .not.toMatch(/swiftshader|llvmpipe|software/i);

  await page.evaluate(async (s) => {
    const h = window.__THREE_GAME_TEST_HOOKS__;
    await h.seed(s);
    await h.setReducedMotion(true);   // no bob, no shake, no grain
    await h.hideDebugUi();
  }, SEED);
  // whoever feels like saying something in passing: voicecheck listens to that, and here it would come and go
  await page.addStyleTag({ content: '#caption { visibility: hidden !important; }' });
  // frozen in the same breath: left to run, everyone walks on by however long the wire takes
  const ack = await page.evaluate(async (n) => { const h = window.__THREE_GAME_TEST_HOOKS__, r = await h.setState(n); h.setPausedForScreenshot(true); h.compose(); return r; }, state);
  expect(ack).toEqual({ state });
  await page.waitForTimeout(1200);    // let the fonts settle, and the frozen frame gather: it is made of the last few dozen
}

for (const { name, why, lum, edge } of STATES) {
  test(`${name} — ${why}`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
    await settle(page, name);
    // WebGL antialiasing and post-processing vary a little between runs; the threshold
    // is loose enough to absorb that and tight enough that a missing texture, a broken
    // layout or a black frame still fails.
    const shot = page.locator('canvas').first();
    await expect(shot).toHaveScreenshot(`${name}.png`, {
      // tight: a uniform lighting shift moves every pixel a little and no pixel a lot,
      // so a loose per-pixel threshold sees nothing. 0.03 still absorbs WebGL AA noise.
      maxDiffPixelRatio: 0.010,
      threshold: 0.03,
    });
    if (lum) {
      const m = frameMetrics(await shot.screenshot());
      expect.soft(m.luminance, `luminance out of band for ${name}: ${JSON.stringify(m)}`)
        .toBeGreaterThanOrEqual(lum[0]);
      expect.soft(m.luminance, `luminance out of band for ${name}: ${JSON.stringify(m)}`)
        .toBeLessThanOrEqual(lum[1]);
      expect.soft(m.edgeDensity, `edge density out of band for ${name}: ${JSON.stringify(m)}`)
        .toBeGreaterThanOrEqual(edge[0]);
      expect.soft(m.edgeDensity, `edge density out of band for ${name}: ${JSON.stringify(m)}`)
        .toBeLessThanOrEqual(edge[1]);
      expect.soft(m.dominantShare, `one colour dominates ${name}: ${JSON.stringify(m)}`)
        .toBeLessThan(0.42);
    }
    expect(errors, errors.join('\n')).toHaveLength(0);
  });
}

test('the shipping build exposes no test hooks', async ({ page }) => {
  test.skip(!process.env.CINZA_PROD_URL, 'set CINZA_PROD_URL to check the production build');
  await page.goto(process.env.CINZA_PROD_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('canvas', { state: 'visible' });
  await page.waitForTimeout(6000);
  const exposed = await page.evaluate(() => ({
    game: !!window.__game, hooks: !!window.__THREE_GAME_TEST_HOOKS__,
    diag: !!window.__THREE_GAME_DIAGNOSTICS__, settings: !!window.__settings,
  }));
  expect(exposed).toEqual({ game: false, hooks: false, diag: false, settings: false });
});
