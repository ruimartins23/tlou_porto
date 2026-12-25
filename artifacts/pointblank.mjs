// Can a shot land on something standing on top of you? Test the hitscan directly with a
// controlled origin and direction: driving it through teleports brings knockback and the
// player's own collision push-out into the measurement, which is not what is under test.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188'), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(true));
const r = await p.evaluate(() => {
  const g = window.__game, T = g.THREE;
  g.enemies.forEach((e) => e.setActive(false));
  const e = g.enemies.find((x) => !x.dead && x.type === 'errante');
  e.setActive(true);
  // put it somewhere open and hold it there
  // open ground in the middle of the Largo — the Ribeira quay has the building row at
  // z=12, so an origin a couple of metres back sits inside a wall and every shot is
  // blocked before it reaches anything
  const base = new T.Vector3(2, 12, -76);
  e.group.position.copy(base);
  e.stunT = 60;
  const out = {};
  for (const wep of ['revolver', 'shotgun']) {
    g.weapons.give(wep, 200);
    g.weapons.active = wep;
    const w = g.weapons.constructor === Object ? null : null;
    const rows = [];
    for (const dist of [0.15, 0.3, 0.5, 0.8, 1.2, 2, 4, 8, 16]) {
      e.hp = 1e9;
      e.group.position.copy(base);   // each pellet knocks it back, so re-place per shot
      e.dead = false;
      // eye height, looking level, `dist` metres in front along -z
      const origin = new T.Vector3(base.x, base.y + 1.68, base.z + dist);
      const dir = new T.Vector3(0, 0, -1);
      const before = e.hp;
      const weapon = { plank: null }; // resolved inside castPellet from this.active
      for (let i = 0; i < (wep === 'shotgun' ? 8 : 1); i++) {
        g.weapons.castPellet(origin, dir.clone(), { dmg: wep === 'shotgun' ? 26 : 62,
          range: wep === 'shotgun' ? 34 : 90 });
      }
      rows.push({ dist, dmg: Math.round(before - e.hp) });
    }
    out[wep] = rows;
  }
  return out;
});
for (const [w, rows] of Object.entries(r)) {
  console.log(w.padEnd(9), rows.map((x) => `${x.dist}m:${x.dmg}`).join('  '));
}
await b.close();
