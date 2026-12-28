// CINZA engine — the press.
//
// A picture on the graphics card takes four bytes a point, and the city has four hundred million points of
// them. Every card draws just as fast from another kind, sixteen points in sixteen bytes, but somebody has to
// find, for each four by four, the two colours and the steps between them that come closest. That is usually
// done beforehand and shipped, at several times the download. Here the card does it itself, thousands of
// squares at once, as the pictures come in: a few milliseconds each.
//
// `colour` goes into BC7, the kind with one line through the sixteen points and sixteen steps along it. A `pair`,
// how shaded a thing is and how rough, goes into BC5, where each of the two has a line of its own, because they
// have nothing to do with one another. So does `relief`: only how far it leans to the side and up. How far it
// stands out follows from those two, and is worked out where it is read (`facing`, below).
import { vec3, dot, float } from 'three/tsl';

// what a relief picture says of the way a point faces, from -1 to 1
export const pressed = { on: false };
export const facing = (t) => { if (!pressed.on) return t.xyz.mul(2).sub(1); const q = t.xy.mul(2).sub(1).toVar(); return vec3(q, float(1).sub(dot(q, q)).max(0).sqrt()); };

const START = /* wgsl */`
struct Job { size: vec2u, wide: u32, at: u32, srgb: u32, lean: u32 }
@group(0) @binding(0) var photo: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> out: array<vec4u>;
@group(0) @binding(2) var<uniform> job: Job;
var<private> T: array<vec4f, 16>;
// sixteen points as they were written, 0 to 255
fn take(b: vec2u) {
  for (var i = 0u; i < 16u; i++) {
    var c = textureLoad(photo, min(b * 4u + vec2u(i & 3u, i >> 2u), job.size - 1u), 0);
    if (job.srgb == 1u) { let l = c.rgb; c = vec4f(select(l * 12.92, 1.055 * pow(max(l, vec3f(1e-6)), vec3f(1.0 / 2.4)) - 0.055, l > vec3f(0.0031308)), c.a); }
    if (job.lean == 1u) { c = vec4f(normalize(c.rgb * 2.0 - 1.0) * 0.5 + 0.5, 1.0); }          // not all of them were drawn a length of one
    T[i] = round(c * 255.0);
  }
}
`;
const COLOUR = START + /* wgsl */`
var<private> K: array<u32, 16>;
fn step16(k: u32) -> f32 { return f32((k * 64u + 7u) / 15u); }
// which of the sixteen steps from a to b each point is nearest to, and how far off they all are together
fn read(a: vec4f, b: vec4f) -> f32 {
  let d = b - a; let l = max(dot(d, d), 1e-6); var off = 0.0;
  for (var i = 0u; i < 16u; i++) {
    let t = clamp(dot(T[i] - a, d) / l, 0.0, 1.0) * 64.0; var k = u32(clamp(round(t * 0.234375), 0.0, 15.0)); let now = abs(step16(k) - t);
    if (k > 0u && abs(step16(k - 1u) - t) < now) { k--; } else if (k < 15u && abs(step16(k + 1u) - t) < now) { k++; }
    let w = step16(k); let c = floor((a * (64.0 - w) + b * w + 32.0) / 64.0) - T[i]; off += dot(c, c); K[i] = k;
  }
  return off;
}
// the nearest end that can be written down: seven bits a channel, and one more that all four share
fn settle(e: vec4f, solid: bool) -> vec4f {
  let c = clamp(e, vec4f(0.0), vec4f(255.0)); let odd = clamp(round((c - 1.0) * 0.5), vec4f(0.0), vec4f(127.0)) * 2.0 + 1.0; if (solid) { return odd; }
  let even = clamp(round(c * 0.5), vec4f(0.0), vec4f(127.0)) * 2.0; let p = even - c; let q = odd - c; return select(odd, even, dot(p, p) < dot(q, q));
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(id.xy >= (job.size + 3u) / 4u)) { return; }
  take(id.xy); var mid = vec4f(0.0); var least = 255.0; for (var i = 0u; i < 16u; i++) { mid += T[i]; least = min(least, T[i].a); } mid /= 16.0; let solid = least > 254.5;
  // the way the colours spread the most
  var x = vec4f(0.0); var y = vec4f(0.0); var z = vec4f(0.0); var w = vec4f(0.0);
  for (var i = 0u; i < 16u; i++) { let d = T[i] - mid; x += d * d.x; y += d * d.y; z += d * d.z; w += d * d.w; }
  var v = x; var top = x.x; if (y.y > top) { v = y; top = y.y; } if (z.z > top) { v = z; top = z.z; } if (w.w > top) { v = w; top = w.w; }
  for (var r = 0; r < 6; r++) { let u = vec4f(dot(x, v), dot(y, v), dot(z, v), dot(w, v)); let m = max(max(abs(u.x), abs(u.y)), max(abs(u.z), abs(u.w))); if (m < 1e-4) { break; } v = u / m; }
  v /= max(length(v), 1e-6); var lo = 0.0; var hi = 0.0; for (var i = 0u; i < 16u; i++) { let t = dot(T[i] - mid, v); lo = min(lo, t); hi = max(hi, t); }
  var a = settle(mid + v * lo, solid); var b = settle(mid + v * hi, solid); var best = read(a, b); var A = a; var B = b; var I = K;
  // the ends that suit these steps best, then the steps that suit those ends, for as long as it helps
  for (var r = 0; r < 4 && best > 0.5; r++) {
    var aa = 0.0; var ab = 0.0; var bb = 0.0; var ta = vec4f(0.0); var tb = vec4f(0.0);
    for (var i = 0u; i < 16u; i++) { let q = step16(K[i]) / 64.0; let p = 1.0 - q; aa += p * p; ab += p * q; bb += q * q; ta += p * T[i]; tb += q * T[i]; }
    let det = aa * bb - ab * ab; if (abs(det) < 1e-4) { break; }
    a = settle((ta * bb - tb * ab) / det, solid); b = settle((tb * aa - ta * ab) / det, solid);
    let off = read(a, b); if (off >= best) { break; } best = off; A = a; B = b; I = K;
  }
  // the first step is written with three bits, so it has to lie in the lower half
  if (I[0] > 7u) { let s = A; A = B; B = s; for (var i = 0u; i < 16u; i++) { I[i] = 15u - I[i]; } }
  let p = vec4u(A); let q = vec4u(B); let e = p >> vec4u(1u); let f = q >> vec4u(1u);
  var o = vec4u(64u | (e.r << 7u) | (f.r << 14u) | (e.g << 21u) | (f.g << 28u), (f.g >> 4u) | (e.b << 3u) | (f.b << 10u) | (e.a << 17u) | (f.a << 24u) | ((p.r & 1u) << 31u), (q.r & 1u) | (I[0] << 1u), I[8]);
  for (var i = 1u; i < 8u; i++) { o.z |= I[i] << (i * 4u); o.w |= I[i + 8u] << (i * 4u); }
  out[job.at + id.y * job.wide + id.x] = o;
}
`;
const PAIR = START + /* wgsl */`
// one channel: the greatest and the least, and eight steps from the one to the other
fn line(c: u32) -> vec2u {
  var hi = 0.0; var lo = 255.0; for (var i = 0u; i < 16u; i++) { hi = max(hi, T[i][c]); lo = min(lo, T[i][c]); }
  var p = 0u; var q = 0u;
  if (hi > lo) { for (var i = 0u; i < 16u; i++) { let t = u32(round((hi - T[i][c]) / (hi - lo) * 7.0)); var k = t + 1u; if (t == 0u) { k = 0u; } else if (t == 7u) { k = 1u; } if (i < 8u) { p |= k << (i * 3u); } else { q |= k << ((i - 8u) * 3u); } } }
  return vec2u(u32(hi) | (u32(lo) << 8u) | (p << 16u), (p >> 16u) | (q << 8u));
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(id.xy >= (job.size + 3u) / 4u)) { return; }
  take(id.xy); let r = line(0u); let g = line(1u); out[job.at + id.y * job.wide + id.x] = vec4u(r, g);
}
`;
const count = (w, h) => Math.floor(Math.log2(Math.max(w, h))) + 1;

