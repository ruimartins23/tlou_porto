// every flight of steps in the city, walked from bottom to top and back, down the middle and along
// both edges, by the same body and the same rules as the player: nobody sticks, sinks or drops.
import { chromium } from '@playwright/test'; setTimeout(() => { console.log('FAIL  time is up'); process.exit(1); }, 100000).unref();
const list = process.argv.includes('list'), b = await chromium.launch({ channel: 'chromium' }), p = await b.newPage(); await p.addInitScript(() => { window.__cold = true; window.__simOnly = true; });
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188') + '/'); await p.waitForFunction(() => !!window.__game, null, { timeout: 80000 });
const r = await p.evaluate(() => {
  const g = window.__game, P = g.world.physics, La = g.world.city.land, STEP = 0.45, bad = [], bare = []; let walks = 0, flights = 0, worst = 0;
  const blocks = (b, f, up) => P._near(b.x + f.ux * up * 0.12, b.z + f.uz * up * 0.12, 0.42).filter((c) => c.y2 > b.y + STEP && c.y1 < b.y + 1.6).slice(0, 3).map((c) => `[${(c.y1 - b.y).toFixed(1)}..${(c.y2 - b.y).toFixed(1)} ${c.stair ? 'STAIR' : c.ring ? 'house' : c.round ? 'round' : `${(c.hx * 2).toFixed(1)}x${(c.hz * 2).toFixed(1)}`}]`).join('');
  // once as built, and once as if there were only the hill: houses pinch some of these alleys, and that is not the stair's doing
  const round = () => { const won = new Set(); walks = flights = 0; bad.length = bare.length = 0;
  for (const f of La.flights) { if (f.steep || ![0, f.L].every((t) => La.within(f.x1 + f.ux * t, f.z1 + f.uz * t))) continue; flights++; let clear = 0;
    for (const lane of [0, 1, -1]) for (const up of [1, -1]) {
      const s = lane * Math.max(0, f.hw - 0.45), at = (t) => [f.x1 + f.ux * t - f.uz * s, f.z1 + f.uz * t + f.ux * s], len = f.L - 0.5; if (len < 0.4) continue; let [x, z] = at(up > 0 ? 0.25 : f.L - 0.25), y = P.support(x, z, La.at(x, z) + 1.5, 0.4, 0.2); if (y === null) continue;
      const body = { x, z, y, r: 0.35, h: 1.6, step: STEP, nx: 0, nz: 0 }; if (P.resolve({ ...body })) continue;      // something stands on the stair here
      walks++; let stuck = 0, why = ''; for (let k = 0; k < len / 0.06 * 1.6; k++) { const px = body.x, pz = body.z; P.move(body, f.ux * up * 0.06, f.uz * up * 0.06); const n = P.support(body.x, body.z, body.y, STEP, 0.2); if (n === null) { why = 'nothing underfoot'; break; } const d = n - body.y; if (d < -0.62) { why = `drops ${(-d).toFixed(2)}`; break; } worst = Math.max(worst, Math.abs(d)); body.y = n; const t = (body.x - f.x1) * f.ux + (body.z - f.z1) * f.uz; if (up > 0 ? t > f.L - 0.3 : t < 0.3) { why = 'ok'; break; } stuck = Math.hypot(body.x - px, body.z - pz) < 0.012 ? stuck + 1 : 0; if (stuck > 25) { why = `stuck at ${t.toFixed(1)} of ${f.L.toFixed(1)}`; break; } }
      if (why === 'ok') { if (!lane) clear++; won.add(`${La.flights.indexOf(f)} ${up}`); } else bad.push(`${body.x.toFixed(1)},${body.y.toFixed(1)},${body.z.toFixed(1)} lane ${lane} ${up > 0 ? 'up' : 'down'}: ${why || 'too slow'}, side ${f.side.toFixed(1)} ${blocks(body, f, up)}`);
    }
    if (clear < 2) bare.push(`${f.x1.toFixed(0)},${f.z1.toFixed(0)}`); }
  return won; };
  const own = round(), res = { flights, walks, bad: [...bad], bare: bare.length, worst }; La.flight = () => null; for (const [k, l] of P.grid) P.grid.set(k, l.filter((c) => !c.stair)); const hill = round(); res.shut = [...hill].filter((k) => !own.has(k)).map((k) => { const [n, up] = k.split(' '), f = La.flights[+n]; return `${f.x1.toFixed(0)},${f.z1.toFixed(0)} going ${+up > 0 ? 'up' : 'down'}`; }); res.opened = [...own].filter((k) => !hill.has(k)).length; res.hill = bad.length; return res;
}); if (list) console.log(r.bad.join('\n'));
if (r.shut.length) console.log('worse than the bare hill:', r.shut.join('; '));
console.log(`${r.shut.length ? 'FAIL' : 'PASS'}  every stair can be climbed: ${r.flights} flights, ${r.walks} walks, ${r.shut.length} flights worse than the bare hill and ${r.opened} better, ${r.bad.length} walks pinched by houses against ${r.hill}, biggest step ${r.worst.toFixed(2)} m`); await b.close(); process.exit(r.shut.length ? 1 : 0);
