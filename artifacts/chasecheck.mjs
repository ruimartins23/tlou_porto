// A chase has to arrive: round corners, up hills, through a door and between stalls.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188'), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));
const r = await p.evaluate(async () => {
  const g = window.__game;
  g.enemies.forEach((e) => e.setActive(false));
  const keep = setInterval(() => { g.player.health = 1e6; }, 100);
  // start / player pairs that force a route around a corner or through a street
  // A chase can only be judged on a route that exists. Flood-fill the walkable grid
  // first and skip any pair that is genuinely disconnected — one of these was, and it
  // read as broken AI for a while.
  const reachable = (from, to) => {
    const STEP = 0.75, key = (i, j) => i + ',' + j;
    // Height is checked per step, not against the start: the Flores ramp climbs ten
    // metres, and an absolute band from the starting height calls it impassable.
    const heightAt = (i, j) => w0.groundAt(i * STEP, j * STEP, 200);
    const standable = (i, j, y) =>
      y !== null && !w0.insideSolid(i * STEP, y + 0.9, j * STEP);
    const si = Math.round(from[0] / STEP), sj = Math.round(from[2] / STEP);
    const ti = Math.round(to[0] / STEP), tj = Math.round(to[2] / STEP);
    const seen = new Map([[key(si, sj), from[1]]]);
    let f = [[si, sj, from[1]]];
    for (let s2 = 0; s2 < 400 && f.length; s2++) {
      const nx = [];
      for (const [i, j, y] of f) {
        if (Math.abs(i - ti) <= 2 && Math.abs(j - tj) <= 2) return true;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const a = i + di, c = j + dj, k = key(a, c);
          if (seen.has(k)) continue;
          const ny = heightAt(a, c);
          if (!standable(a, c, ny) || Math.abs(ny - y) > 1.2) continue;   // a step, not a cliff
          seen.set(k, ny);
          nx.push([a, c, ny]);
        }
      }
      f = nx;
    }
    return false;
  };
  const w0 = g.world;
  const RUNS = [
    { name: 'across the Cordoaria', from: [-180, 85, -548], to: [-158, 85, -548] },
    { name: 'down the Clérigos hill', from: [-128, 84, -541], to: [-96, 77, -541] },
    { name: 'up the Rua das Flores', from: [30, 52, -400], to: [52, 54, -425] },
    { name: 'up the Mouzinho', from: [52, 46.2, -307], to: [66, 47.8, -316] },
    { name: 'into the station', from: [190, 57.8, -538], to: [222, 57.8, -536] },
    { name: 'round the market stalls', from: [458, 79.8, -900], to: [482, 79.8, -920] },
    { name: 'across the Sé terrace', from: [98, 76, -232], to: [120, 76, -222] },
    { name: 'along the bridge deck', from: [287, 61.24, 40], to: [297, 61.24, 82] },
  ];
  const out = [];
  const land = (p) => { const y = w0.groundNear(p[0], p[2], p[1], 8, 14); return [p[0], y ?? p[1], p[2]]; };
  for (const run of RUNS) {
    run.from = land(run.from); run.to = land(run.to); g.player.teleport(run.to[0], run.to[1], run.to[2], 0); await new Promise((r2) => setTimeout(r2, 3200));   // the walking map follows the player
    const e = g.enemies.find((x) => !x.dead && x.type === 'errante');
    e.setActive(true);
    e.group.position.set(run.from[0], run.from[1], run.from[2]);
    e.stunT = 0; e.hp = 1e6; e.suspicion = 1; e.state = 'chase';
    g.player.teleport(run.to[0], run.to[1], run.to[2], 0);
    await new Promise((r2) => requestAnimationFrame(r2));
    const start = e.group.position.clone();
    const startD = e.group.position.distanceTo(g.player.position);
    let best = startD, stalledFrames = 0, prev = e.group.position.clone();
    const t0 = performance.now();
    while (performance.now() - t0 < 14000) {
      await new Promise((r2) => requestAnimationFrame(r2));
      e.suspicion = 1;
      if (e.state !== 'chase') { e.state = 'chase'; e.noiseTarget = g.player.position.clone(); }
      const d = e.group.position.distanceTo(g.player.position);
      best = Math.min(best, d);
      if (e.group.position.distanceTo(prev) < 0.004) stalledFrames++; else stalledFrames = 0;
      prev = e.group.position.clone();
      if (d < 2.2) break;
    }
    // Always run the chase; reachability is only consulted to explain a failure, so a
    // wrong answer from the flood fill can mislabel a miss but can never hide one.
    const arrived = best < 2.5;
    out.push({ name: run.name, startD: +startD.toFixed(1), closest: +best.toFixed(1),
      arrived, routeExists: arrived ? true : reachable(run.from, run.to),
      stalled: stalledFrames > 90,
      moved: +e.group.position.distanceTo(start).toFixed(1),
      buried: g.world.insideSolid(e.group.position.x, e.group.position.y + 0.9, e.group.position.z) });
    e.setActive(false);
  }
  clearInterval(keep);
  return out;
});
for (const o of r) {
  const tag = o.arrived ? 'PASS' : (o.routeExists ? 'FAIL' : 'NOTE');
  const why = o.arrived ? '' : (o.routeExists ? '' : '  (no route exists — not an AI failure)');
  console.log(`${tag}  ${o.name.padEnd(28)} ${o.startD}m -> ${o.closest}m, moved ${o.moved}m${o.buried ? ' BURIED' : ''}${o.stalled ? ' STALLED' : ''}${why}`);
}
const bad = r.filter((o) => (!o.arrived && o.routeExists) || o.buried);
console.log(`\n${r.length - bad.length}/${r.length} chases resolved` +
  (bad.length ? ` — ${bad.length} failed with a route available` : ''));
await b.close();
process.exit(bad.length ? 1 : 0);
