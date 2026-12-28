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
import { Fn, nodeObject, vec2, vec3, vec4, float, step, varying, texture, texture3D, positionWorld, positionView, positionGeometry, normalGeometry, normalLocal, positionPrevious, normalWorldGeometry, cameraViewMatrix, abs, sign, select, mix, smoothstep, clamp, uniform, attribute, normalize, max, dot, pow, sin, cos, specularColor, specularF90, transformNormalToView, reflect, log2, mrt, packNormalToRGB, normalView, cross, dFdx, dFdy, cameraPosition, fwidth, If, Loop, Break, int, ivec2, min, atan, uv, renderGroup, interleavedGradientNoise, screenCoordinate } from 'three/tsl';
import { tex } from './assets.js';
import { facing } from './press.js';
import { blown, flown } from './wind.js';
import { WHITE } from '../city/bytes.js';

// How a corner is painted: three numbers, or the bytes the city's long lists keep (src/city/bytes.js).
class Dye extends THREE.Node {
  static get type() { return 'Dye'; }
  constructor() { super('vec3'); }
  setup(builder) { const a = attribute('color', 'vec3'); return builder.geometry.getAttribute('color')?.itemSize === 4 ? varying(a.mul(a).mul((255 / WHITE) ** 2)) : a; }
}
const dye = () => nodeObject(new Dye());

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
// how high the ground is, to the metre
export const groundAt = (xz) => { const G = sky.tall.sample(xz.sub(sky.min.xz).div(sky.tallSize)).level(0).ba; return G.x.mul(652.8).add(G.y.mul(2.55)).sub(10); };
export const openAt = Fn(([P]) => {
  const g = groundAt(P.xz);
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

// What was on the screen a moment ago, at half its size, and in the fourth channel how many metres off it was
// (glance.js). Water mirrors what it finds there: the houses over the way, a lamp post, whoever stands beside it.
export const glance = { on: shared(0), past: texture(new THREE.DataTexture(new Uint8Array(4), 1, 1)), view: shared(new THREE.Matrix4()), lens: shared(new THREE.Matrix4()), size: shared(new THREE.Vector2(1, 1)) };
const glimpse = Fn(([P0, R0]) => {
  const P = vec3(P0).toVar(), R = vec3(R0).toVar(), out = vec4(0).toVar(), o = glance.view.mul(vec4(P, 1)).xyz.toVar(), d = glance.view.mul(vec4(R, 0)).xyz.toVar();
  const at = (t) => { const q = o.add(d.mul(t)).toVar(), c = glance.lens.mul(vec4(q, 1)).toVar(); return vec3(c.x.div(c.w).mul(0.5).add(0.5), float(0.5).sub(c.y.div(c.w).mul(0.5)), q.z.negate()); };
  const off = (s) => glance.past.load(ivec2(s.xy.mul(glance.size))).a;
  const t = interleavedGradientNoise(screenCoordinate.xy.add(thread.mul(5.588))).mul(0.16).add(0.10).toVar(), last = float(0).toVar(), got = float(0).toVar();
  Loop({ start: int(0), end: int(26), type: 'int', condition: '<' }, () => {
    const s = at(t).toVar(); If(s.z.lessThan(0.15).or(s.x.lessThan(0.002)).or(s.x.greaterThan(0.998)).or(s.y.lessThan(0.002)).or(s.y.greaterThan(0.998)), () => { Break(); });
    const gap = s.z.sub(off(s)).toVar(); If(gap.greaterThan(0.02).and(gap.lessThan(t.mul(0.24).add(0.35))), () => { got.assign(1); Break(); });
    last.assign(t); t.assign(t.mul(1.2).add(0.06));
  });
  If(got.greaterThan(0.5), () => {
    Loop({ start: int(0), end: int(5), type: 'int', condition: '<' }, () => { const m = last.add(t).mul(0.5).toVar(), s = at(m).toVar(); If(s.z.greaterThan(off(s)), () => { t.assign(m); }).Else(() => { last.assign(m); }); });
    // sure of it in the middle of the picture, less towards its edges, and not at all of what the ray passed behind
    const s = at(t).toVar(), e = min(min(s.x, float(1).sub(s.x)), min(s.y, float(1).sub(s.y))), true_ = smoothstep(t.mul(0.05).add(0.5), t.mul(0.02).add(0.16), abs(s.z.sub(off(s))));
    out.assign(vec4(min(glance.past.sample(s.xy).level(0).rgb, vec3(5)), smoothstep(0.0, 0.10, e).mul(true_)));
  });
  return out;
});

// What a puddle at P mirrors. First what the picture itself shows; where that says nothing, follow the ray over a map
// of how high the city stands. Gives back the light in it, and how much of the sky it hides.
const mirrored = Fn(([P0, V0, pool0, N0, look]) => {
  // written down before anything is chosen: what is first asked for inside a branch exists only there
  const P = vec3(P0).toVar(), V = vec3(V0).toVar(), N = vec3(N0).toVar(), pool = float(pool0).toVar(), out = vec2(0, 0).toVar(), seen = vec4(0).toVar();
  If(pool.greaterThan(0.02), () => {
    const R = reflect(V, N).toVar(), t = float(0.9).toVar(), was = float(0).toVar(), a = float(0).toVar(), b = float(0).toVar();
    If(glance.on.mul(look).greaterThan(0.5), () => { seen.assign(glimpse(P, R)); });
    If(seen.a.lessThan(0.97), () => {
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
  });
  return vec4(mix(mix(vec3(0.37, 0.33, 0.29), vec3(0.095, 0.11, 0.125), overcast).mul(out.y), seen.rgb, seen.a), mix(out.x, float(1), seen.a));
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
  const up = an.y.greaterThan(max(an.x, an.z).mul(o.soil ? grain.mul(0.22).add(o.steep ?? 0.41) : o.roof ? 0.35 : 0.85)).toVar(), level = o.soil ? smoothstep(0.55, 0.88, an.y).toVar() : select(up, float(1), float(0));
  const sy = sign(N.y);
  // which way the wall faces, to the nearest sixteenth of a turn: streets run at any angle. A flat roof faces
  // no way at all, and asked for that angle the card answers with nonsense: hence the hair's breadth
  const part = Math.PI / 8, q = atan(N.x, N.z.add(1e-5)).div(part).round().mul(part).toVar(), H = vec2(sin(q), cos(q)).toVar();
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

const told = (t, g, k) => (g.gx ? t.grad(k(g.gx), k(g.gy)) : t);
const turn = (uv, a) => vec2(uv.x.mul(Math.cos(a)).sub(uv.y.mul(Math.sin(a))), uv.x.mul(Math.sin(a)).add(uv.y.mul(Math.cos(a))));

// What has no polish at all. A board at a flat angle shines with the sky; a lawn, a heap of leaves or loose earth does
// not, because what is behind each blade is another blade. `k`: how much of that shine is left.
export function dull(m, k = 0.3) {
  const was = m.setupSpecular; m.setupSpecular = function () { was.call(this); specularColor.mulAssign(float(k)); specularF90.mulAssign(float(k)); }; return m;
}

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
  const [D, Nm, A] = o.stack ? o.stack.map((t) => told(texture(t, uv).depth(o.layer), g, (d) => d.div(o.size))) : [texture(tex(o.scan + '_d', true), uv), texture(tex(o.scan + '_n'), uv), texture(tex(o.scan + '_a'), uv)];
  // slow, unrepeating variation: one field at 23m, one at 7m
  const far = told(texture(NOISE, turn(g.uv, 0.6).div(23)), g, (d) => turn(d, 0.6).div(23)).toVar();
  const mid = told(texture(NOISE, turn(g.uv, 1.9).div(6.7)), g, (d) => turn(d, 1.9).div(6.7)).toVar();

  // a big bare wall shows the same smudge every three metres: read it a second time, turned and larger, and let the two take turns
  const seen = o.mixed ? mix(D.rgb, texture(tex(o.scan + '_d', true), turn(g.uv, 1.13).div(o.size * 1.71)).rgb, smoothstep(0.36, 0.64, mid.r.mul(0.5).add(far.g.mul(0.5)))) : D.rgb;
  let color = (TRUE[o.scan] ? seen.mul(vec3(...TRUE[o.scan])) : seen).toVar(), rough = A.g.mul(o.rough ?? 1).toVar(), ao = A.r.toVar();
  let n = facing(Nm).mul(vec3(o.bump ?? 1, o.bump ?? 1, 1)).toVar();
  if (o.gray) color = mix(color, vec3(dot(color, vec3(0.3, 0.6, 0.1))), o.gray);
  const coat = o.painted ? dye() : null;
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
    n = mix(n, facing(N2).mul(vec3(1.2, 1.2, 1)), k);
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
  // how deep in a crack it lies, where somebody has worked that out
  if (o.hollow) { ao = ao.mul(o.hollow); color = color.mul(smoothstep(0.35, 0.95, o.hollow).mul(0.55).add(0.45)); }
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
  let mirror = null; const matt = o.matt ? float(o.matt).toVar() : null;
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
  m.colorNode = color; if (matt) dull(m, mirror ? mix(matt, float(1), mirror) : matt);
  if (mirror) {
    // the rings of the rain bend what is seen in it
    const V = normalize(positionWorld.sub(cameraPosition)), still = normalize(mix(vec3(0, 1, 0), w, 0.35)), M = mirrored(positionWorld, V, mirror, still, float(1)).toVar();
    const f = pow(float(1).sub(abs(V.y)), 5).mul(0.97).add(0.025);
    ao = ao.mul(mix(float(1), float(0.40), M.a.mul(mirror)));
    m.emissiveNode = M.rgb.mul(M.a).mul(f).mul(mirror);
  }
  m.roughnessNode = clamp(rough, 0.04, 1);
  m.metalnessNode = float(o.metal ?? 0);
  m.normalNode = o.local ? normalize(transformNormalToView(w)) : normalize(cameraViewMatrix.mul(vec3(w).toVec4(0)).xyz);
  m.aoNode = o.local ? ao.mul(skySeen(positionWorld, normalize(normalWorldGeometry))) : ao.mul(skySeen(positionWorld, w));
  if (o.side) m.side = o.side;
  m.userData.scan = true;
  if (o.painted) m.userData.painted = true;
  if (o.local) m.userData.local = true;          // (src/engine/stamp.js)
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
    // and where it is too steep for soil to lie, the granite Porto stands on shows: worst on the steepest, with earth left on the ledges
    const ny = normalize(normalWorldGeometry).y, ledge = texture(NOISE, vec2(P.x.sub(P.z).div(13), P.y.div(3.1))).g.sub(0.5).mul(0.30).add(texture(NOISE, turn(P.xz, 0.4).div(6.3)).r.sub(0.5).mul(0.22)).add(texture(NOISE, vec2(P.x.add(P.z), P.y).div(1.9)).b.sub(0.5).mul(0.14)).add(grain.mul(0.05));
    const rock = ny.add(ledge).lessThan(0.735);
    out.assign(select(lay.greaterThan(0.5), select(kerb.greaterThan(0), float(1), select(hard.greaterThan(0), float(2), float(0))), select(rock, float(5), select(thin.greaterThan(0.5), float(4), float(3)))));
    // Eight autumns nobody swept: leaves in drifts, thickest along the kerb and on bare earth. One by one where they are few,
    // the palest of the scan first: how pale each is says when it is dealt.
    const drift = texture(NOISE, turn(P.xz, 0.9).div(37)).a.mul(0.5).add(texture(NOISE, P.xz.div(8.3)).r.mul(0.32)).add(texture(NOISE, turn(P.xz, 2.1).div(2.3)).b.mul(0.18)).toVar(), pale = texture(stack[0], vec2(P.x, P.z.negate()).div(1.75)).depth(int(6)).rgb, by = smoothstep(0.75, 0.0, abs(kerb.sub(0.05))).mul(0.10);
    const much = smoothstep(0.50, 0.74, drift.add(select(lay.greaterThan(0.5), by, float(0.075)))).mul(select(out.equal(4), float(0.55), float(1))).toVar(); If(out.lessThan(4.5).and(dot(pale, vec3(0.6, 0.35, 0.05)).greaterThan(mix(float(0.62), float(0.02), much))).and(much.greaterThan(0.02)), () => { out.assign(6); });
    return vec2(out, kerb);
  })().toVar();
  const kind = laid.x, off = laid.y, paved = select(kind.lessThan(2.5), float(1), float(0));
  // the kerb: a line of long granite along the pavement's edge, and the gutter's shadow under it
  const px = fwidth(P.x).add(fwidth(P.z)).toVar(), seen = smoothstep(0.22, 0.05, px), stone = smoothstep(0.0, 0.015, off).mul(smoothstep(0.245, 0.23, off)).mul(paved).mul(seen).toVar();
  const gutter = smoothstep(-0.16, -0.01, off).mul(step(off, 0)).add(smoothstep(0.215, 0.235, off).mul(step(off, 0.255)).mul(0.6)).mul(paved).mul(seen);
  const edge = mix(float(1), float(1.28), stone).mul(float(1).sub(gutter.mul(0.62)));
  const pick = (...v) => v.slice(1).reduce((a, q, i) => select(kind.greaterThan(i + 0.5), q, a), v[0]);
  // setts, slabs, asphalt, earth, grass, bare rock
  return surface({
    matt: pick(float(1), float(1), float(1), float(0.45), float(0.2), float(0.8), float(0.45)),
    name: 'ground', soil: true, steep: select(kind.equal(5), float(0.92), float(0.41)), stack, layer: int(kind), size: pick(float(2.9), float(3.1), float(3.0), float(3.2), float(2.6), float(3.7), float(1.75)), gray: pick(float(0), float(0), float(0), float(0), float(0), float(0.62), float(0.25)),
    tint: pick(vec3(0.98, 0.99, 1.04), vec3(1.0, 1.02, 1.08), vec3(0.92, 0.92, 0.93), vec3(1.02, 0.98, 0.92), vec3(0.40, 0.56, 0.42), vec3(1.10, 1.14, 1.13), vec3(0.78, 0.76, 0.76)).mul(edge),
    moss: pick(float(0.42), float(0.34), float(0.16), float(0.55), float(0.2), float(0.62), float(0.1)), wet: pick(float(0.9), float(0.55), float(0.85), float(0.5), float(0.1), float(0.05), float(0.3)), bump: pick(float(1.25), float(1.25), float(1.1), float(1.25), float(1.25), float(1.9), float(1.2)), hollow: attribute('normal', 'vec3').length().clamp(0, 1), vary: 0.32,
  });
}

// The city from a distance. Walls carry how many windows and floors they have and the shader
// cuts them in: stone frames, dark panes with their bars, shutters, boards, doors below.
export const roofing = () => surface({ scan: 'clay_roof_tiles_02', name: 'city roof', size: 2.4, roof: true, painted: true, gain: 1, gray: 0.1, moss: 0.35, vary: 0.4, bump: 1.4 });
export function farCity() {
  const look = attribute('look', 'vec2'), kind = look.x.add(0.5).floor(), roof = kind.equal(3), tall = kind.equal(4), w = attribute('uv', 'vec2');
  const m = surface({ scan: 'white_plaster_02', name: 'far city', size: 2.8, painted: true, gain: 1.05, vary: 0.34, grime: 0.8, bump: 1.1, roof: true, under: { scan: 'stone_wall_04', size: 2.7, tint: '#d8cdbd', amount: 0.3 } });
  const g = project({ roof: true }), D0 = texture(tex('clay_roof_tiles_02_d', true), g.uv.div(2.4)).rgb.toVar(), wide = texture(NOISE, turn(g.uv, 0.6).div(23)).toVar(), some = texture(NOISE, turn(g.uv, 1.9).div(6.7)).toVar();
  // the same tiles, the same moss in the same places as close by: see roofing() and surface()
  const D = mix(mix(D0, vec3(dot(D0, vec3(0.3, 0.6, 0.1))), 0.1).mul(dye()).mul(mix(0.6, 1.32, wide.r.mul(0.65).add(some.g.mul(0.35)))), vec3(0.075, 0.095, 0.032).mul(D0.g.mul(1.6).add(0.45)), smoothstep(0.58, 0.8, some.b.mul(0.6).add(wide.g.mul(0.4)).add(0.08)).mul(0.85));
  const cell = w.floor().toVar(), f = w.fract().toVar(), h = hashOf(cell.add(look.y.mul(57))).toVar(), low = kind.equal(2), cut = kind.greaterThan(0.5).and(roof.not());
  const y0 = select(low, select(h.lessThan(0.5), float(0.01), float(0.24)), select(h.lessThan(0.35), float(0.02), float(0.26))), y1 = select(low, float(0.78), float(0.80)), hw = select(low, float(0.32), select(tall, float(0.205), float(0.285)));      // 4: the tall windows of a public building, further apart
  const box = (gw, gh) => step(abs(f.x.sub(0.5)), hw.add(gw)).mul(step(y0.sub(gh), f.y)).mul(step(f.y, y1.add(gh)));
  const on = select(cut, float(1), float(0)), frame = box(select(tall, float(0.06), float(0.075)), 0.05).mul(on).toVar(), hole = box(0, 0).mul(on).toVar();
  const x = f.x.sub(0.5).div(hw).toVar(), v = f.y.sub(y0).div(y1.sub(y0)).toVar();
  const bars = max(step(abs(x), 0.06), max(step(abs(v.sub(0.74)), 0.025), step(0.88, abs(x)))).mul(step(h, 0.62));
  const wood = mix(vec3(0.62, 0.60, 0.54), vec3(0.09, 0.12, 0.10), step(0.5, hashOf(cell.add(look.y.mul(91)).add(7))));
  // no two panes alike: dust, a curtain nobody drew back, a sheet of board
  const g2 = hashOf(cell.add(look.y.mul(23)).add(31)).toVar(), veil = step(0.72, g2).mul(step(v, g2.mul(2.2).sub(1.2))), glass = mix(vec3(0.014, 0.017, 0.02).mul(g2.mul(2.4).add(0.5)), vec3(0.17, 0.155, 0.125), veil.mul(0.8));
  const shut = step(0.62, h).mul(step(h, 0.78)), pane = mix(glass, wood.mul(0.55), max(bars, shut));
  let c = mix(m.colorNode, vec3(0.33, 0.31, 0.275), frame); c = mix(c, pane.mul(mix(float(0.35), float(1), smoothstep(1, 0.8, v))), hole);
  // Blended, not chosen: what two sides of a choice share is worked out inside the first that asks for it, and the other
  // side is handed nothing. Roofs had no direction to face, and so no sun, for as long as there have been roofs.
  const up = select(roof, float(1), float(0)).toVar();
  m.colorNode = mix(c, D, up);
  m.roughnessNode = mix(mix(m.roughnessNode, mix(float(0.12), float(0.8), max(bars, shut)), hole), float(0.86), up);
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

// Rock standing out of the ground (src/city/crag.js). What is drawn of it may be nine thousand triangles or two hundred:
// the picture `n` says which way each grain of the scanned stone faced, so all of them are lit alike.
const GAIN = { crag: 2.25, scarp: 2.25, heap: 2.15, block: 1.95, boulder: 1.9, slab: 0.92 };
export function granite(id, stack) {
  const m = new THREE.MeshStandardNodeMaterial(), at = attribute('at', 'vec4'), q = attribute('turn', 'vec4'), rot = (v) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2)); m.name = 'crag';
  m.positionNode = Fn((b) => { const P = rot(positionGeometry.mul(at.w)).add(at.xyz).toVar(); normalLocal.assign(rot(normalGeometry)); if (b.needsPreviousData()) positionPrevious.assign(P); return P; })();
  const u0 = attribute('uv', 'vec2'), skirt = step(1.5, u0.x).toVar(), u = vec2(u0.x.sub(skirt.mul(2)), u0.y), t = (k, srgb) => texture(tex(`crags/${id}_${k}`, srgb), u), P = positionWorld, g = project({ soil: true, steep: 0.92 }), fine = told(texture(NOISE, g.uv.div(1.15)), g, (d) => d.div(1.15)).toVar(), lift = P.y.sub(groundAt(P.xz)).toVar();
  // towards its foot it turns into the rock of the ground it stands in, stone for stone
  const k = max(skirt, smoothstep(0.95, 0.12, lift.add(fine.r.sub(0.5).mul(0.9)))).toVar(), [Dg, Ng, Ag] = stack.map((s) => told(texture(s, g.uv.div(3.7)).depth(int(5)), g, (d) => d.div(3.7))), D0 = t('d', true).rgb, D = mix(D0, Dg.rgb.mul(1.12 / GAIN[id]), k).toVar(), A = mix(t('a').rg, Ag.rg, k).toVar();
  const F = facing(Ng), N = normalize(mix(normalize(rot(t('n').xyz.mul(2).sub(1))), normalize(g.T.mul(F.x.mul(1.7)).add(g.B.mul(F.y.mul(1.7))).add(g.N.mul(F.z))), k)).toVar();
  const far = texture(NOISE, turn(P.xz, 0.6).div(23)).toVar(), mid = texture(NOISE, P.xz.add(P.yy).div(6.7)).toVar();
  // the scans are of a red desert; this is grey granite with a little rust in it
  let c = mix(D, vec3(dot(D, vec3(0.3, 0.6, 0.1))), mid.r.mul(0.35).add(0.5)).mul(GAIN[id]).mul(vec3(1.0, 1.0, 0.97)).mul(far.r.mul(0.34).add(mid.g.mul(0.26)).add(0.70));
  c = c.mul(mix(vec3(1), texture(tex('granite_grain_d'), turn(g.uv, 1.1).div(0.86)).rgb.mul(2), 0.55));
  // lichen in pale rounds, and the dark that runs down where water does
  const crust = smoothstep(0.55, 0.63, fine.r.mul(0.62).add(texture(NOISE, g.uv.div(0.31)).g.mul(0.38))).mul(smoothstep(0.42, 0.62, mid.b)).toVar(); c = mix(c, vec3(0.36, 0.37, 0.30).mul(D.g.mul(1.4).add(0.72)), crust.mul(0.5));
  const run = texture(NOISE, vec2(g.uv.x.div(2.3), g.uv.y.div(19))).g.mul(0.6).add(far.b.mul(0.4)); c = c.mul(mix(vec3(1), vec3(0.42, 0.41, 0.38), smoothstep(0.5, 0.72, run).mul(smoothstep(0.75, 0.3, N.y)).mul(0.75)));
  // moss where it lies back, and soil and roots where it goes into the ground
  const green = smoothstep(0.34, 0.86, N.y.add(mid.a.sub(0.5).mul(0.9)).add(float(1).sub(A.r).mul(0.5))).mul(smoothstep(0.38, 0.60, fine.b.mul(0.5).add(far.g.mul(0.5)))).toVar();
  c = mix(c, vec3(0.085, 0.105, 0.035).mul(D.g.mul(2.4).add(0.55)), green.mul(0.85));
  const foot = smoothstep(0.55, 0.0, lift.add(fine.g.sub(0.5).mul(0.7)).add(N.y.mul(-0.12))).toVar(); c = mix(c, vec3(0.115, 0.100, 0.062).mul(fine.a.mul(0.9).add(0.5)), foot.mul(0.8));
  const damp = wetness.mul(smoothstep(0.38, 0.66, far.g.mul(0.6).add(mid.r.mul(0.4)))).max(rain.mul(0.8)).toVar(); c = c.mul(mix(float(1), float(0.58), damp));
  m.colorNode = c; m.roughnessNode = clamp(mix(A.g, float(0.96), max(green, foot)).mul(mix(float(1), float(0.62), damp)), 0.2, 1); m.metalnessNode = float(0);
  m.normalNode = normalize(cameraViewMatrix.mul(vec4(N, 0)).xyz); m.aoNode = A.r.mul(mix(float(0.62), float(1), smoothstep(-0.05, 0.45, lift))).mul(skySeen(P, N)); return m;
}

// ---------------------------------------------------------------- cars (src/city/cars.js)
// What every part of one has in common: where it stands, how it is turned, its own dents. `dye`: the colour it was, and in
// the last number 0 for one that was left, 1 for one that burned, 2 for a taxi, and behind the point its own luck.
function parked() {
  const at = attribute('at', 'vec4'), q = attribute('turn', 'vec4'), dye = attribute('dye', 'vec4'), look = attribute('look', 'vec4'), rot = (v) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2)), what = dye.a.floor(), luck = dye.a.fract().mul(61.7);
  const burnt = step(0.5, what).mul(step(what, 1.5)), taxi = step(1.5, what), N = normalize(varying(rot(normalGeometry), 'vCarN')).toVar();
  // nobody's is quite straight any more, and those that burned have sagged. What is `gone` is folded into one point
  const place = (gone) => Fn((b) => { const L = positionGeometry, w = texture(NOISE, vec2(L.x.add(L.y.mul(0.7)), L.z.add(L.y)).div(3.1).add(luck)).level(0).rgb.sub(0.5).mul(mix(float(0.03), float(0.17), burnt)).mul(smoothstep(0.42, 0.95, L.y)), P = rot(L.add(w).mul(float(1).sub(gone))).add(at.xyz).toVar(); normalLocal.assign(rot(normalGeometry)); if (b.needsPreviousData()) positionPrevious.assign(P); return P; })();
  // the picture is laid on the car and not on the street, from whichever side the surface faces
  const L = positionGeometry, n = normalGeometry, top = abs(n.y).greaterThan(0.68), nose = abs(n.x).greaterThan(abs(n.z)), lay = (p) => select(top, p.xz, select(nose, p.zy, p.xy)), uv0 = lay(L).add(luck).toVar(), gx = lay(dFdx(L)).toVar(), gy = lay(dFdy(L)).toVar(), read = (t, size) => texture(t, uv0.div(size)).grad(gx.div(size), gy.div(size)).toVar();
  return { L, N, look, dye, luck, burnt, taxi, place, read, uv0, gx, gy, is: (k) => step(abs(look.a.sub(k)), 0.5) };
}

