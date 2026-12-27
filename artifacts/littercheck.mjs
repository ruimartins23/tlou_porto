// Cans, bottles and footballs: kicked all over the city, they must come to rest on the ground, outside
// the walls, further down the hill if there is one; and only a foot in a hurry is heard.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' }), p = await b.newPage({ viewport: { width: 400, height: 260 } }), errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188') + '/'); await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__ && !!window.__game, null, { timeout: 90000 });
const R = []; const ok = (n, c, d) => { R.push(c); console.log(`${c ? 'PASS' : 'FAIL'}  ${n.padEnd(42)} ${d}`); };
const r = await p.evaluate(async () => {
  document.getElementById('btn-start').click(); const g = window.__game, L = g.litter, W = g.world, P = g.player, fr = (n = 1) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }); await fr(20); g.ui.endDialogue(); g.story.setStage(3); await fr(20); g.ui.endDialogue(); g.story.update = () => {}; for (const e of g.enemies) e.setActive?.(false);
  const out = { n: 0, late: 0, lost: 0, under: 0, inside: 0, up: 0, hills: 0, far: 0, bad: [], down: 0 }, onKick = L.onKick, onTap = L.onTap; L.onKick = L.onTap = null; let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, real = Math.random; Math.random = rnd;
  const places = [[44, -330], [-150, -467], [104, -193], [-20, 10], [142, -640], [524, -720], [38, 477], [162, -440], [-262, -246], [60, -40], [-60, 270], [118, -240]];
  for (const [X, Z] of places) for (const kind of ['can', 'bottle', 'ball']) for (let i = 0; i < 9; i++) {
    const k = L.sets[kind].k, a = rnd() * 6.283, x = X + (rnd() - 0.5) * 8, z = Z + (rnd() - 0.5) * 8, y = L.floor(x, z, W.land.at(x, z) + 0.6); if (y === null || y < L.dry || W.physics.blocked(x, z, y, 0.16, 0.5, 0.06)) continue;
    const it = { kind, k, x, y: y + k.r, z, vx: 0, vy: 0, vz: 0, yaw: rnd() * 6, roll: 0, tilt: 0, spin: 0, t: 0, rest: 0, slot: -1 }; L.kick(it, Math.sin(a), Math.cos(a), 5 + rnd() * 2, false, 'enemy'); let t = 0, low = 0; while (it.on && t < 26) { L.move(it, 0.0083); t += 0.0083; const f = L.floor(it.x, it.z, it.y + 0.6); if (f !== null) low = Math.min(low, it.y - f); }
    out.n++; const f = L.floor(it.x, it.z, it.y + 0.6), d = Math.hypot(it.x - x, it.z - z); out.far = Math.max(out.far, d); if (it.on) out.late++; if (it.y < -100 || f === null) { out.lost++; out.bad.push(`${kind} lost from ${x.toFixed(1)},${z.toFixed(1)}`); continue; } if (it.y - f < k.r - 0.03 || it.y - f > 0.3) { out.under++; out.bad.push(`${kind} ${(it.y - f).toFixed(2)} at ${it.x.toFixed(1)},${it.z.toFixed(1)}`); } if (W.physics.blocked(it.x, it.z, it.y - k.r, 0.01, 0.12, 0.05)) { out.inside++; out.bad.push(`${kind} in a wall at ${it.x.toFixed(1)},${it.z.toFixed(1)}`); } if (it.y - y - k.r < -0.5) out.down++; if (it.y - y - k.r > 0.5) out.up++;
  }
  Math.random = real; L.onKick = onKick; L.onTap = onTap;
  // who hears
  const e = g.enemies.find((q) => q.type === 'errante'), X = 142, Z = -640, hear = async (creep) => { P.keys = {}; P.teleport(X, W.groundAt(X, Z, W.land.at(X, Z) + 1), Z, 2.6); await fr(20); P.crouchToggle = creep; await fr(20); for (const [q, v] of [...L.items]) if (v && Math.hypot(v.x - X, v.z - Z) < 9) L.items.set(q, null); const x = X - Math.sin(2.6) * 1.8, z = Z - Math.cos(2.6) * 1.8, k = L.sets.can.k, it = { kind: 'can', k, x, y: L.floor(x, z, W.land.at(x, z) + 0.6) + k.r, z, vx: 0, vy: 0, vz: 0, yaw: 1, roll: 0, tilt: 0, spin: 0, dye: [0.2, 0.1, 0.1, 0.3], t: 0, rest: 0, slot: -1, moved: true, on: false }; L.items.set('test', it); let heard = 0; const h = e.hearNoise; e.hearNoise = (p, r) => { if (Math.hypot(p.x - x, p.z - z) < 2.5 && r >= 5) heard = Math.max(heard, r); }; P.keys.KeyW = true; if (!creep) P.keys.ShiftLeft = true; await fr(110); P.keys = {}; e.hearNoise = h; const went = Math.hypot(it.x - x, it.z - z); P.crouchToggle = false; return { heard, went }; };
  out.run = await hear(false); out.creep = await hear(true);
  P.teleport(142, W.groundAt(142, -640, W.land.at(142, -640) + 1), -640, 0); await fr(30); const R0 = 5, near = (key) => { const [i, j] = key.split(',').map(Number); return Math.abs(i - L.cx) <= R0 && Math.abs(j - L.cz) <= R0; }, lie = () => new Map([...L.items.entries()].filter(([a, v]) => v && a !== 'test' && near(a)).map(([a, v]) => [a, v])), one = lie(); P.teleport(44, W.groundAt(44, -330, W.land.at(44, -330) + 1), -330, 0); await fr(30); P.teleport(142, W.groundAt(142, -640, W.land.at(142, -640) + 1), -640, 0); await fr(30); { const two = lie(); let n = 0; for (const [a, v] of one) { const w = two.get(a); if (w && w.kind === v.kind && (v.moved || Math.hypot(w.x - v.x, w.z - v.z) < 0.001)) n++; } out.same = n === one.size && two.size === one.size && n > 8; out.about = n; }
  let ms = 0; for (let i = 0; i < 300; i++) { const t = performance.now(); L.update(0.016, P.position, [[g.ines.group, false, 'x']]); ms += performance.now() - t; } out.ms = ms / 300; return out;
});
ok('everything kicked comes to rest', !r.late && !r.lost, `${r.n} kicks in 12 places, ${r.late} still going, ${r.lost} lost`);
ok('on the ground, not in it or over it', !r.under, r.under ? r.bad.slice(0, 3).join('; ') : 'all');
ok('and outside the walls', !r.inside, r.inside ? r.bad.slice(0, 3).join('; ') : 'all');
ok('down the hill rather than up it', r.down > r.up * 3, `${r.down} ended lower, ${r.up} higher, furthest ${r.far.toFixed(0)} m`);
ok('running into one is heard', r.run.heard > 6 && r.run.went > 0.8, `${r.run.heard.toFixed(0)} m away, it went ${r.run.went.toFixed(1)} m`);
ok('creeping past one is not', !r.creep.heard, `it went ${r.creep.went.toFixed(2)} m`);
ok('the same things lie there when you come back', r.same, `${r.about} about`);
ok('and it costs nothing', r.ms < 0.25, `${r.ms.toFixed(3)} ms a frame`); ok('no errors', !errs.length, errs[0] || 'none');
console.log(`\n${R.filter(Boolean).length}/${R.length} litter checks passed`); await b.close(); process.exit(R.every(Boolean) ? 0 : 1);
