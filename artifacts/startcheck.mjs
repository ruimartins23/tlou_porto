// The first minute, done the way people really do it: in either language, interrupted, quit
// halfway through a sentence, hammered through, died in, and in a browser that refuses things.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' }), T = [], errs = []; const ok = (n, v, d = '') => T.push([n, !!v, d]);
const done = () => { for (const [n, v, d] of T) console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : d); if (errs.length) console.log([...new Set(errs)].slice(0, 4).join('\n')); const k = T.filter((t) => t[1]).length; console.log(`${k === T.length ? 'PASS' : 'FAIL'}  ${k}/${T.length} first-minute checks`); process.exit(k === T.length ? 0 : 1); };
setTimeout(() => { ok('finishes in time', false); done(); }, 110000).unref();
const up = (p) => p.waitForFunction(() => document.getElementById('loading').classList.contains('done') && !!window.__game, null, { timeout: 60000 });
const visit = async ({ locale = 'en-US', init } = {}) => { const c = await b.newContext({ viewport: { width: 1280, height: 720 }, locale }), p = await c.newPage(); p.on('pageerror', (e) => errs.push(String(e).slice(0, 220))); await p.addInitScript(() => { window.__cold = true; }); if (init) await p.addInitScript(init); await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188'), { waitUntil: 'domcontentloaded' }); return p; };
const now = (p) => p.evaluate(() => { const g = window.__game, v = g.ui.audio.voices, on = (id) => !document.getElementById(id).classList.contains('hidden'); return { talking: g.ui.dialogueActive, line: document.getElementById('dialogue-text').textContent, sound: !!v.now?.src, at: v.now?.from || 0, paused: on('pause-screen'), title: on('title-screen'), dead: on('death-screen'), lang: document.documentElement.lang, hp: g.player.health }; });
const go = (p, id) => p.click(id, { timeout: 6000 }).then(() => true).catch(() => false), rest = (p, ms) => p.waitForTimeout(ms);

const one = async () => {
  const p = await visit(); await up(p); await go(p, '#btn-lang'); ok('the title can be put in Portuguese', (await p.textContent('#btn-start')) === 'Começar'); await go(p, '#btn-start'); await rest(p, 2500);
  let s = await now(p); ok('and the first line is spoken in it', s.talking && s.sound && /rio/.test(s.line), JSON.stringify(s)); ok('and the page says which language it is in', s.lang === 'pt-PT', s.lang); const said = s.line;
  // letting go of the mouse is what the browser does when Escape is pressed
  await p.evaluate(() => document.exitPointerLock()); await rest(p, 500); s = await now(p); ok('Escape pauses in the middle of a sentence', s.paused && !s.sound, JSON.stringify(s)); await rest(p, 1500); ok('and nothing moves on meanwhile', (await now(p)).line === said);
  await go(p, '#btn-resume'); await rest(p, 500); s = await now(p); ok('and it goes on from there', !s.paused && s.sound && s.line === said, JSON.stringify(s));
  await p.evaluate(() => document.exitPointerLock()); await rest(p, 400); await go(p, '#btn-quit'); await rest(p, 1500); await up(p); s = await now(p); ok('quitting goes back to the title', s.title && !s.talking); ok('which is still in Portuguese', s.lang === 'pt-PT' && (await p.textContent('#btn-start')) === 'Começar');
  ok('and it can be begun again', await go(p, '#btn-start')); await rest(p, 2000); s = await now(p); ok('with somebody speaking', s.talking && s.sound);
  const turn = await p.evaluate(async () => { const g = window.__game, P = g.player, H = g.story.ruiBody.bones.head.getWorldPosition(new g.THREE.Vector3()), off = () => { const c = P.camera.position, a = Math.atan2(c.x - H.x, c.z - H.z) - P.yaw; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); }, line = { speaker: 'Rui', text: { en: 'You came.', pt: 'Vieste.' } }; g.ui.endDialogue(); g.ui.caption('Beatriz', line.text, 9000); P.yaw += 2 - off(); const was = off(); g.ui.startDialogue([line]); g.ui.audio.voices.quiet = -99; const over = document.getElementById('caption').classList.contains('on'); let top = 0, last = P.yaw, t0 = await new Promise((r) => requestAnimationFrame(r)), t = t0; last = P.yaw; while (t - t0 < 3000) { const n = await new Promise((r) => requestAnimationFrame(r)); if (n > t + 4) { top = Math.max(top, Math.abs(P.yaw - last) / (n - t) * 1000); last = P.yaw; t = n; } } return { was, now: off(), top, over }; });
  ok('you turn to whoever is speaking to you', turn.was > 0.5 && turn.now < 0.06, JSON.stringify(turn)); ok('and never in a rush', turn.top < 5, turn.top); ok('and shouted words make way for a conversation', !turn.over); await p.context().close();
};
const two = async () => {
  const p = await visit({ locale: 'pt-PT' }); await rest(p, 500); ok('a Portuguese browser is met in Portuguese', /construir/.test(await p.textContent('#loading-msg'))); await up(p); await go(p, '#btn-start');
  for (let i = 0; i < 30; i++) { await p.keyboard.press('e'); await rest(p, 35); } ok('hammering through the opening does no harm', !(await now(p)).talking);
  await p.keyboard.down('w'); await rest(p, 300); await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await rest(p, 300); const at = () => p.evaluate(() => [window.__game.player.position.x, window.__game.player.position.z]), a = await at(); await rest(p, 900); const c = await at(); ok('losing the window lets go of the keys', Math.hypot(a[0] - c[0], a[1] - c[1]) < 0.3, `${Math.hypot(a[0] - c[0], a[1] - c[1]).toFixed(2)} m`); await p.keyboard.up('w');
  await p.evaluate(() => window.__game.player.takeDamage(1000)); await rest(p, 3500); ok('dying says so', (await now(p)).dead); await go(p, '#btn-respawn'); await rest(p, 1200); const s = await now(p); ok('and trying again works', !s.dead && s.hp === 100, JSON.stringify(s)); await p.context().close();
};
const three = async () => {
  const p = await visit({ init: () => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('denied'); } }); window.AudioContext = window.webkitAudioContext = undefined; } }); await up(p); await go(p, '#btn-start'); await rest(p, 1500); ok('no sound and nowhere to save: it can still be played', (await now(p)).talking); await p.context().close();
};
await one(); await two(); await three(); ok('no page errors', !errs.length); await b.close(); done();
