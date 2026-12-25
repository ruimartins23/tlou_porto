// CINZA engine — surfaces.
//
// Every wall, floor and roof takes its look from a photo-scanned material laid on in world
// metres, by which way the face points. Nothing carries texture coordinates, so nothing can
// be stretched: a kerb and a cathedral wall show the same size of stone.
//
// On top of the scan, in the shader: slow variation so a repeat never shows, damp that
// pools where noise says the ground is low, moss on what faces up, grime, and plaster that
// has fallen away to the masonry behind it.
import * as THREE from 'three';
import {
  Fn, vec2, vec3, float, texture, texture3D, positionWorld, positionGeometry, normalGeometry, normalWorldGeometry,
  cameraViewMatrix, abs, sign, select, mix, smoothstep, clamp, uniform, attribute, normalize, max, dot, pow, sin, cos, transformNormalToView, reflect, cameraPosition, If, Loop, Break, int,
} from 'three/tsl';
import { tex } from './assets.js';

// Four octaves of tiling value noise per channel, each channel its own field.
function makeNoise(size = 256) {
  const out = new Uint8Array(size * size * 4);
  let seed = 90211;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let c = 0; c < 4; c++) {
    const acc = new Float32Array(size * size);
    let amp = 0.5;
    for (let cells = 4; cells <= 64; cells *= 2, amp *= 0.55) {
      const g = Float32Array.from({ length: cells * cells }, rnd);
      const s = cells / size, S = (t) => t * t * (3 - 2 * t);
      for (let y = 0; y < size; y++) {
        const fy = y * s, y0 = Math.floor(fy), ty = S(fy - y0), ya = y0 % cells, yb = (y0 + 1) % cells;
        for (let x = 0; x < size; x++) {
          const fx = x * s, x0 = Math.floor(fx), tx = S(fx - x0), xa = x0 % cells, xb = (x0 + 1) % cells;
          const a = g[ya * cells + xa] * (1 - tx) + g[ya * cells + xb] * tx;
          const b = g[yb * cells + xa] * (1 - tx) + g[yb * cells + xb] * tx;
          acc[y * size + x] += amp * (a * (1 - ty) + b * ty);
        }
      }
    }
    let lo = Infinity, hi = -Infinity;
    for (const v of acc) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let i = 0; i < acc.length; i++) out[i * 4 + c] = Math.round(((acc[i] - lo) / (hi - lo)) * 255);
  }
  const t = new THREE.DataTexture(out, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
export const NOISE = makeNoise();
export const wetness = uniform(1);            // 1 after rain, 0 bone dry
export const rain = uniform(0);               // how hard it is raining now
export const overcast = uniform(0);           // 1 when the storm has closed over the sun
export const clock = uniform(0);              // seconds of game time, stands still on pause

// Drops landing in standing water: the slope of the rings they leave. Each cell of a grid
// is hit in its own time, somewhere new every time, and two grids keep it from showing.
const ringed = Fn(([p]) => {
  const out = vec2(0).toVar();
  for (const [scale, rate, off] of [[2.6, 1.25, 0], [4.3, 1.6, 19.3]]) {
    const q = p.mul(scale).add(off).toVar(), cell = q.floor().toVar();
    const seed = hashOf(cell).toVar(), T = clock.mul(rate).add(seed.mul(7)).toVar(), age = T.fract().toVar(), n = T.floor();
    const at = vec2(hashOf(cell.add(n.mul(3.1))), hashOf(cell.add(n.mul(5.7)).add(11.3))).mul(0.4).add(0.3);
    const d = q.fract().sub(at).toVar(), r = d.length().toVar(), x = r.sub(age.mul(0.42)).toVar();
    const wave = sin(x.mul(46)).mul(smoothstep(0.09, 0, abs(x))).mul(float(1).sub(age).mul(float(1).sub(age)));
    out.addAssign(d.div(max(r, 0.02)).mul(wave));
  }
  return out;
});

// ---------------------------------------------------------------- skylight volume
// How much open sky each point of the city sees, and from which side. Filled in by
// skylight.js; until then the sky is open everywhere.
const open = new THREE.Data3DTexture(new Uint8Array([128, 255, 128, 128]), 1, 1, 1);
open.format = THREE.RGBAFormat; open.needsUpdate = true;
const flat = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat); flat.needsUpdate = true;
export const sky = {
  tall: texture(flat),                        // how high the city stands over each square metre
  tex: texture3D(open), min: uniform(new THREE.Vector3(-1e4, -1e4, -1e4)), size: uniform(new THREE.Vector3(2e4, 2e4, 2e4)),
  floor: uniform(0.1),                        // light that has bounced its way in regardless
};
// 0..1 for a surface at P facing N (both world space)
export const skySeen = Fn(([P, N]) => {
  const s = sky.tex.sample(P.add(N.mul(1.1)).sub(sky.min).div(sky.size)).toVar();
  const v = s.a.add(dot(s.rgb.mul(2).sub(1), N).mul(0.5));
  return mix(sky.floor, float(1), clamp(v, 0, 1));
});

