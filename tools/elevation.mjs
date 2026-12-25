// Reads the one tile of the Copernicus elevation model the city stands on: deflated tiles of
// 32-bit floats with the floating-point predictor, one sample every second of arc.
import fs from 'node:fs';
import zlib from 'node:zlib';

export class Elevation {
  constructor(path) {
    const f = this.f = fs.readFileSync(path), u16 = (o) => f.readUInt16LE(o), u32 = (o) => f.readUInt32LE(o), ifd = u32(4), T = this.T = {};
    for (let i = 0; i < u16(ifd); i++) {
      const o = ifd + 2 + i * 12, type = u16(o + 2), n = u32(o + 4), sz = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 12: 8 }[type] || 1, at = n * sz > 4 ? u32(o + 8) : o + 8;
      T[u16(o)] = Array.from({ length: Math.min(n, 4096) }, (_, k) => (type === 3 ? u16(at + k * 2) : type === 4 ? u32(at + k * 4) : type === 12 ? f.readDoubleLE(at + k * 8) : f[at + k]));
    }
    if (T[317][0] !== 3 || T[258][0] !== 32) throw new Error('not the elevation file this was written for');
    this.w = T[322][0]; this.h = T[323][0]; this.cols = Math.ceil(T[256][0] / this.w); this.cache = new Map();
  }

  tile(c, r) {
    const i = r * this.cols + c; if (this.cache.has(i)) return this.cache.get(i);
    const { w, h, T } = this, raw = zlib.inflateSync(this.f.subarray(T[324][i], T[324][i] + T[325][i])), out = new Float32Array(w * h), b = Buffer.alloc(4), row = w * 4;
    for (let y = 0; y < h; y++) {
      const s = raw.subarray(y * row, y * row + row);
      for (let k = 1; k < row; k++) s[k] = (s[k] + s[k - 1]) & 255;
      for (let x = 0; x < w; x++) { b[3] = s[x]; b[2] = s[x + w]; b[1] = s[x + 2 * w]; b[0] = s[x + 3 * w]; out[y * w + x] = b.readFloatLE(0); }
    }
    this.cache.set(i, out); return out;
  }

  px(x, y) { return this.tile(Math.floor(x / this.w), Math.floor(y / this.h))[(y % this.h) * this.w + (x % this.w)]; }

  at(lat, lon) {
    const s = this.T[33550], t = this.T[33922], x = (lon - t[3]) / s[0] - 0.5, y = (t[4] - lat) / s[1] - 0.5, i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
    return (this.px(i, j) * (1 - u) + this.px(i + 1, j) * u) * (1 - v) + (this.px(i, j + 1) * (1 - u) + this.px(i + 1, j + 1) * u) * v;
  }
}
