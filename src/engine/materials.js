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
import { fray, thread } from './thread.js';
import { Fn, vec2, vec3, vec4, float, step, texture, texture3D, positionWorld, positionView, positionGeometry, normalGeometry, normalWorldGeometry, cameraViewMatrix, abs, sign, select, mix, smoothstep, clamp, uniform, attribute, normalize, max, dot, pow, sin, cos, transformNormalToView, reflect, log2, mrt, packNormalToRGB, normalView, cross, dFdx, dFdy, cameraPosition, fwidth, If, Loop, Break, int, ivec2, min, atan, uv, renderGroup, interleavedGradientNoise, screenCoordinate } from 'three/tsl';
import { tex } from './assets.js';
import { blown, flown } from './wind.js';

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
// What is the same for everything in the picture goes to the card once a pass. Left in each
// thing's own block, one tick of the clock had the block of every last chair sent again.
export const shared = (v) => uniform(v).setGroup(renderGroup);
export const wetness = shared(1);             // 1 after rain, 0 bone dry
export const rain = shared(0);               // how hard it is raining now
export const overcast = shared(0);           // 1 when the storm has closed over the sun
export const clock = shared(0);              // seconds of game time, stands still on pause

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
  tall: texture(flat),                        // each square metre: how high the city stands, how high its shadow, the ground in two bytes
  tallSize: shared(new THREE.Vector2(1, 1)),

  // the volume follows the hills: its floor is the ground, wherever that is
  // a hall or a cellar has a finer volume of its own; the one we are in or nearest to
  room: texture3D(open), roomAt: shared(new THREE.Matrix4().makeTranslation(1e6, 0, 0)), roomMin: shared(new THREE.Vector3(0, 0, 0)), roomMax: shared(new THREE.Vector3(1, 1, 1)), roomOrg: shared(new THREE.Vector3()), roomSize: shared(new THREE.Vector3(1, 1, 1)),
  tex: texture3D(open), min: shared(new THREE.Vector3(-1e4, -1e4, -1e4)), size: shared(new THREE.Vector3(2e4, 2e4, 2e4)),
  floor: shared(0.17),                       // light that has bounced its way in regardless
};
// which way the sun stands, and the light it sends, for what has to reckon with it by itself (interior.js)
export const sunlight = { dir: shared(new THREE.Vector3(0, 1, 0)), light: shared(new THREE.Vector3(3, 2.6, 2)) };
// The sun does not move: over every square metre, how high you must be to stand in its light.
// This is the shadow of the whole city at any distance; the shadow maps only add what is near.
export const sunAt = (P, N) => smoothstep(-0.9, 0.9, P.y.sub(sky.tall.sample(P.xz.add(N.xz.mul(0.9)).sub(sky.min.xz).div(sky.tallSize)).level(0).g.mul(255 / 1.8).sub(2)).sub(N.y.mul(0.2)));
// what stands over a point, in metres, and the sky seen from it: direction in rgb, share in a
export const tallOver = (xz) => sky.tall.sample(xz.sub(sky.min.xz).div(sky.tallSize)).r.mul(255 / 1.8).sub(2);
// Two volumes share one texture, the sky seen (0) under the sunlight thrown back (1): a surface
// may only look at sixteen textures, and some already do.
export const volumeAt = (P, g, which) => { const q = vec3(P.x.sub(sky.min.x), P.y.sub(g).add(0.9), P.z.sub(sky.min.z)).div(sky.size); return vec3(q.x, clamp(q.y, 0.05, 0.95).add(which).mul(0.5), q.z); };
export const openAt = Fn(([P]) => {
  const G = sky.tall.sample(P.xz.sub(sky.min.xz).div(sky.tallSize)).level(0).ba, g = G.x.mul(652.8).add(G.y.mul(2.55)).sub(10);
  const out = sky.tex.sample(volumeAt(P, g, 0)).level(0).toVar();
  const q = sky.roomAt.mul(P.toVec4(1)).xyz.toVar(), d = max(sky.roomMin.sub(q), q.sub(sky.roomMax)).toVar();
  const away = max(max(d.x, d.y), d.z);
  If(away.lessThan(0.6), () => { out.assign(mix(sky.room.sample(q.sub(sky.roomOrg).div(sky.roomSize)).level(0), out, smoothstep(0, 0.6, away))); });
  return out;
});
// 0..1 for a surface at P facing N (both world space)
export const skySeen = Fn(([P, N]) => {
  const s = openAt(P.add(N.mul(1.1))).toVar();
  const v = clamp(s.a.add(dot(s.rgb.mul(2).sub(1), N).mul(0.5)), 0, 1).toVar();
  // what does not come straight from the sky comes off a wall that saw it, and that wall had
  // it from another: the deeper the street, the more of its light has been round before
  return mix(sky.floor, float(1), v.div(float(1).sub(float(1).sub(v).mul(0.5))));
});

