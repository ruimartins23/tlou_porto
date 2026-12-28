// CINZA — the ground Porto stands on. Heights every two metres from the real hills, what the
// ground is made of every half metre, the line of the river bank, and how much sky is seen
// from where. Everything else in the city asks here before it puts a foot down.
import { separate, cordon, flights, climb, span } from './shape.js';
import { greening } from './wild.js';
import { Batch } from './batch.js';
import * as THREE from 'three';
import { track, BASE } from '../engine/assets.js';
import { once } from '../engine/thrift.js';
import { sky } from '../engine/materials.js';

const unzip = async (name) => new Uint8Array(await new Response((await track(fetch(`${BASE}${name}`))).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

export const RIVER = 0.9;                       // the level of the Douro

export class Land {
  static async load() {
    const [map, ground, light, bounce] = await Promise.all([unzip('porto.bin'), unzip('ground.bin'), unzip('light.bin'), unzip('bounce.bin')]);
    const l = new Land(JSON.parse(new TextDecoder().decode(map)), ground, light, bounce); return l;
  }

  constructor(map, ground, light, bounce) {
    this.map = separate(map); this.box = map.box;
    const [W, D, G] = map.grid, [KW, KD, K] = map.kinds, [LX, LY, LZ, C, STEP] = map.light, N = W * D;
    Object.assign(this, { W, D, G, KW, KD, K });
    const raw = new Uint16Array(ground.buffer, ground.byteOffset, N); this.h = new Float32Array(N);
    for (let i = 0; i < N; i++) this.h[i] = raw[i] / 100 - 10;
    this.shoreMap = ground.subarray(N * 2, N * 3); this.kinds = ground.subarray(N * 3, N * 3 + KW * KD); this.side = ground.subarray(N * 3 + KW * KD, N * 3 + KW * KD * 2);
    this.vol = light.subarray(0, LX * LY * LZ * 4); this.tops = light.subarray(LX * LY * LZ * 4, LX * LY * LZ * 4 + Math.round(map.box.x2 - map.box.x1) * Math.round(map.box.z2 - map.box.z1)); this.shade = light.subarray(LX * LY * LZ * 4 + this.tops.length);
    this.TW = Math.round(this.box.x2 - this.box.x1); this.TD = Math.round(this.box.z2 - this.box.z1);
    this.L = [LX, LY, LZ, C, STEP];
    cordon(this); this._stairs(); this._verges();
    greening(this); this._textures(bounce);
    // the card has the light now: of all that, only how open the sky is and how high things stand are asked for here
    { const v = this.vol, a = new Uint8Array(v.length / 4); for (let i = 0; i < a.length; i++) a[i] = v[i * 4 + 3]; this.vol = a; this.tops = this.tops.slice(); this.shade = null; }
  }

  // stairs are walked on as they are drawn: a slope through the middle of the treads
  _stairs() {
    this.flights = flights(this.map, this); this.stair = new Map();
    for (const f of this.flights) { if (f.steep) continue; const x2 = f.x1 + f.ux * f.L, z2 = f.z1 + f.uz * f.L, h = f.hw; for (let i = Math.floor((Math.min(f.x1, x2) - h) / 4); i <= Math.floor((Math.max(f.x1, x2) + h) / 4); i++) for (let j = Math.floor((Math.min(f.z1, z2) - h) / 4); j <= Math.floor((Math.max(f.z1, z2) + h) / 4); j++) { const k = i * 9973 + j; if (this.stair.has(k)) this.stair.get(k).push(f); else this.stair.set(k, [f]); } }
  }

  // The map paints a path as wide as it was surveyed, and the steps drawn on it are narrower: what is left over
  // is a ragged strip of paving on a bank. Where open ground lies just beyond it, that comes up to the stone.
  _verges() {
    const { K, KW, KD, kinds, box } = this, cell = (x, z) => { const i = Math.floor((x - box.x1) / K), j = Math.floor((z - box.z1) / K); return i < 0 || j < 0 || i >= KW || j >= KD ? -1 : j * KW + i; }, was = kinds.slice(), open = (n) => n >= 0 && (was[n] === 3 || was[n] === 4);
    for (const f of this.flights) for (let t = 0.6; t < f.L - 0.6; t += K / 2) for (const sd of [-1, 1]) {
      const r = span(f, t, sd), at = (s) => cell(f.x1 + f.ux * t - f.uz * s * sd, f.z1 + f.uz * t + f.ux * s * sd); if (r < 0.8) continue;
      let to = 0; for (let s = r + 0.25; s <= r + 2.6; s += K / 2) { const n = at(s); if (n < 0 || this.flight(f.x1 + f.ux * t - f.uz * s * sd, f.z1 + f.uz * t + f.ux * s * sd, 1e3)) break; if (open(n) && open(at(s + K))) { to = s; break; } }
      if (to) for (let s = r - 0.7, k = was[at(to)]; s < to; s += K / 2) { const n = at(s); if (n >= 0 && kinds[n] < 3) kinds[n] = k; }
    }
  }

  // the stair at this point, if one is there and no higher than `maxY`
  flight(x, z, maxY) {
    const l = this.stair.get(Math.floor(x / 4) * 9973 + Math.floor(z / 4)); if (!l) return null; let best = null;
    for (const f of l) { const dx = x - f.x1, dz = z - f.z1, t = dx * f.ux + dz * f.uz, s = dz * f.ux - dx * f.uz; let y; if (t < 0) { if (!f.bend || dx * dx + dz * dz > f.hw * f.hw || dx * f.bend.ux + dz * f.bend.uz < 0) continue; y = f.y0; } else if (t > f.L || Math.abs(s) > span(f, t, Math.sign(s)) + 0.001) continue; else y = climb(f, t); if (y <= maxY && (best === null || y > best)) best = y; }
    return best;
  }

  _textures(bounce) {
    const { box, TW, TD } = this, [LX, LY, LZ, C, STEP] = this.L, all = new Uint8Array(TW * TD * 4);
    for (let j = 0, o = 0; j < TD; j++) for (let i = 0; i < TW; i++, o += 4) { const n = j * TW + i, h = Math.max(0, Math.round((this.at(box.x1 + i + 0.5, box.z1 + j + 0.5) + 10) * 100)); all[o] = this.tops[n]; all[o + 1] = this.shade[n]; all[o + 2] = h >> 8; all[o + 3] = h & 255; }
    // One byte says what lies in each half metre and how it meets its neighbours. Paved: the kind and
    // how much of the ground round about is paved, so that the edge of a path is a line and not a row
    // of squares. Open ground: how much of it is grass, and the same. groundMaterial reads it back.
    const { KW, KD, kinds } = this, M = KW * KD, w = KW >> 1, d = KD >> 1, two = new Uint8Array(M * 2); let num = new Float32Array(w * d), den = new Float32Array(w * d);
    for (let j = 0; j < d * 2; j++) for (let i = 0, o = j * KW, c = (j >> 1) * w; i < w * 2; i++) { const k = kinds[o + i]; if (k === 3 || k === 4) { den[c + (i >> 1)]++; if (k === 4) num[c + (i >> 1)]++; } }
    const spread = (a) => { const t = new Float32Array(w * d), o = new Float32Array(w * d); for (let j = 0; j < d; j++) for (let i = 1, n = j * w + 1; i < w - 1; i++, n++) t[n] = a[n - 1] + a[n] + a[n + 1]; for (let n = w; n < w * d - w; n++) o[n] = (t[n - w] + t[n] + t[n + w]) / 9; return o; };
    for (let k = 0; k < 2; k++) { num = spread(num); den = spread(den); }
    // a tent five squares wide, in whole numbers: 81 parts to the whole
    const tent = (of) => { const a = new Uint8Array(M), t = new Uint8Array(M), o = new Uint8Array(M); for (let n = 0; n < M; n++) a[n] = of(kinds[n]); for (let n = 2; n < M - 2; n++) t[n] = a[n - 2] + 2 * (a[n - 1] + a[n + 1]) + 3 * a[n] + a[n + 2]; for (let n = 2 * KW; n < M - 2 * KW; n++) o[n] = t[n - 2 * KW] + 2 * (t[n - KW] + t[n + KW]) + 3 * t[n] + t[n + 2 * KW]; return o; };
    const paved = tent((k) => (k < 3 ? 1 : 0)), dry = tent((k) => (k === 5 ? 0 : 1));
    for (let j = 0, n = 0; j < KD; j++) for (let i = 0; i < KW; i++, n++) {
      const k = kinds[n], p = dry[n] ? paved[n] / dry[n] : 0; two[n * 2 + 1] = this.side[n];
      if (k < 3 || (k === 5 && p > 0.5)) { two[n * 2] = (k < 3 ? k : 0) * 28 + Math.round((Math.max(0.56, p) - 0.5) * 54); continue; }
      const c = Math.min(d - 1, j >> 1) * w + Math.min(w - 1, i >> 1), a = c + (i & 1 ? (c % w < w - 1 ? 1 : 0) : (c % w ? -1 : 0)), e = j & 1 ? (c < w * d - w ? w : 0) : (c >= w ? -w : 0), D = (den[c] * 2 + den[a]) * 2 + den[c + e] * 2 + den[a + e];
      const g = k !== 5 && D > 0.01 ? ((num[c] * 2 + num[a]) * 2 + num[c + e] * 2 + num[a + e]) / D : k === 3 ? 0 : 1; two[n * 2] = 90 + Math.round(g * 12) * 12 + Math.round(Math.min(0.44, p) * 22);
    }
    const k = new THREE.DataTexture(two, this.KW, this.KD, THREE.RGFormat); k.minFilter = k.magFilter = THREE.NearestFilter; k.unpackAlignment = 1; k.needsUpdate = true; this.kindTex = once(k);
    // slice by slice, the light of the sky below and the sun's second journey above it
    const both = new Uint8Array(this.vol.length * 2), S = LX * LY * 4; for (let k = 0; k < LZ; k++) { both.set(this.vol.subarray(k * S, (k + 1) * S), k * S * 2); both.set(bounce.subarray(k * S, (k + 1) * S), k * S * 2 + S); }
    const v = new THREE.Data3DTexture(both, LX, LY * 2, LZ); v.format = THREE.RGBAFormat; v.minFilter = v.magFilter = THREE.LinearFilter; v.unpackAlignment = 1; v.needsUpdate = true; once(v);
    const top = new THREE.DataTexture(all, TW, TD, THREE.RGBAFormat); top.minFilter = top.magFilter = THREE.LinearFilter; top.needsUpdate = true; once(top);
    sky.tex.value = v; sky.tall.value = top;
    sky.min.value.set(box.x1, 0, box.z1); sky.size.value.set(LX * C, LY * STEP, LZ * C); sky.tallSize.value.set(this.TW, this.TD);
    sky.floor.value = 0.035;
  }

  _bi(a, x, z) {
    const { W, D, G, box } = this, u = Math.max(0, Math.min(W - 1.001, (x - box.x1) / G)), v = Math.max(0, Math.min(D - 1.001, (z - box.z1) / G)), i = u | 0, j = v | 0, p = u - i, q = v - j, n = j * W + i;
    return (a[n] * (1 - p) + a[n + 1] * p) * (1 - q) + (a[n + W] * (1 - p) + a[n + W + 1] * p) * q;
  }

  // the same two triangles per square that are drawn, so feet and eyes agree
  at(x, z) {
    const { W, D, G, box, h } = this, u = Math.max(0, Math.min(W - 1.001, (x - box.x1) / G)), v = Math.max(0, Math.min(D - 1.001, (z - box.z1) / G)), i = u | 0, j = v | 0, p = u - i, q = v - j, n = j * W + i;
    return p + q < 1 ? h[n] + (h[n + 1] - h[n]) * p + (h[n + W] - h[n]) * q : h[n + W + 1] + (h[n + W] - h[n + W + 1]) * (1 - p) + (h[n + 1] - h[n + W + 1]) * (1 - q);
  }

  shore(x, z) { return (this._bi(this.shoreMap, x, z) - 128) / 16; }         // metres to the river, up to eight
  // a street's old place in the list, before some were left out: what is dealt by its number stays where it was
  seat(i) { for (const g of this.map.gone || []) if (g <= i) i++; return i; }
  within(x, z) { const b = this.box; return x > b.x1 && x < b.x2 && z > b.z1 && z < b.z2; }
  // what is seen there: the hill, and the rock that stands out of it where nobody walks
  skin(x, z) { return this.at(x, z) + (this.relief ? this.relief.rise(x, z) : 0); }
  floor(x, z) { return this.within(x, z) && this.shore(x, z) > 0 ? this.at(x, z) : null; }
  grade(x, z, dx, dz) { return (this.at(x + dx * 0.7, z + dz * 0.7) - this.at(x, z)) / 0.7; }

  // metres to the kerb, the pavement's side positive; past a metre and a quarter it only says which side
  sideAt(x, z) { const i = Math.floor((x - this.box.x1) / this.K), j = Math.floor((z - this.box.z1) / this.K); return i < 0 || j < 0 || i >= this.KW || j >= this.KD ? 9 : (this.side[j * this.KW + i] / 255 - 0.5) * 2.5; }
  kindAt(x, z) { const i = Math.floor((x - this.box.x1) / this.K), j = Math.floor((z - this.box.z1) / this.K); return i < 0 || j < 0 || i >= this.KW || j >= this.KD ? 3 : this.kinds[j * this.KW + i]; }

  tallAt(x, z) { const i = Math.floor(x - this.box.x1), j = Math.floor(z - this.box.z1); return i < 0 || j < 0 || i >= this.TW || j >= this.TD ? -1e3 : this.tops[j * this.TW + i] / 1.8 - 2; }

  skyAt(x, y, z) {
    const [LX, LY, LZ, C, STEP] = this.L, g = this.at(x, z), i = Math.max(0, Math.min(LX - 1, Math.floor((x - this.box.x1) / C))), j = Math.max(0, Math.min(LZ - 1, Math.floor((z - this.box.z1) / C))), k = Math.max(0, Math.min(LY - 1, Math.round((y - g - 0.6) / STEP)));
    return this.vol[(j * LY + k) * LX + i] / 255;
  }

  // Tiles of ground, cut along the river bank; and the quay wall that stands on the cut.
  build(scene, material, wall, shape, LAYER, batched) {
    const { W, D, G, box, h } = this, S = batched ? 40 : 96, out = [];
    const nrm = (i, j) => { const a = h[j * W + Math.max(0, i - 1)], b = h[j * W + Math.min(W - 1, i + 1)], c = h[Math.max(0, j - 1) * W + i], d = h[Math.min(D - 1, j + 1) * W + i], x = (a - b) / (2 * G), z = (c - d) / (2 * G), l = Math.hypot(x, 1, z); return [x / l, 1 / l, z / l]; };
    const quay = { p: [], n: [], i: [] };
    for (let J = 0; J < D - 1; J += S) for (let I = 0; I < W - 1; I += S) {
      const w = Math.min(S, W - 1 - I), d = Math.min(S, D - 1 - J), p = [], n = [], idx = [], id = new Map();
      const V = (i, j) => { const k = j * W + i; let v = id.get(k); if (v === undefined) { id.set(k, v = p.length / 3); p.push(box.x1 + i * G, h[k], box.z1 + j * G); n.push(...nrm(i, j)); } return v; };
      const sd = (i, j) => (this.shoreMap[j * W + i] - 128) / 16;
      for (let j = J; j < J + d; j++) for (let i = I; i < I + w; i++) {
        for (const T of [[[i, j], [i, j + 1], [i + 1, j]], [[i + 1, j], [i, j + 1], [i + 1, j + 1]]]) {
          const s = T.map((q) => sd(...q)), dry = s.filter((q) => q > 0).length;
          if (dry === 0) continue;
          if (dry === 3) { idx.push(V(...T[0]), V(...T[1]), V(...T[2])); continue; }
          const poly = [], cut = [];
          for (let a = 0; a < 3; a++) {
            const b = (a + 1) % 3; if (s[a] > 0) poly.push(V(...T[a]));
            if ((s[a] > 0) !== (s[b] > 0)) { const t = s[a] / (s[a] - s[b]), A = V(...T[a]) * 3, B = V(...T[b]) * 3, v = p.length / 3; for (let c = 0; c < 3; c++) p.push(p[A + c] + (p[B + c] - p[A + c]) * t); for (let c = 0; c < 3; c++) n.push(n[A + c]); poly.push(v); cut.push(v); }
          }
          for (let a = 1; a + 1 < poly.length; a++) idx.push(poly[0], poly[a], poly[a + 1]);
          if (cut.length === 2) {
            // land lies to one side: face the wall to the other
            let [a, b] = cut; const o = poly.find((q) => !cut.includes(q)), ax = p[a * 3], az = p[a * 3 + 2], bx = p[b * 3], bz = p[b * 3 + 2]; if ((bx - ax) * (p[o * 3 + 2] - az) - (bz - az) * (p[o * 3] - ax) > 0) [a, b] = [b, a];
            const A = [p[a * 3], p[a * 3 + 1], p[a * 3 + 2]], B = [p[b * 3], p[b * 3 + 1], p[b * 3 + 2]], l = Math.hypot(B[0] - A[0], B[2] - A[2]) || 1, nx = -(B[2] - A[2]) / l, nz = (B[0] - A[0]) / l, v = quay.p.length / 3;
            quay.p.push(A[0], RIVER - 3, A[2], B[0], RIVER - 3, B[2], B[0], B[1], B[2], A[0], A[1], A[2]); for (let c = 0; c < 4; c++) quay.n.push(nx, 0, nz); quay.i.push(v, v + 1, v + 2, v, v + 2, v + 3);
          }
        }
      }
      this.relief?.tile(I, J, w, d, p, n, idx); if (idx.length) out.push([p, n, idx, material]);
    }
    if (quay.i.length) out.push([quay.p, quay.n, quay.i, wall]); if (this.relief) this.relief.gap = null;
    if (batched) {
      // one draw for each of the two materials, and one plain copy for shadow and depth
      const B = this.batch = new Batch(), join = (k) => { let n = 0; for (const o of out) n += o[k].length; const a = new Float32Array(n); let at = 0; for (const o of out) { a.set(o[k], at); at += o[k].length; } return new THREE.BufferAttribute(a, 3); }, P = join(0), N = join(1), index = new Uint32Array(out.reduce((s, o) => s + o[2].length, 0)), X = new THREE.BufferAttribute(index, 1); let base = 0, from = 0;
      const items = out.map(([p, , i, m]) => { const it = { t: {}, m, box: Batch.box(p), from, count: i.length }; for (const v of i) index[from++] = v + base; base += p.length / 3; return it; });
      for (const [l, m] of [[items.filter((i) => i.m === material), material], [items.filter((i) => i.m === wall), wall], [items, shape]]) { if (!l.length) continue; const o = B.ranges({ position: P, normal: N }, X, l, m, 0); o.userData.own = o.userData.city = o.userData.baked = true; o.name = 'land'; o.renderOrder = 3; o.receiveShadow = true; if (m === shape) { o.castShadow = true; o.layers.set(LAYER.CITY); } scene.add(o); }
      return;
    }
    for (const [p, n, i, m] of out) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(i);
      const a = new THREE.Mesh(g, m), b = new THREE.Mesh(g, shape); a.receiveShadow = true; b.castShadow = true; b.layers.set(LAYER.CITY);
      for (const q of [a, b]) { q.matrixAutoUpdate = false; q.userData.own = q.userData.city = q.userData.baked = true; q.name = 'land'; scene.add(q); }
    }
  }
}
