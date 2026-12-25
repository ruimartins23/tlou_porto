// Can the game actually be finished? Walk the story route stage by stage and require
// each transition to fire. A trigger that never fires is a hard block, and nothing in
// the test suite would otherwise notice.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
await p.goto('http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('shelter'));
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));

const r = await p.evaluate(async () => {
  const g = window.__game;
  const frame = () => new Promise((r2) => requestAnimationFrame(r2));
  g.enemies.forEach((e) => e.setActive(false));
  const keepAlive = setInterval(() => {
    g.player.health = g.player.maxHealth;
    g.enemies.forEach((e) => e.setActive(false));
  }, 100);

  const log = [];
  const note = (where) => log.push({ where, stage: g.story.stage,
    notebook: !!g.story.hasNotebook, ended: window.__THREE_GAME_DIAGNOSTICS__.state.ended });
  let seen = g.story.stage;
  const settle = async (ms) => {
    const t0 = performance.now();
    while (performance.now() - t0 < ms) {
      await frame();
      if (g.ui.dialogueActive) g.ui.endDialogue();
      g.player.frozen = false;
      if (g.story.stage !== seen) { seen = g.story.stage; note('stage change'); }
    }
  };
  const takeAvailable = async () => {
    let took = 0;
    for (let pass = 0; pass < 30; pass++) {
      const it = g.story.interactables.find((x) => x.pos && x.when && x.when());
      if (!it) break;
      g.player.teleport(it.pos.x, it.pos.y, it.pos.z + 0.8, Math.PI);
      await settle(180);
      let done = false;
      for (let a = 0; a < 4 && !done; a++) {
        g.player.yaw = a * Math.PI / 2;
        await frame();
        const here = g.story.currentInteractable(g.player.position, g.player.forward());
        if (here && here.id === it.id) { here.action?.(); took++; done = true; }
      }
      await settle(220);
      if (!done) break;                 // could not take it — stop rather than spin
    }
    return took;
  };


  const diag = [];

  // the prologue: talk to Rui, then take what he left
  g.player.teleport(-55.5, 0, 7.0, Math.PI);
  await settle(400);
  const rui = g.story.interactables.find((x) => x.id === 'rui');
  if (rui && rui.when()) { rui.action?.(); }
  await settle(900);
  note('after Rui');
  await takeAvailable();
  note('after prologue pickups');

  // Drive the story by its own trigger volumes rather than a hand-written route. A
  // waypoint list silently rots: mine sat exactly 6.0m from a radius-6 trigger and the
  // whole game read as unfinishable.
  for (let step = 0; step < 60; step++) {
    const pending = g.story.triggers.filter((t) => t.when());
    if (!pending.length || window.__THREE_GAME_DIAGNOSTICS__.state.ended) break;
    // nearest pending trigger, so the walk follows the intended order
    const here = g.player.position;
    pending.sort((a, c) =>
      Math.hypot(here.x - a.pos.x, here.z - a.pos.z) - Math.hypot(here.x - c.pos.x, here.z - c.pos.z));
    const t = pending[0];
    const gy = g.world.groundAt(t.pos.x, t.pos.z, t.pos.y + 8);
    g.player.teleport(t.pos.x, gy === null ? t.pos.y : gy, t.pos.z, 0);
    const before = g.story.stage;
    await settle(700);
    await takeAvailable();
    if (g.story.stage !== before || window.__THREE_GAME_DIAGNOSTICS__.state.ended) {
      note(`${t.id}`);
    }
    if (g.story.flags[t.id] !== true) {
      diag.push({ stuckAt: t.id, pos: [t.pos.x, t.pos.y, t.pos.z], radius: t.radius,
        stage: g.story.stage,
        d: +Math.hypot(g.player.position.x - t.pos.x, g.player.position.z - t.pos.z).toFixed(2),
        dy: +Math.abs(g.player.position.y - t.pos.y).toFixed(2) });
      break;
    }
  }
  // the finale is a choice, so it cannot be cleared like an ordinary line
  if (g.story.stage === 7) {
    const am = g.story.interactables.find((x) => x.id === 'amelia');
    if (am && am.when()) {
      const gy = g.world.groundAt(am.pos.x, am.pos.z, am.pos.y + 8);
      g.player.teleport(am.pos.x, gy === null ? am.pos.y : gy, am.pos.z + 1.2, Math.PI);
      await settle(300);
      am.action?.();
      // step through the finale, answering the first choice offered
      const t0 = performance.now();
      while (performance.now() - t0 < 9000 && !window.__THREE_GAME_DIAGNOSTICS__.state.ended) {
        await frame();
        if (g.ui.choiceMode) g.ui.pickChoice(0);
        else if (g.ui.dialogueActive) g.ui.advanceDialogue();
      }
      note('finale');
    }
  }
  clearInterval(keepAlive);
  return { log, diag, final: g.story.stage, notesFound: g.story.notesFound,
    ended: window.__THREE_GAME_DIAGNOSTICS__.state.ended };
});
const stages = r.log.map((e) => e.stage);
const results = [];
const check = (name, pass, detail) => results.push({ name, pass, detail });

check('the prologue completes', r.log.some((e) => e.notebook),
  'notebook taken and stage 0 reached');
check('every stage advances', [1, 2, 3, 4, 5, 6, 7].every((n) => stages.includes(n)),
  `reached ${stages.join(' -> ')}`);
check('no stage is skipped', stages.every((v, i) => i === 0 || v >= stages[i - 1]),
  stages.join(' -> '));
check('the game can be finished', r.ended === true,
  `final stage ${r.final}, ended=${r.ended}`);
check('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | ') || 'none');

for (const c of results) console.log(`${c.pass ? 'PASS' : 'FAIL'}  ${c.name.padEnd(28)} ${c.detail}`);
if (r.diag && r.diag.length && r.diag[r.diag.length - 1].stuckAt) {
  console.log('  stuck at:', JSON.stringify(r.diag[r.diag.length - 1]));
}
const failed = results.filter((c) => !c.pass);
console.log(`\n${results.length - failed.length}/${results.length} progression checks passed`);
await b.close();
process.exit(failed.length ? 1 : 0);
