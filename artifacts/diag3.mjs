import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 30000 });

const run = async (mode) => {
  await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
  await p.evaluate(() => {
    window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false);
    const g = window.__game;
    g.player.health = g.player.maxHealth;
    g.player.teleport(2, 12, -66, 0.1);
    window.__trace = [];
  });
  if (mode === 'run') await p.keyboard.down('ShiftLeft');
  await p.keyboard.down('KeyW');
  const t = await p.evaluate(async () => {
    const g = window.__game;
    const out = [];
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 200));
      const near = g.enemies.filter((e) => !e.dead && e.active
        && e.group.position.distanceTo(g.player.position) < 12);
      out.push({ t: +(i * 0.2).toFixed(1), hp: Math.round(g.player.health),
        near: near.length, chasing: near.filter((e) => e.state === 'chase').length,
        dead: window.__THREE_GAME_DIAGNOSTICS__.state.dead });
      if (window.__THREE_GAME_DIAGNOSTICS__.state.dead) break;
    }
    return out;
  });
  await p.keyboard.up('KeyW');
  if (mode === 'run') await p.keyboard.up('ShiftLeft');
  return t;
};
for (const mode of ['walk', 'run']) {
  const t = await run(mode);
  const last = t[t.length - 1];
  console.log(`\n${mode.toUpperCase()} north across the Largo from (2,-66), full health:`);
  console.log(t.filter((r, i) => i % 2 === 0 || r.dead)
    .map((r) => `  t=${r.t}s hp=${r.hp} near=${r.near} chasing=${r.chasing}${r.dead ? '  DEAD' : ''}`).join('\n'));
  console.log(`  -> survived ${last.dead ? last.t + 's' : 'the full 6s'}`);
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 30000 });
}
await b.close();
