// Every sound in the game is synthesised at runtime, and none of it had ever been
// verified. A missing `case` in a switch fails silently — the call returns, nothing
// plays, and no error is thrown. So measure the actual output: tap the master gain
// with an analyser and require each cue to move it.
import { chromium } from '@playwright/test';

const URL = process.argv.includes('--url')
  ? process.argv[process.argv.indexOf('--url') + 1] : (process.env.CINZA_URL || 'http://127.0.0.1:5188');

const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 180)); });

await page.addInitScript(() => { window.__cold = true; });    // no need to rehearse the picture
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await page.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));
// The capture hook arms every enemy and puts the player beside two of them. This test
// stands still for about ten seconds, so without standing them down the player dies,
// the simulation block stops, and the ambience zone freezes wherever it was.
await page.evaluate(() => {
  const g = window.__game;
  g.enemies.forEach((e) => e.setActive(false));
  g.player.health = g.player.maxHealth;
});

const results = [];
const check = (name, pass, detail) => results.push({ name, pass, detail });

const ctxState = await page.evaluate(() => {
  const a = window.__game.audio;
  return { hasCtx: !!a.ctx, state: a.ctx ? a.ctx.state : null,
    master: a.master ? +a.master.gain.value.toFixed(3) : null,
    sampleRate: a.ctx ? a.ctx.sampleRate : null };
});
check('audio context unlocked by the start gesture',
  ctxState.hasCtx && ctxState.state === 'running', JSON.stringify(ctxState));

// Headless Chromium sometimes has no working audio backend — the context reports
// "running" but its clock never advances and the graph renders no samples. Every cue
// then measures as silent, which looks exactly like 41 broken sounds. Detect it and
// say so, rather than failing the build over the machine's audio device.
const clockLive = await page.evaluate(async () => {
  const a = window.__game.audio;
  const t0 = a.ctx.currentTime;
  await new Promise((r) => setTimeout(r, 600));
  return a.ctx.currentTime - t0 > 0.05;
});
if (!clockLive) {
  console.log('SKIP  cue audibility — this machine renders no audio (context clock frozen);');
  console.log('      the graph, the mix and the volume path are still checked below.');
}

// --- does each cue actually make a sound? -----------------------------------
const CUES = ['step', 'stepRun', 'land', 'stepInfected', 'stepBoot', 'stepCrouch', 'pickup',
  'objective', 'dialogue', 'click', 'throw', 'brickLand', 'brickHit', 'swing', 'revolverFire',
  'shotgunFire', 'dryFire', 'reloadStart', 'reloadDone', 'weaponSwitch', 'hitFlesh', 'meleeHit',
  'focusIn', 'molotov', 'craft', 'takedown', 'hurt', 'bandage', 'splash',
  'errante', 'eco', 'corvo', 'chaseRoar', 'corvoAlert', 'corvoShot', 'attackSnarl',
  'infectedDown', 'manDown', 'death', 'success'];

const measured = !clockLive ? null : await page.evaluate(async (cues) => {
  const a = window.__game.audio;
  // insert an analyser between the master gain and the destination
  const an = a.ctx.createAnalyser();
  an.fftSize = 2048;
  a.master.disconnect();
  a.master.connect(an);
  an.connect(a.ctx.destination);
  const buf = new Float32Array(an.fftSize);
  const peak = async (ms) => {
    let p = 0;
    const t0 = performance.now();
    while (performance.now() - t0 < ms) {
      an.getFloatTimeDomainData(buf);
      for (let i = 0; i < buf.length; i++) p = Math.max(p, Math.abs(buf[i]));
      await new Promise((r) => requestAnimationFrame(r));
    }
    return p;
  };
  // Ambience is louder than most single cues, so measure against silence. Zeroing the
  // gains is not enough — tick eases them straight back up every frame — so unplug the
  // beds for the duration and plug them back in afterwards.
  const held = Object.entries(a.beds).map(([k, b]) => [k, b.gain]);
  for (const [, g] of held) g.disconnect();
  const floor = await peak(400);
  const out = {};
  for (const id of cues) {
    let threw = null;
    try { a.play(id); } catch (e) { threw = String(e).slice(0, 90); }
    const p = await peak(190);
    out[id] = { peak: +p.toFixed(4), threw };
  }
  for (const [, g] of held) g.connect(a.master);
  return { floor: +floor.toFixed(4), out };
}, CUES);

// With the beds unplugged the only thing that can move the meter is the cue itself, so
// a fixed audibility threshold is the right test: a missing switch case reads exactly 0.
// It is deliberately low — a crouched footstep is meant to be nearly inaudible, and
// asserting it is loud would be asserting the wrong thing.
const AUDIBLE = 0.003;
if (clockLive) {
const silent = Object.entries(measured.out)
  .filter(([, v]) => v.threw || v.peak < AUDIBLE)
  .map(([k, v]) => `${k}${v.threw ? ' (threw)' : ` ${v.peak}`}`);
const quietest = Object.entries(measured.out).sort((a, b) => a[1].peak - b[1].peak)[0];
check('every cue produces audible output', silent.length === 0,
  `${CUES.length - silent.length}/${CUES.length} above ${AUDIBLE}; quietest ${quietest[0]} at ${quietest[1].peak}` +
  (silent.length ? ` — silent: ${silent.join(', ')}` : ''));
}

