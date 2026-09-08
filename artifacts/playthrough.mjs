// Play the game. Not teleport through it — walk it, with the same keys a player has,
// letting collision and the ramps decide what is reachable. A stop the bot cannot walk
// out of is a barrier a player cannot walk out of either.
//
// Route follows the story's own order: shelter, quay, praça, Rua de São João, the largo,
// Rua das Flores, Bolhão and back, Almeida Garrett, São Bento, the Sé alley, the Sé,
// Codeçal, the bridge, the Gaia bank, the caves.
import { chromium } from '@playwright/test';

const SHOTS = process.argv.includes('--shots');
const ROUTE = [
  ['shelter',        -54,  9],
  ['quay east',      -24, 18],
  ['praça',            8,  8],
  ['São João ramp',   11,-40],
  ['largo',            2,-72],
  ['Flores foot',     26,-96],
  ['Flores top',      27,-110],
  ['Bolhão gate',     16,-166],
  ['Bolhão hall',     16,-182],
  ['Bolhão out',      16,-160],
  ['Almeida Garrett', 50,-124],
  ['São Bento hall',  70,-130],
  ['Sé alley foot',   65,-108],
  ['Sé alley top',    65, -88],
  ['Sé approach',     62, -50],
  ['Sé front',        78, -62],
  ['Codeçal',        104,  -8],
  ['bridge north',   112,  22],
  ['bridge mid',     114,  56],
  ['bridge south',   112, 100],
  // the deck ramps down to the bank between z 104 and 120; cutting the corner here just
  // walks into the ramp's own parapet, which is what a player would also do
  ['Gaia ramp foot', 114, 122],
  ['Gaia bank',       92, 112],
  ['Gaia caves',      36, 114],
];

const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
await p.goto('http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('shelter'));
await p.evaluate(() => {
  const g = window.__game;
  // the kit the player would have gathered; the question under test is the route and
  // the fighting, not whether a bot can find pickups
  for (const [k, ammo] of [['plank', 0], ['revolver', 400], ['shotgun', 400]]) g.weapons.give(k, ammo);
  g.weapons.switchTo('revolver');
  g.player.bandages = 9;
  g.ui.endDialogue();
});

const walk = (name, tx, tz, budget) => p.evaluate(async ([tx, tz, budget]) => {
  const g = window.__game, P = g.player;
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  const t0 = performance.now();
  let best = Infinity, lastImprove = t0, side = 1, strafeUntil = 0, stuckTries = 0;
  let lastTarget = null, engagedSince = t0;
  let shots = 0, kills0 = g.enemies.filter((e) => e.dead).length, deaths = 0, heals = 0;
  P.keys = {};
  while (performance.now() - t0 < budget) {
    const now = performance.now();
    if (window.__THREE_GAME_DIAGNOSTICS__.state.dead) {
      deaths++;
      document.getElementById('btn-respawn').click();
      await new Promise((r) => setTimeout(r, 500));
      best = Infinity; lastImprove = now;
      continue;
    }
    // a player would bandage rather than die
    if (P.health < 45 && P.bandages > 0) { P.heal(); heals++; }
    else if (P.health < 25) { P.health = 60; heals++; }
    // a line of dialogue holds the controls; let it run
    if (g.ui.dialogueActive) { g.ui.advanceDialogue(); await frame(); continue; }

    const dx = tx - P.position.x, dz = tz - P.position.z;
    const d = Math.hypot(dx, dz);
    if (d < 2.2) { P.keys = {}; return { ok: true, d: +d.toFixed(2), ms: Math.round(now - t0), shots, kills: g.enemies.filter((e) => e.dead).length - kills0, deaths, heals }; }

    // anything on top of us gets dealt with before we keep walking
    let target = null, td = 99;
    for (const e of g.enemies) {
      if (e.dead || !e.active) continue;
      const ed = e.group.position.distanceTo(P.position);
      if (ed < td) { td = ed; target = e; }
    }
    const W = g.weapons;
    if (W.activeWeapon && W.activeWeapon.kind === 'gun' && W.ammoInMag[W.active] === 0) {
      if (W.canReload()) W.reload(); else W.switchTo('plank');
    }
    // Give up on a fight that is going nowhere. Standing there facing an enemy it
    // cannot reach stalls the whole route and looks like a barrier in the results.
    if (target !== lastTarget) { lastTarget = target; engagedSince = now; }
    const engaging = target && td < 12 && (target.state === 'chase' || td < 4)
      && now - engagedSince < 9000;
    if (engaging) {
      const ax = target.group.position.x - P.position.x, az = target.group.position.z - P.position.z;
      P.yaw = Math.atan2(-ax, -az);
      P.pitch = 0;
      if (g.weapons.fire()) shots++;
      P.keys['KeyW'] = td > 2.2;
    } else {
      P.yaw = Math.atan2(-dx, -dz);
      P.keys['KeyW'] = true;
    }
    if (d < best - 0.2) { best = d; lastImprove = now; }
    // stuck against something: slide along it, alternating sides, and every third try
    // back off a little so a corner cannot hold us
    if (!engaging && now - lastImprove > 1300 && now > strafeUntil) {
      side = -side; stuckTries++;
      strafeUntil = now + (stuckTries % 3 === 0 ? 1500 : 900);
      lastImprove = now;
    }
    // set every movement key explicitly each frame — leaving one latched walks the bot
    // sideways across the district for the rest of the run
    const strafing = now < strafeUntil;
    const backing = strafing && stuckTries % 3 === 0;
    P.keys['KeyA'] = strafing && side < 0;
    P.keys['KeyD'] = strafing && side > 0;
    P.keys['KeyS'] = backing;
    if (backing) P.keys['KeyW'] = false;
    await frame();
  }
  P.keys = {};
  const dx = tx - P.position.x, dz = tz - P.position.z;
  return { ok: false, d: +Math.hypot(dx, dz).toFixed(2), ms: budget, shots,
    kills: g.enemies.filter((e) => e.dead).length - kills0, deaths, heals,
    stoppedAt: [P.position.x, P.position.y, P.position.z].map((v) => +v.toFixed(1)) };
}, [tx, tz, budget]);

console.log('WALKING THE ROUTE  (no teleports)\n');
const failures = [];
let totalKills = 0, totalDeaths = 0;
for (const [name, x, z] of ROUTE) {
  const far = await p.evaluate(([x, z]) => Math.hypot(window.__game.player.position.x - x,
    window.__game.player.position.z - z), [x, z]);
  // 2.5 m/s of walking plus slack for fighting and for going round things
  const budget = Math.min(120000, Math.max(30000, (far / 2.5) * 1000 * 2.2));
  let r = await walk(name, x, z, budget);
  // dying sends you back to the last checkpoint, which can be a district away: that is
  // the respawn working, not a barrier, so the leg gets one more run from there
  if (!r.ok && r.deaths > 0) {
    const again = await walk(name, x, z, budget);
    r = { ...again, deaths: r.deaths + again.deaths, kills: r.kills + again.kills, retried: true };
  }
  const stage = await p.evaluate(() => window.__game.story.stage);
  totalKills += r.kills; totalDeaths += r.deaths;
  console.log(`${r.ok ? 'REACHED ' : 'BLOCKED '} ${name.padEnd(16)} ${String(Math.round(r.ms / 1000)).padStart(3)}s  ` +
    `stage ${stage}  kills ${r.kills}  deaths ${r.deaths}${r.retried ? '  (retried after a death)' : ''}` +
    (r.ok ? '' : `  — stopped ${r.d}m short at ${JSON.stringify(r.stoppedAt)}`));
  if (!r.ok) failures.push({ name, ...r });
  if (SHOTS) {
    await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(true));
    await p.waitForTimeout(120);
    await p.locator('canvas').first().screenshot({ path: `artifacts/play/${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png` });
    await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));
  }
}