export class Press {
  // smaller: how a finished picture gets its smaller versions, three's own way
  constructor(dev, smaller) { this.dev = dev; this.smaller = smaller; this.able = dev.features.has('texture-compression-bc'); this.kits = new Map(); this.made = 0; }

  // an empty stack of `deep` pictures
  sheet(w, h, deep, kind, srgb) { return this.dev.createTexture({ label: 'pressed', size: [w, h, deep], format: kind !== 'colour' ? 'bc5-rg-unorm' : srgb ? 'bc7-rgba-unorm-srgb' : 'bc7-rgba-unorm', mipLevelCount: count(w, h), usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST }); }

  // The table a picture of this size is laid on. Kept while they keep coming, cleared by rest().
  _kit(w, h, kind, srgb) {
    const id = `${w}|${h}|${kind}|${srgb}`; let k = this.kits.get(id); if (k) return k; const { dev } = this, levels = [], n = count(w, h);
    const how = kind === 'colour' ? 'bc7' : 'bc5', pipe = this[how] ||= dev.createComputePipeline({ label: 'press', layout: 'auto', compute: { module: dev.createShaderModule({ label: 'press', code: how === 'bc7' ? COLOUR : PAIR }), entryPoint: 'main' } });
    const flat = dev.createTexture({ label: 'to be pressed', size: [w, h], format: srgb ? 'rgba8unorm-srgb' : 'rgba8unorm', mipLevelCount: n, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
    let at = 0; for (let l = 0; l < n; l++) { const lw = Math.max(1, w >> l), lh = Math.max(1, h >> l), bw = (lw + 3) >> 2, bh = (lh + 3) >> 2, wide = Math.ceil(bw / 16) * 16; levels.push({ lw, lh, bw, bh, wide, at }); at += wide * bh; }      // the card takes rows of 256 bytes at the least
    const out = dev.createBuffer({ label: 'pressed', size: at * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }), jobs = dev.createBuffer({ label: 'press jobs', size: n * 256, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const say = new Uint32Array(n * 64); levels.forEach((l, i) => { say.set([l.lw, l.lh, l.wide, l.at, srgb ? 1 : 0, kind === 'relief' ? 1 : 0], i * 64); l.group = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: flat.createView({ baseMipLevel: i, mipLevelCount: 1 }) }, { binding: 1, resource: { buffer: out } }, { binding: 2, resource: { buffer: jobs, offset: i * 256, size: 32 } }] }); }); dev.queue.writeBuffer(jobs, 0, say);
    this.kits.set(id, k = { pipe, flat, out, jobs, levels }); return k;
  }