// What a puddle at P mirrors: follow the ray it sends up over a map of how high the city
// stands. Returns how much of the sky is hidden behind houses, and the light on them.
const mirrored = Fn(([P, V, pool]) => {
  const out = vec2(0, 0).toVar();
  If(pool.greaterThan(0.02), () => {
    const R = reflect(V, vec3(0, 1, 0)).toVar(), t = float(0.9).toVar();
    Loop({ start: int(0), end: int(11), type: 'int', condition: '<' }, () => {
      const q = P.add(R.mul(t)).toVar(), h = sky.tall.sample(q.xz.sub(sky.min.xz).div(sky.size.xz)).r.mul(63.75).add(sky.min.y);
      const k = smoothstep(t.mul(-0.10).sub(0.5), t.mul(0.10).add(0.5), h.sub(q.y)).toVar();
      If(k.greaterThan(out.x), () => { out.x.assign(k); out.y.assign(sky.tex.sample(q.sub(R.mul(1.6)).sub(sky.min).div(sky.size)).a); });
      If(out.x.greaterThan(0.98), () => { Break(); });
      t.assign(t.mul(1.42).add(0.25));
    });
  });
  return out;
});

// ---------------------------------------------------------------- projection
// uv, tangent and bitangent for a face, from its position and its normal.
function project(o) {
  const P = o.local ? positionGeometry.mul(o.local) : positionWorld;
  const N = (o.local ? normalize(normalGeometry) : normalize(normalWorldGeometry)).toVar();
  const an = abs(N).toVar();
  const up = an.y.greaterThan(max(an.x, an.z).mul(o.roof ? 0.35 : 0.85)).toVar();
  const side = an.x.greaterThan(an.z).toVar();
  const sx = sign(N.x), sz = sign(N.z), sy = sign(N.y);
  let uvUp = vec2(P.x, P.z.negate().mul(sy)), tUp = vec3(1, 0, 0), bUp = vec3(0, 0, sy.negate());
  if (o.roof) {
    // tiles run down the slope whichever way the roof faces
    const inv = float(1).div(max(an.y, 0.3));
    uvUp = select(side, vec2(P.z.negate().mul(sx), P.x.mul(sx).negate().mul(inv)), vec2(P.x.mul(sz), P.z.mul(sz).negate().mul(inv)));
    tUp = select(side, vec3(0, 0, sx.negate()), vec3(sz, 0, 0));
    bUp = select(side, normalize(vec3(an.y.mul(sx).negate(), an.x, 0)), normalize(vec3(0, an.z, an.y.mul(sz).negate())));
  }
  const uvX = vec2(P.z.mul(sx).negate(), P.y), uvZ = vec2(P.x.mul(sz), P.y);
  const uv = select(up, uvUp, select(side, uvX, uvZ)).toVar();
  const T = select(up, tUp, select(side, vec3(0, 0, sx.negate()), vec3(sz, 0, 0))).toVar();
  const B = select(up, bUp, vec3(0, 1, 0)).toVar();
  return { P, N, uv, T, B, up };
}

