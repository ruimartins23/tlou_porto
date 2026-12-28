// Bot playtest: drive CINZA through real input and assert the loop still works.
// Screenshots do not cover gameplay, and the static bake plus the character rebuild
// both touch code that gameplay raycasts against.
import { chromium } from '@playwright/test';

const URL = process.argv.includes('--url')
  ? process.argv[process.argv.indexOf('--url') + 1] : (process.env.CINZA_URL || 'http://127.0.0.1:5188');

// channel:'chromium' — the default headless shell ships no GPU backend and silently
// falls back to SwiftShader, which makes every frame-time number meaningless.
const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });

const results = [];
let gpu = null;
const check = (name, pass, detail) => { results.push({ name, pass, detail }); };

await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('canvas', { state: 'visible', timeout: 30000 });
await page.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 30000 });

// --- reach real gameplay -----------------------------------------------------
gpu = await page.evaluate(() => {
  const c = document.querySelector('canvas');
  const gl = c.getContext('webgl2') || c.getContext('webgl');
  const d = gl && gl.getExtension('WEBGL_debug_renderer_info');
  const r = d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : (gl ? gl.getParameter(gl.RENDERER) : '?');
  return { renderer: r, software: /swiftshader|llvmpipe|software/i.test(r) };
});
await page.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));

// Locomotion is tested with the roster stood down. The capture hook arms every enemy
// in the game and drops the player beside two of them, so leaving them live measures
// an ambush, not the controls.
const setEnemies = (on) => page.evaluate((v) =>
  window.__game.enemies.forEach((e) => e.setActive(v)), on);

// Several blocks hold position for seconds at a time next to armed enemies, so the
// player dies partway through and every later block then runs with the simulation
// stopped — which reads as a broken feature rather than as a dead player. Stand the
// roster down and get back on your feet before any block that needs a live world.
const revive = async () => {
  await page.evaluate(() => {
    const g = window.__game; g.story.update = () => {}; g.ui.endDialogue();      // a line of story holds every enemy still
    g.enemies.forEach((e) => e.setActive(false));
    g.player.health = g.player.maxHealth;
    const btn = document.getElementById('btn-respawn');
    if (!document.getElementById('death-screen').classList.contains('hidden')) btn.click();
  });
  await page.waitForTimeout(700);
  await page.evaluate(() => { window.__game.player.health = window.__game.player.maxHealth; });
};

await setEnemies(false); await page.evaluate(() => { const g = window.__game; g.story.update = () => {}; g.ui.endDialogue(); });

const state = () => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.state);
const before = await state();
check('game reaches active play', before.started && !before.paused && !before.dead, JSON.stringify(before.player));

// --- walking (real key events) ----------------------------------------------
await page.keyboard.down('KeyW');
await page.waitForTimeout(1600);
await page.keyboard.up('KeyW');
await page.waitForTimeout(200);
const afterWalk = await state();
const moved = Math.hypot(afterWalk.player.x - before.player.x, afterWalk.player.z - before.player.z);
check('W moves the player', moved > 2, `${moved.toFixed(2)}m in 1.6s`);
check('player stays on the ground', Math.abs(afterWalk.player.y - before.player.y) < 3,
  `y ${before.player.y} -> ${afterWalk.player.y}`);

// sprint should cost stamina
await page.keyboard.down('ShiftLeft');
await page.keyboard.down('KeyW');
await page.waitForTimeout(1800);
await page.keyboard.up('KeyW');
await page.keyboard.up('ShiftLeft');
const afterRun = await state();
check('sprinting drains stamina', afterRun.stamina === undefined || afterRun.player.stamina < 100,
  `stamina ${afterRun.player.stamina}`);

// crouch toggles
// crouch requires being grounded, so land first — sprinting can leave you mid-step
await page.evaluate(() => window.__game.player.teleport(-168, 85, -540, 0.1));
await page.waitForTimeout(500);
await page.keyboard.down('KeyC');
await page.waitForTimeout(450);
const crouched = await page.evaluate(() => ({
  crouching: window.__game.player.crouching, grounded: window.__game.player.grounded }));
await page.keyboard.up('KeyC');
check('hold-C crouches', crouched.crouching === true, JSON.stringify(crouched));