// What a puddle at P mirrors: follow the ray it sends up over a map of how high the city
// stands. Returns how much of the sky is hidden behind houses, and the light on them.
const mirrored = Fn(([P, V, pool, N]) => {
  const out = vec2(0, 0).toVar();
  If(pool.greaterThan(0.02), () => {
    const R = reflect(V, N).toVar(), t = float(0.9).toVar(), was = float(0).toVar(), a = float(0).toVar(), b = float(0).toVar();
    Loop({ start: int(0), end: int(11), type: 'int', condition: '<' }, () => {
      const q = P.add(R.mul(t)).toVar(), h = tallOver(q.xz);
      const k = smoothstep(t.mul(-0.10).sub(0.5), t.mul(0.10).add(0.5), h.sub(q.y)).toVar();
      If(k.greaterThan(out.x), () => { out.x.assign(k); a.assign(was); b.assign(t); });
      If(out.x.greaterThan(0.98), () => { Break(); });
      was.assign(t); t.assign(t.mul(1.42).add(0.25));
    });
    // The steps are long, and reading the light wherever one happened to end drew their
    // outlines in the water. Close in on the wall itself first.
    If(out.x.greaterThan(0.02), () => {
      Loop({ start: int(0), end: int(4), type: 'int', condition: '<' }, () => {
        const m = a.add(b).mul(0.5).toVar(), q = P.add(R.mul(m)).toVar();
        If(tallOver(q.xz).greaterThan(q.y), () => { b.assign(m); }).Else(() => { a.assign(m); });
      });
      out.y.assign(openAt(P.add(R.mul(b.sub(1.6)))).a);
    });
  });
  return out;
});

