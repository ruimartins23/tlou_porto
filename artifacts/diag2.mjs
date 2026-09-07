import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 30000 });
await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));

const snap = async (label) => {
  const s = await p.evaluate(() => {
    const g = window.__game;
    return {
      canControl: g.player.canControl, enabled: g.player.enabled,
      dialogue: g.ui.dialogueActive, choice: g.ui.choiceMode,
      diag: window.__THREE_GAME_DIAGNOSTICS__.state,
      frameTick: window.__tick || null,
    };
  });
  console.log(label, JSON.stringify({ canControl: s.canControl, enabled: s.enabled,
    dialogue: s.dialogue, paused: s.diag.paused, frozen: s.diag.frozen, dead: s.diag.dead,
    stage: s.diag.stage, pos: [s.diag.player.x, s.diag.player.z] }));
};
await snap('start      ');
await p.keyboard.down('KeyW'); await p.waitForTimeout(1600); await p.keyboard.up('KeyW');
await snap('after walk ');
await p.keyboard.down('ShiftLeft'); await p.keyboard.down('KeyW');
await p.waitForTimeout(1800);
await p.keyboard.up('KeyW'); await p.keyboard.up('ShiftLeft');
await snap('after run  ');
await p.evaluate(() => window.__game.player.teleport(2, 12, -66, 0.1));
await p.waitForTimeout(500);
await p.keyboard.down('KeyC'); await p.waitForTimeout(450);
await snap('holding C  ');
console.log('  crouching =', await p.evaluate(() => window.__game.player.crouching));
await b.close();