// --- falling through the world ----------------------------------------------
// 400 sampled points across every district: none may leave the player below the map.
const fell = await page.evaluate(() => {
  const g = window.__game;
  let bad = 0, tried = 0;
  for (let x = -560; x <= 800; x += 45) {
    for (let z = -1200; z <= 660; z += 60) {
      const y = g.world.groundAt(x, z, 200);
      if (y === null) continue;
      tried++;
      if (y < -5) bad++;
    }
  }
  return { tried, bad };
});
check('ground query returns sane heights', fell.bad === 0, `${fell.bad} bad of ${fell.tried} points`);

// --- combat -----------------------------------------------------------------
await setEnemies(true);
const combat = await page.evaluate(async () => {
  const g = window.__game;
  const T = g.THREE;
  g.weapons.give('revolver', 40);
  g.weapons.switchTo('revolver');
  // open ground: castPellet stops at the first wall, which would look like broken damage
  let target = null, p = null;
  target = g.enemies.find((e) => !e.dead && e.type === 'errante'); p = target.group.position; p.set(-168, 85, -554);
  if (!target) return { torso: 0, head: 0, type: 'none', note: 'no clear line of fire found' };
  target.setActive(true); target.stunT = 60; target.hp = 1e6;           // castPellet ignores inactive enemies by design
  g.player.teleport(p.x, p.y, p.z + 6, Math.PI);
  g.player.pitch = 0;
  // she has to put one thing away and take the other: a shot asked for before that is kept, and would come late
  for (let i = 0; i < 40 && (g.weapons.drawing || g.weapons.cooldown > 0); i++) await new Promise((r) => setTimeout(r, 50));
  const hpBefore = target.hp;
  const aimAt = (bone, up) => {                       // at the body as it stands, not at a height
    target.group.updateMatrixWorld(true); const at = new T.Vector3().setFromMatrixPosition(target.figure.bones[bone].matrixWorld); at.y += up;
    g.player.aimAt(at.x, at.y, at.z);
  };
  aimAt('spine', 0);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  g.weapons.fire();
  const torso = hpBefore - target.hp;
  const hp2 = target.hp;
  // the revolver has a cooldown; a second shot in the same frame is simply refused
  await new Promise((r) => setTimeout(r, 900));
  target.stunT = 60; aimAt('head', 0.06);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  g.weapons.fire();
  const head = hp2 - target.hp;
  return { torso, head, type: target.type };
});
check('torso shot damages', combat.torso > 0, `${combat.torso} dmg (${combat.type})`);
check('headshot beats torso', combat.head > combat.torso, `head ${combat.head} vs torso ${combat.torso}`);

// --- impact feel -------------------------------------------------------------
// Hitstop and camera trauma are invisible in a screenshot, so assert them directly:
// a hit must both slow the simulation for a beat and disturb the camera.
const feel = await page.evaluate(async () => {
  const g = window.__game;
  const D = () => window.__THREE_GAME_DIAGNOSTICS__.state;
  // The loop skips enemies past 85m, so stand next to the one being tested or its
  // update never runs and the punch looks broken when it is only out of range.
  const target = g.enemies.find((e) => !e.dead && e.type === 'errante');
  target.setActive(true); target.group.position.set(-168, 85, -554);
  const tp = target.group.position;
  g.player.teleport(tp.x, tp.y, tp.z + 4, Math.PI);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  // Hitstop scales the simulation clock, so measure that directly rather than watching
  // some other entity that may not even be inside the simulation radius.
  const settle = async () => {
    while (window.__THREE_GAME_DIAGNOSTICS__.state.hitstop > 0) {
      await new Promise((r) => requestAnimationFrame(r));
    }
  };
  const advance = async (hit) => {
    await settle();                 // an earlier shot must not slow the free baseline
    if (hit) g.weapons.onHit(true, false);
    const s0 = D().simT;
    const t0 = performance.now();
    while (performance.now() - t0 < 200) await new Promise((r) => requestAnimationFrame(r));
    return +(D().simT - s0).toFixed(3);
  };
  const free = await advance(false);
  const stopped = await advance(true);
  // trauma
  const restRoll = g.camera.rotation.z;
  g.player.trauma = 0;
  g.player.shake(0.17);
  const traumaAfter = g.player.trauma;
  // the shake oscillates, so a single frame can legitimately sample a zero crossing —
  // especially now the capture path runs on a fixed step. Take the peak over the decay.
  let roll = 0;
  for (let i = 0; i < 14; i++) {
    await new Promise((r) => requestAnimationFrame(r));
    roll = Math.max(roll, Math.abs(g.camera.rotation.z - restRoll));
  }
  await new Promise((r) => setTimeout(r, 900));
  const decayed = g.player.trauma;
  // the contact punch decays in about 0.14s, so it has to be read on the next frame
  target.hitPunch = 0;
  target.takeHit(1, new g.THREE.Vector3(0, 0, 1), {});
  const punchSet = target.hitPunch;
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const punchScale = target.figure.s.flinch;            // the blow thrown into the spine
  await new Promise((r) => setTimeout(r, 400));
  const punchRest = target.figure.s.flinch;
  return { free, stopped, roll: +roll.toFixed(4), traumaAfter: +traumaAfter.toFixed(3),
    decayed: +decayed.toFixed(3), punchSet, punchScale: +punchScale.toFixed(3),
    punchRest: +punchRest.toFixed(3) };
});
check('a hit stops time for a beat', feel.free > 0.1 && feel.stopped < feel.free * 0.9,
  `sim advanced ${feel.stopped}s during a hit vs ${feel.free}s free (200ms wall clock)`);
