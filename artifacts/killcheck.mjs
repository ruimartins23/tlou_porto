// Can every enemy in the city actually be killed and reached? Stand a short way off on
// real ground, level, and shoot until it goes down. Anything still standing is either
// unreachable or unkillable, and both are bugs worth a name.
import { chromium } from '@playwright/test';

const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188'), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));

const r = await p.evaluate(async () => {
  const g = window.__game, P = g.player;
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  g.story.setStage(7); g.story.update = () => {};
  for (const k of ['plank', 'revolver', 'shotgun']) g.weapons.give(k, 400);
  const survivors = [];
  const byType = {};
  for (const e of g.enemies) {
    byType[e.type] = (byType[e.type] || 0) + 1;
    if (e.dead || e.cfg.boss) continue;                 // Falcão falls to his knees: that is the story's to end
    e.setActive(true);
    const ep = e.group.position;
    P.health = 1e6;
    for (const k of ['revolver', 'shotgun']) g.weapons.ammoReserve[k] = 400;
    g.weapons.switchTo('revolver');
    // a few standoffs, all level with the body — aiming down at a close target was what
    // made an earlier sweep report healthy enemies as unkillable
    for (const [ox, oz] of [[0, 2.5], [2.5, 0], [0, -2.5], [-2.5, 0], [1.6, 1.6], [-1.6, 1.6], [1.6, -1.6], [-1.6, -1.6], [0, 5], [5, 0]]) {
      if (e.dead) break;
      const gy = g.world.groundAt(ep.x + ox, ep.z + oz, ep.y + 6);
      if (gy === null) continue;
      P.teleport(ep.x + ox, gy, ep.z + oz, 0);
      await frame();
      for (let i = 0; i < 160 && !e.dead; i++) {
        if (!e.active) e.setActive(true);                 // the festival crowd sleeps until its chapter
        P.yaw = Math.atan2(-(ep.x - P.position.x), -(ep.z - P.position.z));
        P.pitch = Math.atan2(ep.y + 1.15 - P.position.y, Math.hypot(ep.x - P.position.x, ep.z - P.position.z));
        const W = g.weapons;
        if (W.ammoInMag[W.active] === 0 && W.canReload()) W.reload();
        W.fire();
        await frame();
      }
    }
    P.health = 1e6; if (!e.dead) survivors.push({ type: e.type, hp: e.hp,
      at: [ep.x, ep.y, ep.z].map((v) => +v.toFixed(1)) });
  }
  return { total: g.enemies.filter((e) => !e.cfg.boss).length, dead: g.enemies.filter((e) => e.dead).length, byType, survivors };
});

console.log(`enemies: ${JSON.stringify(r.byType)}`);
console.log(`${r.dead}/${r.total} killed`);
if (r.survivors.length) console.log('SURVIVORS: ' + JSON.stringify(r.survivors));
console.log(`errors: ${errors.length ? errors.slice(0, 2).join(' | ') : 'none'}`);
await b.close();
process.exit(r.survivors.length || errors.length ? 1 : 0);
