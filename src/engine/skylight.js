// CINZA engine — how much of the sky each cubic metre of the city can see.
//
// Worked out ahead of time by tools/skylight.mjs, which throws rays from every cell and
// lets what they hit pass its own light on. Rooms go dim towards the back, alleys go dim
// towards the bottom, rain does not stand under a roof, and the eye opens up indoors.
import * as THREE from 'three';
import { sky } from './materials.js';
import { track, BASE } from './assets.js';

export const GRID = { x: -118, y: -2, z: -201, cell: 2, nx: 130, ny: 26, nz: 177 };
let data = null, tops = null;

export async function loadSkylight() {
  const { nx, ny, nz, cell } = GRID;
  const res = await track(fetch(`${BASE}skylight.bin`));
  data = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const top = await track(fetch(`${BASE}heights.bin`));
  tops = new Uint8Array(await new Response(top.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const h = new THREE.DataTexture(tops, nx * cell, nz * cell, THREE.RedFormat);
  h.minFilter = h.magFilter = THREE.LinearFilter; h.unpackAlignment = 1; h.needsUpdate = true;
  sky.tall.value = h;
  const t = new THREE.Data3DTexture(data, nx, ny, nz);
  t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1;
  t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
  sky.tex.value = t;
  sky.min.value.set(GRID.x, GRID.y, GRID.z); sky.size.value.set(nx * cell, ny * cell, nz * cell);
  sky.floor.value = 0.035;
}

// The highest thing standing over a point, in metres.
export function tallAt(x, z) {
  const w = GRID.nx * GRID.cell, d = GRID.nz * GRID.cell, i = Math.floor(x - GRID.x), j = Math.floor(z - GRID.z);
  return !tops || i < 0 || j < 0 || i >= w || j >= d ? -1e3 : tops[j * w + i] / 4 + GRID.y;
}

// The same thing on this side of the fence, for the eye: 0 shut in, 1 under open sky.
export function skyAt(p) {
  if (!data) return 1;
  const { nx, ny, nz, cell } = GRID, q = [(p.x - GRID.x) / cell - 0.5, (p.y - GRID.y) / cell - 0.5, (p.z - GRID.z) / cell - 0.5], n = [nx, ny, nz];
  const b = q.map(Math.floor); let v = 0;
  for (let c = 0; c < 8; c++) {
    let w = 1; const i = [0, 1, 2].map((a) => { const o = (c >> a) & 1, f = q[a] - b[a]; w *= o ? f : 1 - f; return Math.max(0, Math.min(n[a] - 1, b[a] + o)); });
    v += w * data[((i[2] * ny + i[1]) * nx + i[0]) * 4 + 3];
  }
  return v / 255;
}