const turn = (uv, a) => vec2(uv.x.mul(Math.cos(a)).sub(uv.y.mul(Math.sin(a))), uv.x.mul(Math.sin(a)).add(uv.y.mul(Math.cos(a))));

// A scanned surface.
//   scan     name of the scan            size    metres one repeat covers
//   tint     colour multiplied in        rough   multiplier on the scanned roughness
//   metal    metalness                   bump    strength of the scanned relief
//   wet      0..1 share of the ground under water after rain
//   moss     0..1 green on faces that look up
//   grime    0..1 dark streaks running down walls
//   under    { scan, size, tint, amount } what shows where the top coat has come away
//   painted  take the coat's colour from the vertex colours
export function surface(o) {
  const m = new THREE.MeshStandardNodeMaterial();
  m.name = o.name || o.scan;
  const g = project(o);
  const uv = g.uv.div(o.size).toVar();
  const D = texture(tex(o.scan + '_d', true), uv), Nm = texture(tex(o.scan + '_n'), uv), A = texture(tex(o.scan + '_a'), uv);
  // slow, unrepeating variation: one field at 23m, one at 7m
  const far = texture(NOISE, turn(g.uv, 0.6).div(23)).toVar();
  const mid = texture(NOISE, turn(g.uv, 1.9).div(6.7)).toVar();

  let color = D.rgb.toVar(), rough = A.g.mul(o.rough ?? 1).toVar(), ao = A.r.toVar();
  let n = vec3(Nm.xy.mul(2).sub(1).mul(o.bump ?? 1), Nm.z.mul(2).sub(1)).toVar();
  if (o.gray) color = mix(color, vec3(dot(color, vec3(0.3, 0.6, 0.1))), o.gray);
  const coat = o.painted ? attribute('color', 'vec3') : null;
  if (coat) color = color.mul(coat).mul(o.gain ?? 1.15);
  if (o.tint) color = color.mul(vec3(...new THREE.Color(o.tint).toArray()).mul(o.gain ?? 1));
  color = color.mul(mix(float(1).sub(o.vary ?? 0.26), float(1).add((o.vary ?? 0.26) * 0.8), far.r.mul(0.65).add(mid.g.mul(0.35))));

  if (o.under) {
    const u = o.under, uv2 = g.uv.div(u.size);
    const D2 = texture(tex(u.scan + '_d', true), uv2), N2 = texture(tex(u.scan + '_n'), uv2), A2 = texture(tex(u.scan + '_a'), uv2);
    // it goes in patches with crisp edges, worst near the ground
    const field = far.b.mul(0.62).add(mid.a.mul(0.38)).add(texture(NOISE, g.uv.div(1.3)).r.sub(0.5).mul(0.1)).toVar();
    const edge = float(1).sub(u.amount).toVar();
    const k = smoothstep(edge, edge.add(0.012), field).toVar();
    const lip = smoothstep(edge.sub(0.035), edge, field).mul(float(1).sub(k)).toVar();
    color = mix(color.mul(float(1).sub(lip.mul(0.3))), D2.rgb.mul(vec3(...new THREE.Color(u.tint || '#ffffff').toArray())), k);
    n = mix(n, vec3(N2.xy.mul(2).sub(1).mul(1.2), N2.z.mul(2).sub(1)), k);
    rough = mix(rough, A2.g, k); ao = mix(ao, A2.r.mul(0.85), k);
  }
  if (o.speckle) {
    const s = texture(NOISE, g.uv.mul(4.3)).r.sub(0.5).add(texture(NOISE, g.uv.mul(11)).g.sub(0.5));
    color = color.mul(s.mul(o.speckle).add(1));
  }
  if (o.grime) {
    const streak = texture(NOISE, vec2(g.uv.x.div(2.1), g.uv.y.div(17))).b;
    const k = smoothstep(0.5, 0.86, streak).mul(o.grime).mul(select(g.up, float(0.3), float(1)));
    color = color.mul(mix(vec3(1), vec3(0.46, 0.43, 0.38), k));
  }
  if (o.moss) {
    const k = smoothstep(float(0.72).sub(o.moss * 0.4), 0.8, mid.b.mul(0.6).add(far.g.mul(0.4)).add(float(1).sub(ao).mul(0.35)))
      .mul(select(g.up, float(1), float(0.45))).mul(0.85).toVar();
    color = mix(color, vec3(0.075, 0.095, 0.032).mul(D.g.mul(1.6).add(0.45)), k);
    rough = mix(rough, float(0.97), k);
  }
  let mirror = null;
  if (o.wet) {
    // damp first darkens the joints, then stands in the low places and goes still
    const low = far.g.mul(0.6).add(mid.r.mul(0.4)).toVar();
    const rained = smoothstep(0.13, 0.30, sky.tex.sample(positionWorld.add(vec3(0, 1.2, 0)).sub(sky.min).div(sky.size)).a).toVar();     // not under a roof
    const damp = max(smoothstep(0.34, 0.62, low.add(float(1).sub(ao).mul(0.25))), rain.mul(0.82)).mul(wetness).mul(select(g.up, float(1), float(0.25))).mul(rained).toVar();
    const edge = float(1).sub(float(o.wet).mul(0.39)).sub(rain.mul(0.07)).toVar();
    const pool = mirror = smoothstep(edge, edge.add(0.075), low.add(float(1).sub(D.g).mul(0.14))).mul(wetness).mul(select(g.up, float(1), float(0))).mul(rained).toVar();
    color = color.mul(mix(float(1), float(0.56), damp)).mul(mix(float(1), float(0.62), pool));
    rough = mix(mix(rough, rough.mul(0.62), damp), float(0.045), pool);
    n = mix(n, vec3(0, 0, 1), pool.mul(0.94));
    const off = positionWorld.sub(cameraPosition).length(), hit = pool.mul(rain).mul(smoothstep(24, 8, off)).toVar();
    n = n.add(vec3(Fn(() => { const v = vec2(0).toVar(); If(hit.greaterThan(0.01), () => { v.assign(ringed(g.uv).mul(hit).mul(0.5)); }); return v; })(), 0));
  }

  const w = normalize(g.T.mul(n.x).add(g.B.mul(n.y)).add(g.N.mul(n.z))).toVar();
  m.colorNode = color;
  if (mirror) {
    const V = normalize(positionWorld.sub(cameraPosition)), M = mirrored(positionWorld, V, mirror).toVar();
    const f = pow(float(1).sub(abs(V.y)), 5).mul(0.96).add(0.03);
    ao = ao.mul(mix(float(1), float(0.45), M.x.mul(mirror)));
    m.emissiveNode = mix(vec3(0.40, 0.36, 0.32), vec3(0.10, 0.115, 0.13), overcast).mul(M.y).mul(M.x).mul(f).mul(mirror);
  }
  m.roughnessNode = clamp(rough, 0.04, 1);
  m.metalnessNode = float(o.metal ?? 0);
  m.normalNode = o.local ? normalize(transformNormalToView(w)) : normalize(cameraViewMatrix.mul(vec3(w).toVec4(0)).xyz);
  m.aoNode = o.local ? ao.mul(skySeen(positionWorld, normalize(normalWorldGeometry))) : ao.mul(skySeen(positionWorld, w));
  if (o.side) m.side = o.side;
  m.userData.scan = true;
  if (o.painted) m.userData.painted = true;
  return m;
}