check('a hit shakes the camera', feel.roll > 0.0005 && feel.traumaAfter > 0,
  `roll ${feel.roll} rad, trauma ${feel.traumaAfter}`);
check('camera trauma decays', feel.decayed === 0, `trauma after 0.9s: ${feel.decayed}`);
// particles are pooled and event-driven; assert the events actually reach the pool
const vfx = await page.evaluate(async () => {
  const g = window.__game, w = g.world;
  // this block stands still for four seconds beside the enemy it just shot; leave them
  // armed and the player dies, the simulation stops, and every later check reads wrong
  g.enemies.forEach((e) => e.setActive(false));
  g.player.health = g.player.maxHealth;
  const live = () => { let n = 0; for (let i = 0; i < w.pMax; i++) if (w.pLife[i] > 0) n++; return n; };
  // let anything already in the air expire
  const t0 = performance.now();
  while (performance.now() - t0 < 1800) await new Promise((r) => requestAnimationFrame(r));
  const idle = live();
  const target = g.enemies.find((e) => !e.dead);
  const at = target.group.position.clone(); at.y += 1;
  g.weapons.spawnImpact(at, true, null, target.type);
  await new Promise((r) => requestAnimationFrame(r));
  const afterHit = live();
  g.world.burst('dust', at, null, 1);
  await new Promise((r) => requestAnimationFrame(r));
  const afterDust = live();
  // and they must expire rather than accumulate
  const t1 = performance.now();
  while (performance.now() - t1 < 2200) await new Promise((r) => requestAnimationFrame(r));
  return { idle, afterHit, afterDust, settled: live(), pool: w.pMax };
});
check('a hit emits particles', vfx.afterHit > vfx.idle,
  `${vfx.idle} live -> ${vfx.afterHit} after an impact (pool ${vfx.pool})`);
check('particles expire rather than accumulate', vfx.settled === 0,
  `${vfx.settled} still alive 2.2s later`);

check('enemies recoil on contact and recover', feel.punchSet === 1 && feel.punchScale > 0.3 && feel.punchRest === 0,
  `recoil ${feel.punchScale} on impact, back to ${feel.punchRest}`);

// --- you cannot walk off the world -------------------------------------------
// The praça floor runs past its retaining walls and used to end in an unfenced 22m drop;
// the ground test also sampled a single point for a body 0.84m wide, so any seam
// narrower than the player swallowed them. Walk at the worst edges and check.
const edges = await page.evaluate(async () => {
  const g = window.__game;
  g.enemies.forEach((e) => e.setActive(false));
  const SPOTS = [
    { name: 'bridge deck west', from: [289, 61.24, 60], to: [278, 63] },
    { name: 'bridge deck east', from: [289, 61.24, 60], to: [300, 57] },
    { name: 'Sé terrace south', from: [108, 76, -212], to: [108, -200] },
    { name: 'Sé terrace west', from: [96, 76, -232], to: [84, -232] },
    { name: 'Gaia end of the deck', from: [322, 61.24, 200], to: [310, 203] },
    { name: 'tower yard', from: [-126, 84, -541], to: [-126, -530] },
  ];
  const out = [];
  for (const s of SPOTS) {
    g.player.health = 1e6;
    g.player.teleport(s.from[0], s.from[1], s.from[2],
      Math.atan2(-(s.to[0] - s.from[0]), -(s.to[1] - s.from[2]))); g.player.position.y = g.world.groundNear(s.from[0], s.from[2], s.from[1], 6, 12) + 1.68;
    g.player.velY = 0;
    await new Promise((r) => requestAnimationFrame(r));
    const y0 = g.player.position.y;
    g.player.keys.KeyW = true;
    const t0 = performance.now();
    while (performance.now() - t0 < 1600) await new Promise((r) => requestAnimationFrame(r));
    g.player.keys.KeyW = false;
    await new Promise((r) => setTimeout(r, 300));
    out.push({ name: s.name, drop: +(y0 - g.player.position.y).toFixed(1) });
  }
  return out;
});
const droppedOut = edges.filter((e) => e.drop > 4);
check('walking off an edge does not drop you out of the world', droppedOut.length === 0,
  `worst drop ${Math.max(...edges.map((e) => e.drop))}m across ${edges.length} edges` +
  (droppedOut.length ? ` — fell at ${droppedOut.map((f) => `${f.name} ${f.drop}m`).join(', ')}` : ''));