// ---------------------------------------------------------------- projection
// uv, tangent and bitangent for a face, from its position and its normal.
// Scatter for an edge that should be soft, -0.5 to 0.5. It falls differently in every picture, so the
// smoothing turns it into a blend; held still it would be a pattern of dots. None without smoothing.
const grain = interleavedGradientNoise(screenCoordinate.xy.add(thread.mul(5.588238))).sub(0.5).mul(fray);
function project(o) {
  const P = o.local ? positionGeometry.mul(o.local) : positionWorld;
  const N = (o.local ? normalize(normalGeometry) : normalize(normalWorldGeometry)).toVar();
  const an = abs(N).toVar();
  // a hillside is ground however steep it is: only near a cliff does it turn into a wall, and it does so grain by grain, not triangle by triangle
  const up = an.y.greaterThan(max(an.x, an.z).mul(o.soil ? grain.mul(0.22).add(0.41) : o.roof ? 0.35 : 0.85)).toVar(), level = o.soil ? smoothstep(0.55, 0.88, an.y).toVar() : select(up, float(1), float(0));
  const sy = sign(N.y);
  // which way the wall faces, to the nearest sixteenth of a turn: streets run at any angle
  const part = Math.PI / 8, q = atan(N.x, N.z).div(part).round().mul(part).toVar(), H = vec2(sin(q), cos(q)).toVar();
  const T0 = vec3(H.y, 0, H.x.negate()), along = P.x.mul(H.y).sub(P.z.mul(H.x));
  let uvUp = vec2(P.x, P.z.negate().mul(sy)), tUp = vec3(1, 0, 0), bUp = vec3(0, 0, sy.negate());
  if (o.roof) {
    // tiles run down the slope whichever way the roof faces
    uvUp = vec2(along, P.x.mul(H.x).add(P.z.mul(H.y)).negate().div(max(an.y, 0.3)));
    tUp = T0;
    bUp = normalize(vec3(H.x.mul(an.y).negate(), max(an.x, an.z), H.y.mul(an.y).negate()));
  }
  const uv = select(up, uvUp, vec2(along, P.y)).toVar();
  const T = select(up, tUp, T0).toVar();
  const B = select(up, bUp, vec3(0, 1, 0)).toVar();
  // On ground, neighbouring grains can be laid from above and from the side. The card guesses how far off a picture is from
  // the step between neighbours, and there it guessed kilometres: whole banks came out one flat colour. So it is told.
  let gx = null, gy = null; if (o.soil) [gx, gy] = [dFdx(P).toVar(), dFdy(P).toVar()].map((d) => select(up, vec2(d.x, d.z.negate().mul(sy)), vec2(d.x.mul(H.y).sub(d.z.mul(H.x)), d.y)).toVar());
  return { P, N, uv, T, B, up, level, gx, gy };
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
// The scans were photographed darker than the things themselves. Lime plaster gives back six
// tenths of the light that falls on it and granite three; these put them back where they were.
const TRUE = { white_plaster_02: [1.72, 1.76, 1.92], stone_wall_04: [1.5, 1.55, 1.68], medieval_blocks_03: [1.45, 1.52, 1.78], wood_planks_grey: [1.7, 1.66, 1.62], weathered_planks: [1.4, 1.42, 1.44] };
export function surface(o) {
  const m = new THREE.MeshStandardNodeMaterial();
  m.name = o.name || o.scan;
  const g = project(o);
  const uv = g.uv.div(o.size).toVar();
  // one scan, or a stack of them with the layer chosen pixel by pixel
  const told = (t, k) => (g.gx ? t.grad(k(g.gx), k(g.gy)) : t);
  const [D, Nm, A] = o.stack ? o.stack.map((t) => told(texture(t, uv).depth(o.layer), (d) => d.div(o.size))) : [texture(tex(o.scan + '_d', true), uv), texture(tex(o.scan + '_n'), uv), texture(tex(o.scan + '_a'), uv)];
  // slow, unrepeating variation: one field at 23m, one at 7m
  const far = told(texture(NOISE, turn(g.uv, 0.6).div(23)), (d) => turn(d, 0.6).div(23)).toVar();
  const mid = told(texture(NOISE, turn(g.uv, 1.9).div(6.7)), (d) => turn(d, 1.9).div(6.7)).toVar();

  // a big bare wall shows the same smudge every three metres: read it a second time, turned and larger, and let the two take turns
  const seen = o.mixed ? mix(D.rgb, texture(tex(o.scan + '_d', true), turn(g.uv, 1.13).div(o.size * 1.71)).rgb, smoothstep(0.36, 0.64, mid.r.mul(0.5).add(far.g.mul(0.5)))) : D.rgb;
  let color = (TRUE[o.scan] ? seen.mul(vec3(...TRUE[o.scan])) : seen).toVar(), rough = A.g.mul(o.rough ?? 1).toVar(), ao = A.r.toVar();
  let n = vec3(Nm.xy.mul(2).sub(1).mul(o.bump ?? 1), Nm.z.mul(2).sub(1)).toVar();
  if (o.gray) color = mix(color, vec3(dot(color, vec3(0.3, 0.6, 0.1))), o.gray);
  const coat = o.painted ? attribute('color', 'vec3') : null;
  if (coat) color = color.mul(coat).mul(o.gain ?? 1.15);
  if (o.tint) color = color.mul(typeof o.tint === 'string' ? vec3(...new THREE.Color(o.tint).toArray()).mul(o.gain ?? 1) : o.tint);
  color = color.mul(mix(float(1).sub(o.vary ?? 0.26), float(1).add((o.vary ?? 0.26) * 0.8), far.r.mul(0.65).add(mid.g.mul(0.35))));

  if (o.under) {
    const u = o.under, uv2 = g.uv.div(u.size);
    const D2 = texture(tex(u.scan + '_d', true), uv2), N2 = texture(tex(u.scan + '_n'), uv2), A2 = texture(tex(u.scan + '_a'), uv2);
    // it goes in patches with crisp edges, worst near the ground
    const field = far.b.mul(0.62).add(mid.a.mul(0.38)).add(texture(NOISE, g.uv.div(1.3)).r.sub(0.5).mul(0.1)).toVar();
    const edge = float(1).sub(u.amount).toVar();
    const k = smoothstep(edge, edge.add(0.012), field).toVar();
    const lip = smoothstep(edge.sub(0.035), edge, field).mul(float(1).sub(k)).toVar();
    color = mix(color.mul(float(1).sub(lip.mul(0.3))), D2.rgb.mul(vec3(...TRUE[u.scan] || [1, 1, 1])).mul(vec3(...new THREE.Color(u.tint || '#ffffff').toArray())), k);
    n = mix(n, vec3(N2.xy.mul(2).sub(1).mul(1.2), N2.z.mul(2).sub(1)), k);
    rough = mix(rough, A2.g, k); ao = mix(ao, A2.r.mul(0.85), k);
  }
  // cut stone: blocks laid in courses, each with its own tone, the joints sunk between them
  if (o.courses) {
    // `uneven`: hand-squared stone, no two courses cut to the same length, each face a little out of true
    const [bw0, bh, jw = 0.012, deep = 0.55] = o.courses, row = g.uv.y.div(bh).floor().toVar(), rh = o.uneven ? hashOf(vec2(row, 3.7)).toVar() : null, bw = o.uneven ? rh.mul(0.75).add(0.7).mul(bw0).toVar() : float(bw0), q = vec2(g.uv.x.div(bw).add(o.uneven ? rh.mul(17.3) : row.mod(2).mul(0.5)), g.uv.y.div(bh)).toVar(), cell = q.floor().toVar(), f = q.fract().toVar();
    const d = vec2(min(f.x, f.x.oneMinus()).mul(bw), min(f.y, f.y.oneMinus()).mul(bh)).toVar(), px = positionWorld.sub(cameraPosition).length().mul(0.0011).toVar(), soft = max(px, jw * 0.6).toVar();
    const j = smoothstep(soft.add(jw), jw * 0.4, min(d.x, d.y)).mul(smoothstep(0.09, 0.02, px)).toVar();
    if (o.uneven) { const t = hashOf(cell.add(41.3)).toVar(), v = hashOf(cell.add(9.1)).toVar(); color = color.mul(mix(vec3(0.93, 0.96, 1.0), vec3(1.07, 1.01, 0.92), t)).mul(v.sub(0.5).mul(o.uneven).add(1)); n = n.add(vec3(t.sub(0.5), v.sub(0.5), 0).mul(0.22)); }
    color = color.mul(hashOf(cell.add(o.courses[0])).sub(0.5).mul(0.26).add(1)).mul(mix(vec3(1), vec3(deep).mul(vec3(1.02, 1, 0.94)), j)); ao = ao.mul(mix(float(1), float(0.55), j));
    n = n.add(vec3(select(d.x.lessThan(d.y), f.x.sub(0.5).sign(), float(0)), select(d.y.lessThanEqual(d.x), f.y.sub(0.5).sign(), float(0)), 0).mul(j.mul(0.7)));
  }
  // Granite is grains: grey feldspar, clear quartz, black mica, each a few millimetres across.
  // The scan of a cut face is kept as a multiplier, half grey for "as it was". From further off
  // it averages itself away, as the stone does.
  if (o.speckle) color = color.mul(mix(vec3(1), texture(tex('granite_grain_d'), turn(g.uv, 1.1).div(0.86)).rgb.mul(2), Math.min(1, o.speckle * 1.25)));
  if (o.grime) {
    // Rain runs down where a gutter leaked or a sill drips, not every so many metres: two runs of
    // different width that never fall into step, and only in some places.
    const streak = texture(NOISE, vec2(g.uv.x.div(5.3).add(mid.r.mul(0.012)), g.uv.y.div(31))).b.mul(0.6).add(texture(NOISE, vec2(g.uv.x.div(1.7).add(0.37), g.uv.y.div(13))).g.mul(0.4)).toVar();
    const k = smoothstep(0.5, 0.78, streak).mul(smoothstep(0.34, 0.62, far.r.mul(0.55).add(mid.b.mul(0.45))).mul(0.85).add(0.15)).mul(o.grime).mul(mix(float(1), float(0.3), g.level));
    color = color.mul(mix(vec3(1), vec3(0.46, 0.43, 0.38), k));
  }
  if (o.moss) {
    const k = smoothstep(float(0.72).sub(float(o.moss).mul(0.4)), 0.8, mid.b.mul(0.6).add(far.g.mul(0.4)).add(float(1).sub(ao).mul(0.35)))
      .mul(mix(float(0.45), float(1), g.level)).mul(0.85).toVar();
    color = mix(color, vec3(0.075, 0.095, 0.032).mul(D.g.mul(1.6).add(0.45)), k);
    rough = mix(rough, float(0.97), k);
  }
  let mirror = null;
  if (o.wet) {
    // damp first darkens the joints, then stands in the low places and goes still
    const low = far.g.mul(0.6).add(mid.r.mul(0.4)).toVar();
    const rained = smoothstep(0.13, 0.30, openAt(positionWorld.add(vec3(0, 1.2, 0))).a).toVar();     // not under a roof
    const damp = max(smoothstep(0.34, 0.62, low.add(float(1).sub(ao).mul(0.25))), rain.mul(0.82)).mul(wetness).mul(mix(float(0.25), float(1), g.level)).mul(rained).toVar();
    const edge = float(1).sub(float(o.wet).mul(0.39)).sub(rain.mul(0.07)).toVar();
    const pool = mirror = smoothstep(edge, edge.add(0.075), low.add(float(1).sub(D.g).mul(0.14))).mul(wetness).mul(g.level).mul(rained).toVar();
    color = color.mul(mix(float(1), float(0.56), damp)).mul(mix(float(1), float(0.62), pool));
    rough = mix(mix(rough, rough.mul(0.62), damp), float(0.045), pool);
    n = mix(n, vec3(0, 0, 1), pool.mul(0.94));
    const off = positionWorld.sub(cameraPosition).length(), hit = pool.mul(rain).mul(smoothstep(24, 8, off)).toVar();
    n = n.add(vec3(Fn(() => { const v = vec2(0).toVar(); If(hit.greaterThan(0.01), () => { v.assign(ringed(g.uv).mul(hit).mul(0.5)); }); return v; })(), 0));
  }

  const w = normalize(g.T.mul(n.x).add(g.B.mul(n.y)).add(g.N.mul(n.z))).toVar();
  m.colorNode = color;
  if (mirror) {
    const V = normalize(positionWorld.sub(cameraPosition)), M = mirrored(positionWorld, V, mirror, vec3(0, 1, 0)).toVar();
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

// The ground of the city: one skin, made of whatever the map says lies there. The map is a
// grid; each pixel looks at the four cells round it and takes the kind with the most say,
// which turns the grid's steps into edges a paver could have laid.
export function groundMaterial(land, stack) {
  const K = land.kindTex, b = land.box, P = positionWorld;
  const wob = texture(NOISE, P.xz.div(3.1)).rg.sub(0.5);
  // what is laid here, and how many metres it is to the kerb (pavement side positive)
  const laid = Fn(() => {
    const q = P.xz.sub(vec2(b.x1, b.z1)).div(land.K).sub(0.5).toVar(), read = (p, f) => { const i = p.floor().toVar(); f.assign(p.sub(i)); return [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => texture(K).load(ivec2(clamp(i.add(vec2(x, y)), vec2(0, 0), vec2(land.KW - 1, land.KD - 1)))).rg.toVar()); };
    const share = (f) => [float(1).sub(f.x).mul(float(1).sub(f.y)), f.x.mul(float(1).sub(f.y)), float(1).sub(f.x).mul(f.y), f.x.mul(f.y)];
    // the kerb is a ruled line; where earth and tar give out is not
    const f0 = vec2(0).toVar(), at0 = read(q, f0), w0 = share(f0); let s = float(0); at0.forEach((t, a) => { s = s.add(t.g.mul(w0[a])); }); const kerb = s.sub(0.5).mul(2.5).toVar();
    // see Land._textures for what the byte means
    const f1 = vec2(0).toVar(), at1 = read(q.add(wob.mul(0.42)), f1), w = share(f1).map((v) => v.toVar()), out = float(0).toVar(); let paved = float(0), tar = float(0), grass = float(0), open = float(0);
    at1.forEach((t, a) => {
      const v = t.r.mul(255).add(0.5).floor().toVar(), wild = v.greaterThan(89.5), u = v.sub(90).toVar(), g = u.div(12).floor().toVar(), k = v.div(28).floor().toVar();
      paved = paved.add(w[a].mul(select(wild, u.sub(g.mul(12)).div(22), v.sub(k.mul(28)).div(54).add(0.5)))); tar = tar.add(select(wild, float(0), select(k.equal(2), w[a], select(k.equal(0), w[a].negate(), float(0)))));
      open = open.add(select(wild, w[a], float(0))); grass = grass.add(select(wild, w[a].mul(g).div(12), float(0)));
    });
    const lay = paved.toVar(), hard = tar.toVar(), turf = grass.div(max(open, 0.001)).toVar();
    // grass thins out into bare earth over a few metres, tuft by tuft, not along a line
    const thin = turf.add(texture(NOISE, P.xz.div(9.7)).b.sub(0.5).mul(1.3).add(texture(NOISE, turn(P.xz, 0.7).div(4.1)).r.sub(0.5).mul(1.0)).add(texture(NOISE, turn(P.xz, 1.9).div(1.73)).g.sub(0.5).mul(0.6)).add(grain.mul(0.6)).mul(turf.mul(float(1).sub(turf)).mul(4)));
    out.assign(select(lay.greaterThan(0.5), select(kerb.greaterThan(0), float(1), select(hard.greaterThan(0), float(2), float(0))), select(thin.greaterThan(0.5), float(4), float(3))));
    return vec2(out, kerb);
  })().toVar();
  const kind = laid.x, off = laid.y, paved = select(kind.lessThan(2.5), float(1), float(0));
  // the kerb: a line of long granite along the pavement's edge, and the gutter's shadow under it
  const px = fwidth(P.x).add(fwidth(P.z)).toVar(), seen = smoothstep(0.22, 0.05, px), stone = smoothstep(0.0, 0.015, off).mul(smoothstep(0.245, 0.23, off)).mul(paved).mul(seen).toVar();
  const gutter = smoothstep(-0.16, -0.01, off).mul(step(off, 0)).add(smoothstep(0.215, 0.235, off).mul(step(off, 0.255)).mul(0.6)).mul(paved).mul(seen);
  const edge = mix(float(1), float(1.28), stone).mul(float(1).sub(gutter.mul(0.62)));
  const pick = (...v) => v.slice(1).reduce((a, q, i) => select(kind.greaterThan(i + 0.5), q, a), v[0]);
  // setts, slabs, asphalt, earth, grass
  return surface({
    name: 'ground', soil: true, stack, layer: int(kind), size: pick(float(2.9), float(3.1), float(4.2), float(3.4), float(2.6)),
    tint: pick(vec3(0.98, 0.99, 1.04), vec3(1.0, 1.02, 1.08), vec3(0.74, 0.75, 0.77), vec3(0.96, 0.90, 0.80), vec3(0.80, 0.85, 0.60)).mul(edge),
    moss: pick(float(0.42), float(0.34), float(0.30), float(0.55), float(0.2)), wet: pick(float(0.9), float(0.55), float(0.85), float(0.5), float(0.1)), bump: 1.25, vary: 0.32,
  });
}

// The city from a distance. Walls carry how many windows and floors they have and the shader
// cuts them in: stone frames, dark panes with their bars, shutters, boards, doors below.
export function farCity() {
  const look = attribute('look', 'vec2'), kind = look.x.add(0.5).floor(), roof = kind.greaterThan(2.5), w = attribute('uv', 'vec2');
  const m = surface({ scan: 'white_plaster_02', name: 'far city', size: 2.8, painted: true, gain: 1.05, vary: 0.34, grime: 0.8, bump: 1.1, roof: true, under: { scan: 'stone_wall_04', size: 2.7, tint: '#d8cdbd', amount: 0.3 } });
  const g = project({ roof: true }), D = texture(tex('clay_roof_tiles_02_d', true), g.uv.div(2.4)).rgb, tone = texture(NOISE, turn(g.uv, 0.6).div(23)).r;
  const cell = w.floor().toVar(), f = w.fract().toVar(), h = hashOf(cell.add(look.y.mul(57))).toVar(), low = kind.greaterThan(1.5), cut = kind.greaterThan(0.5).and(kind.lessThan(2.5));
  const y0 = select(low, select(h.lessThan(0.5), float(0.01), float(0.24)), select(h.lessThan(0.35), float(0.02), float(0.26))), y1 = select(low, float(0.78), float(0.80)), hw = select(low, float(0.32), float(0.285));
  const box = (gw, gh) => step(abs(f.x.sub(0.5)), hw.add(gw)).mul(step(y0.sub(gh), f.y)).mul(step(f.y, y1.add(gh)));
  const on = select(cut, float(1), float(0)), frame = box(0.075, 0.05).mul(on).toVar(), hole = box(0, 0).mul(on).toVar();
  const x = f.x.sub(0.5).div(hw).toVar(), v = f.y.sub(y0).div(y1.sub(y0)).toVar();
  const bars = max(step(abs(x), 0.06), max(step(abs(v.sub(0.74)), 0.025), step(0.88, abs(x)))).mul(step(h, 0.62));
  const wood = mix(vec3(0.62, 0.60, 0.54), vec3(0.09, 0.12, 0.10), step(0.5, hashOf(cell.add(look.y.mul(91)).add(7))));
  const shut = step(0.62, h).mul(step(h, 0.78)), pane = mix(vec3(0.014, 0.017, 0.02), wood.mul(0.55), max(bars, shut));
  let c = mix(m.colorNode, vec3(0.33, 0.31, 0.275), frame); c = mix(c, pane.mul(mix(float(0.35), float(1), smoothstep(1, 0.8, v))), hole);
  m.colorNode = select(roof, D.mul(tone.mul(0.5).add(0.72)), c);
  m.roughnessNode = select(roof, float(0.86), mix(m.roughnessNode, mix(float(0.12), float(0.8), max(bars, shut)), hole));
  return m;
}

// The planes that line the avenues drop their bark in plates the size of a hand, and what is
// under each is the colour of how long ago it fell: cream, then olive, then grey-brown.
export function bark(alive = false) {
  const m = surface({ scan: 'mossy_rock', name: 'bark', size: 1.3, gray: 0.9, vary: 0.2, bump: 0.45, local: alive ? 1 : 0 }), P = alive ? positionGeometry : positionWorld, N = normalize(alive ? normalGeometry : normalWorldGeometry);
  const q = vec2(select(abs(N.x).greaterThan(abs(N.z)), P.z, P.x.add(0.37)), P.y.mul(0.55)).toVar(), wob = texture(NOISE, q.div(0.34)).rg.sub(0.5).mul(0.07);
  const a = texture(NOISE, q.add(wob).div(1.15)).r.toVar(), b = texture(NOISE, q.add(wob.mul(1.4)).div(0.8)).g.toVar(), fine = texture(NOISE, q.div(0.16)).b;
  const young = smoothstep(0.50, 0.525, a).toVar(), mid = smoothstep(0.54, 0.565, b).toVar(), rim = smoothstep(0.03, 0.0, abs(a.sub(0.505))).mul(0.45).toVar();
  const c = mix(mix(vec3(0.150, 0.128, 0.098), vec3(0.185, 0.190, 0.115), mid), vec3(0.40, 0.365, 0.265), young).mul(fine.mul(0.35).add(0.82)).mul(float(1).sub(rim));
  m.colorNode = c.mul(m.colorNode.r.mul(1.2).add(0.72)); m.roughnessNode = float(0.88);
  if (alive) { m.name = 'bough'; m.positionNode = blown(attribute('uv', 'vec2').x, float(0)); }      // how far it gives is written where a picture would be
  return m;
}

// Thin ironwork drawn on a flat sheet (`map`: 0.6 m by 1 m). Cut out of it, a bar thinner than
// a pixel is all there or not at all and blinks as you walk; so it is laid over what is behind
// it, by as much as it covers. But what is laid over leaves no depth and no motion behind, and
// the frames before would be lined up on the wall behind the railing instead of on its bars. So
// the pass that writes those down gets a cut-out of its own, never seen: `trace`. It casts the
// shadow as well.
export function ironwork(map, o) {
  const t = texture(map, uv()).r, fine = max(fwidth(uv().x).mul(0.6), fwidth(uv().y)), sheet = uniform(0.0016), make = (name, extra) => { const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, ...o, ...extra }); m.name = name; return m; };
  const bars = make('railing', { transparent: true, depthWrite: false, forceSinglePass: true }), trace = make('railing, where it is', {});
  const soft = bars.userData.soft = uniform(1.2); bars.opacityNode = texture(map, uv()).bias(soft).r; bars.aoNode = skySeen(positionWorld, normalize(normalWorldGeometry)); trace.maskNode = t.greaterThan(mix(0.3, -0.01, smoothstep(sheet, sheet.mul(1.7), fine))); trace.maskShadowNode = t.greaterThan(0.35);
  const near = uniform(0.5), thin = smoothstep(sheet.mul(near), sheet.mul(1.7), fine);
  trace.mrtNode = mrt({ output: vec4(packNormalToRGB(normalView), thin.oneMinus()) });      // 0: something you see through, for temporal.js. Close by, a bar is wide enough to be followed like anything else
  trace.userData.near = near;
  trace.userData.sheet = sheet; return { bars, trace };
}

// Long grass: clumps drawn with scanned blades (tools/plants.py), four to a sheet. Lit as the
// ground it stands on is, with the sun coming through from behind.
export function turf() {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.95, alphaTest: 0.4 }), at = attribute('uv', 'vec2'), t = texture(tex('grass', true), at), shade = attribute('color', 'vec3'); m.name = 'grass';
  // its normal is always up, so what is stored there is how tall it stands: the foot of a blade says 0
  const rise = attribute('normal', 'vec3').y; m.positionNode = blown(rise.mul(0.34), rise.mul(0.03), rise.mul(0.058));
  const L = normalize(vec3(-160, 76, 95)), V = normalize(positionWorld.sub(cameraPosition)), less = max(log2(min(fwidth(at.x), fwidth(at.y)).mul(1024)), 0);
  // blades are thinner than a picture point a few steps away: keep the clump as full as it was
  const flat = normalize(cross(dFdx(positionWorld), dFdy(positionWorld))), a = t.a.mul(less.mul(0.42).add(1)).mul(smoothstep(0.06, 0.26, abs(dot(flat, V)))).mul(smoothstep(0.5, 1.1, positionView.length()));
  m.colorNode = vec4(t.rgb.mul(shade), a); m.normalNode = normalize(cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz); m.aoNode = skySeen(positionWorld, vec3(0, 1, 0));
  m.emissiveNode = t.rgb.mul(shade).mul(vec3(1.18, 1.12, 0.72)).mul(pow(max(dot(V, L), 0), 3).mul(0.5).add(0.04)).mul(sunAt(positionWorld, vec3(0, 1, 0))).mul(float(1).sub(overcast));
  m.userData.painted = true; return m;
}
// Leaves: sprays laid out from scanned ones (tools/leaves.py, tools/plants.py). Each carries the normal of the
// crown it belongs to, so a tree is lit as one round thing and not as a hundred flat cards.
export function foliage() {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.88, alphaTest: 0.42 }), at = attribute('uv', 'vec2'), t = texture(tex('leaves', true), at), shade = attribute('color', 'vec3');
  const L = normalize(vec3(-160, 76, 95)), V = normalize(positionWorld.sub(cameraPosition)), N = normalize(attribute('normal', 'vec3')); m.name = 'leaves'; m.positionNode = blown(float(0.996).sub(attribute('normal', 'vec3').length()).clamp(0, 0.5).add(0.085), float(0.014));
  // smaller copies of the picture average the gaps in, and a far tree would go bald
  const less = max(log2(min(fwidth(at.x).mul(2048), fwidth(at.y).mul(1024))), 0);
  // Walking through vines, what hangs between the camera and her back is left out, and anything at the lens
  const deep = positionView.z.negate().toVar(), aside = positionView.xy.length().div(max(deep, 0.1)), open = smoothstep(3.3, 2.3, deep).mul(smoothstep(0.8, 0.4, aside)).oneMinus().mul(smoothstep(0.5, 1.2, positionView.length()));
  // and a spray seen from its edge is only a smear: leave it out, there are others behind it
  const flat = normalize(cross(dFdx(positionWorld), dFdy(positionWorld))), a = t.a.mul(less.mul(0.28).add(1)).mul(smoothstep(0.10, 0.34, abs(dot(flat, V)))).mul(open);
  m.colorNode = vec4(t.rgb.mul(shade), a); m.normalNode = normalize(cameraViewMatrix.mul(vec4(N, 0)).xyz); m.aoNode = skySeen(positionWorld, normalize(N.add(vec3(0, 0.8, 0)))).mul(shade.g.mul(0.6).add(0.4));
  // the sun behind a leaf comes through it, yellower than it went in
  m.emissiveNode = t.rgb.mul(shade).mul(vec3(1.35, 1.2, 0.42)).mul(pow(max(dot(V, L), 0), 3).mul(0.75).add(0.10)).mul(sunAt(positionWorld, vec3(0, 1, 0))).mul(float(1).sub(overcast));
  m.userData.painted = true; return m;
}

