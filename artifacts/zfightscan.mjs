// Two faces on the same plane flicker against each other as the camera moves — the
// "visual glitch" nobody can screenshot. Cast rays down through the whole city and
// report every column where two different meshes are hit within a few millimetres.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
const r = await p.evaluate(() => {
  const g = window.__game, T = g.THREE;
  const meshes = []; g.scene.traverse((o) => { if (o.isMesh && o.visible && !o.isSprite && !o.userData.dynamic) meshes.push(o); });
  const inCam = (o) => { let q = o; while (q) { if (q === g.camera) return true; q = q.parent; } return false; };
  const rc = new T.Raycaster(); const found = []; let cols = 0;
  for (let x = -120; x <= 130; x += 2) for (let z = -200; z <= 130; z += 2) {
    cols++;
    // off the integer grid: a ray down a box edge or a face diagonal reports two
    // triangles at one point, which is not a fight
    rc.set(new T.Vector3(x + 0.37, 80, z + 0.41), new T.Vector3(0, -1, 0));
    const hits = rc.intersectObjects(meshes, false).filter((h) => !inCam(h.object));
    for (let i = 1; i < hits.length; i++) {
      const a = hits[i - 1], c = hits[i];
      if (a.object !== c.object && Math.abs(a.distance - c.distance) < 0.004 && a.face && c.face && Math.abs(a.face.normal.dot(c.face.normal)) > 0.98) {
        found.push({ x, z, y: +a.point.y.toFixed(2), a: a.object.geometry.type + (a.object.userData.baked ? '(baked)' : ''), b: c.object.geometry.type + (c.object.userData.baked ? '(baked)' : ''), aName: a.object.name, bName: c.object.name });
      }
    }
  }
  // group by rounded height and geometry pair so the same slab is one line
  const groups = {};
  for (const f of found) { const k = `${f.y}|${f.a}|${f.b}`; (groups[k] ||= { ...f, n: 0, xs: [1e9, -1e9], zs: [1e9, -1e9] }); const G = groups[k]; G.n++; G.xs = [Math.min(G.xs[0], f.x), Math.max(G.xs[1], f.x)]; G.zs = [Math.min(G.zs[0], f.z), Math.max(G.zs[1], f.z)]; }
  return { cols, found: found.length, groups: Object.values(groups).sort((u, v) => v.n - u.n) };
});
// Second pass, no rays: every axis-aligned box and horizontal plane in the city, paired
// analytically. A 0.4m strip between two probe columns is invisible to the grid above —
// the quay edge box sat level with the cobbles along the whole river front and
// flickered between the mooring posts — but a footprint overlap is a footprint overlap.
const a = await p.evaluate(() => {
  const g = window.__game, T = g.THREE;
  const faces = [];   // { y, x1, x2, z1, z2, o, side }
  g.scene.traverse((o) => {
    if (!o.isMesh || o.userData.baked || o.userData.dynamic || o.isSprite) return;
    const pr = o.geometry.parameters; if (!pr) return;
    o.updateWorldMatrix(true, false);
    const e = new T.Euler().setFromRotationMatrix(o.matrixWorld);
    const rot = (v) => Math.abs(Math.round(v / (Math.PI / 2)) * (Math.PI / 2) - v) < 1e-3;
    if (!rot(e.x) || !rot(e.y) || !rot(e.z)) return;   // only world-aligned shapes
    const bb = new T.Box3().setFromObject(o); const sz = bb.getSize(new T.Vector3());
    if (sz.x > 400 || sz.z > 400) return;               // backdrop hills and the sky
    if (o.geometry.type === 'BoxGeometry') {
      faces.push({ y: bb.max.y, x1: bb.min.x, x2: bb.max.x, z1: bb.min.z, z2: bb.max.z, o, side: 'top' });
      faces.push({ y: bb.min.y, x1: bb.min.x, x2: bb.max.x, z1: bb.min.z, z2: bb.max.z, o, side: 'bottom' });
    } else if (o.geometry.type === 'PlaneGeometry' && sz.y < 0.01) {
      faces.push({ y: bb.max.y, x1: bb.min.x, x2: bb.max.x, z1: bb.min.z, z2: bb.max.z, o, side: 'plane' });
    }
  });
  faces.sort((u, v) => u.y - v.y);
  const out = [];
  for (let i = 0; i < faces.length; i++) {
    const A = faces[i];
    for (let j = i + 1; j < faces.length && faces[j].y - A.y < 0.004; j++) {
      const B = faces[j];
      if (A.o === B.o) continue;
      const ox = Math.min(A.x2, B.x2) - Math.max(A.x1, B.x1), oz = Math.min(A.z2, B.z2) - Math.max(A.z1, B.z1);
      if (ox > 0.02 && oz > 0.02 && ox * oz > 0.05) {
        const d = (F) => `${F.o.geometry.type}${F.side === 'plane' ? '' : ' ' + F.side} x${F.x1.toFixed(1)}..${F.x2.toFixed(1)} z${F.z1.toFixed(1)}..${F.z2.toFixed(1)}${F.o.visible || F.o.userData.bakedAway ? '' : ' hidden'}`;
        out.push({ y: +A.y.toFixed(2), area: +(ox * oz).toFixed(1), a: d(A), b: d(B) });
      }
    }
  }
  return { faces: faces.length, out: out.sort((u, v) => v.area - u.area) };
});
console.log(`\nanalytic pass: ${a.faces} horizontal faces, ${a.out.length} overlapping coplanar pairs`);
for (const o of a.out.slice(0, 30)) console.log(`  y=${String(o.y).padStart(7)}  ${String(o.area).padStart(7)}m²  ${o.a}  |  ${o.b}`);
console.log(`${r.cols} columns, ${r.found} coplanar pairs in ${r.groups.length} groups`);
for (const g of r.groups.slice(0, 25)) console.log(`  y=${String(g.y).padStart(6)}  ${String(g.n).padStart(4)} cols  x ${g.xs[0]}..${g.xs[1]}  z ${g.zs[0]}..${g.zs[1]}  ${g.a} vs ${g.b}`);
await b.close();