// Everything that is not a scan still stands in the same light: give it the sky it sees.
export function light(root) {
  root.traverse((ob) => {
    for (const mat of [].concat(ob.material || [])) {
      if ((mat.isMeshStandardMaterial || mat.isMeshStandardNodeMaterial) && !mat.aoNode) {
        mat.aoNode = skySeen(positionWorld, normalize(normalWorldGeometry));
      }
    }
  });
}

// Corrugated iron: the relief is a formula, the rust is a scan.
export function corrugated(o) {
  const m = surface({ scan: 'rusty_metal_04', size: 2.4, metal: 0.55, rough: 0.9, ...o });
  const g = project(o);
  const a = g.uv.x.mul(Math.PI * 2 / 0.13);
  const w = normalize(g.N.add(g.T.mul(cos(a).mul(0.75))));
  m.normalNode = normalize(cameraViewMatrix.mul(vec3(w).toVec4(0)).xyz);
  m.colorNode = m.colorNode.mul(sin(a).mul(0.22).add(0.86));
  return m;
}

// Glazed tiles: a pattern repeated in metres, each tile a slightly different firing and a
// slightly different angle to the light, with some of them fallen off.
export function tiled({ map, size = 0.6, across = 4, lost = 0.3 }) {
  const m = new THREE.MeshStandardNodeMaterial();
  const g = project({});
  const uv = g.uv.div(size);
  const cell = uv.mul(across).floor(), f = uv.mul(across).fract();
  const h1 = hashOf(cell), h2 = hashOf(cell.add(37.7)), h3 = hashOf(cell.add(91.3));
  const field = texture(NOISE, turn(g.uv, 0.6).div(15)).b.mul(0.7).add(texture(NOISE, g.uv.div(3.1)).a.mul(0.3));
  const gone = smoothstep(0, 0.01, field.add(h3.mul(0.12)).sub(float(1.06).sub(lost)));
  const e = 0.045;
  const joint = smoothstep(0, e, f.x).mul(smoothstep(0, e, f.y)).mul(smoothstep(0, e, float(1).sub(f.x))).mul(smoothstep(0, e, float(1).sub(f.y)));
  const streak = texture(NOISE, vec2(g.uv.x.div(2.1), g.uv.y.div(17))).b;
  const glaze = texture(map, uv).rgb.mul(h1.mul(0.16).add(0.8)).mul(mix(vec3(1), vec3(0.6, 0.56, 0.48), smoothstep(0.42, 0.85, streak)));
  const D2 = texture(tex('white_plaster_02_d', true), g.uv.div(1.4)).rgb.mul(vec3(0.50, 0.44, 0.36));
  m.colorNode = mix(mix(vec3(0.33, 0.31, 0.28), glaze, joint), D2, gone);
  m.roughnessNode = mix(mix(float(0.85), h2.mul(0.12).add(0.1), joint), float(0.95), gone);
  const n = vec2(h1.sub(0.5), h2.sub(0.5)).mul(0.055).mul(float(1).sub(gone));
  const w = normalize(g.N.add(g.T.mul(n.x)).add(g.B.mul(n.y)));
  m.normalNode = normalize(cameraViewMatrix.mul(vec3(w).toVec4(0)).xyz);
  m.aoNode = skySeen(positionWorld, w).mul(mix(float(0.7), float(1), joint));
  return m;
}
const hashOf = (p) => sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453).fract();

// Old window glass: almost black behind, never quite flat, so each pane catches its own sky.
export function glazing() {
  const m = new THREE.MeshPhysicalNodeMaterial();
  const g = project({});
  const cell = g.uv.mul(vec2(1.9, 1.3)).floor();
  const a = texture(NOISE, g.uv.div(1.7)).rg.sub(0.5).mul(0.05).add(vec2(hashOf(cell), hashOf(cell.add(13))).sub(0.5).mul(0.045));
  const w = normalize(g.N.add(g.T.mul(a.x)).add(g.B.mul(a.y)));
  const dust = texture(NOISE, g.uv.div(2.3)).b;
  m.colorNode = mix(vec3(0.012, 0.014, 0.015), vec3(0.10, 0.095, 0.08), smoothstep(0.45, 0.95, dust).mul(0.6));
  m.roughnessNode = mix(float(0.05), float(0.4), smoothstep(0.4, 0.9, dust));
  m.ior = 1.9;
  m.normalNode = normalize(cameraViewMatrix.mul(vec3(w).toVec4(0)).xyz);
  m.aoNode = skySeen(positionWorld, w);
  return m;
}