// Washing nobody took in. How far below the line a corner hangs is told by its normal, which is that much too short.
// Paper and paint on a wall. Thin things: where the paint is thin each pixel is there some of the time, and what is
// under it, brick or board, wears through first where the noise says the surface stands proud.
export function painted() {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, alphaTest: 0.5 }), t = texture(tex('marks', true), attribute('uv', 'vec2')), n = texture(NOISE, vec2(positionWorld.x.add(positionWorld.z), positionWorld.y).div(0.34)), f = texture(NOISE, vec2(positionWorld.x.sub(positionWorld.z), positionWorld.y).div(0.09));
  const worn = smoothstep(0.62, 0.86, n.r.mul(0.65).add(f.g.mul(0.35))); m.name = 'painted';
  m.colorNode = t.rgb.mul(attribute('color', 'vec3')).mul(n.g.mul(0.3).add(0.78)).mul(0.86);
  m.opacityNode = t.a.mul(float(1).sub(worn.mul(0.85))).add(grain.mul(0.96)); m.aoNode = skySeen(positionWorld, normalize(normalWorldGeometry)); m.userData.painted = true; return m;
}

export function washing() {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.92, alphaTest: 0.5 }), t = texture(tex('washing', true), attribute('uv', 'vec2')), dye = attribute('color', 'vec3'), n = attribute('normal', 'vec3');
  const f = flown(max(float(0.999).sub(n.length()), 0).mul(2.5), normalize(n)); m.name = 'washing'; m.positionNode = f.at;
  const V = normalize(cameraPosition.sub(positionWorld)), F = normalize(f.facing), N = F.mul(select(dot(F, V).lessThan(0), float(-1), float(1))).toVar(), L = normalize(vec3(-160, 76, 95));
  m.colorNode = vec4(t.rgb.mul(dye), t.a); m.normalNode = normalize(cameraViewMatrix.mul(vec4(N, 0)).xyz); m.aoNode = skySeen(positionWorld, N);
  // thin enough for the sun to come through from the other side
  m.emissiveNode = t.rgb.mul(dye).mul(vec3(0.62, 0.52, 0.38)).mul(max(dot(N, L).negate(), 0)).mul(sunAt(positionWorld, N.negate())).mul(float(1).sub(overcast));
  m.userData.painted = true; return m;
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
  const m = new THREE.MeshPhysicalNodeMaterial();
  const g = project({});
  const uv = g.uv.div(size);
  const cell = uv.mul(across).floor(), f = uv.mul(across).fract();
  const h1 = hashOf(cell), h2 = hashOf(cell.add(37.7)), h3 = hashOf(cell.add(91.3));
  const field = texture(NOISE, turn(g.uv, 0.6).div(15)).b.mul(0.7).add(texture(NOISE, g.uv.div(3.1)).a.mul(0.3));
  const gone = smoothstep(0, 0.01, field.add(h3.mul(0.12)).sub(float(1.06).sub(lost)));
  const e = 0.045;
  const joint = smoothstep(0, e, f.x).mul(smoothstep(0, e, f.y)).mul(smoothstep(0, e, float(1).sub(f.x))).mul(smoothstep(0, e, float(1).sub(f.y)));
  const streak = texture(NOISE, vec2(g.uv.x.div(2.1), g.uv.y.div(17))).b;
  const glaze = texture(map, uv).rgb.mul(h1.mul(0.12).add(0.44)).mul(mix(vec3(1), vec3(0.6, 0.56, 0.48), smoothstep(0.42, 0.85, streak)));
  const D2 = texture(tex('white_plaster_02_d', true), g.uv.div(1.4)).rgb.mul(vec3(0.50, 0.44, 0.36));
  m.colorNode = mix(mix(vec3(0.33, 0.31, 0.28), glaze, joint), D2, gone);
  m.roughnessNode = mix(mix(float(0.85), h2.mul(0.2).add(0.2), joint), float(0.95), gone);
  const n = vec2(h1.sub(0.5), h2.sub(0.5)).mul(0.055).mul(float(1).sub(gone));
  const w = normalize(g.N.add(g.T.mul(n.x)).add(g.B.mul(n.y)));
  m.normalNode = normalize(cameraViewMatrix.mul(vec3(w).toVec4(0)).xyz);
  m.aoNode = skySeen(positionWorld, w).mul(mix(float(0.7), float(1), joint));
  polished(m, w, joint.mul(float(1).sub(gone)), 0.04, 0.3);      // thirty winters have taken the shine off
  return m;
}
const hashOf = (p) => sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453).fract();