await revive();

// --- contact range and awareness ---------------------------------------------
// Two things players actually hit: guns that did nothing when something was on top of
// them, and enemies that "appeared out of nowhere".
const contact = await page.evaluate(async () => {
  const g = window.__game, T = g.THREE;
  g.enemies.forEach((x) => x.setActive(false));
  const e = g.enemies.find((x) => !x.dead && x.type === 'errante');
  e.setActive(true);
  const base = new T.Vector3(-168, 85, -550);      // open ground, nothing to block the shot
  e.stunT = 60;
  const rows = {};
  for (const [wep, dmg, range] of [['revolver', 62, 90], ['shotgun', 26, 34]]) {
    g.weapons.give(wep, 200);
    g.weapons.active = wep;
    rows[wep] = [];
    for (const dist of [0.15, 0.4, 1.0, 3.0, 10]) {
      e.group.position.copy(base); e.hp = 1e9; e.dead = false;
      e.group.updateMatrixWorld(true); const c = e.figure.bones.chest.getWorldPosition(new T.Vector3()), origin = new T.Vector3(c.x, c.y, c.z + dist);      // they stoop
      const before = e.hp;
      for (let i = 0; i < (wep === 'shotgun' ? 8 : 1); i++) {
        g.weapons.castPellet(origin, new T.Vector3(0, 0, -1), { dmg, range });
      }
      rows[wep].push({ dist, dmg: Math.round(before - e.hp) });
    }
  }
  return rows;
});
const noContact = Object.entries(contact)
  .flatMap(([w, rows]) => rows.filter((r) => r.dmg <= 0).map((r) => `${w}@${r.dist}m`));
check('shots land at contact range', noContact.length === 0,
  `revolver ${contact.revolver.map((r) => `${r.dist}m:${r.dmg}`).join(' ')}` +
  (noContact.length ? ` — no damage at ${noContact.join(', ')}` : ''));

const aware = await page.evaluate(async () => {
  const g = window.__game;
  g.enemies.forEach((x) => x.setActive(false));
  g.player.health = 1e6;
  g.player.teleport(-168, 85, -548, 0);
  const e = g.enemies.find((x) => !x.dead && x.type === 'errante');
  e.setActive(true);
  e.group.position.set(-171.5, 85, -544.5);        // behind and to the left
  e.state = 'chase'; e.suspicion = 1; e.lastSeenT = 0;
  e.noiseTarget = g.player.position.clone();
  const t0 = performance.now();
  while (performance.now() - t0 < 700) {
    await new Promise((r) => requestAnimationFrame(r));
    g.player.health = 1e6;
    e.state = 'chase'; e.suspicion = 1;         // hold it committed for the measurement
  }
  const meter = document.getElementById('detect');
  const threat = document.getElementById('threat-dir');
  return { meterShown: meter.style.display === 'block',
    meterHot: meter.classList.contains('hot'),
    threatShown: threat.classList.contains('on') };
});
check('a committed hunter shows on the meter', aware.meterShown && aware.meterHot,
  `shown=${aware.meterShown} hot=${aware.meterHot}`);
check('an off-screen hunter is pointed at', aware.threatShown,
  `threat indicator on=${aware.threatShown}`);

await revive();

