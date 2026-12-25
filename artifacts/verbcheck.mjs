// Exercise every player verb and report which ones actually work. The bugs players hit
// are affordances that quietly do nothing, not crashes.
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
  const g = window.__game, T = g.THREE;
  const frame = () => new Promise((r2) => requestAnimationFrame(r2));
  const wait = (ms) => new Promise((r2) => setTimeout(r2, ms));
  const out = {};
  const base = new T.Vector3(-168, 85, -548);

  // real ground with a real height difference 1.6m apart, off the walkable map
  g.player.teleport(110, 76, -228, 0); await wait(3500);          // stairs, kerbs and slopes round the Sé
  const nav = g.world.nav.now;
  const pair = (dy) => {
    let best = null;
    for (let n = 0; n < nav.count; n += 3) {
      const x = nav.x0 + (nav.ix[n] + 0.5) * nav.cell, z = nav.z0 + (nav.iz[n] + 0.5) * nav.cell, y = nav.y[n];
      for (const [ox, oz] of [[0, -1.5], [0, 1.5], [1.5, 0], [-1.5, 0]]) {
        const m = nav.near(x + ox, y + dy, z + oz, 0, 0.3);
        if (m < 0) continue;
        const err = Math.abs(nav.y[m] - y - dy);
        if (!best || err < best.err) best = { err, x, y, z, ex: x + ox, ey: nav.y[m], ez: z + oz };
      }
      if (best && best.err < 0.04) break;
    }
    return best;
  };

  // put a docile enemy at a chosen offset in front of the player and ask the game whether
  // the stealth affordances are offered
  const stealthAt = async (dy) => {
    g.enemies.forEach((e) => e.setActive(false));
    const e = g.enemies.find((x) => !x.dead && x.type === 'errante');
    e.setActive(true); e.suspicion = 0; e.state = 'patrol'; e.stunT = 0;
    const s = pair(dy);
    e.group.position.set(s.ex, s.ey, s.ez);
    e.group.rotation.y = Math.atan2(s.ex - s.x, s.ez - s.z);      // facing away from us
    g.player.teleport(s.x, s.y, s.z, 0);
    g.player.shivs = 2;
    await frame(); await frame();
    return { takedown: e.takedownReady(g.player.position),
      dy, footGap: +(g.player.position.y - e.group.position.y).toFixed(2) };
  };
  out.takedownFlat = await stealthAt(0);
  out.takedownStep = await stealthAt(0.4);      // enemy on a kerb
  out.takedownDown = await stealthAt(-0.4);     // enemy a step below
  out.takedownStep8 = await stealthAt(0.8);     // enemy up a full step
  out.takedownDown8 = await stealthAt(-0.8);

  // nobody left standing behind the player for the rest of this
  g.enemies.forEach((e) => e.setActive(false));

  // throwables
  g.player.teleport(base.x, base.y, base.z, 0);
  g.player.bricks = 3; g.player.molotovs = 2;
  const bricks0 = g.player.bricks;
  const threwBrick = g.player.throwBrick(g.scene);
  await wait(300);
  out.brick = { returned: threwBrick, spent: bricks0 - g.player.bricks,
    inFlight: (g.player.bricksInFlight || g.player.thrown || []).length ?? null };
  const mol0 = g.player.molotovs;
  const threwMol = g.player.throwMolotov(g.scene);
  await wait(1500);                                 // it has to land first
  out.molotov = { returned: threwMol, spent: mol0 - g.player.molotovs, fires: g.player.fires.length };

  // heal
  g.player.health = 40; g.player.bandages = 2;
  const healed = g.player.heal();
  await frame();
  out.heal = { returned: healed, health: Math.round(g.player.health), bandages: g.player.bandages };
  // and it must refuse at full health rather than wasting one
  g.player.health = g.player.maxHealth;
  const wasted = g.player.heal();
  out.healAtFull = { returned: wasted, bandages: g.player.bandages };

  // torch
  const t0 = g.player.torchOn;
  g.player.setTorch(!t0);
  await frame();
  out.torch = { toggled: g.player.torchOn !== t0, intensity: g.player.torch.intensity };
  g.player.setTorch(false);

  // weapons: switch, fire, reload
  for (const k of ['plank', 'revolver', 'shotgun']) g.weapons.give(k, 40);
  g.weapons.switchTo('revolver');
  await wait(400);
  out.switch = { active: g.weapons.active };
  g.weapons.ammoInMag.revolver = 1; g.weapons.ammoReserve.revolver = 12;
  g.weapons.cooldown = 0;
  g.weapons.fire();
  await wait(60);
  const magAfterShot = g.weapons.ammoInMag.revolver;
  g.weapons.cooldown = 0;
  const reloaded = g.weapons.reload();
  await wait(2100);
  out.reload = { magAfterShot, reloadStarted: reloaded,
    magAfterReload: g.weapons.ammoInMag.revolver, reserve: g.weapons.ammoReserve.revolver };

  // dry fire must auto-reload rather than doing nothing
  g.weapons.ammoInMag.revolver = 0; g.weapons.ammoReserve.revolver = 6;
  g.weapons.cooldown = 0; g.weapons.reloadT = 0;
  g.weapons.fire();
  await wait(2400);
  out.autoReload = { mag: g.weapons.ammoInMag.revolver, reserve: g.weapons.ammoReserve.revolver };

  // craft
  g.player.components = { rag: 4, alcohol: 4, blade: 4, scrap: 4 };
  const before = { bandages: g.player.bandages, molotovs: g.player.molotovs, shivs: g.player.shivs };
  const canAll = ['bandage', 'molotov', 'shiv'].map((id) => ({ id, can: g.player.canCraft(id) }));
  const madeAll = canAll.map(({ id }) => ({ id, made: g.player.craft ? g.player.craft(id) : null }));
  out.craft = { canAll, madeAll, before,
    after: { bandages: g.player.bandages, molotovs: g.player.molotovs, shivs: g.player.shivs } };
  return out;
});
const results = [];
const check = (name, pass, detail) => results.push({ name, pass, detail });

