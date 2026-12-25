// CINZA engine — how much of the sky each cubic metre of the city can see.
//
// Worked out ahead of time by tools/skylight.mjs, which throws rays from every cell and
// lets what they hit pass its own light on. Rooms go dim towards the back, alleys go dim
// towards the bottom, rain does not stand under a roof, and the eye opens up indoors.
import * as THREE from 'three';
import { sky } from './materials.js';
import { track, BASE } from './assets.js';

export const GRID = { x: -118, y: -2, z: -201, cell: 2, nx: 130, ny: 26, nz: 177 };
let data = null, land = null, rooms = [], here = null;
const p2 = new THREE.Vector3();

// The halls were measured on their own drawing boards; each is looked up through the move
// that put it in the city. One is in force at a time: the nearest.
export async function loadRooms(world) {
  const { nx, ny, nz, cell } = GRID, res = await track(fetch(`${BASE}skylight.bin`)); land = world.land;
  data = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const t = new THREE.Data3DTexture(data, nx, ny, nz); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  sky.room.value = t; sky.roomOrg.value.set(GRID.x, GRID.y, GRID.z); sky.roomSize.value.set(nx * cell, ny * cell, nz * cell);
  for (const [id, min, max] of [['shelter', [-57.6, -0.5, 4.4], [-46.4, 3.5, 12.2]], ['station', [51, 21.5, -147], [89, 34.5, -113]], ['market', [-11.4, 21.8, -197.4], [37.4, 31, -165]], ['caves', [40.6, -0.5, 122.5], [84.4, 8.2, 145.5]]]) {
    const s = world.sites[id], M = new THREE.Matrix4().makeTranslation(...s.o).multiply(new THREE.Matrix4().makeRotationY(s.yaw)).multiply(new THREE.Matrix4().makeTranslation(-s.a[0], -s.a[1], -s.a[2])).invert();
    rooms.push({ id, M, min: new THREE.Vector3(...min), max: new THREE.Vector3(...max), at: new THREE.Vector3((min[0] + max[0]) / 2, 0, (min[2] + max[2]) / 2) });
  }
}

export function enterRoom(p) {
  let best = null, bd = 1e9; for (const r of rooms) { const q = p2.copy(p).applyMatrix4(r.M), d = Math.hypot(Math.max(r.min.x - q.x, 0, q.x - r.max.x), Math.max(r.min.z - q.z, 0, q.z - r.max.z)); if (d < bd) { bd = d; best = r; } }
  if (best === here || !best) return; here = best; sky.roomAt.value.copy(best.M); sky.roomMin.value.copy(best.min); sky.roomMax.value.copy(best.max);
}

// The same thing on this side of the fence, for the eye: 0 shut in, 1 under open sky.
export function skyAt(p) {
  if (!land) return 1;
  if (here) {
    const w = p2.copy(p).applyMatrix4(here.M);
    if (w.x > here.min.x && w.x < here.max.x && w.y > here.min.y && w.y < here.max.y && w.z > here.min.z && w.z < here.max.z) {
      const { nx, ny, nz, cell } = GRID, q = [(w.x - GRID.x) / cell - 0.5, (w.y - GRID.y) / cell - 0.5, (w.z - GRID.z) / cell - 0.5], n = [nx, ny, nz], b = q.map(Math.floor); let v = 0;
      for (let c = 0; c < 8; c++) { let k = 1; const i = [0, 1, 2].map((a) => { const o = (c >> a) & 1, f = q[a] - b[a]; k *= o ? f : 1 - f; return Math.max(0, Math.min(n[a] - 1, b[a] + o)); }); v += k * data[((i[2] * ny + i[1]) * nx + i[0]) * 4 + 3]; }
      return v / 255;
    }
  }
  return land.skyAt(p.x, p.y, p.z);
}
