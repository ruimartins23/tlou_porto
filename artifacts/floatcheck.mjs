// Anything sitting in mid-air with nothing under it. Run against the unmerged scene
// (?nobake) so each authored piece can be tested on its own.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188') + '/?nobake', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__game, null, { timeout: 40000 });
const r = await p.evaluate(() => {
  const g = window.__game, T = g.THREE;
  g.scene.updateMatrixWorld(true);
  const rc = new T.Raycaster(); rc.camera = g.camera;
  const skip = (o) => {
    let q = o;
    while (q) {
      if (q === g.camera) return true;                  // view-models ride the camera
      if (q.userData && q.userData.dynamic) return true; // boats, crows
      q = q.parent;
    }
    return false;
  };
  const targets = [];
  g.scene.traverse((o) => { if (o.isMesh && o.visible && !skip(o)) targets.push(o); });
  const box = new T.Box3(), c = new T.Vector3();
  // A window sill has nothing under it and is perfectly fine. Genuinely floating means
  // isolated: no neighbouring geometry in any direction, and no ground beneath.
  const DIRS = [[0,-1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,1,0]].map((d) => new T.Vector3(...d));
  const out = [];
  for (const o of targets) {
    if (!o.geometry.attributes || !o.geometry.attributes.position) continue;
    box.setFromObject(o);
    if (!isFinite(box.min.y) || box.max.y > 60) continue;
    const span = box.max.y - box.min.y;
    if (span > 12 || Math.max(box.max.x - box.min.x, box.max.z - box.min.z) > 14) continue;
    box.getCenter(c);
    const radius = Math.max(box.max.x - box.min.x, span, box.max.z - box.min.z) / 2;
    let nearest = 99;
    for (const d of DIRS) {
      rc.set(c.clone().addScaledVector(d, radius + 0.05), d);
      rc.far = 2.2;
      const h = rc.intersectObjects(targets, false).filter((x) => x.object !== o)[0];
      if (h) nearest = Math.min(nearest, h.distance);
    }
    // Is there any collision volume in the column below this thing? walkables only
    // cover authored floor planes, so most of the city reads as "no ground" to them;
    // solids are the real answer to "is anything holding this up".
    let support = 99;
    for (const so of g.world.solids) {
      if (c.x < so.x1 - 0.4 || c.x > so.x2 + 0.4 || c.z < so.z1 - 0.4 || c.z > so.z2 + 0.4) continue;
      if (so.y2 > box.min.y + 0.2) { support = 0; break; }   // it is inside or on top of one
      support = Math.min(support, box.min.y - so.y2);
    }
    // and floor planes are walkables, not solids, so a market stall standing on one has
    // no solid beneath it and is perfectly well supported
    const gy = g.world.groundAt(c.x, c.z, box.min.y + 1.5);
    if (gy !== null) support = Math.min(support, Math.max(0, box.min.y - gy));
    if (nearest > 2.1 && support > 2.5) {
      out.push({ y: +box.min.y.toFixed(2), aboveGround: +support.toFixed(2),
        pos: [+c.x.toFixed(1), +c.z.toFixed(1)], geo: o.geometry.type,
        size: [+(box.max.x - box.min.x).toFixed(1), +span.toFixed(1), +(box.max.z - box.min.z).toFixed(1)] });
    }
  }
  return { checked: targets.length, floating: out.sort((a, z) => z.aboveGround - a.aboveGround) };
});
console.log(`checked ${r.checked} meshes, ${r.floating.length} isolated in mid-air`);
for (const f of r.floating.slice(0, 22)) console.log('  ', JSON.stringify(f));
await b.close();