export function coachwork(plates) {
  const m = new THREE.MeshPhysicalNodeMaterial(), C = parked(), { L, N, look, burnt, taxi, luck, is, read } = C, u = attribute('uv', 'vec2'), keep = float(1).sub(burnt); m.name = 'coachwork';
  const paint = is(0).toVar(), rim = is(10).toVar(), plate = is(11).toVar(), sign = is(12).toVar(), inside = max(is(7), is(8)).toVar(), seam = is(13).toVar(), lens = max(is(3), max(is(4), is(5))).toVar(), up = N.y.toVar();
  m.positionNode = C.place(max(max(is(9), is(11)).mul(burnt), sign.mul(float(1).sub(taxi))));
  const a = read(NOISE, 2.1), b = read(NOISE, 0.62), f = read(NOISE, 0.17), rust = read(tex('rusty_metal_04_d', true), 1.1).rgb;
  // it was one colour once; the sun has been at it, most from above
  const coat = mix(C.dye.rgb, vec3(0.017, 0.165, 0.100), taxi.mul(step(0.955, L.y))), pale = mix(coat, vec3(dot(coat, vec3(0.3, 0.6, 0.1))).mul(1.2).add(0.02), max(up, 0).mul(0.34).add(0.14)).mul(a.r.mul(0.34).add(0.84));
  // rust starts in the sills and round the arches, under the paint, and lifts it before it shows
  const arch = (x) => abs(L.xy.sub(vec2(x, 0.262)).length().sub(0.335)), eaten = b.r.mul(0.42).add(a.b.mul(0.34)).add(f.g.mul(0.24)).add(smoothstep(0.66, 0.2, L.y).mul(0.09)).add(smoothstep(0.14, 0.01, min(arch(-1.10), arch(1.17))).mul(0.09)).toVar(), r = smoothstep(0.635, 0.655, eaten).mul(paint).toVar();
  let c = mix(look.rgb.mul(a.r.mul(0.4).add(0.8)), mix(pale.mul(mix(vec3(1), vec3(0.78, 0.52, 0.34), smoothstep(0.560, 0.640, eaten))), rust, r), paint);
  c = mix(c, texture(tex('cars/rim_d', true), u).rgb.mul(1.25), rim);
  c = mix(c, texture(plates, vec2(mix(u.x, select(L.x.greaterThan(-0.18), u.x, u.x.oneMinus()), sign), select(sign.greaterThan(0.5), float(8), luck.mul(7.31).fract().mul(8).floor()).add(1).sub(u.y).div(9).oneMinus())).rgb.mul(0.8), max(plate, sign));
  // ribbed glass over the lamps, bars across the grille
  c = c.mul(mix(float(1), abs(sin(L.z.mul(150).add(L.x.mul(120)))).mul(0.7).add(0.5), lens)).mul(mix(float(1), smoothstep(0.25, 0.5, abs(L.y.mul(47).fract().sub(0.5)).mul(2)).mul(2.2).add(0.25), is(6)));
  // fire takes the paint and leaves orange, white and soot
  const ash = mix(rust.mul(vec3(1.5, 1.0, 0.74)), vec3(0.25, 0.235, 0.22), smoothstep(0.44, 0.60, a.g.mul(0.6).add(b.b.mul(0.4))).mul(max(up, 0).mul(0.5).add(0.5))).mul(mix(float(1), float(0.24), smoothstep(0.50, 0.68, b.g.mul(0.55).add(a.r.mul(0.45)))));
  c = mix(c, ash.mul(mix(float(0.28), float(1), max(paint, rim))), burnt.mul(float(1).sub(seam)));
  // eight years of dust on whatever looks up, mud from the road, black where the rain ran down, green where it never dries
  const out = float(1).sub(max(inside, seam)), dust = smoothstep(0.2, 0.95, up).mul(b.b.mul(0.9).add(0.35)).mul(mix(float(0.78), float(0.35), burnt)).mul(out).clamp(0, 0.86).toVar(), mud = smoothstep(0.62, 0.2, L.y.add(b.g.sub(0.5).mul(0.42))).mul(0.72).mul(out).toVar();
  c = mix(c, vec3(0.195, 0.170, 0.130).mul(f.r.mul(0.4).add(0.8)), dust); c = mix(c, vec3(0.108, 0.088, 0.064).mul(f.b.mul(0.6).add(0.7)), mud);
  const run = texture(NOISE, vec2(C.uv0.x.div(0.9), C.uv0.y.div(8))).grad(vec2(C.gx.x.div(0.9), C.gx.y.div(8)), vec2(C.gy.x.div(0.9), C.gy.y.div(8))).g; c = c.mul(mix(float(1), float(0.5), smoothstep(0.48, 0.72, run).mul(float(1).sub(abs(up))).mul(0.6).mul(out)));
  const green = smoothstep(0.50, 0.70, a.a.mul(0.6).add(f.b.mul(0.4))).mul(smoothstep(0.25, -0.6, N.z).mul(0.45).add(0.12)).mul(out).mul(mix(float(1), float(0.3), taxi)).toVar(); c = mix(c, vec3(0.050, 0.066, 0.026), green);
  // and leaves, where they stayed
  const leaf = read(tex('leaves_forest_ground_d', true), 1.35).rgb, much = smoothstep(0.50, 0.78, a.b.mul(0.55).add(b.r.mul(0.45))).mul(smoothstep(0.86, 0.97, up)).mul(paint), lies = step(mix(float(0.75), float(0.10), much), dot(leaf, vec3(0.6, 0.35, 0.05))).mul(step(0.02, much)).toVar(); c = mix(c, leaf.mul(0.9), lies);
  const dirty = max(max(dust, mud), max(r, max(lies, green))).toVar(), own = mix(u.x, float(0.78), max(rim, max(plate, sign)));
  m.colorNode = c.mul(mix(float(1), float(0.68), rain)); m.roughnessNode = mix(mix(own, float(0.94), max(dirty, burnt)), float(0.22), rain.mul(0.6)).clamp(0.08, 1); m.metalnessNode = mix(u.y, float(0), max(rim, max(plate, sign))).mul(float(1).sub(dirty)).mul(keep).mul(smoothstep(0.62, 0.52, f.r).mul(0.7).add(0.3));
  const w = normalize(N.add(f.rgb.sub(0.5).mul(0.35).add(b.gbr.sub(0.5)).mul(max(r, burnt).mul(0.30)))).toVar(); m.normalNode = normalize(cameraViewMatrix.mul(vec4(w, 0)).xyz); m.aoNode = skySeen(positionWorld, N).mul(mix(float(1), float(0.42), inside));
  polished(m, w, max(paint, lens).mul(float(1).sub(dirty)).mul(keep), 0.045, 1, N.mul(0.7)); return m;
}