// Polished things in a narrow street mirror the houses over the way, not the open sky that
// the picture of the surroundings is made of. `shine`: how much of the surface is polished.
function polished(m, w, shine, f0, most = 1) {
  const V = normalize(positionWorld.sub(cameraPosition)).toVar(), M = mirrored(positionWorld.add(normalize(normalWorldGeometry).mul(1.5)), V, shine, w).toVar(), f = pow(float(1).sub(clamp(dot(V, w).negate(), 0, 1)), 5).mul(1 - f0).add(f0);
  m.specularIntensityNode = float(1).sub(M.x.mul(0.94)).mul(most);
  m.emissiveNode = mix(vec3(0.34, 0.30, 0.26), vec3(0.09, 0.105, 0.12), overcast).mul(M.y).mul(M.x).mul(f).mul(shine).mul(most);
}

// Old window glass: almost black behind, never quite flat, so each pane catches its own sky.
// `room`: what can be seen through it (interior.js).
export function glazing(room = null) {
  const m = new THREE.MeshPhysicalNodeMaterial();
  const g = project({});
  const cell = g.uv.mul(vec2(1.9, 1.3)).floor();
  const a = texture(NOISE, g.uv.div(1.7)).rg.sub(0.5).mul(0.05).add(vec2(hashOf(cell), hashOf(cell.add(13))).sub(0.5).mul(0.045));
  const w = normalize(g.N.add(g.T.mul(a.x)).add(g.B.mul(a.y)));
  const dust = texture(NOISE, g.uv.div(2.3)).b;
  m.colorNode = mix(room ? room.color.mul(vec3(0.70, 0.74, 0.72)) : vec3(0.012, 0.014, 0.015), vec3(0.10, 0.095, 0.08), smoothstep(0.45, 0.95, dust).mul(0.6));
  m.roughnessNode = mix(float(0.05), float(0.4), smoothstep(0.4, 0.9, dust));
  m.ior = 1.9;
  m.normalNode = normalize(cameraViewMatrix.mul(vec3(w).toVec4(0)).xyz);
  m.aoNode = skySeen(positionWorld, w);
  polished(m, w, float(1), 0.096);
  if (room) { m.userData.painted = true; m.emissiveNode = m.emissiveNode.add(room.glow.mul(0.62)); }
  return m;
}

