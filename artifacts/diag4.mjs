import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 30000 });
await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));
console.log(JSON.stringify(await p.evaluate(async () => {
  const g = window.__game;
  g.enemies.forEach((e) => e.setActive(false));
  g.story.setStage(7);
  const out = [];
  for (const id of ['note3', 'note13']) {
    const it = g.story.interactables.find((x) => x.id === id);
    if (!it) { out.push({ id, missing: true }); continue; }
    g.player.teleport(it.pos.x, it.pos.y, it.pos.z, 0);
    await new Promise((r) => requestAnimationFrame(r));
    g.ui.endDialogue();
    const pp = g.player.position;
    // who wins the "nearest interactable" contest at this exact spot?
    const rivals = g.story.interactables.filter((x) => x.when() &&
      Math.hypot(pp.x - x.pos.x, pp.z - x.pos.z) < x.radius + 0.6)
      .map((x) => ({ id: x.id, d: +Math.hypot(pp.x - x.pos.x, pp.z - x.pos.z).toFixed(2),
        dy: +(pp.y - x.pos.y).toFixed(2) }));
    const got = g.story.currentInteractable(pp, g.player.forward());
    out.push({ id, when: it.when(), radius: it.radius,
      anchor: [it.pos.x, +it.pos.y.toFixed(2), it.pos.z],
      playerY: +pp.y.toFixed(2), dy: +(pp.y - it.pos.y).toFixed(2),
      got: got ? got.id : null, rivals });
  }
  return out;
}), null, 1));
await b.close();