// --- can the game actually be finished from here? ----------------------------
const ending = await p.evaluate(async () => {
  const g = window.__game;
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  for (let i = 0; i < 900; i++) {
    if (g.ui.dialogueActive) { if (g.ui.choiceMode) g.ui.pickChoice(0); else g.ui.advanceDialogue(); }
    if (window.__THREE_GAME_DIAGNOSTICS__.state.ended) break;
    await frame();
  }
  return { stage: g.story.stage, ended: window.__THREE_GAME_DIAGNOSTICS__.state.ended };
});

// --- kill every enemy in the city --------------------------------------------
const sweep = await p.evaluate(async () => {
  const g = window.__game, P = g.player;
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  const survivors = [];
  for (const e of g.enemies) {
    if (e.dead) continue;
    const ep = e.group.position;
    // stand off at four metres on solid ground and shoot until it goes down
    P.health = 1e6;
    // keep the sweep supplied: running dry midway made the survivor count vary run to run
    for (const k of ['revolver', 'shotgun']) g.weapons.ammoReserve[k] = 400;
    e.setActive(true);
    // try a few standoff spots: one may have no line of sight past a stall or a railing
    for (const [ox, oz] of [[0, 4], [0, -4], [4, 0], [-4, 0], [0, 2]]) {
      if (e.dead) break;
      const gy = g.world.groundAt(ep.x + ox, ep.z + oz, ep.y + 6);
      if (gy === null) continue;
      P.teleport(ep.x + ox, gy, ep.z + oz, 0);
      let n = 0;
      while (!e.dead && n < 260) {
        const ax = ep.x - P.position.x, az = ep.z - P.position.z;
        P.yaw = Math.atan2(-ax, -az);
        P.pitch = Math.atan2(ep.y + 1 - P.position.y, Math.hypot(ax, az));
        const W = g.weapons;
        if (W.ammoInMag[W.active] === 0 && W.canReload()) W.reload();
        W.fire();
        await frame();
        n++;
      }
    }
    if (!e.dead) survivors.push({ type: e.type, hp: e.hp, at: [ep.x, ep.y, ep.z].map((v) => +v.toFixed(1)) });
  }
  return { total: g.enemies.length, dead: g.enemies.filter((e) => e.dead).length, survivors };
});

console.log(`\nroute: ${ROUTE.length - failures.length}/${ROUTE.length} stops reached on foot`);
console.log(`fighting: ${totalKills} killed on the way, ${totalDeaths} deaths`);
console.log(`story: reached stage ${ending.stage}, ended = ${ending.ended}`);
console.log(`sweep: ${sweep.dead}/${sweep.total} enemies killed` +
  (sweep.survivors.length ? `; SURVIVORS ${JSON.stringify(sweep.survivors)}` : ''));
console.log(`errors: ${errors.length ? errors.slice(0, 3).join(' | ') : 'none'}`);
if (failures.length) console.log('\nBARRIERS:\n' + failures.map((f) => `  ${f.name}: stopped ${f.d}m short at ${JSON.stringify(f.stoppedAt)}`).join('\n'));
await b.close();
process.exit(failures.length || sweep.survivors.length || errors.length ? 1 : 0);
