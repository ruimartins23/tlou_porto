// The boat without a sail: from the shelf in the cellar to the river, and into the ending.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' }), p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 240)));
await p.addInitScript(() => { window.WebSocket = class { constructor() { this.readyState = 0; } addEventListener() {} removeEventListener() {} send() {} close() {} }; window.__cold = true; });
if (process.env.SHOT) await p.addInitScript(() => { window.__want = true; });
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188') + '/'); await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 60000 });
if (process.env.SHOT) p.waitForFunction(() => window.__shot, null, { timeout: 60000 }).then(async () => { await p.screenshot({ path: process.env.SHOT, type: 'jpeg', quality: 90 }); await p.evaluate(() => { window.__shot = false; }); }).catch(() => {});
const r = await p.evaluate(async () => {
  const out = [], ok = (n, v) => out.push([n, !!v]); const g = window.__game, s = g.story, ui = g.ui, P = g.player, W = g.world, wait = (f, ms = 9000) => new Promise((done) => { const t = performance.now(), k = () => (f() ? done(true) : performance.now() - t > ms ? done(false) : requestAnimationFrame(k)); k(); });
  await window.__THREE_GAME_TEST_HOOKS__.setState('shelter'); g.enemies.forEach((e) => e.setActive(false)); ui.endDialogue();
  const talk = async () => { await wait(() => ui.dialogueActive, 4000); for (let i = 0; i < 20 && ui.dialogueActive; i++) { ui.advanceDialogue(); await new Promise((f) => setTimeout(f, 20)); } return !ui.dialogueActive; };
  const it = (id) => s.interactables.find((q) => q.id === id), use = (id) => { const q = it(id); if (!q || !q.when()) return false; q.action(); return true; };
  ok('the marks can be read in the cellar', use('marks')); await talk(); ok('only once', !it('marks').when());
  ok('the boat can be taken', use('boat')); await talk(); ok('Beatriz has it', s.s.boat && s.props.boat.taken);
  ok('nothing to launch before Gaia', !it('launch').when());
  s.setStage(11); const t = s.at([61, 470]); P.teleport(t.x, t.y, t.z, 1.5); ok('she asks for the river on the way', await wait(() => s.flags.toRiver)); await talk(); const q = s.at([-30, 308.4]); ok('and the way on leads there', await wait(() => s.goal && Math.hypot(s.goal.x - q.x, s.goal.z - q.z) < 1));
  P.teleport(q.x, q.y, q.z, 0.0); P.pitch = -0.6; await W.city.settle(P.position); ok('it can be launched at the edge', use('launch')); await talk(); ok('it goes', await wait(() => s.s.sailed));
  await wait(() => ui.dialogueActive, 9000); const c = s.at('cavesDoor'); if (window.__want) { await new Promise((f) => setTimeout(f, 5000)); window.__shot = true; await wait(() => !window.__shot, 20000); } await talk(); ok('then on to the caves', await wait(() => s.goal && Math.hypot(s.goal.x - c.x, s.goal.z - c.z) < 2)); ok('and it cannot be done twice', !it('launch').when());
  return out;
}).catch((e) => [[String(e).slice(0, 300), false]]);
const bad = r.filter(([, v]) => !v); console.log(bad.length || errs.length ? `FAIL\n${bad.map(([n]) => '  ' + n).concat(errs).join('\n')}` : `PASS  ${r.length}/${r.length} boat checks passed`); await b.close(); process.exit(bad.length || errs.length ? 1 : 0);
