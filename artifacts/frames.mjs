// Frames the game really shows, place by place, at the size a laptop shows, with the
// browser's speed limit off. Counts the game's own loop; never drives the renderer by hand.
import { chromium } from '@playwright/test';
setTimeout(() => { console.log('time is up'); process.exit(1); }, 170000).unref();
const b = await chromium.launch({ channel: 'chromium', args: ['--disable-gpu-vsync', '--disable-frame-rate-limit'] }); const p = await b.newPage({ viewport: { width: 1356, height: 847 }, deviceScaleFactor: 2 });
await p.addInitScript(() => { window.WebSocket = class { constructor() { this.readyState = 0; } addEventListener() {} removeEventListener() {} send() {} close() {} }; }); const e = []; p.on('pageerror', (x) => e.push(String(x).slice(0, 300)));
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188') + '/' + (process.env.Q || '')); await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 25000 });
await p.evaluate(async (js) => { try { await window.__THREE_GAME_TEST_HOOKS__.setState('active-play'); } catch (x) {} const g = window.__game; g.story.update = () => {}; Object.defineProperty(g.player, 'health', { get: () => 100, set() {} }); if (js) new Function('g', js)(g); }, process.env.JS || '');
for (const s of process.argv.slice(2)) { const [id, x, dy, z, yaw, pitch] = s.split(',').map((v, i) => i ? +v : v);
  console.log(await p.evaluate(async ([id, x, dy, z, yaw, pitch]) => { const g = window.__game, W = g.world, E = g.engine, y = dy >= 100 ? dy - 100 : W.groundAt(x, z, 200), fr = () => new Promise((r) => requestAnimationFrame(r));
    g.player.teleport(x, y, z, yaw); g.player.pitch = pitch; for (let k = 0; k < 400; k++) { await fr(); if (k > 60 && !W.city.queue.length && !W.city.jobs.size && !W.city.ready.length) break; }
    const all = []; let last = performance.now(); const t0 = last; while (performance.now() - t0 < 2500) { g.player.yaw = yaw + Math.sin((last - t0) / 400) * 0.25; await fr(); const n = performance.now(); all.push(n - last); last = n; }
    const n = all.length, avg = (last - t0) / n; all.sort((a, b) => a - b); const i = E.renderer.info.render;
    return `${id.padEnd(10)} ${avg.toFixed(1).padStart(5)} ms  ${(1000 / avg).toFixed(0).padStart(4)} fps  worst 1% ${all[Math.floor(n * 0.99)].toFixed(1)}  scale ${E.scale}`; }, [id, x, dy, z, yaw, pitch])); }
console.log(e.slice(0, 3).join('\n')); await b.close();
