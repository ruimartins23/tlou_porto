// Bakes public/skylight.bin from the city as it is built now. Run it with the dev server up
// whenever walls, roofs or ground move:   node tools/skylight.mjs [url]
import fs from 'node:fs';
import zlib from 'node:zlib';
import { chromium } from '@playwright/test';
import { GRID } from './grid.mjs';

const b = await chromium.launch({ channel: 'chromium' }), p = await b.newPage();
await p.addInitScript(() => { window.WebSocket = class { constructor() { this.readyState = 0; } addEventListener() {} removeEventListener() {} send() {} close() {} }; });     // no live reload under a running tool
p.on('pageerror', (e) => { console.log(String(e).slice(0, 300)); process.exit(1); });
await p.goto(process.argv[2] || 'http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 15000 });
const { out, tall, log } = await p.evaluate(async (G) => {
  const g = window.__game, T = g.THREE, R = 0.5, W = G.nx * G.cell / R, H = G.ny * G.cell / R, D = G.nz * G.cell / R, solid = new Uint8Array(W * H * D);
  const a = new T.Vector3(), c = new T.Vector3(), d = new T.Vector3(), t0 = performance.now(); let tris = 0;
  // every opaque triangle that stands still, marked into half-metre cells
  g.scene.updateMatrixWorld(true);
  g.scene.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || !o.geometry.attributes.position) return;
    const m = o.material; if (Array.isArray(m) || m.transparent || m.alphaTest || m.side === T.BackSide || m.name === 'iron') return;
    let still = false; for (let q = o; q; q = q.parent) { if (q.userData.dynamic && !q.userData.baked && q.parent !== g.scene) return; if (q === g.camera) return; if (q.userData.city) still = true; }
    if (!still && !(o.layers.mask & 24)) return;
    if (o.layers.mask & 4) return;
    const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count;
    for (let i = 0; i < n; i += 3) {
      const v = [a, c, d].map((q, k) => q.fromBufferAttribute(P, I ? I.getX(i + k) : i + k).applyMatrix4(o.matrixWorld).clone()); tris++;
      const e = Math.max(v[0].distanceTo(v[1]), v[1].distanceTo(v[2]), v[2].distanceTo(v[0])); if (e > 900) continue;
      const s = Math.max(1, Math.ceil(e / (R * 0.55)));
      for (let x = 0; x <= s; x++) for (let y = 0; y <= s - x; y++) {
        const u = x / s, w = y / s, k = 1 - u - w;
        const X = Math.floor((v[0].x * k + v[1].x * u + v[2].x * w - G.x) / R), Y = Math.floor((v[0].y * k + v[1].y * u + v[2].y * w - G.y) / R), Z = Math.floor((v[0].z * k + v[1].z * u + v[2].z * w - G.z) / R);
        if (X >= 0 && Y >= 0 && Z >= 0 && X < W && Y < H && Z < D) solid[(Z * H + Y) * W + X] = 1;
      }
    }
  });
  // the highest thing in every square metre, in quarter metres: what a puddle mirrors
  const tall = new Uint8Array((W / 2) * (D / 2));
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { let y = H - 1; while (y > 0 && !solid[(z * H + y) * W + x]) y--; const i = (z >> 1) * (W / 2) + (x >> 1); tall[i] = Math.max(tall[i], Math.min(255, (y + 1) * R * 4)); }
  const N = 64, dirs = []; for (let i = 0; i < N; i++) { const y = 1 - (i + 0.5) / N * 2, r = Math.sqrt(1 - y * y), t = i * 2.399963; dirs.push([Math.cos(t) * r, y, Math.sin(t) * r]); }
  const cells = G.nx * G.ny * G.nz, hit = new Int32Array(cells * N), ok = new Uint8Array(cells), S = G.cell / R;
  const at = (x, y, z) => solid[(z * H + y) * W + x];
  for (let z = 0, q = 0; z < G.nz; z++) for (let y = 0; y < G.ny; y++) for (let x = 0; x < G.nx; x++, q++) {
    let px = -1, py, pz;                                   // somewhere in the cell that is air
    for (const [ox, oy, oz] of [[2, 2, 2], [1, 1, 1], [2, 1, 2], [1, 2, 1], [0, 2, 2], [3, 2, 2], [2, 2, 0], [2, 2, 3], [2, 3, 2]]) if (!at(x * S + ox, y * S + oy, z * S + oz)) { px = x * S + ox + 0.5; py = y * S + oy + 0.5; pz = z * S + oz + 0.5; break; }
    if (px < 0) continue; ok[q] = 1;
    for (let k = 0; k < N; k++) {
      const [dx, dy, dz] = dirs[k]; let X = px, Y = py, Z = pz, r = -1;      // -1: out into the open
      for (let st = 0; st < 150; st++) {
        X += dx * 0.9; Y += dy * 0.9; Z += dz * 0.9;
        const i = X | 0, j = Y | 0, l = Z | 0; if (X < 0 || Y < 0 || Z < 0 || i >= W || j >= H || l >= D) break;
        if (at(i, j, l)) { r = (((Z - dz * 1.4) / S | 0) * G.ny + ((Y - dy * 1.4) / S | 0)) * G.nx + ((X - dx * 1.4) / S | 0); break; }
      }
      hit[q * N + k] = r;
    }
    if (q % 40000 === 0) await new Promise((r) => setTimeout(r));
  }
  // which cells the sun gets into: what it lights there lights the rest
  const sun = new Float32Array(cells), sd = g.world.toSun;
  for (let z = 0, q = 0; z < G.nz; z++) for (let y = 0; y < G.ny; y++) for (let x = 0; x < G.nx; x++, q++) {
    if (!ok[q]) continue; let n = 0;
    for (const [ox, oy, oz] of [[1, 1, 1], [3, 1, 3], [1, 3, 3], [3, 3, 1]]) {
      let X = x * S + ox, Y = y * S + oy, Z = z * S + oz, open = 1;
      for (let st = 0; st < 260; st++) { X += sd.x * 0.9; Y += sd.y * 0.9; Z += sd.z * 0.9; const i = X | 0, j = Y | 0, l = Z | 0; if (X < 0 || Y < 0 || Z < 0 || i >= W || j >= H || l >= D) break; if (at(i, j, l)) { open = 0; break; } }
      n += open;
    }
    sun[q] = n / 4;
  }
  let light = new Float32Array(cells); const m = new Float32Array(cells * 3);
  const spread = (f, n) => { const good = ok.slice(); for (let pass = 0; pass < 3; pass++) { const was = good.slice(); for (let z = 0, q = 0; z < G.nz; z++) for (let y = 0; y < G.ny; y++) for (let x = 0; x < G.nx; x++, q++) { if (was[q]) continue; let c = 0; const s = new Array(n).fill(0); for (const [i, ox] of [[1, x < G.nx - 1], [-1, x > 0], [G.nx, y < G.ny - 1], [-G.nx, y > 0], [G.nx * G.ny, z < G.nz - 1], [-G.nx * G.ny, z > 0]]) if (ox && was[q + i]) { c++; for (let e = 0; e < n; e++) s[e] += f[(q + i) * n + e]; } if (c) { good[q] = 1; for (let e = 0; e < n; e++) f[q * n + e] = s[e] / c; } } } };
  for (let turn = 0; turn < 4; turn++) {
    const next = new Float32Array(cells);
    for (let q = 0; q < cells; q++) { if (!ok[q]) continue; let s = 0, X = 0, Y = 0, Z = 0; for (let k = 0; k < N; k++) { const h = hit[q * N + k], d = dirs[k], e = h < 0 ? 1 : Math.min(1, light[h] * (d[1] < 0 ? 0.95 : 0.5) + sun[h] * 0.6); s += e; X += e * d[0]; Y += e * d[1]; Z += e * d[2]; } next[q] = s / N; m[q * 3] = X / N; m[q * 3 + 1] = Y / N; m[q * 3 + 2] = Z / N; }
    light = next; spread(light, 1);
  }
  spread(m, 3);
  const raw = new Uint8Array(cells * 4), b8 = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let q = 0; q < cells; q++) { for (let e = 0; e < 3; e++) raw[q * 4 + e] = b8(m[q * 3 + e] * 2 + 0.5) & 252; raw[q * 4 + 3] = b8(light[q]) & 254; }
  let s = ''; for (let i = 0; i < raw.length; i += 32768) s += String.fromCharCode(...raw.subarray(i, i + 32768));
  const look = (x, y, z) => { const q = ((((z - G.z) / G.cell) | 0) * G.ny + (((y - G.y) / G.cell) | 0)) * G.nx + (((x - G.x) / G.cell) | 0); return light[q].toFixed(2); };
  return { out: btoa(s), tall: btoa(String.fromCharCode.apply(null, tall.subarray(0, 60000)) + String.fromCharCode.apply(null, tall.subarray(60000))), log: { tris, seconds: +((performance.now() - t0) / 1000).toFixed(1), quay: look(-24, 2, 18), flores: look(27, 19, -100), station: look(70, 24, -130), stationWest: look(56, 27, -141), caves: look(60, 2, 135), market: look(14, 24, -180), shelter: look(-52, 1.6, 2) } };
}, GRID);
fs.writeFileSync('public/skylight.bin', zlib.gzipSync(Buffer.from(out, 'base64'), { level: 9 }));
fs.writeFileSync('public/heights.bin', zlib.gzipSync(Buffer.from(tall, 'base64'), { level: 9 }));
console.log(log, (fs.statSync('public/skylight.bin').size / 1024).toFixed(0) + ' KB'); await b.close();
