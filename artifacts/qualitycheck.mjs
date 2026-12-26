// Changing the quality setting in the middle of a game must not change the light: the sunny houses of
// Rua de São João stay sunny on every setting, and the shade beside them stays shade.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' }), p = await b.newPage({ viewport: { width: 1280, height: 800 } }), errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188') + '/'); await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 90000 });
await p.evaluate(async () => { await window.__THREE_GAME_TEST_HOOKS__.setState('active-play'); });
const at = async (q) => p.evaluate(async (q) => { const g = window.__game, fr = () => new Promise((r) => requestAnimationFrame(r)); if (q) document.querySelector(`.qbtn[data-q="${q}"]`).click(); for (let i = 0; i < 70; i++) await fr();
  const cv = g.engine.renderer.domElement, c = new OffscreenCanvas(1280, 800).getContext('2d', { willReadFrequently: true }); c.drawImage(cv, 0, 0, 1280, 800); const mean = (x, y, w, h) => { const d = c.getImageData(x, y, w, h).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; return s / (d.length / 4); };
  return { sun: mean(760, 180, 150, 200), shade: mean(30, 120, 360, 300) }; }, q);
const first = await at(null); let bad = 0; console.log(`as it starts: sun ${first.sun.toFixed(0)}, shade ${first.shade.toFixed(0)}`); if (first.sun < first.shade * 1.3) { bad++; console.log('  the sunny side is not sunny'); }
for (const q of ['low', 'medium', 'high']) { const r = await at(q), ok = Math.abs(r.sun / first.sun - 1) < 0.12 && Math.abs(r.shade / first.shade - 1) < 0.15; if (!ok) bad++; console.log(`${q.padEnd(7)} sun ${r.sun.toFixed(0)}, shade ${r.shade.toFixed(0)}  ${ok ? 'ok' : 'CHANGED'}`); }
if (errs.length) { bad++; console.log(errs.slice(0, 3).join('\n')); } console.log(bad ? 'FAIL  the light changes with the quality setting' : 'PASS  the same light on every quality setting'); await b.close(); process.exit(bad ? 1 : 0);
