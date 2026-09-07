// Compare the ground/line-of-sight queries with and without the static bake. These
// raycast mesh references directly, so merging the city is exactly the change that
// could break them silently.
import { chromium } from '@playwright/test';
const SAMPLE = `(() => {
  const g = window.__game, T = g.THREE;
  const out = [];
  for (let x = -110; x <= 120; x += 7) for (let z = -195; z <= 115; z += 7) {
    const y = g.world.groundAt(x, z, 60);
    out.push(y === null ? 'n' : y.toFixed(2));
  }
  const rc = new T.Raycaster(); rc.camera = g.camera;
  let occ = 0;
  for (let i = 0; i < 400; i++) {
    const a = (i / 400) * Math.PI * 2;
    rc.set(new T.Vector3(20, 14, -60), new T.Vector3(Math.cos(a), 0.05, Math.sin(a)));
    rc.far = 90;
    if (rc.intersectObjects(g.world.occluders, false).length) occ++;
  }
  return { ground: out.join(','), occluderHits: occ, solids: g.world.solids.length,
    walkables: g.world.walkables.length, occluders: g.world.occluders.length };
})()`;
const b = await chromium.launch();
const run = async (url) => {
  const p = await b.newPage();
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  const r = await p.evaluate(SAMPLE);
  await p.close();
  return r;
};
const baked = await run('http://127.0.0.1:5188/');
const raw = await run('http://127.0.0.1:5188/?nobake');
const a = baked.ground.split(','), c = raw.ground.split(',');
let diff = 0, worst = 0;
for (let i = 0; i < a.length; i++) {
  if (a[i] === c[i]) continue;
  diff++;
  if (a[i] !== 'n' && c[i] !== 'n') worst = Math.max(worst, Math.abs(+a[i] - +c[i]));
}
console.log(JSON.stringify({ samples: a.length, groundMismatches: diff, worstDelta: +worst.toFixed(3),
  occluderHits: { baked: baked.occluderHits, raw: raw.occluderHits },
  counts: { baked: { s: baked.solids, w: baked.walkables, o: baked.occluders },
            raw: { s: raw.solids, w: raw.walkables, o: raw.occluders } } }, null, 2));
await b.close();
