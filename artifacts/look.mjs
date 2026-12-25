// node artifacts/look.mjs outdir 'js run before' id,x,dy,z,yaw,pitch[,stage] ...   dy: metres of eye above ground (0 = standing)
import { chromium } from '@playwright/test';
const [out, pre, ...stops] = process.argv.slice(2); const b = await chromium.launch({ channel: 'chromium' }); const p = await b.newPage((([w, h, d]) => ({ viewport: { width: w, height: h }, deviceScaleFactor: d }))((process.env.VIEW || '1280x720@1').split(/[x@]/).map(Number))); const e = new Set();
await p.addInitScript(() => { window.WebSocket = class { constructor() { this.readyState = 0; } addEventListener() {} removeEventListener() {} send() {} close() {} }; });
p.on('pageerror', (x) => e.add(String(x.stack).slice(0, 700))); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) e.add(m.text().slice(0, 600)); });
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188') + '/' + (process.env.Q || ''), { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 60000 }).catch(() => e.add('no boot'));
await p.evaluate(async () => { try { await window.__THREE_GAME_TEST_HOOKS__.setState('active-play'); } catch (x) { console.error('state ' + x.stack); } window.__game.enemies.forEach((q) => q.setActive(false)); const g = window.__game; g.story.update = () => {}; g.engine.handCamera.layers.disableAll(); document.getElementById("hud").style.display = "none"; });
if (pre) await p.evaluate(pre);
for (const s of stops) { const [id, x, dy, z, yaw, pitch, stage] = s.split(',').map((v, i) => i ? +v : v);
  const r = await p.evaluate(async ([x, dy, z, yaw, pitch, stage]) => { const g = window.__game, W = g.world; if (stage) { g.story.setStage(stage); g.weather.setStage(stage, true); }
    const y = dy < 100 ? (W.groundAt(x, z, 200) ?? W.land.at(x, z)) : dy - 100; window.__fly = dy > 0; g.player.teleport(x, y, z, yaw); g.player.pitch = pitch; window.__simOnly = false;
    const cam = g.player.camera; if (dy > 0 && dy < 100) { window.__pin = [x, y + dy, z]; } else window.__pin = null;
    if (window.__pin) g.player.position.y = y + dy + 1.68;
    const t0 = performance.now(); await W.city.settle(g.player.position); const t1 = performance.now();
    for (let k = 0; k < 45; k++) { if (window.__pin) { g.player.position.y = window.__pin[1] + 1.68; g.player.velY = 0; } await new Promise((r) => requestAnimationFrame(r)); } g.ui.endDialogue(); g.ui.hideAreaCard();
    const i = g.renderer?.info?.render; return `y ${y.toFixed(1)} settle ${(t1 - t0).toFixed(0)}ms`; }, [x, dy, z, yaw, pitch, stage]);
  console.log(id, r); await p.screenshot({ path: `${out}/${id}.jpg`, type: 'jpeg', quality: 86 }); }
console.log([...e].slice(0, 6).join('\n') || 'clean'); await b.close();
