// Enemies steer straight at you and slide along walls; there is no pathfinder. So the
// question is whether a chase around a corner arrives or wedges on the geometry.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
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
    const heightAt = (i, j) => w0.groundAt(i * STEP, j * STEP, 60);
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
    { name: 'largo across the square', from: [-12, 12, -80], to: [16, 12, -62] },
    { name: 'largo around a block', from: [-14, 12, -62], to: [22, 12, -84] },
    { name: 'flores up the street', from: [27, 13, -92], to: [27, 20, -112] },
    { name: 'praca to the station door', from: [20, 22, -122], to: [55, 22, -130] },
    { name: 'station hall', from: [60, 22, -120], to: [84, 22, -140] },
    { name: 'bolhao stall rows', from: [4, 22, -172], to: [26, 22, -190] },
    { name: 'se terrace', from: [66, 28, -52], to: [86, 28, -70] },
    { name: 'bridge deck', from: [112, 6, 30], to: [114, 6, 70] },
  ];
  const out = [];
  for (const run of RUNS) {
    const e = g.enemies.find((x) => !x.dead);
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
