// An infected under the Bolhão gallery snapped up onto it and fought from overhead.
// Put bodies under every raised floor and require them to stay on the street.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188'), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('bolhao'));
const r = await p.evaluate(async () => {
  const g = window.__game, T = g.THREE;
  let alone = null;      // the city wakes whoever is near: only the body under test may be up
  const frames = (n) => new Promise((res) => { let k = n; const s = () => { if (alone) for (const q of g.enemies) if (q !== alone && q.active) q.setActive(false); if (k-- <= 0) res(); else requestAnimationFrame(s); }; s(); });
  // places with a walkable floor above the street: [x, z, streetY, name]
  const W = g.world; g.story.update = () => {};
  const spots = [[452, -916, 79.8, 83.4, 'under the Bolhão gallery'], [450, -906, 79.8, 83.4, 'further along the gallery']];
  const out = [];
  for (const [x, z, sy, hy, name] of spots) {
    // every walkable floor at this column, top-down
    const top = W.groundNear(x, z, hy, 1.2, 2.5), low = W.groundNear(x, z, sy ?? hy - 10, 1.5, 60), floors = [top, low].filter((v) => v !== null).map((v) => +v.toFixed(2));
    if (floors.length < 2 || floors[0] - floors[1] < 2) { out.push({ name, floors, skipped: 'no raised floor here' }); continue; }
    const street = floors[1];
    g.player.teleport(x + 2.5, street, z, 0); await frames(200);
    // only the body under test may be awake: any other errante would walk up at street
    // level and land the hit this check blames on the one overhead
    g.enemies.forEach((en) => en.setActive(false));
    const e = g.enemies.find((en) => !en.dead && en.type === 'errante');
    alone = e; e.setActive(true); e.state = 'chase';
    e.group.position.set(x, street + 0.05, z);
    g.follower.teleportTo(new T.Vector3(x - 1.5, street + 0.05, z));
    await frames(90);
    const ey = e.group.position.y, fy = g.follower.group.position.y;
    // an attack must not land from a floor above either: raise the enemy and count hits
    e.group.position.set(x, floors[0], z);
    const hp0 = g.player.health; g.player.health = 100;
    await frames(180);
    out.push({ name, floors, enemyY: +ey.toFixed(2), followerY: +fy.toFixed(2), enemyStayedDown: Math.abs(ey - street) < 0.6, followerStayedDown: Math.abs(fy - street) < 0.6,
      raisedEnemyDamage: 100 - g.player.health, raisedEnemyYAfter: +e.group.position.y.toFixed(2) });
    g.player.health = hp0;
  }
  return out;
});
let fail = 0;
for (const s of r) {
  if (s.skipped) { console.log(`SKIP  ${s.name}: ${s.skipped} (floors ${s.floors})`); continue; }
  const ok = s.enemyStayedDown && s.followerStayedDown && s.raisedEnemyDamage === 0;
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${s.name.padEnd(36)} floors ${JSON.stringify(s.floors)} enemy ${s.enemyY} follower ${s.followerY}; raised enemy dealt ${s.raisedEnemyDamage}, settled at ${s.raisedEnemyYAfter}`);
}
console.log(`\n${r.length - fail}/${r.length} raised-floor checks passed; errors: ${errors.length ? errors.join(' | ') : 'none'}`);
await b.close();
process.exit(fail || r.every((s) => s.skipped) ? 1 : 0);