  // One picture, as the card will keep it. `into` is a stack made by sheet(), and `layer` its place in it.
  take(bitmap, { kind = 'colour', srgb = false, into = null, layer = 0, flip = false } = {}) {
    const { width: w, height: h } = bitmap, { dev } = this, k = this._kit(w, h, kind, srgb), made = into || this.sheet(w, h, 1, kind, srgb);
    dev.queue.copyExternalImageToTexture({ source: bitmap, flipY: flip }, { texture: k.flat, premultipliedAlpha: false }, [w, h]);
    const enc = dev.createCommandEncoder({ label: 'press' }); this.smaller(k.flat, enc);
    const pass = enc.beginComputePass(); pass.setPipeline(k.pipe); for (const l of k.levels) { pass.setBindGroup(0, l.group); pass.dispatchWorkgroups(Math.ceil(l.bw / 8), Math.ceil(l.bh / 8)); } pass.end();
    k.levels.forEach((l, i) => enc.copyBufferToTexture({ buffer: k.out, offset: l.at * 16, bytesPerRow: l.wide * 16, rowsPerImage: l.bh }, { texture: made, mipLevel: i, origin: [0, 0, layer] }, [l.bw * 4, l.bh * 4, 1]));
    dev.queue.submit([enc.finish()]); this.made++; return made;
  }

  settled() { return this.dev.queue.onSubmittedWorkDone(); }
  rest() { for (const k of this.kits.values()) { k.flat.destroy(); k.out.destroy(); k.jobs.destroy(); } this.kits.clear(); }
}
