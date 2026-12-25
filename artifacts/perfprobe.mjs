// What a frame costs, measured with nothing hidden: each frame is drawn, then the graphics
// queue is waited on until it is empty. `node artifacts/perfprobe.mjs [low|medium|high] [WxH] [dpr]`
import { chromium } from '@playwright/test';
const [q = 'high', size = '1440x900', dpr = '2'] = process.argv.slice(2).filter((a) => a !== 'storm');
const [width, height] = size.split('x').map(Number);
const b = await chromium.launch({ channel: 'chromium' });
const ctx = await b.newContext({ viewport: { width, height }, deviceScaleFactor: +dpr });
const p = await ctx.newPage();
const storm = process.argv.includes('storm'); // the same places in the rain
const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
await p.addInitScript((q) => localStorage.setItem('cinza.settings', JSON.stringify({ quality: q })), q);
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188'), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 20000 });
await p.evaluate(async () => { await window.__THREE_GAME_TEST_HOOKS__.setState('active-play'); });
const VIEWS = { quay: [-24, 0, 18, 1.6], praca: [8, 0, 8, 0.3], largo: [5, 12, -66, 0], flores: [27, 14, -94, 0], plaza: [20, 22, -118, 0.4], bolhao: [11, 22, -168, 0], se: [62, 28, -54, 4.7], bridge: [114, 6, 24, 3.14] };
const rows = await p.evaluate(async ([V, S]) => {
  const g = window.__game, e = g.engine, out = {}; window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(true);
  window.__simOnly = true;                       // the game loop stops drawing; this does it instead
  for (const [k, [x, y, z, yaw]] of Object.entries(V)) {
    g.player.teleport(x, g.world.groundAt(x, z, y + 3) ?? y, z, yaw);
    g.camera.position.copy(g.player.position); g.camera.rotation.set(0, yaw, 0, 'YXZ');
    if (S) { g.weather.setStage(6, true); g.weather.update(0.016, g.camera.position, 1); }
    for (let i = 0; i < 12; i++) (e.nextFrame(), e.render()); await e.idle();
    let cpu = 0; const N = 50, t0 = performance.now(); let dr = 0, tr = 0;
    for (let i = 0; i < N; i++) { g.camera.rotation.y = yaw + i * 0.004; g.renderer.info.reset(); const a = performance.now(); (e.nextFrame(), e.render()); cpu += performance.now() - a; dr += g.renderer.info.render.drawCalls; tr += g.renderer.info.render.triangles; await e.idle(); }
    out[k] = { ms: +((performance.now() - t0) / N).toFixed(2), cpu: +(cpu / N).toFixed(2), draws: Math.round(dr / N), ktris: Math.round(tr / N / 1000) };
  }
  const s = new g.THREE.Vector2(); g.renderer.getDrawingBufferSize(s);
  return { size: [s.x, s.y], gpu: e.webgpu, out };
}, [VIEWS, storm]);
console.log(q, rows.size.join('x'), rows.gpu ? 'WebGPU' : 'WebGL2');
for (const [k, v] of Object.entries(rows.out)) console.log(' ', k.padEnd(8), `${v.ms}ms`.padEnd(9), `cpu ${v.cpu}ms`.padEnd(12), `${v.draws} draws`.padEnd(12), `${v.ktris}k triangles`);
const worst = Math.max(...Object.values(rows.out).map((v) => v.ms));
console.log(errs.length ? errs[0] : `worst ${worst}ms`);
await b.close();
