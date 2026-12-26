// The weather: that it comes with the story, stays out of rooms, is heard by the enemies as
// well as seen by the player, and that the brightness slider reaches the picture.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' }); const p = await b.newPage({ viewport: { width: 640, height: 360 } }); const errs = []; let bad = 0;
p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188') + '/', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 20000 });
const r = await p.evaluate(async () => {
  const g = window.__game, w = g.weather, out = {}, H = window.__THREE_GAME_TEST_HOOKS__; await H.setState('active-play');
  g.enemies.forEach((e) => e.setActive(false));
  const step = (s, open = 1) => { for (let t = 0; t < s; t += 0.05) w.update(0.05, g.camera.position, open); };
  w.setStage(2, true); step(1); out.dry = [w.fall, g.world.hush, g.world.murk, g.world.sun.intensity];
  w.setStage(9); step(8); out.building = [w.cloud, w.fall]; step(60); out.storm = [w.cloud, w.fall, g.world.sun.intensity];
  w.rollT = 0; w.claps.length = 0; w.toStrike = 99; step(0.1); out.hush = g.world.hush; step(0.1, 0); out.hushIn = g.world.hush;
  w.toStrike = 99; w.strike(1); const flash = []; for (let t = 0; t < 1.6; t += 0.02) { w.update(0.02, g.camera.position, 1); flash.push(g.engine.u.flash.value); }
  out.beats = flash.filter((v, i) => i && i < flash.length - 1 && v > flash[i - 1] + 0.05 && v >= flash[i + 1]).length + (flash[0] > 0.3 ? 1 : 0); out.thunder = g.world.hush;
  w.calm = true; w.strike(1); let top = 0; for (let t = 0; t < 1; t += 0.02) { w.update(0.02, g.camera.position, 1); top = Math.max(top, g.engine.u.flash.value); } out.calm = top;
  // the same footstep, dry and in the rain
  const e = g.enemies.find((q) => q.type === 'errante'); e.setActive(true); const at = e.group.position.clone(); at.y += 1.68; at.x += e.cfg.hearWalk * 0.8;
  const hears = (h) => { e.suspicion = 0; e.state = 'patrol'; g.world.hush = h; e.perceiveSteps(at, false, true, false, 0.1); return e.suspicion > 0; };
  out.steps = [hears(1), hears(0.62)];
  const N = (sharp) => { e.suspicion = 0; e.state = 'patrol'; g.world.hush = 0.3; const q = at.clone(); q.x = e.group.position.x + 10; e.hearNoise(q, 17, sharp); return e.state === 'investigate' || e.suspicion > 0; };
  out.shot = N(false); out.brick = N(true);
  const wait = (n) => new Promise((ok) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : ok()); f(); });
  w.setStage(2, true); const slide = document.getElementById('set-bright'), ex = async (v) => { slide.value = v; slide.dispatchEvent(new Event('input', { bubbles: true })); await wait(3); return g.engine.u.exposure.value; };
  const lo = await ex(slide.min), hi = await ex(slide.max); out.bright = [lo, hi, +slide.min, +slide.max]; await ex(1);
  // the wind: a breeze, a gale, a kinder one for whoever asked for less motion, and none while the game is held
  const blows = (stage, calm) => { w.setStage(stage, true); w.lull = 0; w.calm = calm; w.blow(0.05); return w.wind.force; }, moves = (n) => { const a = w.wind.at; for (let k = 0; k < n; k++) w.blow(0.05); return w.wind.at - a; };
  out.wind = [blows(2, false), blows(9, false), blows(9, true)]; w.calm = false; const T = window.__THREE_GAME_TEST_HOOKS__; out.runs = moves(20); const seen = () => { const a = w.wind.at; return wait(12).then(() => w.wind.at - a); };
  g.player.teleport(146, g.world.groundAt(146, -462, 200), -462, 2.9); w.setStage(9, true); for (let k = 0; k < 900; k++) { await wait(1); if (g.ui.dialogueActive) g.ui.endDialogue(); }
  let m; g.scene.traverse((o) => { if (o.name === 'stray leaves') m = o; }); const M = new g.THREE.Matrix4(), V = new g.THREE.Vector3(); let on = 0, low = 0, held = 0; for (let k = 0; k < m.count; k++) { m.getMatrixAt(k, M); if (Math.abs(M.elements[0]) + Math.abs(M.elements[1]) + Math.abs(M.elements[2]) < 1e-6) continue; on++; V.setFromMatrixPosition(M); if (V.y < g.world.land.at(V.x, V.z) - 0.05) low++; if (g.world.physics.inside(V.x, V.y + 0.15, V.z)) held++; } out.leaves = [on, low, held];
  out.free = await seen(); T.setPausedForScreenshot(true); await wait(2); out.held = await seen(); T.setPausedForScreenshot(false);
  return out;
});
const ok = (n, c, d) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${n.padEnd(46)} ${d}`); if (!c) bad++; };
const f = (a) => JSON.stringify([].concat(a).map((v) => (typeof v === 'number' ? +v.toFixed(2) : v)));
ok('fair weather leaves hearing and sight alone', r.dry[0] === 0 && r.dry[1] === 1 && r.dry[2] === 1 && r.dry[3] > 6, f(r.dry));
ok('the storm builds, it does not switch on', r.building[0] > 0.2 && r.building[0] < 0.5, f(r.building));
ok('then breaks, and hides the sun', r.storm[0] === 1 && r.storm[1] === 1 && r.storm[2] < 0.5, f(r.storm));
ok('rain hushes footsteps outside, less under a roof', r.hush < 0.7 && r.hushIn > r.hush + 0.2, f([r.hush, r.hushIn]));
ok('thunder hushes far more', r.thunder < 0.35, f(r.thunder));
ok('lightning beats at most twice', r.beats >= 1 && r.beats <= 2, f(r.beats));
ok('reduced motion takes the flash out', r.calm < 0.25, f(r.calm));
ok('a walker hears a step when dry, misses it in rain', r.steps[0] && !r.steps[1], f(r.steps));
ok('under thunder a shot is missed, a brick is not', !r.shot && r.brick, f([r.shot, r.brick]));
ok('the brightness slider changes the picture', r.bright[1] / r.bright[0] > (r.bright[3] / r.bright[2]) * 0.95, f(r.bright));
ok('a breeze, then a gale, and gentler on request', r.wind[0] > 0.2 && r.wind[1] > r.wind[0] * 2 && r.wind[2] < r.wind[1] * 0.4 && r.runs > 0.5, f([...r.wind, r.runs]));
ok('nothing sways while the picture is held', r.held === 0 && r.free > 0.05, f([r.free, r.held]));
ok('leaves come down, none in a wall or the ground', r.leaves[0] > 15 && r.leaves[1] === 0 && r.leaves[2] <= r.leaves[0] * 0.05, f(r.leaves));
ok('no page errors', !errs.length, errs[0] || 'none');
await b.close(); process.exit(bad ? 1 : 0);
