// Stepping aside from a blow: it has to work in every direction and against everybody, cost
// breath, never carry her through a wall or off an edge, and leave whoever struck wide open.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' }), p = await b.newPage({ viewport: { width: 480, height: 300 } }), errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188') + '/'); await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__ && !!window.__game, null, { timeout: 90000 });
const R = []; const ok = (n, c, d) => { R.push(c); console.log(`${c ? 'PASS' : 'FAIL'}  ${n.padEnd(44)} ${d}`); };
await p.evaluate(async () => {
  document.getElementById('btn-start').click(); const g = window.__game, P = g.player, fr = (n = 1) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }); await fr(20); g.ui.endDialogue(); g.story.setStage(3); await fr(30); g.ui.endDialogue(); g.story.update = () => {};
  for (const e of g.enemies) { e.home ??= e.setActive; e.setActive?.(false); }
  const key = (k, on) => { P.keys[k] = on; };
  // one of this kind strikes at (x, z); she holds `keys`, and Space goes down `late` seconds into it
  window.bout = async (type, keys, { x = 142, z = -640, slip = true, late = 0.08, hit = false, yaw = 2.6, stamina = 100 } = {}) => {
    const e = g.enemies.find((o) => o.type === type && !o.dead && !o.cfg.boss && !o.cfg.march); if (!e) return null; for (const o of g.enemies) if (o !== e) { o.active = false; o.group.visible = false; }
    const y = g.world.groundAt(x, z, g.world.land.at(x, z) + 1); P.teleport(x, y, z, yaw); P.health = 100; P.graceT = 0; P.stamina = stamina; P.staminaLock = false; P.slipRest = 0; g.weapons.owned.plank = true; g.weapons.switchTo?.('plank'); g.weapons.cooldown = 0; await fr(6);
    const X = x - Math.sin(yaw) * 1.4, Z = z - Math.cos(yaw) * 1.4; e.active = true; e.idle = false; e.dead = false; e.hp = e.cfg.hp; e.group.visible = true; e.group.position.set(X, g.world.groundAt(X, Z, y + 1), Z); if (e.walker) { e.walker.x = X; e.walker.z = Z; } e.state = 'chase'; e.suspicion = 1; e.lastSeenT = 0; e.stunT = e.attackT = e.windT = 0; e.openT = 0;
    let n = 0; while (!(e.windT > 0) && n++ < 240) await fr(); if (!(e.windT > 0)) return { type, none: true };
    const max = e.windMax, from = P.position.clone(), hp = e.hp; while (e.windT > max - late) await fr(); if (stamina < 100) P.stamina = stamina; const st = P.stamina;
    if (slip) { for (const k of keys) key(k, true); document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); await fr(2); key('Space', false); } const spent = st - P.stamina;
    let far = 0, wall = false, low = 1e9, open = 0; for (let i = 0; i < 45; i++) { await fr(); if (i === 12) for (const k of keys) key(k, false); far = Math.max(far, Math.hypot(P.position.x - from.x, P.position.z - from.z)); low = Math.min(low, P.feet - y); open = Math.max(open, e.openT || 0); if (hit && open && !P.slip) { hit = false; g.weapons.fire(); } if (g.world.physics.blocked(P.position.x, P.position.z, P.feet, 0.2, 1.4, 0.4)) wall = true; }
    for (const k of keys) key(k, false); return { type, hurt: 100 - P.health, far, wall, low, open, spent, blow: hp - e.hp };
  };
});
const go = (...a) => p.evaluate((a) => window.bout(...a), a), all = [];
for (const [type, keys] of [['errante', ['KeyD']], ['errante', ['KeyA']], ['errante', ['KeyS']], ['errante', []], ['errante', ['KeyW']], ['eco', ['KeyD']], ['corvo', ['KeyA']]]) { const r = await go(type, keys); all.push({ ...r, keys }); }
const said = (r) => `${r.type} ${r.keys.map((k) => k.at(-1)).join('') || '-'} ${r.none ? 'never struck' : `${r.far.toFixed(1)} m`}`;
ok('a blow goes past, whichever way she steps', all.every((r) => r && !r.none && r.hurt === 0), all.map((r) => said(r) + (r.hurt ? ` HURT ${r.hurt}` : '')).join(', '));
ok('it is one step, not a leap', all.every((r) => r.far > 1.1 && r.far < 3.2), `${Math.min(...all.map((r) => r.far)).toFixed(2)} to ${Math.max(...all.map((r) => r.far)).toFixed(2)} m`);
ok('whoever struck is left open', all.every((r) => r.open > 0.8), all.map((r) => r.open.toFixed(1)).join(' '));
const still = await go('errante', [], { slip: false }); ok('and standing still still hurts', still.hurt > 5, `${still.hurt} lost`);
const answer = await go('errante', ['KeyD'], { hit: true }); ok('hitting back then counts for more', answer.blow > 60, `${answer.blow.toFixed(0)} of 90, a plank alone does 48`);
ok('it takes breath', all.every((r) => r.spent > 5), `${all[0].spent.toFixed(0)} of 100`);
const spent = await go('errante', ['KeyD'], { stamina: 2 }); ok('and cannot be done without any', spent.far < 1.3 || spent.hurt > 0, `${spent.far.toFixed(1)} m, ${spent.hurt} lost`);
const tight = []; for (const [x, z] of [[44, -330], [-150, -467], [104, -193], [-37, 40]]) for (const k of ['KeyA', 'KeyD', 'KeyS']) { const r = await go('errante', [k], { x, z }); if (r && !r.none) tight.push({ ...r, at: `${x},${z} ${k}` }); }
ok('never into a wall or off an edge', tight.length > 6 && tight.every((r) => !r.wall && r.low > -1.2), `${tight.length} steps in lanes and on the quay${tight.filter((r) => r.wall || r.low <= -1.2).map((r) => ` BAD ${r.at} ${r.low.toFixed(1)}`).join('')}`);
ok('no errors', !errs.length, errs[0] || 'none');
console.log(`\n${R.filter(Boolean).length}/${R.length} sidestep checks passed`); await b.close(); process.exit(R.every(Boolean) ? 0 : 1);
