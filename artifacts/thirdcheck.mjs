// The body on screen and the camera behind it: how she walks, where the lens goes, whether
// bullets land where the reticle is, how people fall, how bricks bounce, and that every
// sound asked for is a recording that is really there.
import { chromium } from '@playwright/test'; import fs from 'node:fs';
const b = await chromium.launch({ channel: 'chromium', args: ['--autoplay-policy=no-user-gesture-required'] }), p = await b.newPage({ viewport: { width: 640, height: 360 } }), errs = new Set();
p.on('pageerror', (x) => errs.add(String(x.stack).slice(0, 400))); p.on('console', (m) => { if (m.type() === 'error') errs.add(m.text().slice(0, 300)); });
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188') + '/'); await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 90000 });
const R = []; const ok = (n, c, d) => { R.push(c); console.log(`${c ? 'PASS' : 'FAIL'}  ${n.padEnd(46)} ${d}`); };

await p.evaluate(async () => {
  const H = window.__THREE_GAME_TEST_HOOKS__; await H.setState('active-play'); const g = window.__game, P = g.player; g.story.update = () => {}; g.ui.endDialogue(); P.frozen = false; g.enemies.forEach((q) => q.setActive(false)); g.weapons.give('revolver', 30);
  window.T = { H, g, P, W: g.world, I: g.ines, B: g.ines.body,
    go: async (x, z, yaw = 0) => { P.keys = {}; P.crouchToggle = false; g.weapons.aiming = false; P.pitch = 0; P.teleport(x, g.world.groundAt(x, z, 200), z, yaw); await g.world.city.settle(P.position); window.__simOnly = true; H.advance(0.4); P.health = 100; } };
  window.__simOnly = true;
});

// ---- the walk
const gait = await p.evaluate(async () => {
  const { H, g, P, B, go } = T, at = new g.THREE.Vector3(), out = {}; await go(146, -600);
  let best = { d: 0 }; for (let x = 104; x < 188; x += 6) for (let z = -750; z < -550; z += 12) { const y = g.world.groundAt(x, z, 200); if (y === null) continue; for (let a = 0; a < 6.28; a += 0.4) { const h = g.world.physics.raycast(x, y + 0.7, z, -Math.sin(a), 0, -Math.cos(a), 60), d = h ? h.t : 60; if (d > best.d) best = { d, x, z, a }; } }
  for (const [n, keys, low] of [['walk', ['KeyW']], ['run', ['KeyW', 'ShiftLeft']], ['creep', ['KeyW'], true]]) {
    await go(best.x, best.z, best.a); for (const k of keys) P.keys[k] = true; P.crouchToggle = !!low; const x0 = P.position.x, z0 = P.position.z; let up = 0, t = 0; const top = () => Math.hypot(P.vel.x, P.vel.z); for (; t < 1.5; t += 1 / 60) { P.stamina = 999; H.advance(1 / 60); }
    let steps = 0, d = 0, n1 = 0, slide = 0, now = 0; const beat = []; const on = B.onStep, was = { L: null, R: null }, G = B.group.position; B.onStep = () => { steps++; beat.push([now, d]); }; const hip = []; let x = G.x, z = G.z, gap = 0;
    for (let i = 0; i < 150; i++) { now = i / 60; P.stamina = 999; H.advance(1 / 60); d += Math.hypot(G.x - x, G.z - z); x = G.x; z = G.z; B.group.updateMatrixWorld(true); hip.push(B.bones.hips.getWorldPosition(at).y - P.feet); for (const S of ['L', 'R']) { B.bones[`toe.${S}`].getWorldPosition(at); const f = B.up?.[S], y = at.y - g.world.physics.support(at.x, at.z, P.feet, 0.5, 0.04); if (y < 0.035 && was[S]) { n1++; slide += Math.hypot(at.x - was[S][0], at.z - was[S][1]); } was[S] = y < 0.035 ? [at.x, at.z] : null; } }
    B.onStep = on; const v = d / 2.5; P.keys = {}; let stop = 0; for (let i = 0; i < 90 && top() > 0.1; i++) { const a = P.position.x, c = P.position.z; H.advance(1 / 60); stop += Math.hypot(P.position.x - a, P.position.z - c); }
    out[n] = { v, rate: beat.length > 2 ? (beat.length - 1) / (beat.at(-1)[0] - beat[0][0]) : 0, stride: beat.length > 2 ? (beat.at(-1)[1] - beat[0][1]) / (beat.length - 1) : 9, slide: slide / Math.max(1, n1) * 60, stop, jolt: Math.max(...hip.slice(4).map((h, i) => Math.abs(h - 2 * hip[i + 2] + hip[i]))) * 100 };
  }
  await go(best.x, best.z, best.a); P.keys.KeyW = P.keys.ShiftLeft = true; let t = 0; for (; t < 2; t += 1 / 60) { P.stamina = 999; H.advance(1 / 60); if (Math.hypot(P.vel.x, P.vel.z) > 6) break; } P.keys = {}; out.rise = t; return out;
});
const f = (o) => `${o.v.toFixed(1)} m/s, ${o.rate.toFixed(1)} steps a second of ${o.stride.toFixed(2)} m`;
ok('walks at a person\'s pace', gait.walk.rate > 1.8 && gait.walk.rate < 3.1 && gait.walk.stride < 1.7, f(gait.walk)); ok('runs like one', gait.run.rate > 2.7 && gait.run.rate < 4 && gait.run.stride < 2.5, f(gait.run)); ok('creeps', gait.creep.rate > 1.4 && gait.creep.rate < 3, f(gait.creep));
ok('feet stay where they are put', gait.walk.slide < 25 && gait.creep.slide < 25, `slide ${gait.walk.slide.toFixed(0)} cm/s walking, ${gait.creep.slide.toFixed(0)} creeping, ${gait.run.slide.toFixed(0)} running`);
ok('hips glide, and do not drop at every step', gait.run.jolt < 5 && gait.walk.jolt < 4, `sharpest change of course in a thirtieth of a second: ${gait.run.jolt.toFixed(1)} cm running, ${gait.walk.jolt.toFixed(1)} walking`);
ok('has weight', gait.rise > 0.25 && gait.rise < 1 && gait.run.stop > 0.4 && gait.run.stop < 2, `${gait.rise.toFixed(2)} s to a run, ${gait.run.stop.toFixed(2)} m to stop`);

