// Where can you walk off the world? Sample a fine grid; a hole that matters is a point
// with no ground under it that a player can reach by walking off a point that has ground.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188'), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__game, null, { timeout: 40000 });
const r = await p.evaluate(() => {
  const g = window.__game, w = g.world;
  const STEP = 0.5;
  const X0 = -120, X1 = 130, Z0 = -200, Z1 = 120;
  const nx = Math.round((X1 - X0) / STEP), nz = Math.round((Z1 - Z0) / STEP);
  const ground = new Float32Array(nx * nz).fill(NaN);
  const solid = new Uint8Array(nx * nz);
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const x = X0 + i * STEP, z = Z0 + j * STEP;
      const y = w.groundAt(x, z, 60);
      ground[i * nz + j] = y === null ? NaN : y;
      // inside a building footprint? then it is not a hole you can walk into
      if (y === null) {
        for (const s of w.solids) {
          if (x >= s.x1 - 0.3 && x <= s.x2 + 0.3 && z >= s.z1 - 0.3 && z <= s.z2 + 0.3) { solid[i * nz + j] = 1; break; }
        }
      }
    }
  }
  // a reachable hole: no ground, not inside a solid, and orthogonally next to ground
  const holes = [];
  for (let i = 1; i < nx - 1; i++) {
    for (let j = 1; j < nz - 1; j++) {
      const k = i * nz + j;
      if (!Number.isNaN(ground[k]) || solid[k]) continue;
      const nb = [ground[k - nz], ground[k + nz], ground[k - 1], ground[k + 1]];
      const lip = nb.filter((v) => !Number.isNaN(v));
      if (!lip.length) continue;
      holes.push({ x: +(X0 + i * STEP).toFixed(1), z: +(Z0 + j * STEP).toFixed(1),
        lip: +Math.max(...lip).toFixed(1) });
    }
  }
  // cluster them so the report is places, not pixels
  const clusters = [];
  const used = new Set();
  for (let a = 0; a < holes.length; a++) {
    if (used.has(a)) continue;
    const grp = [holes[a]]; used.add(a);
    for (let c = a + 1; c < holes.length; c++) {
      if (used.has(c)) continue;
      if (grp.some((h) => Math.abs(h.x - holes[c].x) <= 1.6 && Math.abs(h.z - holes[c].z) <= 1.6)) {
        grp.push(holes[c]); used.add(c);
      }
    }
    const xs = grp.map((h) => h.x), zs = grp.map((h) => h.z);
    clusters.push({ cells: grp.length, lip: Math.max(...grp.map((h) => h.lip)),
      x: [Math.min(...xs), Math.max(...xs)], z: [Math.min(...zs), Math.max(...zs)] });
  }
  clusters.sort((a, c) => c.cells - a.cells);
  return { sampled: nx * nz, holeCells: holes.length, clusters: clusters.length,
    worst: clusters.slice(0, 12) };
});
console.log(`sampled ${r.sampled} points at 0.5m — ${r.holeCells} reachable hole cells in ${r.clusters} places`);
for (const c of r.worst) console.log(`   ${String(c.cells).padStart(5)} cells  x ${c.x[0]}..${c.x[1]}  z ${c.z[0]}..${c.z[1]}  lip y=${c.lip}`);
await b.close();
