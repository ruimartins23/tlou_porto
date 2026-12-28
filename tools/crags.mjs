// Granite for the banks, brought down from scans (polyhaven.com, CC0) to what a game can draw a hillside of.
//   node tools/crags.mjs <folder with one glTF folder per rock> [crags | cars]
// Writes public/crags/<name>.bin (its levels of detail, one after another), <name>_{d,n,a}.webp and crags.json.
// With `cars`, the same for the one part of them that is scanned: a steel wheel, into public/cars/.
//
// The relief is baked against the rock itself and not against the surface it is drawn on: `n` says which way the
// scanned stone faced, so three hundred triangles in the distance are lit exactly like the ninety thousand they
// were made from, and going from one level to the next does not show.
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { chromium } from '@playwright/test';

const SRC = process.argv[2], SET = process.argv[3] || 'crags', OUT = path.resolve('public', SET), ROOT = path.resolve('.'); fs.mkdirSync(OUT, { recursive: true });
// triangles for each level, and the size of the pictures
const JOBS = SET === 'cars' ? { rusted_wheel_rim_01: { name: 'rim', tris: [1300, 260], size: 512 } } : {
  namaqualand_cliff_01: { name: 'crag', tris: [9000, 2600, 700], size: 2048, skirt: 1.6 }, namaqualand_cliff_02: { name: 'scarp', tris: [15000, 4200, 1100], size: 2048, skirt: 2.2 },
  namaqualand_boulder_02: { name: 'heap', tris: [4200, 1200, 400], size: 1024, skirt: 0.5 }, namaqualand_boulder_03: { name: 'block', tris: [2400, 700, 200, 56], size: 1024 }, namaqualand_boulder_04: { name: 'boulder', tris: [2400, 700, 200, 56], size: 1024 }, namaqualand_boulder_05: { name: 'slab', tris: [2200, 640, 180, 50], size: 1024 },
};
const COMP = { 5123: ['getUint16', 2], 5125: ['getUint32', 4], 5126: ['getFloat32', 4] }, NUM = { SCALAR: 1, VEC2: 2, VEC3: 3 };
await MeshoptSimplifier.ready;
const b = await chromium.launch({ channel: 'chromium' }), page = await b.newPage(), index = {}; page.on('pageerror', (e) => console.log(e.message));
await page.route('**/*', (r) => { const u = decodeURIComponent(new URL(r.request().url()).pathname); if (u === '/') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js"}}</script>' }); const f = path.join(u.startsWith('/scan/') ? SRC : ROOT, u.replace('/scan/', '/')); return fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: f.endsWith('.js') ? 'text/javascript' : f.endsWith('.jpg') ? 'image/jpeg' : 'application/octet-stream' }) : r.fulfill({ status: 404 }); });
await page.goto('http://crags.test/');

for (const [id, J] of Object.entries(JOBS)) {
  const dir = path.join(SRC, id), g = JSON.parse(fs.readFileSync(path.join(dir, id + '.gltf'), 'utf8')), bufs = g.buffers.map((x) => fs.readFileSync(path.join(dir, x.uri)));
  const read = (i) => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], n = NUM[a.type], [get, by] = COMP[a.componentType], src = bufs[v.buffer], st = v.byteStride || by * n, dv = new DataView(src.buffer, src.byteOffset, src.byteLength), base = (v.byteOffset || 0) + (a.byteOffset || 0), out = new Float64Array(a.count * n); for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = dv[get](base + k * st + c * by, true); return out; };
  const pr = g.meshes[g.nodes.find((n) => n.mesh !== undefined).mesh].primitives[0]; let q = new THREE.BufferGeometry();
  q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(read(pr.attributes.POSITION)), 3)); q.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(read(pr.attributes.NORMAL)), 3)); q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(read(pr.attributes.TEXCOORD_0)), 2)); q.setIndex(Array.from(read(pr.indices)));

  // the relief, laid out as the pictures are
  const tx = fs.readdirSync(path.join(dir, 'textures')), pic = (re) => `/scan/${id}/textures/${tx.find((x) => re.test(x))}`;
  const got = await page.evaluate(async ({ P, N, U, I, size, diff, nor, arm }) => {
    const T = await import('three'), r = new T.WebGLRenderer({ preserveDrawingBuffer: true }); r.setSize(size, size, false); r.outputColorSpace = T.LinearSRGBColorSpace;
    const load = (u) => new T.TextureLoader().loadAsync(u), geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); geo.setIndex(I);
    const nm = await load(nor); nm.flipY = false; nm.wrapS = nm.wrapT = T.RepeatWrapping; nm.anisotropy = 1;
    const m = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { map: { value: nm } }, vertexShader: 'varying vec3 vP, vN; varying vec2 vU; void main() { vP = position; vN = normal; vU = uv; gl_Position = vec4(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vP, vN; varying vec2 vU; void main() { vec3 n = normalize(vN), dx = dFdx(vP), dy = dFdy(vP); vec2 ux = dFdx(vU), uy = dFdy(vU); float d = ux.x * uy.y - ux.y * uy.x; vec3 t = (dx * uy.y - dy * ux.y) / d, b = (dy * ux.x - dx * uy.x) / d; t = normalize(t - n * dot(n, t)); b = -normalize(b - n * dot(n, b)); vec3 s = texture2D(map, vU).xyz * 2.0 - 1.0; gl_FragColor = vec4(normalize(t * s.x + b * s.y + n * s.z) * 0.5 + 0.5, 1.0); }' });
    const s = new T.Scene(), o = new T.Mesh(geo, m); o.frustumCulled = false; s.add(o); r.setClearColor(0x000000, 0); r.render(s, new T.Camera());
    const flat = (k, src) => { const c = document.createElement('canvas'); c.width = c.height = k; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, k, k); return [c, x]; };
    // past the edge of every island the nearest stone goes on, so that smaller copies do not go black along the seams
    const spread = (x, k, times) => { const im = x.getImageData(0, 0, k, k), D = im.data; for (let n = 0; n < times; n++) { const S = D.slice(); for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const o = (j * k + i) * 4; if (S[o + 3]) continue; let a = 0, R = 0, G = 0, B = 0; for (const [u, v] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const X = i + u, Y = j + v; if (X < 0 || Y < 0 || X >= k || Y >= k) continue; const q = (Y * k + X) * 4; if (S[q + 3]) { a++; R += S[q]; G += S[q + 1]; B += S[q + 2]; } } if (a) { D[o] = R / a; D[o + 1] = G / a; D[o + 2] = B / a; D[o + 3] = 255; } } } for (let o = 3; o < D.length; o += 4) if (!D[o]) { D[o - 3] = D[o - 2] = D[o - 1] = 128; D[o] = 255; } x.putImageData(im, 0, 0); };
    const [cn, xn] = flat(size, r.domElement); spread(xn, size, 10);
    const img = async (u) => { const i = new Image(); i.src = u; await i.decode(); return i; }, [cd] = flat(size, await img(diff)), [ca] = flat(size / 2, await img(arm)); r.dispose();
    return { n: cn.toDataURL('image/webp', 0.9), d: cd.toDataURL('image/webp', 0.86), a: ca.toDataURL('image/webp', 0.82) };
  }, { P: Array.from(q.attributes.position.array), N: Array.from(q.attributes.normal.array), U: Array.from(q.attributes.uv.array), I: Array.from(q.index.array), size: J.size, diff: pic(/_diff_/), nor: pic(/_nor_gl_/), arm: pic(/_arm_/) });
  for (const [k, u] of Object.entries(got)) fs.writeFileSync(path.join(OUT, `${J.name}_${k}.webp`), Buffer.from(u.split(',')[1], 'base64'));

  // Which way the face of it looks, and how far its ragged rim stands off: that much of it goes into the ground.
  q = mergeVertices(q, 1e-5); const P = q.attributes.position.array, I = q.index.array, face = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), at = (v, i) => v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
  for (let k = 0; k < I.length; k += 3) { at(A, I[k]); at(B, I[k + 1]); at(C, I[k + 2]); face.add(B.sub(A).cross(C.sub(A))); } const open = face.length(); face.normalize();
  const weld = new Map(), id3 = (i) => { const k = `${P[i * 3].toFixed(4)},${P[i * 3 + 1].toFixed(4)},${P[i * 3 + 2].toFixed(4)}`; if (!weld.has(k)) weld.set(k, weld.size); return weld.get(k); }, W = Uint32Array.from({ length: P.length / 3 }, (_, i) => id3(i)), edge = new Map();
  for (let k = 0; k < I.length; k += 3) for (let e = 0; e < 3; e++) { const a = I[k + e], c = I[k + (e + 1) % 3], u = W[a], v = W[c], key = u < v ? u * 1e7 + v : v * 1e7 + u; edge.set(key, edge.has(key) ? null : a); }
  const rim = [...edge.values()].filter((v) => v !== null).map((i) => at(A, i).dot(face)).sort((x, y) => x - y), all = Array.from({ length: P.length / 3 }, (_, i) => at(A, i).dot(face)).sort((x, y) => x - y), pc = (l, t) => (l.length ? +l[Math.min(l.length - 1, Math.floor(l.length * t))].toFixed(3) : null);

  const lods = [], bins = []; let from = 0;
  for (const want of J.tris) { const [ix, err] = MeshoptSimplifier.simplify(new Uint32Array(I), P, 3, want * 3, 0.25), map = new Map(), p = [], u = [], n = [], i = []; for (const v of ix) { let k = map.get(v); if (k === undefined) { map.set(v, k = p.length / 3); p.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); u.push(q.attributes.uv.array[v * 2], q.attributes.uv.array[v * 2 + 1]); } i.push(k); }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setIndex(i); o.computeVertexNormals(); n.push(...o.attributes.normal.array);
    // Its ragged rim gets a skirt that goes on down into the ground, so that no edge of it is ever seen to end. What is
    // drawn there is the ground's own rock: two added to the first texture coordinate says so.
    const face_ = p.length / 3, one = new Map(), who = Array.from({ length: face_ }, (_, v) => { const k = [0, 1, 2].map((c) => p[v * 3 + c].toFixed(4)).join(); if (!one.has(k)) one.set(k, one.size); return one.get(k); }), side = new Map(), mid = [0, 1, 2].map((c) => { let s = 0; for (let v = 0; v < face_; v++) s += p[v * 3 + c]; return s / face_; });
    for (let k = 0; k < i.length; k += 3) for (let e = 0; e < 3; e++) { const a = i[k + e], c = i[k + (e + 1) % 3], key = Math.min(who[a], who[c]) * 1e6 + Math.max(who[a], who[c]); side.set(key, side.has(key) ? null : [a, c]); }
    const open_ = [...side.values()].filter(Boolean), down = new Map(), hang = (v) => { if (!down.has(who[v])) { const at = p.length / 3, r = new THREE.Vector3(p[v * 3] - mid[0], p[v * 3 + 1] - mid[1], p[v * 3 + 2] - mid[2]); r.addScaledVector(face, -r.dot(face)).normalize(); for (const d of [0, J.skirt]) { p.push(p[v * 3] - face.x * d + r.x * d * 0.75, p[v * 3 + 1] - face.y * d + r.y * d * 0.75, p[v * 3 + 2] - face.z * d + r.z * d * 0.75); const f = r.clone().multiplyScalar(d ? 0.8 : 0.45).addScaledVector(face, d ? 0.6 : 0.9).normalize(); n.push(f.x, f.y, f.z); u.push(u[v * 2] + 2, u[v * 2 + 1]); } down.set(who[v], at); } return down.get(who[v]); };
    if (J.skirt) for (const [a, c] of open_) { const A = hang(a), C = hang(c); i.push(A, A + 1, C, C, A + 1, C + 1); }
    const bin = Buffer.concat([new Float32Array([...p, ...n, ...u]), new Uint32Array(i)].map((a) => Buffer.from(a.buffer))); bins.push(bin); lods.push({ from, verts: p.length / 3, indices: i.length, face: face_, rim: J.skirt ? [...new Set(open_.flat())] : [] }); from += bin.length; console.log(J.name, i.length / 3, 'triangles, off by', (err * 100).toFixed(2) + '%'); }
  for (const l of lods.slice(0, -1)) delete l.rim;
  fs.writeFileSync(path.join(OUT, J.name + '.bin'), Buffer.concat(bins)); q.computeBoundingBox();
  index[J.name] = { lods, face: face.toArray().map((v) => +v.toFixed(4)), min: q.boundingBox.min.toArray().map((v) => +v.toFixed(3)), max: q.boundingBox.max.toArray().map((v) => +v.toFixed(3)), rim: [pc(rim, 0.5), pc(rim, 0.8), pc(rim, 0.95)], deep: [pc(all, 0.02), pc(all, 0.25), pc(all, 0.5), pc(all, 0.75), pc(all, 0.98)] };
  console.log(J.name, JSON.stringify(index[J.name]).slice(0, 700), 'rim points', rim.length);
}
fs.writeFileSync(path.join(OUT, SET + '.json'), JSON.stringify(index)); await b.close();
