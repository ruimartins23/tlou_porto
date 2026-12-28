// Nothing in the city hangs over the hill it stands on. Every square of the city is built in
// full, and the foot of every upright face is measured against the ground under it: with nothing
// below, and daylight between the two, it hangs.     node artifacts/hangcheck.mjs [list]
import { chromium } from '@playwright/test'; setTimeout(() => { console.log('time is up'); process.exit(1); }, 100000).unref();
const b = await chromium.launch({ channel: 'chromium' }), p = await b.newPage({ viewport: { width: 640, height: 360 } }); const errors = []; p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await p.addInitScript(() => { window.__cold = true; window.__simOnly = true; });
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188') + '/', { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => !!window.__game, null, { timeout: 60000 });
const r = await p.evaluate(async () => {
  const g = window.__game, C = g.world.city, L = C.land, C0 = 0.25, by = {}, worst = []; let faces = 0, tiles = 0;
  // well inside a house, a thing that starts above the ground stands on the roof
  const { building } = await import('/src/city/shape.js'), plans = L.map.buildings.map((raw, i) => building(raw, i, L)), onRoof = (x, z, lo) => plans.some((h) => { if (Math.abs(h.cx - x) + Math.abs(h.cz - z) > 160 || Math.abs(h.y + h.H - lo) > 0.8) return false; let c = false, m = Infinity; const q = h.p; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const [ax, az] = q[i], [bx, bz] = q[j]; if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c; const u = bx - ax, v = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * u + (z - az) * v) / (u * u + v * v || 1))); m = Math.min(m, Math.hypot(ax + u * t - x, az + v * t - z)); } return c && m > 0.3; });
  const one = (t, d) => {
    if (!d.p.length) return; tiles++; const cells = new Map(), up = [], K = (x, z) => (Math.floor(x / C0) + 40000) * 100003 + Math.floor(z / C0) + 40000;
    for (const part of [...d.parts, ...(d.loose || []).filter((q) => !q.uv)]) for (let k = 0, P = part.p || d.p; k < part.i.length; k += 3) {
      const [a, b, c] = [part.i[k] * 3, part.i[k + 1] * 3, part.i[k + 2] * 3], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); if (l < 1e-6 || Math.abs(ny / l) > 0.35) continue;
      const q = [a, b, c].map((i) => [P[i], P[i + 1], P[i + 2]]), lo = Math.min(...q.map((v) => v[1])), hi = Math.max(...q.map((v) => v[1])), len = Math.max(...q.map((v, i) => Math.hypot(v[0] - q[(i + 1) % 3][0], v[2] - q[(i + 1) % 3][2]))), n = Math.max(1, Math.ceil(len / 0.2));
      // along its longest level line
      let A = q[0], B = q[1], m = -1; for (let i = 0; i < 3; i++) { const e = q[(i + 1) % 3], w = Math.hypot(e[0] - q[i][0], e[2] - q[i][2]); if (w > m) { m = w; A = q[i]; B = e; } }
      for (let i = 0; i <= n; i++) { const x = A[0] + (B[0] - A[0]) * i / n, z = A[2] + (B[2] - A[2]) * i / n, id = K(x, z); let e = cells.get(id); if (!e) cells.set(id, e = []); e.push(lo, hi); }
      const f = q.filter((v) => v[1] < lo + 0.02); if (f.length === 2) up.push([part.mat, lo, f[0], f[1], hi]);
    }
    for (const [mat, lo, A, B, hi] of up) { faces++; const len = Math.hypot(B[0] - A[0], B[2] - A[2]), n = Math.max(1, Math.round(len / 0.5)); for (let i = 0; i < n; i++) { const s = (i + 0.5) / n, x = A[0] + (B[0] - A[0]) * s, z = A[2] + (B[2] - A[2]) * s; if (!L.within(x, z) || L.shore(x, z) < 0.3) continue; const gap = lo - L.at(x, z); if (gap < 0.12 || gap > 2.6) continue;
      let held = false; for (let dx = -1; dx <= 1 && !held; dx++) for (let dz = -1; dz <= 1 && !held; dz++) { const e = cells.get(K(x + dx * C0, z + dz * C0)); if (e) for (let k = 0; k < e.length; k += 2) if (e[k] < lo - 0.1 && e[k + 1] > lo - 0.12) { held = true; break; } } // high enough to walk under, and the wall stands on the ground to the left and to the right of it: the stone over a door or a shop window
      if (!held && gap > 1.8) { const ux = (B[0] - A[0]) / (len || 1), uz = (B[2] - A[2]) / (len || 1), foot = (s) => { for (let d = 0.25; d <= 1.3; d += 0.2) { const X = x + ux * d * s, Z = z + uz * d * s; for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const e = cells.get(K(X + dx * C0, Z + dz * C0)); if (e) for (let k = 0; k < e.length; k += 2) if (e[k] < L.at(X, Z) + 1.2 && e[k + 1] > lo - 0.12) return true; } } return false; }; held = foot(1) && foot(-1); }
      if (held || onRoof(x, z, lo)) continue;
      const w = by[mat] ||= { n: 0, m: 0, max: 0 }; w.n++; w.m += len / n; if (gap > w.max) w.max = gap; worst.push([+gap.toFixed(2), mat, +x.toFixed(1), +lo.toFixed(1), +z.toFixed(1), +(hi - lo).toFixed(2)]); } }
  };
  const all = [...C.tiles.values()]; for (let i = 0; i < all.length; i += 24) await Promise.all(all.slice(i, i + 24).map(async (t) => one(t, await C._ask(t, true))));
  // and what was put there by hand: monuments, bridges, gates, floors
  const T = g.THREE, V = new T.Vector3(), M4 = new T.Matrix4(); g.scene.updateMatrixWorld(true); const P = [], I = {}; let base = 0;
  g.scene.traverse((o) => { if (!o.isMesh || o.isSkinnedMesh || !o.geometry?.attributes?.position || o.name === 'land') return; let dyn = false; const path = []; for (let q = o; q; q = q.parent) { if (q === C.root || q.isCamera || q.isBone || q === g.ines.group || q.userData.body || q.userData.dynamic) dyn = true; if (q.name) path.unshift(q.name); } if (dyn) return;
    const pos = o.geometry.attributes.position, n = pos.count, times = o.isInstancedMesh ? o.count : 1; if (n * times > 4e5) return; const ix = o.geometry.index, name = `${path.join('/') || '-'}:${o.material?.name || '?'}`, list = I[name] ||= [];
    for (let k = 0; k < times; k++) { M4.copy(o.matrixWorld); if (o.isInstancedMesh) { const L4 = new T.Matrix4(); o.getMatrixAt(k, L4); M4.multiply(L4); } for (let i = 0; i < n; i++) { V.fromBufferAttribute(pos, i).applyMatrix4(M4); P.push(V.x, V.y, V.z); } if (ix) for (let i = 0; i < ix.count; i++) list.push(ix.getX(i) + base); else for (let i = 0; i < n; i++) list.push(i + base); base += n; } });
  tiles--; one(null, { p: P, parts: Object.entries(I).map(([mat, i]) => ({ mat, i })) });
  const wanted = /^(steps|wall|ashlar|slabs|tiles\d|rubble|azul)$/; worst.sort((a, b) => wanted.test(b[1]) - wanted.test(a[1]) || b[0] - a[0]); const spots = []; for (const w of worst) { if (!spots.some((s) => s[1] === w[1] && Math.hypot(s[2] - w[2], s[4] - w[4]) < 14)) spots.push(w); if (spots.length > 400) break; }
  return { tiles, faces, by, spots, places: worst.length };
});
console.log(`${r.tiles} squares, ${r.faces} upright faces`); for (const [k, v] of Object.entries(r.by).sort((a, b) => b[1].m - a[1].m)) console.log(k.padEnd(26), `${v.m.toFixed(0)} m of hanging edge in ${v.n} places, up to ${v.max.toFixed(2)} m`);
// window bars, gutters and sills are held from the side; what should reach the ground is this
const bad = Object.entries(r.by).filter(([k]) => /^(steps|wall|ashlar|slabs|tiles\d|rubble|azul)$/.test(k)).reduce((s, [, v]) => s + v.m, 0), ok = bad < 1 && r.tiles > 600 && !errors.length;
console.log(`${ok ? 'PASS' : 'FAIL'}  stairs and walls reach the ground: ${bad.toFixed(1)} m hang over it`); if (!ok) process.exitCode = 1;
if (process.argv[2] === 'list') console.log(r.spots.map((s) => s.join(' ')).join('\n')); if (errors.length) console.log('ERR', errors.slice(0, 3)); await b.close();
