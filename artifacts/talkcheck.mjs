// People talk while you walk, search and fight, and the story hangs on what they say: this
// is the check that nothing is stopped by a conversation and nothing is lost by leaving one.
//   node --import ./artifacts/simclock.mjs artifacts/talkcheck.mjs
import { chromium } from '@playwright/test'; setTimeout(() => { console.log('timed out'); process.exit(1); }, 90000).unref();
const b = await chromium.launch({ channel: 'chromium' }), p = await b.newPage({ viewport: { width: 640, height: 400 } }), errs = []; p.on('pageerror', (e) => errs.push(String(e.stack || e).slice(0, 300)));
await p.addInitScript(() => { window.WebSocket = class { constructor() { this.readyState = 0; } addEventListener() {} removeEventListener() {} send() {} close() {} }; });
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188') + '/', { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 60000 });
const rows = await p.evaluate(async () => {
  const rows = [], ok = (v, n, note = '') => rows.push([!!v, n, String(note)]), H = window.__THREE_GAME_TEST_HOOKS__; H.seed(7); await H.setState('active-play'); H.setPausedForScreenshot(false);
  const g = window.__game, S = g.story, U = g.ui, P = g.player, W = g.weapons, C = document.body.classList, frames = async (n) => { for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r)); }, secs = (s) => frames(Math.round(s * 60)), key = (code) => document.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
  const L = (n) => Array.from({ length: n }, (_, i) => ({ speaker: 'Beatriz', text: `Line ${i} of something nobody recorded, long enough to take a few seconds to say.` }));
  const clear = () => { S.talks.length = 0; S.busy.clear(); S.early = S.waiting = S.pendingBeat = null; U.onDialogueEnd = null; if (U.dialogueActive) U.endDialogue(); P.frozen = false; P.health = 100; for (const k of Object.keys(P.keys)) P.keys[k] = false; };
  const beats = S.triggers; S.triggers = []; const e = g.enemies.find((q) => q.type === 'errante' && !q.cfg?.boss); g.enemies.forEach((q) => { q.setActive(false); q.group.visible = false; }); g.enemies.splice(0, g.enemies.length); clear(); await secs(1.5);     // an empty city, and one of the infected to put in it

  // hands and feet
  let at = P.position.clone(); S.say(L(4)); await frames(2); ok(!U.holding && P.canControl && C.contains('chatting') && !C.contains('talking'), 'talk in passing takes nothing away');
  P.keys.KeyW = true; await secs(1); P.keys.KeyW = false; let went = at.distanceTo(P.position); if (went < 1) { P.yaw += Math.PI; at = P.position.clone(); P.keys.KeyW = true; await secs(1); P.keys.KeyW = false; went = at.distanceTo(P.position); } ok(went > 1 && U.dialogueActive, 'you can walk while they talk', `${went.toFixed(1)} m in a second`);
  W.owned.plank = true; W.switchTo('plank'); await secs(0.6); ok(W.fire(), 'you can swing while they talk'); await secs(1);
  const i0 = U.dialogueIndex; key('Enter'); await frames(2); ok(U.dialogueIndex === i0 + 1, 'Enter skips a line'); clear();

  // nobody is held still
  const gone = () => { e.setActive(false); g.enemies.splice(0, g.enemies.length); P.health = 100; }, near = (d) => { const f = P.forward(); if (!g.enemies.includes(e)) g.enemies.push(e); e.hp = 60; e.setActive(true); e.group.position.set(P.position.x + f.x * d, P.feet, P.position.z + f.z * d); e.state = 'chase'; };
  S.say(L(5)); await frames(2); near(7); const e0 = e.group.position.clone(); await secs(1.2); ok(e.group.position.distanceTo(e0) > 0.5, 'whoever is hunting you does not wait either', `${e.group.position.distanceTo(e0).toFixed(1)} m`);
  ok(U.hushed && document.getElementById('dialogue').style.display === 'none' && U.dialogueActive, 'the sentence is dropped when a fight starts'); const line = U.dialogueIndex; gone(); P.health = 100; await secs(3); ok(!U.hushed && U.dialogueActive && U.dialogueIndex >= line && document.getElementById('dialogue').style.display === 'block', 'and taken up again after it'); clear(); await secs(1.5);

  // one at a time, and in order
  const said = []; S.say(L(2), { onEnd: () => said.push('a') }); S.say(L(2), { onEnd: () => said.push('b') }); ok(S.talks.length === 1 && !said.length, 'a second conversation waits its turn'); for (let i = 0; i < 12 && said.length < 2; i++) { key('Enter'); await frames(2); } ok(said.join('') === 'ab', 'and both are heard, in order', said.join(', ')); clear();
  said.length = 0; S.say(L(2), { onEnd: () => said.push('end') }); await secs(40); ok(said.length === 1 && !U.dialogueActive, 'left alone, it finishes by itself'); clear();

  // leaving it
  said.length = 0; const home = P.position.clone(); S.say(L(9), { onEnd: () => said.push('end') }); await frames(3); const far = S.at('largo'); P.teleport(far.x, g.world.groundAt(far.x, far.z, 200) ?? far.y, far.z, 0); await frames(4); ok(said.length === 1, 'walk away and what it was leading to still happens'); clear(); ok(said.length === 1, 'but only once');
  const zone = { id: 'test', pos: P.position.clone().setY(P.feet), radius: 6, done: false, when: () => !zone.done, action: () => { zone.done = true; said.push('beat'); } }; said.length = 0; S.triggers = [zone]; S.say(L(9), { onEnd: () => said.push('end') }); await frames(4); ok(!zone.done, 'the next beat lets this one finish'); P.teleport(zone.pos.x + 12, g.world.groundAt(zone.pos.x + 12, zone.pos.z, 200) ?? zone.pos.y, zone.pos.z, 0); await frames(4); ok(said.join() === 'end,beat', 'but is not missed by walking through it', said.join(', ')); S.triggers = []; clear();

  // what does stop the world
  said.length = 0; S.say(L(9), { onEnd: () => said.push('end') }); P.frozen = true; S.say(L(1), { choices: [{ label: { en: 'a', pt: 'a' }, onPick: () => said.push('a') }, { label: { en: 'b', pt: 'b' }, onPick: () => said.push('b') }] }); ok(said.join() === 'end' && U.holding, 'a scene breaks in without losing the talk before it', said.join(', '));
  key('Enter'); await frames(3); ok(U.choiceMode && !P.canControl && C.contains('talking'), 'a question waits for its answer'); near(5); const e1 = e.group.position.clone(); await secs(1); ok(e.group.position.distanceTo(e1) < 0.05, 'and so does everybody else'); gone(); key('Digit2'); await frames(3); ok(said.includes('b'), 'the answer is taken'); clear();
  said.length = 0; S.say(L(9), { onEnd: () => said.push('end') }); await frames(2); S.onDeath(); ok(said.length === 1 && !U.dialogueActive, 'dying in mid-sentence loses nothing'); clear();

  // a second press is not a second conversation
  let n = 0; const it = { id: 'test', action: () => { n++; S.say(L(3)); }, when: () => true, pos: P.position.clone(), radius: 3, prompt: { en: 'x', pt: 'x' } }; S.use(it); ok(S.busy.has('test'), 'what set them talking is left alone while they talk'); for (let i = 0; i < 6; i++) { key('Enter'); await frames(2); } ok(!S.busy.has('test') && n === 1, 'and can be used again afterwards'); clear();

  // the plank lands when it is seen to land
  near(1.4); e.state = 'chase'; const hp = e.hp; W.cooldown = 0; await frames(2); P.yaw = Math.atan2(P.position.x - e.group.position.x, P.position.z - e.group.position.z); P.pitch = -0.1; W.fire(); const now = e.hp; let f = 0; while (e.hp === hp && f < 40) { await frames(1); f++; } ok(now === hp && f >= 3 && f <= 9, 'the blow lands with the plank, not with the click', `${(f / 60 * 1000).toFixed(0)} ms after it`); gone();
  const { HITS } = await import('/src/barks.js'); let miss = 0, small = 0; for (const [k, c] of Object.entries(HITS)) for (let i = 0; i < c; i++) { const r = await fetch(`/voice/hit/${k}${i}.mp3`), size = (await r.arrayBuffer()).byteLength; if (!r.ok || !/audio|octet/.test(r.headers.get('content-type') || '')) miss++; else if (size < 1500) small++; } ok(!miss && !small, 'every recorded blow is there', `${Object.values(HITS).reduce((a, c) => a + c)} files`);
  S.triggers = beats; return rows;
});
ok2(errs.length === 0, 'no errors', errs[0] || ''); function ok2(v, n, m) { rows.push([v, n, m]); }
for (const [v, n, note] of rows) console.log(v ? 'PASS ' : 'FAIL ', n.padEnd(58), note); const good = rows.filter((r) => r[0]).length; console.log(`\n${good}/${rows.length} conversation checks passed`); await b.close(); process.exit(good === rows.length ? 0 : 1);
