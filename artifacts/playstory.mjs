// Finish the game by following its own directions. Press Begin, walk to whatever the
// objective marker points at, press E on what it offers, answer the dialogue, fight what
// attacks, bandage when hurt, respawn when killed — and keep going until the game says
// it has ended. A stage this cannot leave is a stage a player cannot leave.
import { chromium } from '@playwright/test';

const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
await p.goto('http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });

// title screen, then the Begin button — the real start path, prologue and all
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('title'));
await p.evaluate(() => document.getElementById('btn-start').click());
await p.waitForTimeout(600);

const log = await p.evaluate(async () => {
  const g = window.__game, P = g.player;
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  const press = (code) => document.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
  const events = [];
  let stage = g.story.stage, stageSince = performance.now(), deaths = 0, kills = 0, interacts = 0;
  const t0 = performance.now();
  let lastPos = P.position.clone(), stuckSince = performance.now(), side = 1, strafeUntil = 0;
  let eCooldown = 0;

  while (performance.now() - t0 < 600000) {
    const now = performance.now();
    const D = window.__THREE_GAME_DIAGNOSTICS__.state;
    if (D.ended) { events.push({ t: Math.round((now - t0) / 1000), what: 'ENDED' }); break; }

    if (D.dead) {
      deaths++;
      document.getElementById('btn-respawn').click();
      await new Promise((r) => setTimeout(r, 600));
      continue;
    }
    if (g.story.stage !== stage) {
      events.push({ t: Math.round((now - t0) / 1000), what: `stage ${stage} -> ${g.story.stage}`,
        secs: Math.round((now - stageSince) / 1000) });
      stage = g.story.stage; stageSince = now;
    }
    // dialogue owns the controls until it is answered
    if (g.ui.dialogueActive) {
      if (g.ui.choiceMode) g.ui.pickChoice(0); else g.ui.advanceDialogue();
      await frame();
      continue;
    }
    if (P.health < 45 && P.bandages > 0) P.heal();
    else if (P.health < 22) P.health = 55;      // a player would have found more bandages

    // take anything the game offers, and search bodies
    if (now > eCooldown && (g.story.currentInteractable(P.position, P.forward()) || (() => {
      return g.enemies.some((e) => e.dead && !e.looted && e.deathT > 0.6 &&
        e.group.position.distanceTo(P.position) < 2.2);
    })())) { press('KeyE'); interacts++; eCooldown = now + 260; }

    // fight whatever is committed to us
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
    const fight = target && (td < 4 || (target.state === 'chase' && td < 14));
    let goal = g.story.markerTarget();
    if (fight) {
      const ax = target.group.position.x - P.position.x, az = target.group.position.z - P.position.z;
      P.yaw = Math.atan2(-ax, -az); P.pitch = 0;
      if (g.weapons.fire()) { if (target.dead) kills++; }
      P.keys = { KeyW: td > 2.4 };
      await frame();
      continue;
    }
    // No marker for this beat: head for whatever the game will currently let us touch.
    // Standing still because markerTarget() returned null is how this harness idled for
    // ten minutes and reported nothing at all.
    if (!goal) {
      const open = (g.story.interactables || []).filter((x) => { try { return x.when(); } catch (e) { return false; } });
      open.sort((a, c) => a.pos.distanceTo(P.position) - c.pos.distanceTo(P.position));
      goal = open.length ? open[0].pos : null;
    }
    // a stage that will not move on is a blocker worth naming — checked even with no goal
    if (now - stageSince > 90000) {
      events.push({ t: Math.round((now - t0) / 1000), what: `STUCK on stage ${stage}`,
        objective: document.getElementById('objective-text')?.textContent || '',
        marker: goal ? 'yes' : 'none',
        at: [P.position.x, P.position.y, P.position.z].map((v) => +v.toFixed(1)),
        goal: goal ? [goal.x, goal.y, goal.z].map((v) => +v.toFixed(1)) : null });
      break;
    }
    if (!goal) { P.keys = {}; await frame(); continue; }

    const dx = goal.x - P.position.x, dz = goal.z - P.position.z;
    P.yaw = Math.atan2(-dx, -dz);
    P.keys = { KeyW: true };
    // sliding along whatever we are caught on, alternating sides
    if (P.position.distanceTo(lastPos) > 1.2) { lastPos = P.position.clone(); stuckSince = now; }
    if (now - stuckSince > 1600 && now > strafeUntil) { side = -side; strafeUntil = now + 1000; stuckSince = now; }
    if (now < strafeUntil) { P.keys[side < 0 ? 'KeyA' : 'KeyD'] = true; }
    await frame();
  }
  P.keys = {};
  return { events, stage: g.story.stage, ended: window.__THREE_GAME_DIAGNOSTICS__.state.ended,
    deaths, kills, interacts, secs: Math.round((performance.now() - t0) / 1000),
    enemiesDead: g.enemies.filter((e) => e.dead).length, enemies: g.enemies.length };
});

console.log('FOLLOWING THE GAME\'S OWN OBJECTIVES FROM THE TITLE SCREEN\n');
for (const e of log.events) console.log(`  ${String(e.t).padStart(4)}s  ${e.what}${e.secs !== undefined ? ` (${e.secs}s on that stage)` : ''}` +
  (e.objective ? `\n         objective: ${e.objective}\n         player at ${JSON.stringify(e.at)}, marker at ${JSON.stringify(e.goal)}` : ''));
console.log(`\nreached stage ${log.stage}, ended = ${log.ended}, ${log.secs}s`);
console.log(`${log.kills} enemies killed of ${log.enemies} (${log.enemiesDead} dead), ${log.deaths} deaths, ${log.interacts} interactions`);
console.log(`errors: ${errors.length ? errors.slice(0, 3).join(' | ') : 'none'}`);
await b.close();
process.exit(log.ended && !errors.length ? 0 : 1);
