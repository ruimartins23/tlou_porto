import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium', args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));
console.log(JSON.stringify(await p.evaluate(async () => {
  const a = window.__game.audio;
  const an = a.ctx.createAnalyser(); an.fftSize = 2048;
  a.master.disconnect(); a.master.connect(an); an.connect(a.ctx.destination);
  const buf = new Float32Array(an.fftSize);
  const peak = async (ms) => { let m = 0; const t0 = performance.now();
    while (performance.now() - t0 < ms) { an.getFloatTimeDomainData(buf);
      for (let i = 0; i < buf.length; i++) m = Math.max(m, Math.abs(buf[i]));
      await new Promise((r) => requestAnimationFrame(r)); } return +m.toFixed(5); };
  const out = {};
  out.idleFloor = await peak(400);
  for (const id of ['step', 'stepCrouch', 'stepRun', 'pickup', 'stepBoot']) {
    let m = 0;
    for (let i = 0; i < 6; i++) { a.play(id); m = Math.max(m, await peak(140)); }
    out[id] = m;
  }
  // is tick actually running?
  const s0 = a.spotT, z0 = JSON.stringify(Object.fromEntries(Object.entries(a.beds).map(([k, v]) => [k, +v.gain.gain.value.toFixed(4)])));
  a.setZone('bridge');
  const t0 = performance.now();
  while (performance.now() - t0 < 2500) await new Promise((r) => requestAnimationFrame(r));
  out.tickRuns = a.spotT !== s0;
  out.zoneBefore = z0;
  out.zoneAfter = JSON.stringify(Object.fromEntries(Object.entries(a.beds).map(([k, v]) => [k, +v.gain.gain.value.toFixed(4)])));
  out.targets = JSON.stringify(Object.fromEntries(Object.entries(a.beds).map(([k, v]) => [k, v.target])));
  return out;
}), null, 1));
await b.close();