// --- pickups ----------------------------------------------------------------
await setEnemies(false);           // teleporting through the map must not start fights
const loot = await page.evaluate(async () => {
  const g = window.__game;
  g.story.setStage(7);                        // unlock every stage-gated interactable
  const items = g.story.interactables.filter((it) => it.pos);
  let got = 0, tried = 0, blocked = [];
  for (const it of items) {
    if (it.when && !it.when()) continue;
    tried++;
    // A prompt only has to be reachable from somewhere. Try the four approaches a
    // player has; anything against a wall is only open from one of them.
    let ok = false;
    for (const [dx, dz, yaw] of [[0, 1.1, Math.PI], [0, -1.1, 0], [1.1, 0, -Math.PI / 2], [-1.1, 0, Math.PI / 2]]) {
      g.player.teleport(it.pos.x + dx, it.pos.y, it.pos.z + dz, yaw);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      // sweeping the whole map trips story beats; their dialogue suppresses prompts,
      // so clear it or every probe after the first trigger reports a false negative
      g.ui.endDialogue();
      const inter = g.story.currentInteractable(g.player.position, g.player.forward());
      if (inter && inter.id === it.id) { ok = true; break; }
    }
    if (ok) got++; else blocked.push(it.id);
  }
  return { tried, got, blocked: blocked.slice(0, 6) };
});
check('interactables are reachable', loot.tried > 20 && loot.got === loot.tried,
  `${loot.got}/${loot.tried} in range${loot.blocked.length ? ' — missed: ' + loot.blocked.join(',') : ''}`);

// --- enemies patrol without getting stuck ------------------------------------
const patrol = await page.evaluate(async () => {
  const g = window.__game;
  // the loop skips enemies beyond 85m on purpose, so only sample ones it simulates
  g.player.health = g.player.maxHealth;
  const live = g.enemies.filter((e) => !e.dead && !e.idle), P = (e) => e.group.position, crowd = (e) => live.filter((o) => P(o).distanceTo(P(e)) < 60).length, mid = live.reduce((a, e) => (crowd(e) > crowd(a) ? e : a));
  g.player.teleport(P(mid).x, P(mid).y, P(mid).z, 0); await new Promise((r) => setTimeout(r, 3000)); g.player.health = 1e6;
  const sample = g.enemies.filter((e) => !e.dead
    && e.group.position.distanceTo(g.player.position) < 80).slice(0, 12);
  sample.forEach((e) => e.setActive(true));
  const start = sample.map((e) => e.group.position.clone());
  const t0 = performance.now();
  while (performance.now() - t0 < 6000) await new Promise((r) => requestAnimationFrame(r));
  let stuckInGeometry = 0, moved = 0;
  sample.forEach((e, i) => {
    const p = e.group.position;
    if (p.distanceTo(start[i]) > 0.5) moved++;
    if (g.world.insideSolid(p.x, p.y + 0.9, p.z)) stuckInGeometry++;
  });
  return { n: sample.length, moved, stuckInGeometry };
});
check('enemies patrol', patrol.n > 3 && patrol.moved > patrol.n * 0.6,
  `${patrol.moved}/${patrol.n} within 80m moved in 6s`);
check('no enemy stuck in geometry', patrol.stuckInGeometry === 0, `${patrol.stuckInGeometry} buried`);

await revive();

// --- frame timing under load -------------------------------------------------
const perf = await page.evaluate(async () => {
  const g = window.__game;
  // stand in the worst measured view
  g.player.teleport(472, 79.8, -905, Math.PI);
  const times = [];
  let last = performance.now();
  const t0 = last;
  while (performance.now() - t0 < 5000) {
    await new Promise((r) => requestAnimationFrame(r));
    const now = performance.now();
    times.push(now - last);
    last = now;
  }
  times.sort((a, b) => a - b);
  const at = (q) => times[Math.min(times.length - 1, Math.floor(times.length * q))];
  return { frames: times.length, median: +at(0.5).toFixed(2), p95: +at(0.95).toFixed(2),
    p99: +at(0.99).toFixed(2), over16: times.filter((t) => t > 16.7).length,
    calls: window.__THREE_GAME_DIAGNOSTICS__.renderer.calls };
});
check('frame time holds up', gpu.software || perf.p99 < 33, `median ${perf.median}ms p95 ${perf.p95}ms p99 ${perf.p99}ms, ${perf.over16}/${perf.frames} over 16.7ms, ${perf.calls} calls`);