// ---- the lens
const lens = await p.evaluate(async () => {
  const { H, g, P, I, W, go } = T, bad = [], S = g.story, c = g.camera; let n = 0, seen = 0, close = 0;
  for (const name of ['shelterIn', 'quay', 'saoJoao', 'floresFoot', 'stationHall', 'radio', 'bolhaoGate', 'amparo', 'tower', 'wounded', 'cavesDoor', 'amelia', 'escura']) {
    const v = S.at(name); P.keys = {}; P.pitch = 0; P.teleport(v.x, W.groundNear(v.x, v.z, v.y, 0.6, 3) ?? v.y, v.z, 0); await W.city.settle(P.position);
    for (let a = 0; a < 6.2; a += 0.785) for (const t of [-0.5, 0.1, 0.6]) { P.yaw = a; P.pitch = t; H.advance(0.35); n++; if (I.group.visible && g.follow.thin < 0.5) seen++; if (g.follow.d < 0.5) close++;
      const e = P.position, dx = c.position.x - e.x, dy = c.position.y - (e.y - 0.2), dz = c.position.z - e.z, d = Math.hypot(dx, dy, dz), h = W.physics.raycast(e.x, e.y - 0.2, e.z, dx / d, dy / d, dz / d, d, 8), under = c.position.y < (W.groundNear(c.position.x, c.position.z, e.y, 1.5, 6) ?? -99) + 0.02; if (h || under || !isFinite(d)) bad.push(`${name} ${a.toFixed(1)}/${t} ${h ? 'behind a wall' : 'under the floor'}`); }
  } return { n, bad, seen, close };
});
ok('the lens never goes through anything', lens.bad.length === 0, `${lens.n} views in 13 places, ${lens.bad.length} bad ${lens.bad.slice(0, 3).join('; ')}`); ok('she is in the picture', lens.seen / lens.n > 0.93, `${(lens.seen / lens.n * 100).toFixed(0)}% of them, ${lens.close} squeezed`);

