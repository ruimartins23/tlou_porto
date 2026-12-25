// Brings the scanned CC0 props down to what a game can draw a street of.
//   node tools/props.mjs <folder with one glTF folder per prop>
// Writes public/props/<id>.bin, <id>_{d,n,a}.webp and props.json.
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { toCreasedNormals, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { chromium } from '@playwright/test';

const SRC = process.argv[2], OUT = path.resolve('public/props');
fs.mkdirSync(OUT, { recursive: true });
// parts: which nodes make up each variant, and the triangles each part may keep
const JOBS = {
  street_lamp_01: { lamp: [[/^street_lamp_01$/, 6500]] },
  covered_car: { car: [[/^covered_car$/, 3400], [/wheel/, 420]] },
  wine_barrel_01: { barrel: [[/^wine_barrel_01$/, 5200], [/Lid|bung|base/, 90]] },
  trashbag: { bag: [[/./, 1300]] },
  large_castle_door: { frame: [[/frame/, 700]], left: [[/left/, 2200]], right: [[/right/, 2200]] },
  rock_moss_set_01: Object.fromEntries([1, 2, 3, 4, 5, 6].map((i) => [`rock${i}`, [[new RegExp(`rock0${i}`), 900]]])),
};
const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, NUM = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
await MeshoptSimplifier.ready;
const b = await chromium.launch({ channel: 'chromium' }), page = await b.newPage(), index = {};
for (const [id, variants] of Object.entries(JOBS)) {
  const dir = path.join(SRC, id), g = JSON.parse(fs.readFileSync(path.join(dir, id + '.gltf'), 'utf8'));
  const bufs = g.buffers.map((x) => fs.readFileSync(path.join(dir, x.uri)));
  const read = (i) => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], T = COMP[a.componentType], n = NUM[a.type], out = new T(a.count * n), src = bufs[v.buffer], st = v.byteStride || T.BYTES_PER_ELEMENT * n, dv = new DataView(src.buffer, src.byteOffset, src.byteLength), base = (v.byteOffset || 0) + (a.byteOffset || 0), rd = { 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32', 5121: 'getUint8' }[a.componentType]; for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = dv[rd](base + k * st + c * T.BYTES_PER_ELEMENT, true); return out; };
  const P = [], N = [], U = [], I = [], ranges = {};
  for (const [name, parts] of Object.entries(variants)) {
    const from = I.length, box = new THREE.Box3();
    for (const nd of g.nodes) {
      if (nd.mesh === undefined) continue; const rule = parts.find(([re]) => re.test(nd.name)); if (!rule) continue;
      for (const pr of g.meshes[nd.mesh].primitives) {
        if (/glass|bulb/.test(g.materials[pr.material].name)) continue;
        let q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(read(pr.attributes.POSITION), 3)); q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(read(pr.attributes.TEXCOORD_0)), 2)); q.setIndex(Array.from(read(pr.indices)));
        q = mergeVertices(q); const tris = q.index.count / 3;
        if (tris > rule[1] * 1.1) q.setIndex(Array.from(MeshoptSimplifier.simplify(new Uint32Array(q.index.array), q.attributes.position.array, 3, rule[1] * 3, 0.05)[0]));
        q = mergeVertices(toCreasedNormals(q, id.startsWith('rock') ? 1.1 : 0.7));
        q.applyMatrix4(new THREE.Matrix4().compose(id.startsWith('rock') || id === 'large_castle_door' ? new THREE.Vector3() : new THREE.Vector3(...(nd.translation || [0, 0, 0])), id === 'large_castle_door' ? new THREE.Quaternion() : new THREE.Quaternion(...(nd.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(nd.scale || [1, 1, 1]))));
        const base = P.length / 3; P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); U.push(...q.attributes.uv.array); for (const i of q.index.array) I.push(base + i); q.computeBoundingBox(); box.union(q.boundingBox);
      }
    }
    ranges[name] = { from, count: I.length - from, min: box.min.toArray().map((x) => +x.toFixed(3)), max: box.max.toArray().map((x) => +x.toFixed(3)) };
  }
  fs.writeFileSync(path.join(OUT, id + '.bin'), Buffer.concat([new Float32Array([...P, ...N, ...U]), new Uint32Array(I)].map((a) => Buffer.from(a.buffer))));
  const im = (re) => { const f = fs.readdirSync(path.join(dir, 'textures')).find((x) => re.test(x)); return f && `data:image/jpeg;base64,${fs.readFileSync(path.join(dir, 'textures', f)).toString('base64')}`; };
  const tx = { d: im(/_diff_/), n: im(/_nor_gl_/), a: im(/_arm_/) || im(/_rough_/) };
  for (const [k, u] of Object.entries(tx)) { const o = await page.evaluate(async (u) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 1024; c.getContext('2d').drawImage(i, 0, 0, 1024, 1024); return c.toDataURL('image/webp', 0.84); }, u); fs.writeFileSync(path.join(OUT, `${id}_${k}.webp`), Buffer.from(o.split(',')[1], 'base64')); }
  index[id] = { verts: P.length / 3, indices: I.length, arm: !!im(/_arm_/), parts: ranges };
  console.log(id, I.length / 3, 'triangles', Object.keys(ranges).join(' '));
}
// the dock leaves, cut out of their black background
{ const d = path.join(SRC, 'weed_plant_02', 'textures'), f = fs.readdirSync(d).find((x) => /_diff_/.test(x));
  const o = await page.evaluate(async (u) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 1024, 1024); const m = x.getImageData(0, 0, 1024, 1024), D = m.data; for (let k = 0; k < D.length; k += 4) { const l = Math.max(D[k], D[k + 1], D[k + 2]); D[k + 3] = l < 26 ? 0 : l < 44 ? (l - 26) * 14 : 255; if (l < 44) { D[k] = 58; D[k + 1] = 74; D[k + 2] = 34; } } x.putImageData(m, 0, 0); return c.toDataURL('image/webp', 0.86); }, `data:image/jpeg;base64,${fs.readFileSync(path.join(d, f)).toString('base64')}`);
  fs.writeFileSync(path.join(OUT, 'dock_d.webp'), Buffer.from(o.split(',')[1], 'base64')); }
fs.writeFileSync(path.join(OUT, 'props.json'), JSON.stringify(index)); await b.close();