// Their windows: half of what is seen in them is the dust on them. Some were broken long ago, and a windscreen that was
// hit and held has gone to crumbs in its frame.
export function windscreen() {
  const m = new THREE.MeshPhysicalNodeMaterial({ transparent: true, depthWrite: false }), C = parked(), { N, look, luck, read, burnt } = C, u = attribute('uv', 'vec2'), which = look.a.sub(step(9.5, look.a).mul(10)), wide = step(which, 1.5), pane = mix(look.a, which, wide), h = hashOf(vec2(luck, pane.add(3))); m.name = 'car window';      // the two halves of a windscreen are one pane
  m.positionNode = C.place(max(burnt, step(h, mix(float(0.24), float(0.09), wide))));
  const a = read(NOISE, 1.3), b = read(NOISE, 0.37), rim = smoothstep(0.30, 0, u.y).mul(0.34).add(smoothstep(0.10, 0, min(u.x, u.x.oneMinus())).mul(0.2)), k = smoothstep(0.36, 0.92, a.r.mul(0.55).add(b.g.mul(0.35)).add(rim).add(max(N.y, 0).mul(0.16))).toVar();
  const crumbs = step(0.09, h).mul(step(h, 0.25)).mul(wide).toVar(), cell = C.uv0.mul(58).add(b.rg.mul(2.2)).floor(), bit = hashOf(cell).toVar();
  const c = mix(mix(vec3(0.020, 0.024, 0.024), vec3(0.185, 0.162, 0.124), k), vec3(0.24, 0.26, 0.25).mul(bit.mul(0.9).add(0.45)), crumbs), V = normalize(positionWorld.sub(cameraPosition)), edge = pow(float(1).sub(abs(dot(V, N))), 4);
  m.colorNode = c; m.opacityNode = max(mix(mix(float(0.30), float(0.90), k), float(0.86), crumbs), edge.mul(0.85)); m.roughnessNode = mix(mix(float(0.05), float(0.8), k), float(0.35), crumbs); m.metalnessNode = float(0);
  const w = normalize(N.add(vec3(bit.sub(0.5), hashOf(cell.add(7)).sub(0.5), bit.sub(0.5)).mul(crumbs.mul(0.5)))).toVar(); m.normalNode = normalize(cameraViewMatrix.mul(vec4(w, 0)).xyz); m.aoNode = skySeen(positionWorld, N);
  polished(m, w, float(1).sub(k.mul(0.85)), 0.05, 1, N.mul(0.7)); return m;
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
  trace.mrtNode = mrt({ output: vec4(packNormalToRGB(normalView), thin.oneMinus().mul(0.99)) });      // 0: something you see through, for temporal.js. Close by, a bar is wide enough to be followed like anything else; but never quite 1, for the veil in render.js
  trace.userData.near = near;
  trace.userData.sheet = sheet; return { bars, trace };
}