// ---- the girl beside her
const girl = await p.evaluate(async () => {
  const { H, g, P, W } = T, S = g.story, F = g.follower, c = g.camera, bad = []; let n = 0, far = 0; F.setActive(true);
  for (const name of ['shelterIn', 'saoJoao', 'floresMid', 'stationHall', 'bolhaoGate', 'liberdade', 'escura', 'cavesDoor']) {
    const v = S.at(name); P.keys = {}; P.pitch = 0; P.teleport(v.x, W.groundNear(v.x, v.z, v.y, 0.6, 3) ?? v.y, v.z, 0); await W.city.settle(P.position); F.teleportTo(new g.THREE.Vector3(v.x, W.groundNear(v.x, v.z, v.y, 0.6, 3) ?? v.y, v.z)); H.advance(2);
    for (const [turn, walk] of [[0, 0], [1.6, 0], [3.1, 0], [-1.6, 0], [0, 1], [2.4, 1]]) { P.yaw = turn; P.keys = walk ? { KeyW: true } : {}; H.advance(1.5); for (let i = 0; i < 20; i++) { H.advance(0.05); n++; const q = F.group.position, d = Math.hypot(q.x - c.position.x, q.z - c.position.z); if (d < 0.75 && F.group.visible) bad.push(`${name} ${turn} ${walk ? 'walking' : 'standing'} ${d.toFixed(2)}`); if (Math.hypot(q.x - P.position.x, q.z - P.position.z) > 6) far++; } P.keys = {}; }
  } F.setActive(false); return { n, bad, far };
});
ok('Beatriz keeps out of the lens', girl.bad.length / girl.n < 0.03 && girl.far / girl.n < 0.03, `${girl.bad.length} of ${girl.n} moments too close, ${girl.far} too far ${[...new Set(girl.bad)].slice(0, 3).join('; ')}`);

// ---- the reticle and the bullet
const aim = await p.evaluate(async () => {
  const { H, g, P, W, go } = T, out = []; for (const [d, side] of [[2.5, 0], [6, 1], [12, -2], [22, 3], [2.0, 0.6]]) {
    await go(128, -634); const q = g.enemies.find((o) => !o.dead && o.type === 'corvo' && !o.cfg.boss), x = 128 + side, z = -634 - d; q.setActive(true); q.group.position.set(x, W.groundAt(x, z, 200), z); q.group.rotation.y = 0; q.update(1 / 60, 0, P.position, false, false, () => {}); q.active = true; const up = q.update; q.update = () => {}; g.weapons.switchTo('revolver'); g.weapons.aiming = true; const m = q.figure.bones.chest; q.group.updateMatrixWorld(true); const v = m.getWorldPosition(new g.THREE.Vector3()); P.aimAt(v.x, v.y, v.z); H.advance(0.5); P.aimAt(v.x, v.y, v.z); H.advance(0.1);
    const s = v.clone().project(g.camera), hp = q.hp; g.weapons.ammoInMag.revolver = 6; const on = g.weapons.onTarget === q; g.weapons.cooldown = 0; g.weapons.fire(); H.advance(0.05); out.push({ d, off: Math.hypot(s.x, s.y), hit: q.hp < hp || q.dead, on }); q.update = up; q.hp = q.cfg.hp; if (q.dead) out.at(-1).dead = 1; q.setActive(false);
  } return out;
});
ok('bullets go where the reticle is', aim.every((a) => a.hit && a.on && a.off < 0.06), aim.map((a) => `${a.d} m ${a.hit ? 'hit' : 'MISS'}${a.on ? '' : ' (no cue)'}`).join(', '));

