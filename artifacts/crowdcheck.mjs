// three infected and Beatriz round a player who stands, swings and backs off: how often does anybody stand inside anybody?
import { chromium } from '@playwright/test'; setTimeout(() => process.exit(1), 100000).unref(); 
const b = await chromium.launch({ channel: 'chromium' }), p = await b.newPage({ viewport: { width: 900, height: 600 } }), errs = []; p.on('pageerror', (e) => errs.push(String(e.stack || e).slice(0, 300)));
await p.goto(process.env.CINZA_URL || 'http://127.0.0.1:5193'); await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__ && !!window.__game, null, { timeout: 60000 });
await p.evaluate(async () => { document.getElementById('btn-start').click(); const g = window.__game, f = async (n) => { for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r)); }; await f(20); g.story.skipTo(6); g.ui.endDialogue(); const P = g.player; document.getElementById('hud').style.display = 'none';
  await f(30); g.story.follower.teleportTo(P.position.clone().setY(P.feet)); await f(60);
  const es = window.__es = g.enemies.filter((e) => !e.dead && e.type === 'errante' && !e.cfg.march).slice(0, 3); es.forEach((e, i) => { e.setActive(true); const a = P.yaw + (i - 1) * 0.8; e.group.position.set(P.position.x - Math.sin(a) * 4, P.feet, P.position.z - Math.cos(a) * 4); e.hp = 1e6; e.cfg = { ...e.cfg, relentless: true }; });
  window.__m = { n: 0, me: [], each: [], bia: [], pack: [], hits: 0 }; const V = P.position.constructor, a = new V(), M = window.__m, H = (u, v) => Math.hypot(u.x - v.x, u.z - v.z); const td = P.takeDamage; P.takeDamage = (d) => { M.hits++; return false; };
  const go = () => { const F = g.story.follower.group.position; P.show.pack.group.getWorldPosition(a); M.n++; for (const e of es) { M.me.push(H(e.group.position, P.position)); for (const o of es) if (o !== e) M.each.push(H(e.group.position, o.group.position)); } M.bia.push(H(F, P.position)); M.pack.push(H(F, a)); if (M.n < 1e5) requestAnimationFrame(go); }; await f(90); go(); });
for (let i = 0; i < 6; i++) { await p.evaluate(async (i) => { const P = window.__game.player; P.keys.KeyS = i % 3 === 2; P.yaw += 0.5; for (let k = 0; k < 90; k++) await new Promise((r) => requestAnimationFrame(r)); P.keys.KeyS = false; }, i);  }
const M = await p.evaluate(() => { const M = window.__m; return { n: M.n, hits: M.hits, me: Math.min(...M.me), each: Math.min(...M.each), bia: Math.min(...M.bia), pack: Math.min(...M.pack), touching: M.me.filter((v) => v < 1.6).length / M.me.length }; });
let ok = 0, all = 0; const t = (name, pass, note) => { all++; ok += pass; console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}  ${note}`); };
t('no infected stands inside the player', M.me > 0.6, M.me.toFixed(2) + ' m');
t('no infected stands inside another', M.each > 0.5, M.each.toFixed(2) + ' m');
t('Beatriz stands clear of the player and the pack', M.bia > 0.5 && M.pack > 0.42, `${M.bia.toFixed(2)} m, ${M.pack.toFixed(2)} m`);
t('they still come close enough to strike', M.touching > 0.5 && M.hits > 5, `${M.hits} blows in ${M.n} frames`);
t('no page errors', !errs.length, errs[0] || ''); console.log(`${ok}/${all} crowd checks passed`); await b.close(); process.exit(ok === all ? 0 : 1);