// --- ambience beds and zone crossfade ---------------------------------------
// The loop re-derives the zone from the player's position every frame, so setting it
// directly is overwritten before it can be observed. Move the player instead.
const zones = await page.evaluate(async () => {
  const g = window.__game, a = g.audio;
  const targets = () => Object.fromEntries(Object.entries(a.beds || {}).map(([k, v]) => [k, v.target]));
  const gains = () => Object.fromEntries(Object.entries(a.beds || {}).map(([k, v]) => [k, +v.gain.gain.value.toFixed(4)]));
  const goTo = async (x, y, z, ms = 2600) => {
    g.player.teleport(x, y, z, 0);
    const t0 = performance.now();
    while (performance.now() - t0 < ms) await new Promise((r) => requestAnimationFrame(r));
    return { zone: a.zone, target: targets(), gain: gains() };
  };
  const beds = Object.keys(a.beds || {}).length;
  const quay = await goTo(-24, 0, 18);      // Ribeira, river close
  const station = await goTo(70, 22, -130); // inside São Bento
  const bridge = await goTo(114, 6, 56);    // mid-span, the herd below
  return { beds, quay, station, bridge };
});
check('ambience beds exist', zones.beds === 6, `${zones.beds} beds`);
check('the zone follows the player',
  zones.quay.zone !== zones.station.zone && zones.station.zone !== zones.bridge.zone,
  `${zones.quay.zone} / ${zones.station.zone} / ${zones.bridge.zone}`);
check('each zone sets a different mix',
  JSON.stringify(zones.quay.target) !== JSON.stringify(zones.station.target) &&
  JSON.stringify(zones.station.target) !== JSON.stringify(zones.bridge.target),
  `quay ${JSON.stringify(zones.quay.target)} station ${JSON.stringify(zones.station.target)}`);
// the crossfade has to actually arrive, not just aim
// the fade eases at dt*0.7, a ~1.4s time constant, so after 2.6s it is ~85% there —
// deliberate, a hard cut between district ambiences would be very obvious
const arrived = Object.keys(zones.bridge.target)
  .every((k) => Math.abs(zones.bridge.gain[k] - zones.bridge.target[k]) < 0.05);
check('the crossfade is most of the way there', arrived,
  `gain ${JSON.stringify(zones.bridge.gain)} vs target ${JSON.stringify(zones.bridge.target)}`);
// the river should be loudest at the quay, the room tone indoors
check('the mix matches the place',
  zones.quay.target.river > zones.station.target.river &&
  zones.station.target.room > zones.quay.target.room,
  `river quay ${zones.quay.target.river} > station ${zones.station.target.river}; ` +
  `room station ${zones.station.target.room} > quay ${zones.quay.target.room}`);

// --- a sound card that stalls ------------------------------------------------
// Pull the headphones out and no voice ever reports its end. Every one since then was
// kept and moved about each frame, until the sound code took nine tenths of the frame.
const stall = await page.evaluate(async () => {
  const a = window.__game.audio, V = a.voices, at = window.__game.player.position.clone(); at.x += 6; await a.ctx.suspend(); let n = 0;
  for (let i = 0; i < 24; i++) if (V.throat('moan', at)) n++;
  let writes = 0; const P = AudioParam.prototype, was = P.setTargetAtTime; P.setTargetAtTime = function (...x) { writes++; return was.apply(this, x); };
  for (let i = 0; i < 50; i++) V.tick(1 / 60); P.setTargetAtTime = was; const held = V.live.size, t = performance.now(); while (V.live.size && performance.now() - t < 9000) await new Promise((r) => setTimeout(r, 100));
  const left = V.live.size; await a.ctx.resume(); return { n, held, writes, left };
});
check('a stalled sound card does not pile voices up', stall.n > 0 && stall.writes === 0 && stall.left === 0, JSON.stringify(stall));

// --- volume reaches the master ----------------------------------------------
const vol = await page.evaluate(async () => {
  const a = window.__game.audio;
  const S = window.__settings;
  const at = (v) => { S.volume = v; window.__game.applyAll?.(); return null; };
  const before = a.master.gain.value;
  S.volume = 0; document.getElementById('set-vol').value = 0;
  document.getElementById('set-vol').dispatchEvent(new Event('input', { bubbles: true }));
  const muted = a.master.gain.value;
  S.volume = 1; document.getElementById('set-vol').value = 1;
  document.getElementById('set-vol').dispatchEvent(new Event('input', { bubbles: true }));
  const restored = a.master.gain.value;
  return { before: +before.toFixed(3), muted: +muted.toFixed(3), restored: +restored.toFixed(3) };
});
check('volume slider reaches the master gain', vol.muted === 0 && vol.restored > 0,
  `${vol.before} -> muted ${vol.muted} -> restored ${vol.restored}`);

check('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | ') || 'none');

for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name.padEnd(40)} ${r.detail}`);
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} audio checks passed` +
  (clockLive ? '' : ' (cue audibility skipped: no audio backend on this machine)'));
await browser.close();
process.exit(failed.length ? 1 : 0);
