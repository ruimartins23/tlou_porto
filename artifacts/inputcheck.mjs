// Input that should be inert is the kind of bug nobody files: a weapon quietly swapped
// behind the pause menu, a torch that was off when you paused and on when you came
// back. Drive the real key and mouse events and assert nothing moved.
import { chromium } from '@playwright/test';

const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
await p.addInitScript(() => { window.__cold = true; });    // no need to rehearse the picture
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188'), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('combat'));
await p.evaluate(() => { const g = window.__game; g.enemies.forEach((e) => e.setActive(false)); g.ui.endDialogue(); });

const key = (code) => p.evaluate((code) => document.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true })), code);
const state = () => p.evaluate(() => {
  const g = window.__game;
  return { active: g.weapons.active, torch: g.player.torchOn,
    journal: document.getElementById('journal').style.display === 'block',
    craft: document.getElementById('craft').style.display === 'block',
    paused: !document.getElementById('pause-screen').classList.contains('hidden') };
});
const results = [];
const check = (name, pass, detail) => results.push({ name, pass, detail });

const before = await state();
await key('Escape'); await p.waitForTimeout(80);
check('Escape pauses', (await state()).paused, '');
for (const k of ['Digit1', 'Digit3', 'KeyF', 'KeyJ', 'KeyX', 'KeyR', 'KeyQ', 'KeyH']) await key(k);
await p.waitForTimeout(80);
const during = await state();
check('gameplay keys are inert while paused',
  during.active === before.active && during.torch === before.torch && !during.journal && !during.craft,
  JSON.stringify(during));
await key('Escape'); await p.waitForTimeout(80);
check('Escape resumes', !(await state()).paused, '');

// the kit sheet: a click must not fire the gun (the pointer lock is faked so the
// mousedown handler reaches the fire branch the way it does in play)
const magBefore = await p.evaluate(() => window.__game.weapons.ammoInMag.revolver);
await key('KeyX'); await p.waitForTimeout(80);
check('X opens the kit', (await state()).craft, '');
await p.evaluate(() => {
  Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => document.body });
  document.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }));
  delete document.pointerLockElement;
});
await p.waitForTimeout(120);
const magAfter = await p.evaluate(() => window.__game.weapons.ammoInMag.revolver);
check('a click in the kit sheet does not fire', magAfter === magBefore, `${magBefore} -> ${magAfter}`);
await key('KeyX');

// closing a sheet has to give the HUD back
await key('KeyJ'); await p.waitForTimeout(80);
check('J opens the notebook', (await state()).journal, '');
await key('KeyJ'); await p.waitForTimeout(500);
const hud = await p.evaluate(() => ({ overlay: document.body.classList.contains('overlay'),
  opacity: +getComputedStyle(document.getElementById('hud')).opacity }));
check('the HUD comes back after the notebook closes', !hud.overlay && hud.opacity > 0.5, JSON.stringify(hud));

check('no page errors', errors.length === 0, errors.join(' | ') || 'none');
for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name.padEnd(44)} ${r.detail}`);
const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} input checks passed`);
await b.close();
process.exit(failed ? 1 : 0);