// Long grass: clumps drawn with scanned blades (tools/plants.py), four to a sheet. Lit as the
// ground it stands on is, with the sun coming through from behind.
export function turf() {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.95, alphaTest: 0.4 }), at = attribute('uv', 'vec2'), t = texture(tex('grass', true), at), shade = dye(); m.name = 'grass';
  // its normal is always up, so what is stored there is half of how tall it stands: the foot of a blade says 0
  const rise = attribute('normal', 'vec3').y.mul(2); m.positionNode = blown(rise.mul(0.34), rise.mul(0.03), rise.mul(0.058));
  const L = normalize(vec3(-160, 76, 95)), V = normalize(positionWorld.sub(cameraPosition)), less = max(log2(min(fwidth(at.x), fwidth(at.y)).mul(1024)), 0);
  // blades are thinner than a picture point a few steps away: keep the clump as full as it was
  const flat = normalize(cross(dFdx(positionWorld), dFdy(positionWorld))), a = t.a.mul(less.mul(0.42).add(1)).mul(smoothstep(0.06, 0.26, abs(dot(flat, V)))).mul(smoothstep(0.5, 1.1, positionView.length()));
  m.colorNode = vec4(t.rgb.mul(shade), a); m.normalNode = normalize(cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz); m.aoNode = skySeen(positionWorld, vec3(0, 1, 0));
  m.emissiveNode = t.rgb.mul(shade).mul(vec3(1.18, 1.12, 0.72)).mul(pow(max(dot(V, L), 0), 3).mul(0.5).add(0.04)).mul(sunAt(positionWorld, vec3(0, 1, 0))).mul(float(1).sub(overcast));
  m.userData.painted = true; return dull(m);
}
// Leaves: sprays laid out from scanned ones (tools/leaves.py, tools/plants.py). Each carries the normal of the
// crown it belongs to, so a tree is lit as one round thing and not as a hundred flat cards.
export function foliage() {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.88, alphaTest: 0.42 }), at = attribute('uv', 'vec2'), t0 = texture(tex('leaves', true), at), t = vec4(mix(t0.rgb, vec3(dot(t0.rgb, vec3(0.3, 0.6, 0.1))), 0.2).mul(vec3(1.03, 0.95, 0.95)), t0.a), shade = dye();
  const L = normalize(vec3(-160, 76, 95)), V = normalize(positionWorld.sub(cameraPosition)), N = normalize(attribute('normal', 'vec3')); m.name = 'leaves'; m.positionNode = blown(float(0.992).sub(attribute('normal', 'vec3').length()).clamp(0, 0.5).add(0.085), float(0.014));
  // smaller copies of the picture average the gaps in, and a far tree would go bald
  const less = max(log2(min(fwidth(at.x).mul(2048), fwidth(at.y).mul(1024))), 0);
  // Walking through vines, what hangs between the camera and her back is left out, and anything at the lens
  const deep = positionView.z.negate().toVar(), aside = positionView.xy.length().div(max(deep, 0.1)), open = smoothstep(3.3, 2.3, deep).mul(smoothstep(0.8, 0.4, aside)).oneMinus().mul(smoothstep(0.5, 1.2, positionView.length()));
  // and a spray seen from its edge is only a smear: leave it out, there are others behind it
  const flat = normalize(cross(dFdx(positionWorld), dFdy(positionWorld))), a = t.a.mul(less.mul(0.28).add(1)).mul(smoothstep(0.20, 0.50, abs(dot(flat, V)))).mul(open);
  m.colorNode = vec4(t.rgb.mul(shade), a); m.normalNode = normalize(cameraViewMatrix.mul(vec4(N, 0)).xyz); m.aoNode = skySeen(positionWorld, normalize(N.add(vec3(0, 0.8, 0)))).mul(shade.g.mul(0.6).add(0.4));
  // the sun behind a leaf comes through it, yellower than it went in
  m.emissiveNode = t.rgb.mul(shade).mul(vec3(1.35, 1.2, 0.42)).mul(pow(max(dot(V, L), 0), 3).mul(0.70).add(0.07)).mul(sunAt(positionWorld, vec3(0, 1, 0))).mul(float(1).sub(overcast));
  m.userData.painted = true; return m;
}

