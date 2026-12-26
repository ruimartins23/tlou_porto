// Two surfaces on the same plane flicker against each other as the camera moves: the glitch
// nobody can screenshot. Take every triangle the city draws, put the ones that share a
// plane together, and lay a 25cm grid over them. Where two different materials cover the
// same point facing the same way, out in the open, they are fighting.
// Fails when more than a hand's breadth of that is anywhere a player could see it.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' }), p = await b.newPage();
await p.addInitScript(() => { window.__cold = true; });    // no need to rehearse the picture
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188') + '/?loose', { waitUntil: 'domcontentloaded' });    // each thing by itself, not the great batches they are drawn in
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 20000 });
const r = await p.evaluate(() => {
  const g = window.__game, T = g.THREE, planes = new Map(), A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), N = new T.Vector3(), GAP = 0.003; let tris = 0;
  const name = (m) => m.name || `${m.type}#${m.color?.getHexString?.() || ''}`;
  g.scene.traverseVisible((o) => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || !(o.layers.mask & 1)) return;
    const m = o.material; if (Array.isArray(m) || m.transparent || m.name === 'city shape') return;
    for (let q = o; q; q = q.parent) if (q === g.camera) return;
    const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count; if (!P) return;
    for (let i = 0; i < n; i += 3) {
      A.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(o.matrixWorld); B.fromBufferAttribute(P, I ? I.getX(i + 1) : i + 1).applyMatrix4(o.matrixWorld); C.fromBufferAttribute(P, I ? I.getX(i + 2) : i + 2).applyMatrix4(o.matrixWorld);
      N.crossVectors(B.clone().sub(A), C.clone().sub(A)); const area = N.length() / 2; if (area < 0.002 || area > 4000) continue; N.normalize(); tris++;
      if (A.x < -125 || A.x > 150 || A.z < -210 || A.z > 160) continue;
      const d = N.dot(A), k = `${Math.round(N.x * 60)},${Math.round(N.y * 60)},${Math.round(N.z * 60)}`, t = { a: A.toArray(), b: B.toArray(), c: C.toArray(), m, n: N.toArray(), d };
      const s = Math.floor(d / 0.02); const kk = `${k}|${s}`; let q = planes.get(kk); if (!q) planes.set(kk, q = []); q.push(t);
      if (d / 0.02 - s < 0.2) { const k2 = `${k}|${s - 1}`; let e = planes.get(k2); if (!e) planes.set(k2, e = []); e.push(t); }
    }
  });
  const hits = new Map(), S = 0.25; let pairs = 0;
  for (const list of planes.values()) {
    if (list.length < 2 || !list.some((t) => t.m !== list[0].m)) continue;
    const n = list[0].n, ax = [0, 1, 2].sort((u, v) => Math.abs(n[v]) - Math.abs(n[u]))[0], u = (ax + 1) % 3, v = (ax + 2) % 3, cells = new Map();
    for (const t of list) {
      const { a, b, c } = t, u1 = Math.min(a[u], b[u], c[u]), u2 = Math.max(a[u], b[u], c[u]), v1 = Math.min(a[v], b[v], c[v]), v2 = Math.max(a[v], b[v], c[v]), D = (b[v] - c[v]) * (a[u] - c[u]) + (c[u] - b[u]) * (a[v] - c[v]); if (Math.abs(D) < 1e-9) continue;
      for (let i = Math.ceil(u1 / S - 0.37); (i + 0.37) * S < u2; i++) for (let j = Math.ceil(v1 / S - 0.41); (j + 0.41) * S < v2; j++) {
        const x = (i + 0.37) * S, y = (j + 0.41) * S, w1 = ((b[v] - c[v]) * (x - c[u]) + (c[u] - b[u]) * (y - c[v])) / D, w2 = ((c[v] - a[v]) * (x - c[u]) + (a[u] - c[u]) * (y - c[v])) / D; if (w1 < 0 || w2 < 0 || w1 + w2 > 1) continue;
        const h = w1 * a[ax] + w2 * b[ax] + (1 - w1 - w2) * c[ax], key = i * 100003 + j; let q = cells.get(key); if (!q) cells.set(key, q = []);
        for (const e of q) if (e.m !== t.m && Math.abs(e.h - h) * Math.abs(t.n[ax]) < GAP) {
          pairs++; const P = [0, 0, 0]; P[u] = x; P[v] = y; P[ax] = h; const O = P.map((z, k) => z + t.n[k] * 0.06);
          if (t.n[1] < -0.9) { const f = g.world.groundAt(O[0], O[2], P[1] + 0.2); if (f !== null && f > P[1] - 0.1) continue; }     // the underside of something standing on the floor
          if (g.world.physics.inside(...O)) continue;                       // buried in something: nobody sees it
          const id = [name(e.m), name(t.m)].sort().join(' / ') + `  facing ${t.n.map((z) => Math.round(z)).join(',')}  near ${P.map((z) => Math.round(z / 8) * 8).join(',')}`;
          const w = hits.get(id) || { n: 0, at: P.map((z) => +z.toFixed(2)) }; w.n++; hits.set(id, w);
        }
        q.push({ m: t.m, h });
      }
    }
  }
  return { tris, pairs, hits: [...hits].map(([k, w]) => ({ k, m2: +(w.n * S * S).toFixed(2), at: w.at })).sort((x, y) => y.m2 - x.m2) };
});
const bad = r.hits.filter((h) => h.m2 > 0.25), sum = bad.reduce((s, h) => s + h.m2, 0);
console.log(`${r.tris} triangles, ${bad.length} places where surfaces fight, ${sum.toFixed(1)} m2`);
for (const h of bad.slice(0, +(process.argv[2] || 12))) console.log(`  ${String(h.m2).padStart(7)} m2  ${h.k}  e.g. ${h.at}`);
console.log(bad.length ? 'FAIL' : 'PASS'); await b.close(); process.exit(bad.length ? 1 : 0);
