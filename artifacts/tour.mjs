// Walk the whole city and photograph it. Six vantage points is not a play-through, and
// the districts nobody has looked at are exactly where defects survive.
import { chromium } from '@playwright/test';

const STOPS = [
  // id,            x,     y,   z,     yaw,   pitch, stage
  ['shelter',      -54,    0,   9,     2.10, -0.04, 0],
  ['quay-east',    -24,    0,  18,     1.60, -0.02, 1],
  ['quay-west',    -70,    0,  14,     4.60, -0.02, 1],
  ['praca',          8,    0,   8,     3.10, -0.02, 1],
  ['sao-joao',      11,    6, -40,     0.05, -0.02, 1],
  ['largo',          2,   12, -72,     0.10, -0.03, 2],
  ['flores-foot',   26,   15, -96,     0.05, -0.02, 3],
  ['flores-top',    27,   19,-110,     0.05, -0.02, 3],
  ['almeida',       60,   22,-124,     4.60, -0.02, 4],
  ['sao-bento',     70,   22,-130,     1.55, -0.02, 4],
  ['sao-bento-2',   80,   22,-120,     3.10, -0.02, 4],
  ['bolhao-gate',   16,   22,-166,     3.14,  0.00, 3],
  ['bolhao-hall',   16,   22,-182,     3.14,  0.02, 3],
  ['bolhao-upper',  -8, 25.6,-186,     1.55, -0.05, 3],
  ['se-approach',   62,   28, -50,     3.20, -0.02, 5],
  ['se-front',      78,   28, -62,     4.60,  0.10, 5],
  ['codecal',      104,   15,  -8,     3.10, -0.06, 6],
  ['bridge-north', 112,    6,  22,     3.14, -0.01, 6],
  ['bridge-mid',   114,    6,  56,     3.14, -0.01, 6],
  ['bridge-south', 112,    6, 100,     3.14, -0.01, 6],
  ['gaia-bank',     92,    0, 112,     4.60, -0.02, 7],
  ['gaia-caves',    36,    0, 114,     4.60, -0.02, 7],
];

const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });

await page.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188'), { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await page.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));
await page.evaluate(() => {
  const g = window.__game;
  g.story.setStage(7);
  for (const k of ['plank', 'revolver', 'shotgun']) g.weapons.give(k, 24);
  g.enemies.forEach((e) => e.setActive(true));
});

const report = [];
for (const [id, x, y, z, yaw, pitch, stage] of STOPS) {
  const info = await page.evaluate(async ([id, x, y, z, yaw, pitch, stage]) => {
    const g = window.__game;
    if (g.story.stage !== stage) g.story.setStage(stage);
    const gy = g.world.groundAt(x, z, y + 8);
    g.player.teleport(x, gy === null ? y : gy, z, yaw);
    g.player.pitch = pitch;
    await new Promise((r) => requestAnimationFrame(r));
    await new Promise((r) => setTimeout(r, 420));
    g.ui.endDialogue(); g.ui.hideAreaCard(); g.ui.prompt(null);
    await new Promise((r) => requestAnimationFrame(r));
    const p = g.player.position;
    // clearance: a stop framed into a wall photographs the wall
    const T = g.THREE;
    const rc = new T.Raycaster(g.camera.position.clone(), g.player.forward(), 0.2, 60);
    rc.camera = g.camera;
    const inCam = (o) => { let q = o; while (q) { if (q === g.camera) return true; q = q.parent; } return false; };
    const hit = rc.intersectObjects(g.scene.children, true)
      .filter((h) => h.object.isMesh && h.object.visible && !inCam(h.object))[0];
    return {
      groundFound: gy !== null,
      landedY: +p.y.toFixed(2), askedY: y,
      drift: +Math.hypot(p.x - x, p.z - z).toFixed(2),   // pushed out of geometry?
      insideSolid: g.world.insideSolid(p.x, p.y - 0.8, p.z),
      clearance: hit ? +hit.distance.toFixed(1) : 60,
      calls: window.__THREE_GAME_DIAGNOSTICS__.renderer.calls,
    };
  }, [id, x, y, z, yaw, pitch, stage]);
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(true));
  await page.waitForTimeout(140);
  await page.locator('canvas').first().screenshot({ path: `artifacts/tour/${id}.png` });
  await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));
  report.push({ id, ...info });
}

const flags = report.filter((r) => !r.groundFound || r.insideSolid || r.drift > 2 || r.clearance < 2.5);
console.log(report.map((r) =>
  `${r.id.padEnd(14)} y=${String(r.landedY).padStart(6)} drift=${String(r.drift).padStart(5)} ` +
  `clear=${String(r.clearance).padStart(5)}m calls=${String(r.calls).padStart(5)}` +
  `${r.groundFound ? '' : '  NO-GROUND'}${r.insideSolid ? '  INSIDE-SOLID' : ''}`).join('\n'));
console.log(`\n${report.length} stops, ${flags.length} flagged, ${errors.length} console/page errors`);
if (errors.length) console.log(errors.slice(0, 5).join('\n'));
await browser.close();