// The same without the glass: a hole in a wall, and the room behind it.
export function hollow(room) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.96 }); m.name = 'room behind'; m.userData.painted = true;
  m.colorNode = room.color; m.emissiveNode = room.glow; m.aoNode = skySeen(positionWorld, normalize(normalWorldGeometry)); return m;
}

// A wall hung with sheets of corrugated iron. Each is its own piece: some still zinc grey, some
// gone to rust, the rust starting at the nails and the laps. Read from its own place in the scan,
// so that a tall wall does not repeat.
export function sheeting() {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0.3 }); m.name = 'sheeting';
  const g = project({}), W = 0.86, H = 2.1, q = vec2(g.uv.x.div(W), g.uv.y.div(H)).toVar(), at = vec2(q.x.floor(), q.y.add(hashOf(vec2(q.x.floor(), 3)).mul(0.24)).floor()).toVar(), f = vec2(q.x.fract(), q.y.add(hashOf(vec2(q.x.floor(), 3)).mul(0.24)).fract()).toVar();
  const h1 = hashOf(at).toVar(), h2 = hashOf(at.add(17)).toVar(), uv = g.uv.div(2.4).toVar(), D = texture(tex('rusty_metal_04_d', true), uv.add(vec2(h1, h2))).grad(dFdx(uv), dFdy(uv)).rgb.toVar(), l = dot(D, vec3(0.3, 0.6, 0.1)).toVar();
  const slow = texture(NOISE, turn(g.uv, 0.6).div(23)).r, mid = texture(NOISE, turn(g.uv, 1.9).div(6.7)).g, px = positionWorld.sub(cameraPosition).length().mul(0.0011).toVar();
  const rust = smoothstep(0.36, 0.80, h1.mul(0.2).add(slow.mul(0.62)).add(mid.mul(0.3)).add(smoothstep(0.3, 0, f.y).mul(0.16)).add(l.sub(0.12).mul(-0.5))).toVar();
  const zinc = vec3(0.185, 0.185, 0.18).mul(l.mul(1.6).add(0.62)).mul(h2.mul(0.22).add(0.86)), lap = max(smoothstep(px.add(0.03), 0.004, f.y.mul(H)), smoothstep(px.add(0.022), 0.003, f.x.mul(W)).mul(0.7)).mul(smoothstep(0.12, 0.03, px));
  const a = g.uv.x.mul(Math.PI * 2 / 0.086), rib = smoothstep(0.05, 0.018, px).toVar();
  m.colorNode = mix(zinc, D.mul(h2.mul(0.2).add(0.98)), rust.mul(0.85)).mul(lap.mul(-0.5).add(1)).mul(sin(a).mul(0.2).mul(rib).add(0.92)); m.roughnessNode = mix(float(0.58), float(0.94), rust);
  m.normalNode = normalize(cameraViewMatrix.mul(vec3(normalize(g.N.add(g.T.mul(cos(a).mul(0.7).mul(rib))))).toVec4(0)).xyz); m.aoNode = skySeen(positionWorld, normalize(normalWorldGeometry)); return m;
}
