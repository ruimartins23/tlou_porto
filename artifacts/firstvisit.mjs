// How long the loading screen lasts on a machine that has never seen the game.
//
// The graphics driver keeps every shader it has compiled, so on this machine every load but
// the first is flattered. Each shader here is made slightly unlike any compiled before (a
// few constants differ in the sixth decimal), which is what a new player's machine meets.
//
//   node artifacts/firstvisit.mjs [webgl] [plain]      plain: leave the shaders alone
import { chromium } from '@playwright/test';
const args = process.argv.slice(2), webgl = args.includes('webgl'), salted = !args.includes('plain'), LIMIT = webgl ? 60000 : 30000;
setTimeout(() => { console.log('FAIL  still loading after 100 s'); process.exit(1); }, 100000).unref();
const b = await chromium.launch({ channel: 'chromium' }), p = await b.newPage({ viewport: { width: 1356, height: 847 }, deviceScaleFactor: 2 }), errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 200))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
await p.addInitScript((salted) => {
  window.__made = 0; const salt = String(Math.floor(Math.random() * 90000) + 10000);
  const mark = (code) => { window.__made++; if (!salted) return code; let c = 0; return code.replace(/\b0\.(\d{1,3})\b/g, (m) => (c++ < 3 ? m + '0' + salt : m)); };
  if (window.GPUDevice) { const f = GPUDevice.prototype.createShaderModule; GPUDevice.prototype.createShaderModule = function (d) { return f.call(this, { ...d, code: mark(d.code) }); }; }
  const g = WebGL2RenderingContext.prototype.shaderSource; WebGL2RenderingContext.prototype.shaderSource = function (s, code) { return g.call(this, s, mark(code)); };
}, salted);
const t = Date.now(); await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188/') + (webgl ? '?webgl' : ''), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => document.getElementById('loading').classList.contains('done'), null, { timeout: 95000, polling: 200 });
const ms = Date.now() - t, made = await p.evaluate(() => window.__made); const bad = ms > LIMIT || errs.length;
console.log(`${bad ? 'FAIL' : 'PASS'}  ${webgl ? 'WebGL' : 'WebGPU'} ${salted ? 'first' : 'repeat'} visit: curtain up after ${(ms / 1000).toFixed(1)} s (limit ${LIMIT / 1000}), ${made} shaders${errs.length ? '\n' + errs.slice(0, 3).join('\n') : ''}`);
if (process.env.SHOT) { await new Promise((r) => setTimeout(r, 1500)); await p.screenshot({ path: process.env.SHOT, type: 'jpeg', quality: 86 }); }
await b.close(); process.exit(bad ? 1 : 0);
