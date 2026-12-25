// CINZA — the light the city gives back.
//
//   node tools/bounce.mjs          (after tools/porto.mjs; a few seconds)
//
// The sun does not move, so what it lights does not change either, and nor does what those
// walls and pavements throw back into the shade across the street. From points stacked over
// every four metres of the city, rays go out in all directions; where one lands on something
// sunlit, a little of that light comes home. Kept: how much, and from which side.
import fs from 'node:fs';
import zlib from 'node:zlib';
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const RAYS = 128, REACH = 90, TOP = 0.45;                         // TOP: the most that can be written down, as a share of full sun
const S = [-160, 76, 95], SL = Math.hypot(...S), SUN = S.map((v) => v / SL);
const WALL = 0.42, STONE = 0.26, TILE = 0.17;                     // how much of the light each gives back

function load() {
  const gun = (f) => { const b = zlib.gunzipSync(fs.readFileSync(`public/${f}`)); return new Uint8Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
  const map = JSON.parse(new TextDecoder().decode(gun('porto.bin'))), box = map.box, [W, D, G] = map.grid, [LX, LY, LZ, C, STEP] = map.light;
  const ground = new Uint16Array(gun('ground.bin').buffer, 0, W * D), light = gun('light.bin'), TW = Math.round(box.x2 - box.x1), TD = Math.round(box.z2 - box.z1), n = LX * LY * LZ * 4;
  const top = Float32Array.from(light.subarray(n, n + TW * TD), (v) => v / 1.8 - 2), shade = Float32Array.from(light.subarray(n + TW * TD, n + TW * TD * 2), (v) => v / 1.8 - 2);
  const land = (x, z) => { const u = Math.max(0, Math.min(W - 1.001, (x - box.x1) / G)), v = Math.max(0, Math.min(D - 1.001, (z - box.z1) / G)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, h = (p, q) => ground[q * W + p] / 100 - 10; return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; };
  return { box, LX, LY, LZ, C, STEP, TW, TD, top, shade, land };
}

function bake({ box, LX, LY, LZ, C, STEP, TW, TD, top, shade, land }, from, to) {
  const out = new Uint8Array(LX * LY * (to - from) * 4), good = new Uint8Array(LX * (to - from)), dirs = [];
  for (let i = 0; i < RAYS; i++) { const y = 1 - (i + 0.5) / RAYS * 2, r = Math.sqrt(1 - y * y), t = i * 2.399963; dirs.push([Math.cos(t) * r, y, Math.sin(t) * r]); }
  const solid = (x, z) => { const i = Math.floor(x - box.x1), j = Math.floor(z - box.z1); return i < 0 || j < 0 || i >= TW || j >= TD || top[j * TW + i] - land(x, z) > 2.4; };
  // light coming back along one ray, as a share of full sun
  const back = (x, y, z, dx, dy, dz) => {
    let i = Math.floor(x), j = Math.floor(z), t = 0; const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1, ax = Math.abs(1 / dx), az = Math.abs(1 / dz);
    let tx = (dx > 0 ? i + 1 - x : x - i) * ax, tz = (dz > 0 ? j + 1 - z : z - j) * az;
    while (t < REACH) {
      const alongX = tx < tz, n = alongX ? tx : tz, here = j * TW + i, y2 = y + dy * n;
      if (y2 < top[here]) return shade[here] < top[here] + 0.4 ? SUN[1] * (top[here] < 1.2 ? 0.03 : solidAt[here] ? TILE : STONE) : 0;       // came down on something
      if (alongX) { i += si; tx += ax; } else { j += sj; tz += az; }
      if (i < 0 || j < 0 || i >= TW || j >= TD) return 0;
      if (y2 < top[j * TW + i]) { const face = alongX ? -si * SUN[0] : -sj * SUN[2]; return face > 0 && y2 > shade[here] ? face * WALL : 0; }        // ran into the side of something
      t = n;
    }
    return 0;
  };
  const solidAt = new Uint8Array(TW * TD); for (let j = 0; j < TD; j++) for (let i = 0; i < TW; i++) solidAt[j * TW + i] = top[j * TW + i] - land(box.x1 + i + 0.5, box.z1 + j + 0.5) > 2.4 ? 1 : 0;
  for (let j = from; j < to; j++) for (let i = 0; i < LX; i++) {
    let x, z, ok = false; for (const [a, b] of [[2, 2], [1, 1], [3, 3], [1, 3], [3, 1], [2, 0.6], [0.6, 2]]) { x = box.x1 + i * C + a; z = box.z1 + j * C + b; if (x < box.x2 && z < box.z2 && !solid(x, z)) { ok = true; break; } }
    if (!ok) continue; good[(j - from) * LX + i] = 1;
    const g = land(x, z);
    for (let k = 0; k < LY; k++) {
      let s = 0, sx = 0, sy = 0, sz = 0;
      for (const [dx, dy, dz] of dirs) { const l = back(x - box.x1, g + 0.6 + k * STEP, z - box.z1, dx, dy, dz); if (l) { s += l; sx += l * dx; sy += l * dy; sz += l * dz; } }
      const n = (((j - from) * LY + k) * LX + i) * 4, m = Math.max(s, 1e-6);
      out[n] = Math.round((sx / m * 0.5 + 0.5) * 255); out[n + 1] = Math.round((sy / m * 0.5 + 0.5) * 255); out[n + 2] = Math.round((sz / m * 0.5 + 0.5) * 255);
      out[n + 3] = Math.round(Math.sqrt(Math.min(1, s / RAYS / TOP)) * 255);                      // the average over the whole sphere
    }
  }
  return { out, good };
}

if (!isMainThread) { const r = bake(load(), ...workerData); parentPort.postMessage(r); } else {
  const { LX, LY, LZ } = load(), hands = Math.max(2, os.cpus().length - 2), rows = Math.ceil(LZ / (hands * 3)), jobs = [];
  for (let a = 0; a < LZ; a += rows) jobs.push([a, Math.min(LZ, a + rows)]);
  const vol = new Uint8Array(LX * LY * LZ * 4), good = new Uint8Array(LX * LZ);
  const one = (j) => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: j }); w.on('message', ({ out, good: g }) => { vol.set(out, j[0] * LY * LX * 4); good.set(g, j[0] * LX); ok(); }); w.on('error', no); });
  await Promise.all(Array.from({ length: hands }, async () => { while (jobs.length) await one(jobs.shift()); }));
  // a wall is lit by its own street, so the cells inside a house take after their neighbours
  for (let r = 0; r < 2; r++) { const was = good.slice(); for (let j = 0; j < LZ; j++) for (let i = 0; i < LX; i++) { if (was[j * LX + i]) continue; const l = []; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, z = j + b; if (x >= 0 && z >= 0 && x < LX && z < LZ && was[z * LX + x]) l.push([x, z]); } if (!l.length) continue; good[j * LX + i] = 1; for (let k = 0; k < LY; k++) for (let c = 0; c < 4; c++) { let s = 0; for (const [x, z] of l) s += vol[((z * LY + k) * LX + x) * 4 + c]; vol[((j * LY + k) * LX + i) * 4 + c] = s / l.length; } } }
  for (let n = 0; n < vol.length; n++) vol[n] = Math.min(255, Math.round(vol[n] / 4) * 4);           // finer than the eye, and half the size
  fs.writeFileSync('public/bounce.bin', zlib.gzipSync(vol, { level: 9 }));
  let sum = 0, c = 0; for (let j = 0; j < LZ; j++) for (let i = 0; i < LX; i++) if (good[j * LX + i]) { sum += (vol[(j * LY * LX + i) * 4 + 3] / 255) ** 2 * TOP; c++; }
  console.log(`bounce ${LX}x${LY}x${LZ}, ${(fs.statSync('public/bounce.bin').size / 1024).toFixed(0)} KB, at street level ${(sum / c * 100).toFixed(1)}% of full sun on average`);
}