// ---- dying
const falls = await p.evaluate(async () => {
  const { H, g, P, W, go } = T, out = [], places = [['a square', 128, -634, 0], ['a steep street', -16, -22, 0.4], ['steps', ...(() => { const v = g.story.at('escura'); return [v.x, v.z]; })(), 0], ['against a wall', ...(() => { const y = W.groundAt(44, -330, 200); let b = null; for (let a = 0; a < 6.28; a += 0.2) { const h = W.physics.raycast(44, y + 1, -330, Math.sin(a), 0, Math.cos(a), 30, 1); if (h && Math.abs(h.ny) < 0.2 && (!b || h.t < b.t)) b = { t: h.t, a }; } return [44 + Math.sin(b.a) * (b.t - 0.9), -330 + Math.cos(b.a) * (b.t - 0.9), b.a]; })()]];
  let k = 0; for (const [n, x, z, a] of places) for (const type of ['errante', 'corvo']) {
    await go(x, z); const q = g.enemies.filter((o) => !o.dead && o.type === type && !o.cfg.boss)[0]; if (!q) continue; const y = W.groundAt(x, z, 200); q.setActive(true); q.group.position.set(x, y, z); q.group.rotation.y = a + (k % 2) * Math.PI; q.update(1 / 60, 0, P.position, false, false, () => {}); q.away = 4; q.group.position.set(x, y, z); let thud = 0; const pl = g.audio?.play; q.audio = { play: (s) => { if (s === 'bodyFall') thud++; } }; q.goX = q.goZ = 0;
    q.takeHit(9999, { x: Math.sin(a), z: Math.cos(a) }, { force: [3, 7.5, 4.2][k++ % 3], part: ['body', 'head', 'leg'][k % 3] }); const D = q.figure.doll; if (!D) { out.push({ n, type, none: 1 }); continue; } let t = 0; for (; t < 8 && !D.asleep; t += 1 / 60) q.update(1 / 60, 0, P.position, false, false, () => {});
    const pts = Object.values(D.P), low = Math.min(...pts.map((o) => o.p.y - (W.physics.floorAt(o.p.x, o.p.z, o.p.y + 0.5) ?? -99))), high = Math.max(...pts.map((o) => o.p.y - (W.physics.support(o.p.x, o.p.z, o.p.y, 0.3, 0.02) ?? -99))), len = Math.max(...D.rods.map(([c, d, l]) => Math.abs(c.p.distanceTo(d.p) - l) / l)); const cx = D.P.chest.p, inside = W.physics.blocked(cx.x, cx.z, cx.y + 0.05, 0.02, 0.05, 0.02);
    out.push({ n, type, t: D.asleep ? D.t : 99, low, high, len, thud, inside: !!inside, nan: pts.some((o) => !isFinite(o.p.x + o.p.y + o.p.z)) }); q.audio = g.audio; q.setActive(false);
  } return out;
});
const badF = falls.filter((o) => o.none || o.nan || o.t > 7.2 || o.low < -0.02 || o.high > 0.75 || o.len > 0.12 || !o.thud);
const guard = await p.evaluate(async () => {
  const { H, g, P, I, W, go } = T, out = {}, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), hurt = P.takeDamage; P.takeDamage = () => false;
  for (const [n, keys] of [['gives ground', ['KeyS']], ['circles', ['KeyA']], ['runs', ['KeyS', 'ShiftLeft']]]) {
    await go(143, -650, 0); const e = g.enemies.find((q) => !q.dead && !q.cfg.boss && !q.cfg.march); e.setActive(true); e.idle = false; const was = e.update; e.update = () => {}; e.state = 'chase'; P.keys = {}; for (const k of keys) P.keys[k] = true; let worst = 0;
    for (let i = 0; i < 70; i++) { const q = e.group.position; q.set(P.position.x, P.feet, P.position.z - 2.2); e.state = 'chase'; P.yaw = 0; P.stamina = 999; H.advance(1 / 60); if (i > 25) worst = Math.max(worst, Math.abs(wrap(Math.atan2(q.x - P.position.x, q.z - P.position.z) - I.face))); }
    out[n] = worst; e.update = was; e.setActive(false); P.keys = {}; H.advance(0.5);
  }
  P.takeDamage = hurt; return out;
});
ok('squares up to what is on her', guard['gives ground'] < 0.35 && guard.circles < 0.35, Object.entries(guard).map(([k, v]) => `${k}: ${(v * 57.3).toFixed(0)}° off`).join(', ')); ok('and turns to run', guard.runs > 1.5, `${(guard.runs * 57.3).toFixed(0)}° off`);
ok('bodies fall and lie still', falls.length >= 7 && !badF.length, `${falls.length} falls in 4 places, at rest within ${Math.max(...falls.map((o) => o.t)).toFixed(1)} s, bones true to ${(Math.max(...falls.map((o) => o.len)) * 100).toFixed(0)}%${badF.length ? ' BAD ' + JSON.stringify(badF.slice(0, 3)) : ''}`);

