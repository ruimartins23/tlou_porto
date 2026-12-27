// Can everything the story puts in the city be stood at, and walked to from the street?
// Checkpoints, chapter starts, route corners, beats, pickups, writings and the first post
// of every enemy. Prints what cannot, and exits 1.
//   node artifacts/waycheck.mjs
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' }), p = await b.newPage({ viewport: { width: 640, height: 400 } }), errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await p.addInitScript(() => { window.WebSocket = class { constructor() { this.readyState = 0; } addEventListener() {} removeEventListener() {} send() {} close() {} }; });
await p.addInitScript(() => { window.__cold = true; });    // no need to rehearse the picture
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188') + '/'); await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
const r = await p.evaluate(async () => {
  const g = window.__game, S = g.story, W = g.world, M = await import('/src/script.js'), G = S.guide, list = [], bad = []; S.setGate(S.gateN, false);
  const add = (kind, name, v) => list.push({ kind, name, v });
  for (const [ch, pts] of Object.entries(M.ROUTES)) pts.forEach((q, i) => add('route', `${ch}.${i} ${Array.isArray(q) ? q : q}`, S.at(q)));
  for (const [ch, [q]] of Object.entries(M.STARTS)) add('start', `chapter ${ch}`, S.at(q)); for (const q of M.BEATS) { add('beat', q.id, S.at(q.at)); if (q.cp) add('checkpoint', q.id, S.at(q.cp[0])); }
  for (const [id, q] of Object.entries(S.props)) add('thing', id, q.anchor); for (const q of S.interactables) add('use', q.id, q.pos); g.enemies.forEach((e, i) => { e.waypoints.forEach((w, k) => { if (!e.cfg.march || k % 4 === 0) add('enemy', `${i} ${e.type} ch${e.from} post ${k}`, w.isVector3 ? w : { x: w[0], y: w[1], z: w[2] }); }); });
  // one neighbourhood at a time, grown from the street
  const cells = new Map(); for (const q of list) { const k = `${Math.round(q.v.x / 70)}|${Math.round(q.v.z / 70)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(q); }
  const seeds = []; for (const [ch, pts] of Object.entries(M.ROUTES)) for (const q of pts) seeds.push(S.at(q)); const m = W.land.map.streets;
  for (const qs of cells.values()) {
    const cx = qs.reduce((s, q) => s + q.v.x, 0) / qs.length, cz = qs.reduce((s, q) => s + q.v.z, 0) / qs.length, seed = seeds.slice().sort((a, b2) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b2.x - cx, b2.z - cz))[0]; let nav = null;
    const n = G.ways.near(cx, cz, G.ways.ok), s2 = { x: G.ways.x[n], z: G.ways.z[n] }; { const o = W.offBridge(s2.x, s2.z), up = Math.abs(o.x) < 4 && o.z > -148 && o.z < 236; s2.y = up ? 61.24 : W.groundAt(s2.x, s2.z, W.land.at(s2.x, s2.z) + 1.6) ?? W.land.at(s2.x, s2.z); } W.nav.settle(...(Math.hypot(seed.x - cx, seed.z - cz) < 60 ? [seed.x, seed.y, seed.z] : [s2.x, s2.y, s2.z]));
    for (const q of qs) { const near = W.nav.near(q.v.x, q.v.y, q.v.z, q.kind === 'thing' || q.kind === 'use' ? 2 : 1.2, q.kind === 'thing' || q.kind === 'use' ? 1.8 : 1.4); if (near < 0) bad.push(`${q.kind.padEnd(10)} ${q.name} at ${[q.v.x, q.v.y, q.v.z].map((v) => v.toFixed(1))}: nobody can stand there`); }
    await new Promise((f) => setTimeout(f, 0));
  }
  return { n: list.length, bad };
});
console.log(r.bad.length || errs.length ? `FAIL  ${r.bad.length} of ${r.n}\n${r.bad.concat(errs).slice(0, 60).join('\n')}` : `PASS  all ${r.n} places can be walked to`); await b.close(); process.exit(r.bad.length || errs.length ? 1 : 0);
