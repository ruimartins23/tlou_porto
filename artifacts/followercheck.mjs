// Beatriz is with you for the whole game. If she gets stuck, sinks into the ground, or
// stands in a doorway you need, that is forty minutes of friction nobody tested for.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188'), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));

const r = await p.evaluate(async () => {
  const g = window.__game;
  g.enemies.forEach((e) => e.setActive(false));
  g.follower.setActive(true, g.player.position.clone());
  const ROUTE = [
    [-52, 9.4, 32], [-14, 9.2, -13], [-60, 24, -120], [-141, 44.7, -269], [-93, 34, -214], [22, 53.4, -410], [52, 46.2, -307],
    [166, 55.7, -542], [219, 57.8, -536], [146, 70, -640], [264, 78.8, -933], [470, 79.8, -905], [440, 77.8, -600], [-126, 84, -541],
    [108, 76, -226], [120, 76, -222], [262, 62, -60], [297, 61.24, 82], [320, 61.24, 182], [333, 59.6, 327], [-57, 3.5, 439],
  ];
  const bad = { buried: 0, sunk: 0, adrift: 0, blocked: 0 };
  const worst = { dist: 0, sink: 0 };
  const samples = [];
  for (const [x, y, z] of ROUTE) {
    g.player.teleport(x, g.world.groundNear(x, z, y, 8, 14) ?? y, z, 0); g.story.update = () => {};
    const t0 = performance.now();
    while (performance.now() - t0 < 3600) await new Promise((r2) => requestAnimationFrame(r2));
    const f = g.follower.group.position;
    const pp = g.player.position;
    const d = Math.hypot(f.x - pp.x, f.z - pp.z);
    // her floor is the one nearest her feet, not the topmost
    const gy = g.world.groundNear(f.x, f.z, f.y);
    const sink = gy === null ? 0 : gy - f.y;          // positive means she is under the floor
    if (g.world.insideSolid(f.x, f.y + 0.9, f.z)) bad.buried++;
    if (gy === null || sink > 0.6) bad.sunk++;
    if (d > 12) bad.adrift++;
    // standing directly in the player's face is friction, not a crash
    if (d < 0.65) bad.blocked++;
    worst.dist = Math.max(worst.dist, +d.toFixed(2));
    worst.sink = Math.max(worst.sink, +sink.toFixed(2));
    const buried = g.world.insideSolid(f.x, f.y + 0.9, f.z);
    samples.push({ at: `${x},${z}`, d: +d.toFixed(1), sink: +sink.toFixed(2),
      ...(buried ? { BURIED: [f.x, f.y, f.z].map((v) => +v.toFixed(1)) } : {}) });
  }
  return { stops: ROUTE.length, bad, worst, samples };
});

const results = [];
const check = (n, pass, d) => results.push({ n, pass, d });
check('the follower never ends up inside geometry', r.bad.buried === 0, `${r.bad.buried} of ${r.stops} stops`);
check('the follower stays on top of the floor', r.bad.sunk === 0,
  `${r.bad.sunk} sunk, worst ${r.worst.sink}m below the floor`);
check('the follower keeps up', r.bad.adrift === 0, `${r.bad.adrift} adrift, worst gap ${r.worst.dist}m`);
check('the follower does not stand in your face', r.bad.blocked === 0, `${r.bad.blocked} of ${r.stops} stops`);
check('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | ') || 'none');
for (const c of results) console.log(`${c.pass ? 'PASS' : 'FAIL'}  ${c.n.padEnd(44)} ${c.d}`);
const failed = results.filter((c) => !c.pass);
if (failed.length) console.log('\nsamples:', JSON.stringify(r.samples));
console.log(`\n${results.length - failed.length}/${results.length} follower checks passed`);
await b.close();
process.exit(failed.length ? 1 : 0);