// What climbs (src/city/creep.js): sixteen pictures of leaves laid over one another, with which way each of
// them faces. The normal of a corner says which way the mat lies, and by its length how far it gives in the wind.
export function creeper() {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.42 }), at = attribute('uv', 'vec2'), t = texture(tex('wild_d', true), at), shade = dye(), raw = attribute('normal', 'vec3'), P = positionWorld; m.name = 'creeper';
  m.positionNode = blown(float(0.992).sub(raw.length()).clamp(0, 0.5).add(0.012), float(0.007));
  const L = normalize(vec3(-160, 76, 95)), V = normalize(P.sub(cameraPosition)), N = normalize(raw).toVar(), p1 = dFdx(P).toVar(), p2 = dFdy(P).toVar(), u1 = dFdx(at).toVar(), u2 = dFdy(at).toVar(), a1 = cross(p2, N).toVar(), a2 = cross(N, p1).toVar();
  const T = a1.mul(u1.x).add(a2.mul(u2.x)).toVar(), B = a1.mul(u1.y).add(a2.mul(u2.y)).toVar(), k = float(1).div(max(dot(T, T), dot(B, B)).add(1e-14).sqrt()), n = facing(texture(tex('wild_n'), at)), W = normalize(T.mul(k).mul(n.x).add(B.mul(k).mul(n.y)).add(N.mul(n.z.mul(0.8).add(0.2)))).toVar();
  const less = max(log2(min(fwidth(at.x), fwidth(at.y)).mul(2048)), 0), flat = normalize(cross(p1, p2)), deep = positionView.z.negate().toVar(), aside = positionView.xy.length().div(max(deep, 0.1)), open = smoothstep(2.6, 1.7, deep).mul(smoothstep(0.7, 0.35, aside)).oneMinus().mul(smoothstep(0.35, 0.9, positionView.length()));
  m.colorNode = vec4(t.rgb.mul(shade), t.a.mul(less.mul(0.22).add(1)).mul(smoothstep(0.05, 0.22, abs(dot(flat, V)))).mul(open)); m.normalNode = normalize(cameraViewMatrix.mul(vec4(W, 0)).xyz);
  // a wet leaf shines, and every one of them is a little waxed
  m.roughnessNode = mix(float(0.72), float(0.42), wetness.mul(0.5).add(rain.mul(0.4)).clamp(0, 1)); m.aoNode = skySeen(P, N);
  m.emissiveNode = t.rgb.mul(shade).mul(vec3(1.35, 1.2, 0.42)).mul(pow(max(dot(V, L), 0), 3).mul(0.6).add(0.05)).mul(sunAt(P, vec3(0, 1, 0))).mul(float(1).sub(overcast));
  m.userData.painted = true; return m;
}

