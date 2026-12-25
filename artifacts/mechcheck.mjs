// Systems nothing has exercised: Corvo gunfire, listen mode, eco hearing, molotov fire,
// checkpoint respawn. Report what each actually does.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188'), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('combat'));
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));
const r = await p.evaluate(async () => {
  const g = window.__game, T = g.THREE;
  const frame = () => new Promise((r2) => requestAnimationFrame(r2));
  const wait = async (ms) => { const t0 = performance.now(); while (performance.now() - t0 < ms) await frame(); };
  const out = {};
  g.enemies.forEach((e) => e.setActive(false));

  // --- Corvo: does it shoot, from what range, how often, how hard --------------
  {
    g.player.health = 1e6;
    const c = g.enemies.find((e) => e.type === 'corvo' && !e.dead);
    c.setActive(true); c.hp = 1e6;
    c.group.position.set(-168, 85, -555);
    g.player.teleport(-168, 85, -543, 0); await wait(3000); c.group.position.set(-168, 85, -555);   // 12m away, facing it
    c.suspicion = 1; c.state = 'chase'; c.lastSeenT = 0;
    let hp0 = g.player.health, shots = 0, dmg = 0, minD = 99;
    const t0 = performance.now();
    while (performance.now() - t0 < 6000) {
      await frame();
      c.suspicion = 1;
      minD = Math.min(minD, c.group.position.distanceTo(g.player.position));
      if (g.player.health < hp0) { shots++; dmg += hp0 - g.player.health; hp0 = g.player.health; }
    }
    out.corvo = { shots, dmgTotal: Math.round(dmg), closest: +minD.toFixed(1), state: c.state,
      cover: !!c.cover, crouch: +(c.crouch || 0).toFixed(2) };
    c.setActive(false);
  }

  // --- eco: blind, hears. Walk vs crouch vs run beside it --------------------------
  {
    const e = g.enemies.find((x) => x.type === 'eco' && !x.dead);
    const trial = async (mode) => {
      e.setActive(true); e.suspicion = 0; e.state = 'patrol'; e.stunT = 0;
      e.group.position.set(-168, 85, -554);
      g.player.teleport(-168, 85, -548, 0);      // 6m away
      g.player.keys = {};
      if (mode === 'run') { g.player.keys.ShiftLeft = true; g.player.keys.KeyW = true; }
      if (mode === 'walk') g.player.keys.KeyW = true;
      if (mode === 'crouch') { g.player.keys.KeyC = true; g.player.keys.KeyW = true; }
      await wait(1500);
      g.player.keys = {};
      const s = { suspicion: +e.suspicion.toFixed(2), state: e.state };
      e.setActive(false);
      return s;
    };
    out.eco = { still: await trial('still'), crouch: await trial('crouch'),
      walk: await trial('walk'), run: await trial('run') };
  }

  // --- listen mode reveals through walls -----------------------------------------
  {
    g.player.teleport(-168, 85, -548, 0);
    const near = g.enemies.filter((x) => !x.dead).slice(0, 3);
    near.forEach((x, i) => { x.setActive(true); x.group.position.set(-168 + i * 3, 85, -560); });
    window.__forceListen = true;
    await wait(600);
    const ghosts = near.map((x) => !!(x.ghost && x.ghost.visible));
    const grade = g.engine.u.listen.value;
    window.__forceListen = false;
    await wait(400);
    const ghostsAfter = near.map((x) => !!(x.ghost && x.ghost.visible));
    out.listen = { revealed: ghosts, gradeWhileListening: +grade.toFixed(2), clearedAfter: ghostsAfter };
    near.forEach((x) => x.setActive(false));
  }

  // --- molotov: does the fire hurt an enemy standing in it -----------------------
  {
    const e = g.enemies.find((x) => x.type === 'errante' && !x.dead);
    e.setActive(true); e.hp = 500; e.stunT = 60;
    e.group.position.set(-168, 85, -554);
    g.player.teleport(-168, 85, -548, 0);
    g.player.molotovs = 1;
    g.player.pitch = -0.2;
    const threw = g.player.throwMolotov(g.scene);
    await wait(3500);
    out.molotov = { threw, fires: g.player.fires.length, enemyHp: Math.round(e.hp),
      burned: e.hp < 500, fireAt: g.player.fires[0] ? [+g.player.fires[0].pos.x.toFixed(1), +g.player.fires[0].pos.z.toFixed(1)] : null,
      enemyAt: [+e.group.position.x.toFixed(1), +e.group.position.z.toFixed(1)] };
    e.setActive(false);
  }

  // --- checkpoint respawn puts you somewhere sane -------------------------------
  {
    g.story.setCheckpoint(new T.Vector3(108.5, 76, -226), Math.PI, 5);
    g.player.teleport(-168, 85, -540, 0);
    g.player.takeDamage(1e9);
    await wait(1500);
    const dead = window.__THREE_GAME_DIAGNOSTICS__.state.dead;
    document.getElementById('btn-respawn').click();
    await wait(800);
    const pp = g.player.position;
    out.respawn = { died: dead, at: [+pp.x.toFixed(1), +pp.y.toFixed(1), +pp.z.toFixed(1)],
      hp: g.player.health, onGround: g.world.groundAt(pp.x, pp.z, pp.y + 2) !== null,
      inWall: g.world.insideSolid(pp.x, pp.y - 0.8, pp.z), alive: !window.__THREE_GAME_DIAGNOSTICS__.state.dead };
  }
  return out;
});
console.log(JSON.stringify(r, null, 1));
console.log('errors:', errors.length ? errors.slice(0, 4) : 'none');
await b.close();
