// The Corvos notice their dead: a body left in view is found, called out and searched
// around; one left out of sight is not; and in the end they give up and go back to work.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' }), p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = [];
setTimeout(() => { console.log('timed out'); process.exit(1); }, 100000).unref();
p.on('pageerror', (e) => errs.push(String(e).split('\n')[0]));
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188'), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 60000 });
await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
const r = await p.evaluate(() => {
  // driven by hand, a thirtieth of a second at a time: the game itself is stopped
  const g = window.__game, men = g.enemies.filter((e) => e.type === 'corvo' && !e.cfg.boss && !e.dead).slice(0, 4), V = men[0].group.position.constructor, out = {}, said = [];
  g.enemies.forEach((e) => e.setActive(false));
  const [A, B, C, D] = men, at = g.story.at('saoJoao'), y0 = g.world.groundAt(at.x, at.z, at.y + 2), far = new V(at.x, y0 + 1.68, at.z + 400);
  // open ground: the longest clear line out of the middle of the street, and something to be behind
  let best = null; for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; let n = 0; while (n < 14 && g.world.physics.clear(at.x, y0 + 1.2, at.z, at.x + Math.sin(a) * (n + 1), y0 + 1.2 + 0, at.z + Math.cos(a) * (n + 1), 4, 0)) n++; if (!best || n > best.n) best = { a, n }; }
  out.open = best.n; const put = (e, k, face) => { const x = at.x + Math.sin(best.a) * k, z = at.z + Math.cos(best.a) * k; e.setActive(true); e.reset(); e.group.position.set(x, g.world.groundAt(x, z, y0 + 3), z); e.walker.reset(); e.waypoints = [e.group.position.clone()]; e.group.rotation.y = best.a + face; e.call = (k) => { said.push(k); return true; }; };
  const run = (list, sec, stop) => { for (let i = 0; i < sec * 30; i++) { for (const e of list) if (!e.dead) e.update(1 / 30, i / 30, far, false, false, () => {}); else e.deathT += 1 / 30; if (stop?.()) return +(i / 30).toFixed(1); } return null; };
  put(A, 9, 0); put(B, 1, 0); put(C, 3, Math.PI); A.silentKill();
  // B is looking straight at him; C has their back turned and has to be told
  out.found = run([A, B, C], 8, () => A.found); out.said = said.slice(); out.searching = [B.state, C.state]; out.hunting = [B.hunting > 25, C.hunting > 25];
  const seen = new Set(); let near = 1e9; run([A, B, C], 20, () => { near = Math.min(near, B.group.position.distanceTo(A.group.position)); seen.add(Math.round(B.group.position.x / 2) + ',' + Math.round(B.group.position.z / 2)); return false; });
  out.near = +near.toFixed(1); out.ground = seen.size; out.still = B.state;
  out.over = run([A, B, C], 40, () => B.state !== 'investigate' && C.state !== 'investigate'); out.after = [B.state, C.state]; out.nan = [B, C].some((e) => !Number.isFinite(e.group.position.x + e.group.position.y));
  // now one who is facing away from it, and who nobody tells
  [B, C].forEach((e) => e.setActive(false)); A.found = false; put(D, 3, Math.PI); D.group.rotation.y = best.a + Math.PI; const turn = D.group.rotation.y; let blind = false; for (let i = 0; i < 240; i++) { D.group.rotation.y = turn; D.update(1 / 30, 0, far, false, false, () => {}); blind ||= !!A.found; } out.back = blind; A.found = false;
  // and one who would see it, were there not a floor in the way
  put(D, 1, 0); const y = D.group.position.y; const clear = g.world.physics.clear; g.world.physics.clear = () => false; for (let i = 0; i < 240; i++) { D.group.rotation.y = best.a; D.update(1 / 30, 0, far, false, false, () => {}); } g.world.physics.clear = clear; out.wall = !!A.found;
  return out;
});
await b.close();
const T = [['a body in plain view is found', r.found !== null && r.found < 4], ['and called out', r.said.includes('found')], ['the one who had not seen it comes too', r.hunting.every(Boolean) && r.searching.every((s) => s === 'investigate')], ['they go up to it', r.near < 2.5], ['and cover ground looking', r.ground >= 5 && r.still === 'investigate'], ['then give up', r.over !== null], ['and go back to their beat', r.after.every((s) => s === 'patrol' || s === 'wait') && !r.nan], ['nobody sees behind themselves', !r.back], ['or through a wall', !r.wall], ['no page errors', !errs.length]];
for (const [n, ok] of T) console.log(ok ? 'ok  ' : 'FAIL', n); const ok = T.filter((t) => t[1]).length; if (ok < T.length) console.log(JSON.stringify(r), errs.slice(0, 3)); console.log(`${ok === T.length ? 'PASS' : 'FAIL'}  ${ok}/${T.length} body checks`); process.exit(ok === T.length ? 0 : 1);