const td = [r.takedownFlat, r.takedownStep, r.takedownDown, r.takedownStep8, r.takedownDown8];
check('stealth takedown offered on uneven ground', td.every((t) => t.takedown),
  td.map((t) => `${t.dy >= 0 ? '+' : ''}${t.dy}m:${t.takedown ? 'yes' : 'NO'}`).join(' '));
check('brick throws and is spent', r.brick.returned && r.brick.spent === 1,
  `returned=${r.brick.returned} spent=${r.brick.spent}`);
check('molotov throws and starts a fire', r.molotov.returned && r.molotov.spent === 1 && r.molotov.fires > 0,
  `spent=${r.molotov.spent} fires=${r.molotov.fires}`);
check('bandage heals and is spent', r.heal.returned && r.heal.health > 40 && r.heal.bandages === 1,
  `40 -> ${r.heal.health}, bandages left ${r.heal.bandages}`);
check('bandage refuses at full health', r.healAtFull.returned === false && r.healAtFull.bandages === 1,
  `returned=${r.healAtFull.returned}, bandages ${r.healAtFull.bandages}`);
check('torch toggles and lights', r.torch.toggled && r.torch.intensity > 0,
  `intensity ${r.torch.intensity}`);
check('weapon switching works', r.switch.active === 'revolver', `active ${r.switch.active}`);
check('reload refills the magazine', r.reload.magAfterReload > 0,
  `mag ${r.reload.magAfterShot} -> ${r.reload.magAfterReload}, reserve ${r.reload.reserve}`);
check('firing empty auto-reloads', r.autoReload.mag > 0,
  `mag ${r.autoReload.mag}, reserve ${r.autoReload.reserve}`);
check('every recipe crafts', r.craft.madeAll.every((m) => m.made) &&
  r.craft.after.bandages > r.craft.before.bandages &&
  r.craft.after.molotovs > r.craft.before.molotovs &&
  r.craft.after.shivs > r.craft.before.shivs,
  JSON.stringify(r.craft.after));
check('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | ') || 'none');

for (const c of results) console.log(`${c.pass ? 'PASS' : 'FAIL'}  ${c.name.padEnd(42)} ${c.detail}`);
const failed = results.filter((c) => !c.pass);
console.log(`\n${results.length - failed.length}/${results.length} verb checks passed`);
await b.close();
process.exit(failed.length ? 1 : 0);
