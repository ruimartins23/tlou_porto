// CINZA engine — the room behind a window.
//
// Nobody walks into these houses, so there is no room there: each opening is one flat pane, and
// what you see in it is worked out from where you stand. The line of sight goes on into a box as
// wide as the opening's own number says, and lands on a wall, the boards, a ceiling with the
// laths showing, a wardrobe. It is lit the way a room is, by its window: what lies near the sill
// is bright, the back of the room is nearly dark, and where the sun stands in front of the house
// it lays the shape of the window on the floor.
//
// A pane's colour attribute carries where on the opening it is: x metres from the middle, y metres
// above the floor inside, and a number that packs the opening's size and its seed (see `behind` in
// city/front.js). Any other pane has 1 there and stays plain dark.
import { Fn, property, vec2, vec3, float, attribute, positionWorld, cameraPosition, normalWorldGeometry, normalize, dot, max, min, abs, floor, fract, sin, cos, select, mix, smoothstep, clamp, step, texture, log2 } from 'three/tsl';
import { NOISE, sunAt, sunlight } from './materials.js';

// Gives the colour, and beside it what the sun adds; the colour has to be asked for first.
export function roomBehind() {
  const glow = property('vec3', 'roomGlow');
  return { color: looked(glow), glow };
}

// All of it in one function: left loose, a value two answers share is only worked out inside the
// branch that asks for it first, and is blank in the other.
const looked = Fn(([glow]) => {
  const at = attribute('color', 'vec3'), code = at.z.round().toVar(), plain = code.lessThan(1.5);
  const bits = (from, n) => { const q = floor(code.div(from)); return q.sub(floor(q.div(n)).mul(n)); };
  const seed = bits(2048, 128).toVar(), h = (k) => fract(sin(seed.mul(12.9898).add(k * 78.233)).mul(43758.5453));
  const w = bits(1, 16).mul(0.08).add(0.5).toVar(), lo = bits(16, 8).mul(0.15).toVar(), tall = bits(128, 16).mul(0.16).add(0.7).toVar(), hung = bits(262144, 2);
  const N = normalize(normalWorldGeometry).toVar(), T = vec3(N.z, 0, N.x.negate()).toVar(), V = positionWorld.sub(cameraPosition).toVar(), far = V.length().toVar();
  const safe = (v) => select(abs(v).lessThan(1e-3), float(1e-3), v), e = V.div(far), d = vec3(safe(dot(e, T)), safe(e.y), max(dot(e, N).negate(), 2e-3)).toVar(), o = vec3(at.x, at.y, 0).toVar();

  // the box, and what stands in it: something tall against the back wall, something low by a side one
  const xl = w.mul(-0.5).sub(h(1).mul(1.7).add(0.3)).toVar(), xr = w.mul(0.5).add(h(2).mul(1.7).add(0.3)).toVar(), top = max(float(2.75), lo.add(tall).add(0.3)).toVar(), deep = h(3).mul(2.2).add(2.3).toVar();
  const tx = select(d.x.greaterThan(0), xr, xl).sub(o.x).div(d.x).toVar(), ty = select(d.y.greaterThan(0), top, float(0)).sub(o.y).div(d.y).toVar(), tz = deep.div(d.z).toVar(), t0 = min(tx, min(ty, tz)).toVar();
  const box = (a, b, there) => { const p = a.sub(o).div(d).toVar(), q = b.sub(o).div(d).toVar(), n = min(p, q).toVar(), f = max(p, q), i = max(n.x, max(n.y, n.z)).toVar(); return [select(there.and(i.lessThan(min(f.x, min(f.y, f.z)))).and(i.greaterThan(0)), i, float(1e6)).toVar(), n]; };
  const cx = mix(xl.add(0.7), xr.sub(0.7), h(4)).toVar(), hw = h(5).mul(0.3).add(0.36), [ta, na] = box(vec3(cx.sub(hw), 0, deep.sub(0.52)), vec3(cx.add(hw), h(6).mul(1.25).add(0.85), deep.add(0.1)), h(7).greaterThan(0.35));
  const left = h(8).greaterThan(0.5), bx = select(left, xl, xr.sub(0.85)), bz = h(9).mul(0.8).add(0.5), [tb, nb] = box(vec3(bx, 0, bz), vec3(bx.add(0.85), h(10).mul(0.3).add(0.34), bz.add(1.5)), h(11).greaterThan(0.45));
  const t = min(t0, min(ta, tb)).toVar(), p = o.add(d.mul(t)).toVar(), thing = t.lessThan(t0).toVar(), m = select(tb.lessThan(ta), nb, na).toVar();
  const isX = select(thing, m.x.greaterThanEqual(t.sub(1e-4)), tx.lessThanEqual(t)).toVar(), isY = select(thing, m.y.greaterThanEqual(t.sub(1e-4)), ty.lessThanEqual(t)).and(isX.not()).toVar(), back = isX.not().and(isY.not()).toVar();
  const n = select(isX, vec3(d.x.sign().negate(), 0, 0), select(isY, vec3(0, d.y.sign().negate(), 0), vec3(0, 0, -1))).toVar();

  // what it is made of
  const uv = select(isX, p.zy, select(isY, p.xz, p.xy)).add(vec2(seed.mul(3.7), seed.mul(1.9))).toVar(), lod = clamp(log2(far.add(t).mul(0.13)), 0, 7).toVar(), near = smoothstep(26, 9, far).toVar();
  const slow = texture(NOISE, uv.div(3.1)).level(lod.sub(0.5).max(0)).toVar(), fine = texture(NOISE, uv.div(0.83)).level(lod.add(1.4)).toVar();
  const paint = vec3(0.50, 0.46, 0.38).add(cos(vec3(0, 2.1, 4.0).add(h(12).mul(6.283))).mul(vec3(0.10, 0.07, 0.10))).toVar(), brick = vec3(0.23, 0.155, 0.11).mul(fine.g.mul(0.9).add(0.5));
  const dado = select(h(13).greaterThan(0.6), smoothstep(1.02, 1.0, p.y), float(0)), damp = smoothstep(0.9, 0.0, p.y).mul(0.35).add(smoothstep(0.7, 0, top.sub(p.y)).mul(0.25));
  const wall = mix(mix(paint, paint.mul(vec3(0.62, 0.70, 0.66)), dado), brick, smoothstep(0.60, 0.66, slow.r.add(fine.r.sub(0.5).mul(0.30)))).mul(slow.g.mul(0.7).add(0.55)).mul(damp.oneMinus());
  // a door at the back, open on a passage with no light in it
  const dx = mix(xl.add(0.6), xr.sub(0.6), h(14)), gone = back.and(h(15).greaterThan(0.4)).and(p.y.lessThan(2.06)), off = abs(p.x.sub(dx)), way = select(gone, smoothstep(0.42, 0.40, off), float(0)), post = select(gone, smoothstep(0.52, 0.50, off).mul(way.oneMinus()), float(0));
  const board = floor(p.x.div(0.14)), tone = fract(sin(board.mul(127.1).add(seed)).mul(43758.5)), seam = mix(float(1), smoothstep(0, 0.07, fract(p.x.div(0.14))).mul(0.7).add(0.3), near);
  const chips = smoothstep(0.50, 0.62, slow.b.add(fine.b.sub(0.5).mul(0.5))), planks = mix(vec3(0.20, 0.145, 0.095).mul(tone.mul(0.6).add(0.65)).mul(seam), vec3(0.36, 0.335, 0.29).mul(fine.r.mul(0.7).add(0.55)), chips.mul(0.8));
  const hole = smoothstep(0.54, 0.58, slow.r), laths = mix(vec3(0.05, 0.036, 0.025), vec3(0.17, 0.125, 0.085), smoothstep(0.3, 0.36, fract(p.z.div(0.075))).mul(near)), over = mix(vec3(0.47, 0.45, 0.40).mul(slow.g.mul(0.6).add(0.6)), laths, hole);
  const low = tb.lessThan(ta), panel = select(low, float(1), smoothstep(0.0, 0.02, abs(p.x.sub(cx))).mul(0.6).add(0.4)), stuff = select(low, vec3(0.34, 0.30, 0.25).mul(slow.r.mul(0.5).add(0.6)), vec3(0.15, 0.095, 0.058).mul(fine.g.mul(0.6).add(0.7)).mul(panel));
  const skin = select(thing, stuff, select(isY, select(d.y.greaterThan(0), over, planks), mix(mix(wall, vec3(0.30, 0.25, 0.19), post), vec3(0.004), way))).toVar();

  // the window lights it: how large it looks from there, and how squarely each faces the other
  const mid = lo.add(tall.mul(0.5)), r = vec3(0, mid, 0).sub(p).toVar(), r2 = max(dot(r, r), 0.4).toVar(), area = w.mul(tall).toVar(), direct = area.mul(max(p.z, 0)).mul(max(dot(n, r), 0)).div(r2.mul(r2).mul(3.1416));
  const ex = min(p.x.sub(xl), xr.sub(p.x)), ey = min(p.y, top.sub(p.y)), nook = smoothstep(0, 0.7, ex).add(smoothstep(0, 0.7, ey)).add(smoothstep(0, 0.7, deep.sub(p.z))).mul(0.25).add(0.5);
  const share = direct.mul(2.7).add(area.mul(0.05)).mul(nook).min(1).toVar();

  // the sun through it, where it stands before the house
  const S = sunlight.dir, l = vec3(dot(S, T), S.y, dot(S, N)).toVar(), q = p.xy.add(l.xy.mul(p.z.div(max(l.z, 0.02)))).toVar(), b = p.z.mul(0.012).add(0.012).toVar(), hw2 = w.mul(0.5);
  const through = smoothstep(b.negate(), b, hw2.sub(abs(q.x))).mul(smoothstep(b.negate(), b, q.y.sub(lo))).mul(smoothstep(b.negate(), b, lo.add(tall).sub(q.y))).mul(select(hung.greaterThan(0.5), smoothstep(0.03, b.add(0.055), abs(q.x)), float(1)));
  const patch = through.mul(max(dot(n, vec3(l.x, l.y, l.z.negate())), 0)).mul(step(0.02, l.z)).mul(sunAt(positionWorld.add(N.mul(0.4)), N)).toVar();

  // and what is left of a curtain, some of the time
  const has = hung.greaterThan(0.5).and(h(16).greaterThan(0.55)), wave = sin(o.y.mul(2.3).add(seed)).mul(0.045).add(sin(o.y.mul(7.1)).mul(0.012)), reach = hw2.mul(select(o.x.mul(h(17).sub(0.5)).greaterThan(0), h(18).mul(0.6).add(0.3), h(19).mul(0.35)));
  const cloth = select(has, smoothstep(-0.01, 0.01, reach.add(wave).sub(hw2.sub(abs(o.x)))).mul(smoothstep(-0.02, 0.05, o.y.sub(lo).sub(tall.mul(h(20).mul(0.55))).add(sin(o.x.mul(31).add(seed)).mul(0.05)))), float(0)).toVar();
  const drape = mix(vec3(0.42, 0.39, 0.33), vec3(0.34, 0.20, 0.15), step(0.7, h(21))).mul(sin(o.x.mul(58).add(sin(o.y.mul(2)).mul(1.5))).mul(0.2).mul(near).add(0.72));

  const fade = smoothstep(130, 60, far), dim = vec3(0.012, 0.011, 0.010);
  glow.assign(select(plain, vec3(0), mix(skin, drape.mul(0.2), cloth).mul(patch).mul(sunlight.light).div(3.1416).mul(fade)));
  return select(plain, dim, mix(dim.mul(1.6), mix(skin.mul(share), drape.mul(0.55), cloth), fade));
});