// Washing nobody took in. How far below the line a corner hangs is told by its normal, which is that much too short.
// Paper and paint on a wall. Thin things: where the paint is thin each pixel is there some of the time, and what is
// under it, brick or board, wears through first where the noise says the surface stands proud.
export function painted() {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, alphaTest: 0.5 }), t = texture(tex('marks', true), attribute('uv', 'vec2')), n = texture(NOISE, vec2(positionWorld.x.add(positionWorld.z), positionWorld.y).div(0.34)), f = texture(NOISE, vec2(positionWorld.x.sub(positionWorld.z), positionWorld.y).div(0.09));
  const worn = smoothstep(0.62, 0.86, n.r.mul(0.65).add(f.g.mul(0.35))); m.name = 'painted';
  m.colorNode = t.rgb.mul(dye()).mul(n.g.mul(0.3).add(0.78)).mul(0.86);
  m.opacityNode = t.a.mul(float(1).sub(worn.mul(0.85))).add(grain.mul(0.96)); m.aoNode = skySeen(positionWorld, normalize(normalWorldGeometry)); m.userData.painted = true; return m;
}

export function washing() {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.92, alphaTest: 0.5 }), t = texture(tex('washing', true), attribute('uv', 'vec2')), hue = dye(), n = attribute('normal', 'vec3');
  const f = flown(max(float(0.992).sub(n.length()), 0).mul(2.5), normalize(n)); m.name = 'washing'; m.positionNode = f.at;
  const V = normalize(cameraPosition.sub(positionWorld)), F = normalize(f.facing), N = F.mul(select(dot(F, V).lessThan(0), float(-1), float(1))).toVar(), L = normalize(vec3(-160, 76, 95));
  m.colorNode = vec4(t.rgb.mul(hue), t.a); m.normalNode = normalize(cameraViewMatrix.mul(vec4(N, 0)).xyz); m.aoNode = skySeen(positionWorld, N);
  // thin enough for the sun to come through from the other side
  m.emissiveNode = t.rgb.mul(hue).mul(vec3(0.62, 0.52, 0.38)).mul(max(dot(N, L).negate(), 0)).mul(sunAt(positionWorld, N.negate())).mul(float(1).sub(overcast));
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
function polished(m, w, shine, f0, most = 1, from = normalize(normalWorldGeometry).mul(1.5)) {
  const V = normalize(positionWorld.sub(cameraPosition)).toVar(), M = mirrored(positionWorld.add(from), V, shine, w, float(0)).toVar(), f = pow(float(1).sub(clamp(dot(V, w).negate(), 0, 1)), 5).mul(1 - f0).add(f0);
  m.specularIntensityNode = float(1).sub(M.a.mul(0.94)).mul(most);
  m.emissiveNode = M.rgb.mul(M.a).mul(f).mul(shine).mul(most * 0.91);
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