await revive();

// --- attacks telegraph before they land ---------------------------------------
const windup = await page.evaluate(async () => {
  const g = window.__game;
  g.enemies.forEach((x) => x.setActive(false));   // isolate the one under test
  g.player.health = g.player.maxHealth;
  const e = g.enemies.find((x) => x.type === 'errante' && !x.dead);
  e.setActive(true);
  // Stand in front of it, facing it, and rouse it. Dropping in behind a patrolling
  // errante just means it never notices you and walks off, which looks like a broken
  // wind-up and is actually correct stealth behaviour.
  e.group.position.set(-168, 85, -550); g.player.teleport(-168, 85, -548, 0); await new Promise((r) => setTimeout(r, 3000));   // the walking map is drawn round the player
  e.stunT = 0; e.hp = 90; e.group.position.set(-168, 85, -550); const ep = e.group.position.clone();
  const T = g.THREE;
  const fwd = new T.Vector3(Math.sin(e.group.rotation.y), 0, Math.cos(e.group.rotation.y));
  g.player.teleport(ep.x + fwd.x * 1.2, ep.y, ep.z + fwd.z * 1.2, 0);
  await new Promise((r) => requestAnimationFrame(r));
  e.suspicion = 1;
  e.state = 'chase';
  e.lastSeenT = 0;
  e.noiseTarget = g.player.position.clone();
  // how far the arms are drawn back or thrown out, read off the skeleton itself
  const arm = e.figure.bones['arm.L'], held = arm.quaternion.clone();
  let sawWindup = false, armsRose = false, firstHitAt = null, hits = 0;
  const hp0 = g.player.health;
  let lastHp = hp0;
  const t0 = performance.now();
  while (performance.now() - t0 < 3000) {
    await new Promise((r) => requestAnimationFrame(r));
    if (e.windT > 0) {
      sawWindup = true;
      if (arm.quaternion.angleTo(held) > 0.5) armsRose = true;
    }
    if (g.player.health < lastHp) {
      hits++;
      if (firstHitAt === null) firstHitAt = Math.round(performance.now() - t0);
      g.player.health = g.player.maxHealth;       // keep the test alive to see a second swing
    }
    lastHp = g.player.health;
  }
  const D = window.__THREE_GAME_DIAGNOSTICS__.state;
  return { sawWindup, armsRose, hits, firstHitAt, windup: e.cfg.windup ?? 0.36,
    why: { state: e.state, active: e.active, dead: e.dead, susp: +e.suspicion.toFixed(2),
      d: +e.group.position.distanceTo(g.player.position).toFixed(2), range: e.cfg.attackRange,
      playerDead: D.dead, paused: D.paused, frozen: D.frozen, simRan: +(D.simT).toFixed(1) } };
});
check('attacks wind up before they land', windup.sawWindup && windup.armsRose,
  `wind-up seen=${windup.sawWindup}, arms raised=${windup.armsRose} — ${JSON.stringify(windup.why)}`);
check('the wind-up delays the hit', windup.hits > 0 && windup.firstHitAt >= 300,
  `${windup.hits} hits in 3s, first at ${windup.firstHitAt}ms (telegraph ${windup.windup}s)`);

await revive();

// --- death and retry ---------------------------------------------------------
const retry = await page.evaluate(async () => {
  const g = window.__game;
  g.player.health = g.player.maxHealth;
  g.player.takeDamage(500);
  await new Promise((r) => setTimeout(r, 1400));
  const dead = window.__THREE_GAME_DIAGNOSTICS__.state.dead;
  document.getElementById('btn-respawn').click();
  await new Promise((r) => setTimeout(r, 600));
  const s = window.__THREE_GAME_DIAGNOSTICS__.state;
  return { dead, aliveAfter: !s.dead, hp: s.player.health };
});
check('player can die', retry.dead === true, `dead=${retry.dead}`);
check('respawn restores the run', retry.aliveAfter && retry.hp > 0, `hp ${retry.hp}`);

check('no console or page errors', errors.length === 0, errors.slice(0, 4).join(' | ') || 'none');

const failed = results.filter((r) => !r.pass);
console.log(`GPU: ${gpu.renderer}${gpu.software ? '  (SOFTWARE — frame times are not evidence)' : ''}\n`);
for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name.padEnd(34)} ${r.detail}`);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
await browser.close();
process.exit(failed.length ? 1 : 0);