// ---- bricks
const brick = await p.evaluate(async () => { const { H, g, P, W, go } = T, out = []; for (const [x, z, yaw, pitch] of [[128, -634, 0, 0.1], [-16, -22, 3.5, 0.1], [44, -330, 1.9, 0.05], [128, -634, 0, -1.2]]) { await go(x, z, yaw); P.pitch = pitch; P.bricks = 1; P.throwBrick(W.scene, g.enemies); const B = P.thrownBricks.at(-1); let t = 0; for (; B.alive && t < 9; t += 1 / 60) H.advance(1 / 60); const m = B.mesh.position; out.push({ t, y: m.y - P.groundHeightAt(m.x, m.z, m.y + 0.3) }); } return out; });
ok('bricks come to rest on the ground', brick.every((o) => o.t < 5 && Math.abs(o.y) < 0.12), brick.map((o) => `${o.t.toFixed(1)} s`).join(', '));

// ---- the recordings
const snd = await p.evaluate(async () => { const g = window.__game, A = g.audio, S = A.sounds; A.init?.(); await A.ctx?.resume?.(); const t0 = performance.now(); while ((!S.kept.size || !S.count || S.kept.size < Object.values(S.count).reduce((a, n) => a + n, 0)) && performance.now() - t0 < 12000) await new Promise((r) => setTimeout(r, 100));
  const names = ['revolverFire', 'shotgunFire', 'corvoShot', 'dryFire', 'weaponSwitch', 'raise', 'reloadStart', 'reloadDone', 'shotgunShut', 'swing', 'throw', 'land', 'vault', 'bodyFall', 'brickLand', 'brickHit', 'bottleBreak', 'molotov', 'takedown', 'chip', 'clang', 'splinter', 'plankWall', 'pickup', 'bandage', 'craft', 'gateSlam', 'step', 'stepRun', 'stepCrouch', 'stepBoot', 'stepInfected'], where = g.player.position;
  const loud = [...S.kept].map(([k, v]) => { const d = (v.buffer || v).getChannelData(0); let m = 0; for (let i = 0; i < d.length; i += 3) m = Math.max(m, Math.abs(d[i])); return [k, m]; }); return { state: A.ctx?.state, got: S.kept.size, want: Object.values(S.count || {}).reduce((a, n) => a + n, 0), missing: names.filter((n) => !S.play(n, where)), quiet: loud.filter(([, m]) => m < 0.05 || m > 1.0).map(([k]) => k), blows: ['plank', 'shot', 'hurt'].filter((k) => !A.voices?.blow?.(k, where, 0.01)) }; });
const files = fs.readdirSync(new URL('../public/sound/', import.meta.url)).filter((x) => x.endsWith('.mp3')).length;
ok('every sound of a fight is a recording', snd.got === snd.want && snd.want === files && !snd.missing.length && !snd.blows.length, `${snd.got}/${snd.want} loaded, ${files} on disk${snd.missing.length ? ', missing ' + snd.missing : ''}${snd.blows.length ? ', no blow ' + snd.blows : ''}`); ok('none silent or clipped', !snd.quiet.length, snd.quiet.join(' ') || 'levels fine');
ok('no errors', !errs.size, [...errs].slice(0, 2).join(' | ') || 'none');
console.log(`\n${R.filter(Boolean).length}/${R.length} third-person checks passed`); await b.close(); process.exit(R.every(Boolean) ? 0 : 1);
