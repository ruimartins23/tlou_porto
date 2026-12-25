// CINZA — districts: ruined Ribeira, largo shops, São Bento station, the Sé,
// Gaia cellars, backdrop hills and landmarks.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { woodTexture, rand, withSeed } from './textures.js';
import { house, farHouse } from './houses.js';
import { buildHall } from './station.js';
import { prop, flame } from './engine/props.js';
import { surface } from './engine/materials.js';

function signTexture(text, fg = '#c8bd9e', bg = '#241f18', ruined = true) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 56);
  ctx.fillStyle = fg;
  ctx.font = 'bold 24px Georgia';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 34);
  if (ruined) {
    ctx.fillStyle = 'rgba(30,25,18,0.55)';
    let n = text.length * 911 + 17; const rnd = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
    for (let i = 0; i < 14; i++) {
      ctx.fillRect(rnd() * 256, rnd() * 64, 6 + rnd() * 30, 3 + rnd() * 10);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// One house, placed the way this file always has: centre x, width, and the z of its front.
function ruinHouse(world, x, width, floors, colorIdx, {
  z = 12, faceDir = 1, depth = 11, groundY = 0, azulejo = null, gutted = false, faces = null, clear = null,
} = {}) {
  const back = z - faceDir * depth;
  house(world, x - width / 2, x + width / 2, Math.min(z, back), Math.max(z, back), groundY, floors,
    { faces: faces || (faceDir > 0 ? 's' : 'n'), gutted, azulejo, seed: x * 3.1 + z * 7.7 + groundY + colorIdx });
  // the fallen front lies in the street, except where the street is the only way through
  if (gutted && !(clear && x > clear[0] && x < clear[1])) world.rubblePile(x, z + faceDir * 1.6, groundY, Math.min(2.4, width * 0.4), 1.1, 8);
}

function ruinRow(world, xStart, xEnd, opts, gapRanges = []) {
  // both long sides unless told otherwise, and the end walls beside a gap
  const long = opts.both === false ? (opts.faceDir > 0 ? 's' : 'n') : 'sn';
  const spans = [];
  let a = xStart;
  for (const [g1, g2] of [...gapRanges].sort((p, q) => p[0] - q[0])) { if (g1 > a) spans.push([a, g1]); a = Math.max(a, g2); }
  if (a < xEnd) spans.push([a, xEnd]);
  for (const [s1, s2] of spans) {
    // real Ribeira frontages are 4 to 6.5m wide: fill the span exactly, no slivers
    const n = Math.max(1, Math.round((s2 - s1) / 5.2));
    const w = Array.from({ length: n }, () => 0.8 + rand() * 0.45), sum = w.reduce((p, q) => p + q, 0);
    let x = s1;
    for (let i = 0; i < n; i++) {
      const width = (w[i] / sum) * (s2 - s1);
      const faces = long + (i === 0 ? 'w' : '') + (i === n - 1 ? 'e' : '');
      ruinHouse(world, x + width / 2, width, 4 + Math.floor(rand() * 3), i, { ...opts, faces, gutted: rand() < 0.1 });
      x += width;
    }
  }
}

// ------------------------------------------------------------------ Ribeira (L0)
function buildRibeira(world) {
  const M = world.mats;

  // front row facing the river; gaps: praça (x 0..28) and the shelter ruin (x -58..-46)
  ruinRow(world, -110, 96, { z: 12, faceDir: 1, depth: 11 }, [[0, 28], [-58, -46]]);
  // back row above (visual depth behind front row, sitting on the hillside toe)
  ruinRow(world, -110, 96, { z: -19, faceDir: 1, depth: 10, groundY: 0 }, [[6, 16]]);

  // ---- the shelter: gutted ground floor open to the quay, Rui's hideout
  const sx1 = -58, sx2 = -46;
  const wallMat = M.plaster;
  world.box(0.5, 3.4, 8, wallMat, sx1 + 0.25, 1.7, 8, { occlude: true });
  world.box(0.5, 3.4, 8, wallMat, sx2 - 0.25, 1.7, 8, { occlude: true });
  world.box(sx2 - sx1, 3.4, 0.6, wallMat, (sx1 + sx2) / 2, 1.7, 4.3, { occlude: true });
  const ceil = world.box(sx2 - sx1 - 0.08, 0.5, 8.3, M.woodDark, (sx1 + sx2) / 2, 3.65, 8.2, { solid: false });
  ceil.receiveShadow = true;
  // ruined upper storeys above the shelter
  ruinHouse(world, (sx1 + sx2) / 2, sx2 - sx1, 2, 1, { z: 12.4, faceDir: 1, depth: 8.2, groundY: 3.9 });
  // furnishings
  world.box(2.0, 0.35, 1.1, M.woodDark, -55.5, 0.18, 6.2);       // mattress base
  const mattress = world.box(1.9, 0.22, 1.0, new THREE.MeshStandardMaterial({ color: 0x6a6152, roughness: 1 }), -55.5, 0.46, 6.2, { solid: false });
  mattress.castShadow = false;
  world.box(1.2, 1.4, 0.5, M.wood, -47.5, 0.7, 6);               // shelf
  world.crate(0.9, 0.9, 0.9, -50, 0.45, 5.2);              // crate
  world.box(0.9, 0.5, 1.4, M.wood, -52.5, 0.25, 10.5);           // bench
  // ---- the oil lamp: an actual hurricane lantern hung from the ceiling beam, so the
  //      flame has something holding it up instead of floating in the dark
  const LX = -53.2, LY = 2.35, LZ = 7.2;
  const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.25, 6), M.iron);
  hook.position.set(LX, LY + 0.95, LZ);
  world.scene.add(hook);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.09, 10), M.iron);
  cap.position.set(LX, LY + 0.3, LZ);
  cap.castShadow = true;
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.26, 12),
    new THREE.MeshStandardMaterial({ color: 0xd8c9a8, roughness: 0.25, transparent: true, opacity: 0.42 }));
  glass.position.set(LX, LY + 0.08, LZ);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.11, 10), M.rust);
  base.position.set(LX, LY - 0.1, LZ);
  base.castShadow = true;
  const wick = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffcf80 }));
  wick.position.set(LX, LY + 0.06, LZ);
  wick.scale.setScalar(0.3);
  world.scene.add(cap, glass, base, wick);

  const lamp = new THREE.PointLight(0xffa050, 14, 15, 1.8);
  lamp.position.set(LX, LY + 0.06, LZ);
  world.scene.add(lamp);
  world.addCullableLight(lamp, 1);
  world.animated.push({ update: (t) => { lamp.intensity = 9.5 + Math.sin(t * 9.1) * 1.1 + Math.sin(t * 15.7) * 0.7; } });
  const lit = flame(0.13, 0.22, 3);
  lit.position.set(LX, LY - 0.03, LZ);
  world.scene.add(lit);

  // ---- Praça da Ribeira
  // o Cubo (dry fountain)
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 0.7, 16), M.graniteBig);
  basin.position.set(14, 0.35, -4);
  basin.castShadow = true; basin.receiveShadow = true;
  world.scene.add(basin);
  world.solid(11.2, 16.8, 0, 1.0, -6.8, -1.2);
  const cube = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.7, 1.7), M.graniteBig);
  cube.position.set(14, 2.1, -4);
  cube.rotation.set(Math.PI / 4, Math.PI / 4, 0);
  cube.castShadow = true;
  world.scene.add(cube);
  world.grassTufts(11, 17, -7, -1, 0, 22);
  // dead café — broken sign nod to the old days
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), new THREE.MeshBasicMaterial({ map: signTexture('CAFÉ DO CAIS') }));
  sign.position.set(31.5, 4.4, 12.34);
  sign.rotation.z = -0.12;
  world.scene.add(sign);

  // quay clutter
  world.carWreck(-20, 20, 0, 0.4);
  world.carWreck(45, 17, 0, -1.2);
  world.rubblePile(70, 20, 0, 3.2, 2.2, 16);
  world.barricade(88, 20, 0, 9, 0.2); // east quay collapse barrier
  world.rubblePile(90, 16, 0, 4, 2.8, 18);
  world.rubblePile(-86, 22, 0, 3, 1.8, 12);
  world.barricade(-90, 18, 0, 8, -0.3);
  world.grassTufts(-100, 90, 12, 29, 0, 260);
  for (let lx = -90; lx <= 90; lx += 24) {
    world.lamp(lx, 26, 0, { broken: rand() < 0.5, light: rand() < 0.35 });
  }
  // derelict rabelo boats
  buildBoats(world);

  world.locations.shelter = new THREE.Vector3(-52, 0, 8);
  world.locations.praca = new THREE.Vector3(14, 0, 0);
  world.locations.saoJoaoFoot = new THREE.Vector3(11, 0, -20);
}

// A barco rabelo: the flat-bottomed boat that brought the wine down the Douro. Long upswept
// ends, planks laid over one another, a steering oar as long as the hull, casks amidships.
let BOAT = null;
function rabelo(boat, wrecked) {
  if (!BOAT) {
    const wood = (tint, gain) => surface({ scan: 'weathered_planks', size: 1.6, local: 1, tint, gain, vary: 0.3, side: THREE.DoubleSide });
    BOAT = { hull: wood('#8a6a4c', 1.0), trim: wood('#b39470', 1.1), sail: new THREE.MeshStandardMaterial({ color: 0x8d8270, roughness: 1, side: THREE.DoubleSide }) };
  }
  const L = 5.4, N = 28, K = 9, put = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; boat.add(o); return o; };
  const beam = (s) => 1.32 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(s), 2.7)), 0.75) + 0.05, sheer = (s) => 0.5 + (s < 0 ? 1.25 : 0.95) * Math.pow(Math.abs(s), 3.2), keel = (s) => -0.55 + (s < 0 ? 1.35 : 1.1) * Math.pow(Math.abs(s), 3.4);
  const P = [], U = [], I = [];
  for (const inner of [0, 1]) for (const side of [-1, 1]) {
    const from = P.length / 3;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= K; j++) {
      const s = (i / N) * 2 - 1, u = j / K, lap = inner ? -0.07 : (j % 2) * 0.022;        // each plank stands a little proud of the one below
      P.push(s * L, keel(s) + (sheer(s) - keel(s)) * Math.pow(u, 1.5) + (inner ? 0.05 * (1 - u) : 0), side * Math.max(0.01, beam(s) * Math.pow(u, 0.42) + lap)); U.push(s * L, u);
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < K; j++) { const q = from + i * (K + 1) + j, r = q + K + 1; if ((side > 0) !== !!inner) I.push(q, r, q + 1, r, r + 1, q + 1); else I.push(q, q + 1, r, r, q + 1, r + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  put(g, BOAT.hull);
  for (const side of [-1, 1]) put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 15 }, (_, i) => { const s = (i / 14) * 2 - 1; return new THREE.Vector3(s * L, sheer(s) + 0.02, side * (beam(s) + 0.01)); })), 40, 0.055, 6), BOAT.trim);
  put(new THREE.BoxGeometry(6.6, 0.06, 1.9), BOAT.trim, 0, -0.16, 0);                          // the boards you stand on
  for (const x of [-2.7, -0.9, 0.9, 2.7]) put(new THREE.BoxGeometry(0.22, 0.09, beam(x / L) * 2), BOAT.trim, x, 0.36, 0);
  const mast = put(new THREE.CylinderGeometry(0.06, 0.1, 6.4, 10), BOAT.trim, 0.9, 2.95, 0); mast.rotation.z = wrecked ? 0.32 : 0.04;
  if (!wrecked) {
    const yard = put(new THREE.CylinderGeometry(0.045, 0.06, 4.2, 8), BOAT.trim, 0.72, 5.2, 0); yard.rotation.x = Math.PI / 2 - 0.09;
    const roll = new THREE.CylinderGeometry(0.17, 0.15, 3.9, 12, 26), R = roll.attributes.position;         // the sail, furled and tied
    for (let i = 0; i < R.count; i++) { const y = R.getY(i), k = 0.72 + 0.28 * Math.abs(Math.sin(y * 4.1)) + 0.06 * Math.sin(y * 17 + R.getX(i) * 20); R.setX(i, R.getX(i) * k); R.setZ(i, R.getZ(i) * k); }
    roll.computeVertexNormals(); put(roll, BOAT.sail, 0.72, 5.0, 0).rotation.x = Math.PI / 2 - 0.09;
    for (const [x, z, a] of [[-0.55, -0.42, 0.06], [-0.5, 0.45, -0.05], [-1.65, 0.02, 0.1]]) { const c = prop('wine_barrel_01', 'barrel', { dust: 0.4 }); c.scale.setScalar(0.92); c.position.set(x, -0.13, z); c.rotation.y = a * 9; boat.add(c); }
  }
  // the platform the helmsman stood on, and his oar trailing astern
  for (const x of [-3.5, -2.5]) for (const z of [-0.55, 0.55]) put(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 7), BOAT.trim, x, 0.6, z);
  put(new THREE.BoxGeometry(1.4, 0.07, 1.4), BOAT.trim, -3, 1.36, 0);
  const oar = new THREE.Group(), shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 6.6, 8), BOAT.trim), blade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 2.0, 0.05), BOAT.trim);
  shaft.castShadow = blade.castShadow = true; blade.position.y = -3.9; oar.add(shaft, blade); oar.position.set(-5.2, 1.0, 0.1); oar.rotation.z = -1.16; boat.add(oar);
}

function buildBoats(world) {
  const M = world.mats;
  for (const [bx, bz, rot, sunk] of [[-30, 36, 0.15, 0], [24, 34, -0.1, 0.3], [70, 38, 0.3, 0]]) {
    const boat = new THREE.Group();
    rabelo(boat, sunk);
    boat.position.set(bx, -2 + 0.5 - sunk, bz);
    boat.rotation.set(sunk * 0.6, rot, sunk * 0.3);
    boat.userData.dynamic = true;    // bobs on the swell — must not be baked into the city
    world.scene.add(boat);
    world.animated.push({
      update: (t) => {
        boat.position.y = -2 + 0.5 - sunk + Math.sin(t * 0.6 + bx) * 0.08;
      },
    });
    (world.stabilisers || (world.stabilisers = [])).push(() => {
      boat.position.y = -2 + 0.5 - sunk;
    });
  }
}

// ------------------------------------------------------------------ Largo (L1)
function buildLargo(world) {

  const M = world.mats;
  // shop rows around the largo
  ruinRow(world, -28, 40, { z: -56.5, faceDir: 1, depth: 9, groundY: 12 }, [[6, 16]]);   // south row (above retaining wall, behind São João mouth)
  ruinRow(world, -28, 40, { z: -89.5, faceDir: -1, depth: 9, groundY: 12 }, [[22, 32]]); // north row with Flores gap
  // the two climbs, walled in by houses that step up with the street
  for (let i = 0; i < 4; i++) {
    const gy = i * 3, z = -21.5 - i * 8.6;
    ruinHouse(world, 2, 7.6, 5, i + 2, { z, depth: 8.6, groundY: gy, faces: 'e' + (i ? '' : 's') });
    ruinHouse(world, 20, 7.6, 5, i + 5, { z, depth: 8.6, groundY: gy, faces: 'w' + (i ? '' : 's') });
  }
  for (let i = 0; i < 3; i++) {
    const gy = 12 + i * 3.2, z = -91 - i * 8.6;
    ruinHouse(world, 18.1, 7.6, 5, i + 1, { z, depth: 8.6, groundY: gy, faces: 'e' });
    ruinHouse(world, 35.9, 7.6, 5, i + 4, { z, depth: 8.6, groundY: gy, faces: 'w' });
  }
  // largo dressing
  world.carWreck(-8, -72, 12, 2.2);
  world.rubblePile(31, -69, 12, 2.6, 1.6, 12);
  world.barricade(-16, -70, 12, 6, 0.9);
  world.grassTufts(-26, 38, -88, -58, 12, 140);
  world.lamp(-2, -70, 12, { broken: true });
  world.lamp(24, -84, 12, { light: true });
  // old pharmacy sign (supply spot flavor)
  const ph = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.85), new THREE.MeshBasicMaterial({ map: signTexture('FARMÁCIA ★', '#8fae8f') }));
  ph.position.set(-12, 15.45, -65.66);
  ph.rotation.y = Math.PI;
  world.scene.add(ph);

  world.locations.largo = new THREE.Vector3(5, 12, -72);
  world.locations.pharmacy = new THREE.Vector3(-12, 12, -66.8);
}

// ------------------------------------------------------------------ São Bento (L2)
function buildSaoBento(world) {
  const M = world.mats;
  const X1 = 50, X2 = 90, Z1 = -148, Z2 = -112, FY = 22, H = 12;
  const wall = M.graniteBig;

  const HOLES = [[64, -128, 2.6], [80, -138, 2.1]];                 // where the roof came in
  buildHall(world, { X1, X2, Z1, Z2, FY, H, holes: HOLES });
  world.gable(X1, X2, Z1, Z2, FY + H, 5.6, { wall, over: 0.8, holes: HOLES });
  // clock gable + sign over the entrance
  world.box(6, 4, 1, wall, X1 + 0.5, FY + H + 1.6, -130, { solid: false });
  const clock = new THREE.Mesh(new THREE.CircleGeometry(1.2, 20), new THREE.MeshStandardMaterial({ color: 0xd8d2c0, roughness: 0.6 }));
  clock.rotation.y = -Math.PI / 2;
  clock.position.set(X1 - 0.02, FY + H + 1.6, -130);
  world.scene.add(clock);
  const sbSign = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.1), new THREE.MeshBasicMaterial({ map: signTexture('SÃO BENTO', '#d8cfae', '#332e26', false) }));
  sbSign.rotation.y = -Math.PI / 2;
  sbSign.position.set(X1 - 0.02, FY + 6.4, -130);
  world.scene.add(sbSign);

  // interior floor finish
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(X2 - X1 - 2, Z2 - Z1 - 2), M.stoneFloor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((X1 + X2) / 2, FY + 0.02, (Z1 + Z2) / 2);
  floor.receiveShadow = true;
  world.scene.add(floor);
  world.walkable(floor);

  // interior dressing: benches, ticket booth, luggage, rubble
  for (const bz of [-142, -136, -124, -118]) {
    world.bench(66, FY, bz, 4.4);
  }
  world.box(6, 3.2, 2.4, M.woodDark, 84, FY + 1.6, -142, { occlude: true }); // ticket booth
  world.crate(2.2, 1.1, 1.4, 57, FY + 0.55, -140);                     // luggage carts
  world.crate(1.6, 0.8, 1.1, 74, FY + 0.4, -132, { turn: 0.35 });
  world.rubblePile(56, -120, FY, 2.4, 1.5, 12);
  world.rubblePile(80, -126, FY, 2.8, 1.7, 12);

  // spore nest growths: pale fungal shelves + faint teal glow
  const fungal = new THREE.MeshStandardMaterial({ color: 0x8a7a58, roughness: 0.62 });
  for (const [fx, fz, fs] of [[62, -146, 1.6], [76, -145, 2.2], [88.5, -134, 1.8], [70, -113.5, 1.4], [52, -128, 1.5]]) {
    for (let b = 0; b < 5; b++) {
      const blob = new THREE.Mesh(new THREE.SphereGeometry(0.3 + rand() * fs * 0.35, 8, 6), fungal);
      // Growths sit on the floor. Scattered up to 2.6m they read as pale stones hanging
      // in mid-air in the middle of the concourse, which is what they looked like.
      blob.position.set(fx + (rand() - 0.5) * fs, FY + 0.12 + rand() * 0.5, fz + (rand() - 0.5) * 1.2);
      blob.scale.y = 0.42;
      blob.castShadow = true;
      world.scene.add(blob);
    }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: world.glowTex, color: 0x9ab87a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.08,
    }));
    glow.scale.set(3.4, 3.4, 1);
    glow.position.set(fx, FY + 1.4, fz);
    world.scene.add(glow);
  }

  // light shafts through the broken roof + dim interior lights
  for (const [sx, sz, r] of [[64, -128, 2.2], [80, -138, 1.6]]) {
    world.shaft(sx, sz, FY, r, H);
    const pool = new THREE.PointLight(0xffe0a8, 7, 16, 2);
    pool.position.set(sx, FY + 3, sz);
    world.scene.add(pool);
    world.addCullableLight(pool);
  }

  world.locations.stationDoor = new THREE.Vector3(48, 22, -130);
  world.locations.stationHall = new THREE.Vector3(68, 22, -130);
  world.locations.stationExit = new THREE.Vector3(65, 22, -114);

  // plaza dressing
  world.carWreck(20, -134, 22, 0.9);
  world.carWreck(4, -122, 22, -0.5);
  world.rubblePile(-10, -140, 22, 3, 2, 14);
  world.grassTufts(-18, 46, -150, -110, 22, 130);
  world.lamp(30, -140, 22, { light: true });
  world.lamp(-6, -128, 22, { broken: true });
  // Plaza north row. The gap is the street to the Mercado do Bolhão: the market's only
  // approach is the corridor at x 7..15 running north to the gate at x=11, and with an
  // unbroken row here that corridor had no mouth — the market, and the whole of stage 3,
  // could not be reached on foot at all. Only teleporting tests could not see it.
  ruinRow(world, -20, 46, { z: -151.5, faceDir: 1, depth: 8, groundY: 22 }, [[5, 18]]);
  world.locations.plaza = new THREE.Vector3(24, 22, -132);
}

// ------------------------------------------------------------------ Sé (L3)
function buildSe(world) {

  const M = world.mats;
  const add = (m) => { world.scene.add(m); return m; };
  const lead = new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.55, metalness: 0.35 });
  const gold = new THREE.MeshStandardMaterial({ color: 0x8a7434, roughness: 0.5, metalness: 0.5 });

  // battlement merlons ringing a rectangle top (the Sé's fortress crown)
  const crenellate = (cx, cz, hx, hz, y, step = 1.5, mh = 1.1) => {
    const mk = (w, d, x, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, mh, d), M.granite);
      m.position.set(x, y + mh / 2, z); m.castShadow = true; add(m);
    };
    for (let x = cx - hx; x <= cx + hx + 0.01; x += step) { mk(step * 0.62, 0.7, x, cz - hz); mk(step * 0.62, 0.7, x, cz + hz); }
    for (let z = cz - hz; z <= cz + hz + 0.01; z += step) { mk(0.7, step * 0.62, cx - hx, z); mk(0.7, step * 0.62, cx + hx, z); }
  };

  // Baroque cupola atop a bell tower: octagonal drum, lead dome, lantern, finial cross
  const cupola = (x, y, z) => {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.7, 3, 8), M.granite);
    drum.position.set(x, y + 1.5, z); drum.castShadow = true; add(drum);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(3.4, 14, 9, 0, Math.PI * 2, 0, Math.PI / 2), lead);
    dome.position.set(x, y + 3, z); dome.castShadow = true; add(dome);
    const lant = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.25, 2.2, 8), M.granite);
    lant.position.set(x, y + 5.6, z); add(lant);
    const ldome = new THREE.Mesh(new THREE.SphereGeometry(1.2, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), lead);
    ldome.position.set(x, y + 6.7, z); add(ldome);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8), gold);
    ball.position.set(x, y + 7.5, z); add(ball);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.8, 6), lead);
    rod.position.set(x, y + 8.4, z); add(rod);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 0.12), lead);
    arm.position.set(x, y + 8.5, z); add(arm);
  };

  // Romanesque wheel/rose window on the west front (faces -x)
  const roseWindow = (xf, y, z, R = 2.7) => {
    const glass = new THREE.Mesh(new THREE.CircleGeometry(R - 0.15, 28), new THREE.MeshStandardMaterial({
      color: 0x24304a, roughness: 0.3, emissive: 0x0e1526, emissiveIntensity: 0.6,
    }));
    glass.rotation.y = -Math.PI / 2; glass.position.set(xf + 0.02, y, z); add(glass);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.28, 8, 28), M.granite);
    ring.rotation.y = Math.PI / 2; ring.position.set(xf + 0.06, y, z); ring.castShadow = true; add(ring);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.3, 10), M.granite);
    hub.rotation.z = Math.PI / 2; hub.position.set(xf + 0.08, y, z); add(hub);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.16, R - 0.4, 0.18), M.granite);
      spoke.position.set(xf + 0.06, y + Math.cos(a) * (R / 2), z + Math.sin(a) * (R / 2));
      spoke.rotation.x = -a; add(spoke);
    }
  };

  // ---- the cathedral, fortress-like granite, facing west (-x)
  const WF = 82;          // west facade plane
  world.box(24, 20, 34, M.graniteBig, 102, 28 + 10, -60, { occlude: true });   // nave (taller)
  crenellate(102, -60, 11.5, 16.5, 28 + 20);                                    // nave battlements
  // steep roof ridge over the nave
  world.gable(91, 113, -76, -44, 28 + 19.6, 4.6, { wall: M.graniteBig, over: 0 });

  world.box(9, 20, 15, M.graniteBig, 86.5, 28 + 10, -60, { occlude: true });    // west front block
  crenellate(86.5, -60, 4, 7, 28 + 20);
  roseWindow(WF, 28 + 12.5, -60);

  for (const tz of [-73, -47]) {                                                 // twin bell towers
    world.box(9.5, 30, 9.5, M.graniteBig, 85.5, 28 + 15, tz, { occlude: true });
    // belfry openings (dark tall arches near the top, on the west face)
    for (const oz of [-1.8, 1.8]) {
      const bell = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 4), M.dark);
      bell.rotation.y = -Math.PI / 2; bell.position.set(80.7, 28 + 24, tz + oz); add(bell);
    }
    // the wall between tower and front: left open it was a slot just wide enough to wedge in
    world.box(8.4, 20, 1.6, M.graniteBig, 86.6, 28 + 9.98, tz < -60 ? -67.9 : -52.1, { occlude: true });
    crenellate(85.5, tz, 4.4, 4.4, 28 + 30);
    cupola(85.5, 28 + 30.5, tz);
  }

  // Nasoni-style portico over the west portal: two columns + arch entablature
  for (const part of ['frame', 'left', 'right']) {                                 // shut for eight years
    const d = prop('large_castle_door', part), K = 1.86;
    d.scale.set(K, K, K); d.rotation.y = -Math.PI / 2;
    const [ox, oy] = part === 'left' ? [-0.99, 1.16] : part === 'right' ? [0.9, 1.16] : [0, 0];
    d.position.set(WF - 0.06, 28.62 + oy * K, -60 + ox * K); add(d);
  }
  const arch = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.4, 6, 12, Math.PI), M.granite);
  arch.rotation.y = Math.PI / 2; arch.position.set(WF + 0.05, 28 + 6, -60); add(arch);
  for (const cz of [-62.4, -57.6]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 6.2, 10), M.granite);
    col.position.set(WF - 1.4, 28 + 3.1, cz); col.castShadow = true; add(col);
    world.physics.addCylinder(WF - 1.4, cz, 0.5, 28, 28 + 6.2);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.5, 1.3), M.granite);
    cap.position.set(WF - 1.4, 28 + 6.4, cz); add(cap);
  }
  const entab = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.8, 6.6), M.granite);
  entab.position.set(WF - 1.4, 28 + 6.9, -60); entab.castShadow = true; add(entab);
  const steps = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.6, 8), M.granite);
  steps.position.set(WF - 2.6, 28 + 0.3, -60); add(steps);
  // two treads up to the portal, stood on rather than walked through
  world.solid(WF - 4.2, WF - 1, 28, 28.6, -64, -56);
  const tread = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 8.8), M.granite);
  tread.position.set(WF - 4.45, 28.15, -60); tread.castShadow = true; tread.receiveShadow = true; add(tread);
  world.solid(WF - 4.7, WF - 4.2, 28, 28.3, -64.4, -55.6);

  // pelourinho — the Manueline twisted column on the terrace
  const twist = new THREE.CylinderGeometry(0.26, 0.34, 5.4, 8, 6);
  const tp = twist.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const yy = tp.getY(i), ang = yy * 0.9;
    const cx = tp.getX(i), cz = tp.getZ(i);
    tp.setX(i, cx * Math.cos(ang) - cz * Math.sin(ang));
    tp.setZ(i, cx * Math.sin(ang) + cz * Math.cos(ang));
  }
  twist.computeVertexNormals();
  const pel = new THREE.Mesh(twist, M.granite);
  pel.position.set(66, 28 + 2.7, -44); pel.castShadow = true; add(pel);
  world.physics.addCylinder(66, -44, 0.36, 28, 33.5);
  const pelCap = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.9, 8), M.granite);
  pelCap.position.set(66, 28 + 5.9, -44); add(pelCap);

  // terrace dressing: scavenger camp remains
  world.barricade(60, -60, 28, 7, 1.2);
  world.barricade(74, -36, 28, 6, -0.4);
  world.carWreck(62, -74, 28, 1.9);
  world.rubblePile(92, -34, 28, 2.6, 1.6, 10);
  world.grassTufts(56, 94, -84, -30, 28, 120);
  // Corvo cover positions — beside the barricades, wreck, rubble, pillar and steps
  world.coverPoints = [
    [60, -63], [63, -57], [74, -33], [71, -39], [62, -71], [65, -77],
    [92, -37], [89, -31], [66, -47], [79.4, -66], [78, -78], [58, -50],
  ].map(([x, z]) => ({ pos: new THREE.Vector3(x, 28, z), taken: false }));
  // campfire (lit — the Corvos were just here)
  const fire = new THREE.PointLight(0xff8038, 16, 14, 1.8);
  fire.position.set(70, 29.1, -56);
  world.scene.add(fire);
  world.addCullableLight(fire, 1);
  world.animated.push({ update: (t) => { fire.intensity = 14 + Math.sin(t * 11) * 2.5 + Math.sin(t * 23) * 1.5; } });
  world.fire(70, 28.16, -56, 1.15);
  for (let i = 0; i < 5; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.1, 6), M.woodDark);
    log.position.set(70 + (rand() - 0.5), 28.15, -56 + (rand() - 0.5));
    log.rotation.set(Math.PI / 2, 0, rand() * Math.PI);
    world.scene.add(log);
  }
  world.solid(69, 71, 28, 28.6, -57, -55);

  // muralha fernandina: crenellated wall along the terrace's south rim, east of the stairs
  for (let wx = 108; wx <= 116; wx += 2.1) {
    world.box(1.8, 1.8, 0.9, M.granite, wx, 29.6, -28.2, { solid: false });
  }

  world.locations.seTerrace = new THREE.Vector3(75, 28, -56);
  world.locations.campfire = new THREE.Vector3(70, 28, -56);
  world.locations.codecalTop = new THREE.Vector3(102, 28, -32);
}

// ------------------------------------------------------------------ Gaia
function buildGaia(world) {

  const M = world.mats;
  const X1 = 40, X2 = 85, Z1 = 122, Z2 = 146, H = 8;
  const wall = M.plaster;
  // cellar lodge with door on the north wall x 58..62
  world.box(58 - X1, H, 0.8, wall, (X1 + 58) / 2, H / 2, Z1, { occlude: true });
  world.box(X2 - 62, H, 0.8, wall, (62 + X2) / 2, H / 2, Z1, { occlude: true });
  world.box(4, H - 3.2, 0.8, wall, 60, 3.2 + (H - 3.2) / 2, Z1, { solid: false, occlude: true });
  world.box(0.8, H, Z2 - Z1, wall, X1, H / 2, (Z1 + Z2) / 2, { occlude: true });
  world.box(0.8, H, Z2 - Z1, wall, X2, H / 2, (Z1 + Z2) / 2, { occlude: true });
  world.box(X2 - X1, H, 0.8, wall, (X1 + X2) / 2, H / 2, Z2, { occlude: true });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(X2 - X1, Z2 - Z1),
    new THREE.MeshStandardMaterial({ map: withSeed(7002, () => woodTexture('#3e3224', 8, 4)),
      emissive: 0x0c0a08, side: THREE.DoubleSide, roughness: 1 }));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set((X1 + X2) / 2, H, (Z1 + Z2) / 2);
  world.scene.add(ceil);
  world.gable(X1 - 0.4, X2 + 0.4, Z1 - 0.4, Z2 + 0.4, H, 4.2, { wall });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.7), new THREE.MeshBasicMaterial({ map: signTexture('CAVES  DO  DOURO', '#d8c9a0', '#4a2018', false) }));
  sign.position.set(70, 5.9, Z1 - 0.06);
  sign.rotation.y = Math.PI;
  world.scene.add(sign);

  // wooden doors ajar
  for (const [side, hx, turn] of [['left', 58.08, -1.75], ['right', 61.92, 1.62]]) {
    const leaf = prop('large_castle_door', side); leaf.scale.setScalar(1.1);
    leaf.position.set(hx, 1.24, Z1 + 0.42); leaf.rotation.y = turn; world.scene.add(leaf);
    world.physics.addBox(hx + Math.cos(turn) * (side === 'left' ? 0.5 : -0.5), Z1 + 0.42 - Math.sin(turn) * (side === 'left' ? 0.5 : -0.5), 0.5, 0.07, 0, 3.05, turn);
  }

  // interior: barrel racks, candlelight, the doctors' camp at the back
  const rackMat = M.woodDark;
  for (const rz of [128, 134, 140]) {
    for (const rx of [46, 54, 70, 78]) {
      if (rz === 134 && (rx === 54 || rx === 70)) continue; // center aisle
      for (const bz of [-0.5, 0.5]) world.box(6, 0.22, 0.24, rackMat, rx, 0.11, rz + bz, { occlude: true });
      const upper = rand() < 0.6; if (upper) rand();
      world.casks(rx, rz, 0.2, 4, upper);
      world.solid(rx - 2.72, rx + 2.72, 0, upper ? 2.5 : 1.44, rz - 0.78, rz + 0.78);
    }
  }
  // doctors' corner: table, cots, medical crates
  world.box(3, 0.9, 1.4, M.wood, 62, 0.45, 143);
  world.box(2, 0.3, 0.9, M.woodDark, 68, 0.15, 142.5);
  world.box(2, 0.3, 0.9, M.woodDark, 71, 0.15, 143.5);
  world.crate(1, 1, 1, 58, 0.5, 143.5, { turn: 0.2 });
  // candles + lanterns
  world.candles(61.2, 0.9, 142.8, 6);
  world.crate(0.8, 0.62, 0.62, 58, 0.31, 131.4); world.candles(58, 0.62, 131.4, 4);
  world.crate(0.8, 0.62, 0.62, 74.6, 0.31, 137, { turn: 0.4 }); world.candles(74.6, 0.62, 137, 5);
  world.crate(0.7, 0.55, 0.6, 66.4, 0.275, 125.4, { turn: -0.3 }); world.candles(66.4, 0.55, 125.4, 4);
  // roof trusses, and the piers they sit on
  for (let x = X1 + 7; x < X2 - 3; x += 7.6) {
    world.box(0.34, 0.42, Z2 - Z1, M.woodDark, x, H - 0.9, (Z1 + Z2) / 2, { solid: false });
    for (const s of [-1, 1]) { const st = world.box(0.2, 0.24, 3.4, M.woodDark, x, H - 1.75, s < 0 ? Z1 + 1.45 : Z2 - 1.45, { solid: false }); st.rotation.x = s * 0.66; world.box(0.9, H - 1.1, 0.45, M.graniteBig, x, (H - 1.1) / 2, s < 0 ? Z1 + 0.6 : Z2 - 0.6); }
  }
  for (let z = Z1 + 3; z < Z2 - 1; z += 3) world.box(X2 - X1, 0.2, 0.2, M.woodDark, (X1 + X2) / 2, H - 0.58, z, { solid: false });

  // Gaia bank dressing
  world.rubblePile(20, 110, 0, 3, 2, 14);
  world.carWreck(96, 112, 0, 0.2);
  world.grassTufts(-40, 130, 102, 146, 0, 200);
  world.lamp(100, 106, 0, { broken: true });
  world.lamp(50, 110, 0, { light: true });
  ruinRow(world, -56, 36, { z: 122.5, faceDir: -1, depth: 9, groundY: 0 });
  ruinRow(world, 90, 136, { z: 122.5, faceDir: -1, depth: 9, groundY: 0, clear: [102, 130] });

  world.locations.gaiaRamp = new THREE.Vector3(116, 0, 118);
  world.locations.cavesDoor = new THREE.Vector3(60, 0, 120);
  world.locations.amelia = new THREE.Vector3(63, 0, 141);
}

// ------------------------------------------------------------------ backdrop

// A crag: straight at the foot, worn back and broken towards the top.
function crag(mat, x, z, w, d, y1, y2) {
  const h = y2 - y1; let g = new THREE.BoxGeometry(w, h, d, Math.round(w / 1.6), Math.round(h / 1.6), Math.round(d / 1.6));
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g);
  const P = g.attributes.position, n = (a, b, c) => Math.sin(a * 0.61 + Math.sin(b * 0.83 + c * 0.4) * 1.7) * 0.5 + Math.sin(b * 1.37 + a * 0.9 + c * 1.1) * 0.3 + Math.sin(c * 1.9 - b * 0.7 + a * 1.6) * 0.2;
  for (let i = 0; i < P.count; i++) {
    const X = P.getX(i), Y = P.getY(i), Z = P.getZ(i), t = (Y + h / 2) / h, k = Math.min(1, t * 5) * (0.5 + 0.5 * n(X, Y, Z)) * 2.6 + t * 1.9 + Math.floor(t * 4 + n(Z, X, 0) * 0.5) * 0.35;
    if (t > 0.99) { P.setY(i, Y - 0.2 - 0.25 * (1 + n(X, 0, Z))); }
    P.setX(i, X - Math.sign(X) * Math.min(k, Math.abs(X)) * Math.min(1, Math.max(0, (Math.abs(X) / (w / 2) - 0.8) * 5)));
    P.setZ(i, Z - Math.sign(Z) * Math.min(k, Math.abs(Z)) * Math.min(1, Math.max(0, (Math.abs(Z) / (d / 2) - 0.8) * 5)));
  }
  g.computeVertexNormals(); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(P.count * 2), 2));
  const m = new THREE.Mesh(g, mat); m.position.set(x, y1 + h / 2, z); m.castShadow = m.receiveShadow = true; return m;
}

function buildBackdrop(world) {
  const M = world.mats;
  // north hillside city rising behind everything
  const hill = new THREE.Mesh(new THREE.PlaneGeometry(520, 160, 1, 1), M.hillside);
  hill.rotation.x = -Math.PI / 2 + 0.3;
  hill.position.set(0, 42, -225);
  world.scene.add(hill);
  for (let k = 0; k < 230; k++) {
    const hx = -230 + rand() * 460, hz = -208 - rand() * 90;
    farHouse(world, hx, hz, 4.5 + rand() * 5, 6 + rand() * 4, (-hz - 158) * 0.30 + 21, 6 + rand() * 9, k * 7.3, 1);
  }

  // Torre dos Clérigos on the west skyline
  const tx = -95, tz = -195;
  const base = (195 - 158) * 0.30 + 22;
  for (let s = 0; s < 5; s++) {
    const w = 7 - s * 0.9;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(w, 11, w), M.graniteBig);
    seg.position.set(tx, base + 5.5 + s * 11, tz);
    world.scene.add(seg);
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 1.2, 0.8, w + 1.2), M.graniteBig);
    cornice.position.set(tx, base + 11 + s * 11, tz);
    world.scene.add(cornice);
  }
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.1, 6, 8), M.graniteBig);
  lantern.position.set(tx, base + 58, tz);
  world.scene.add(lantern);

  // Serra do Pilar: the round church and its monastery, on the rock above the bridge
  world.scene.add(crag(M.hillside, 160, 115, 46, 50, -2, 28));
  const cx = 158, cz = 113, tile = new THREE.MeshStandardMaterial({ color: 0x8a4f38, roughness: 0.86 });
  const ring = (r1, r2, h, y, mat, n = 40) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, n), mat); o.position.set(cx, y + h / 2, cz); world.scene.add(o); return o; };
  ring(9, 9, 11.4, 27, M.graniteBig); ring(9.7, 9.3, 0.7, 38.4, M.granite); ring(9.5, 9.5, 0.16, 40.2, M.granite);
  for (let i = 0; i < 16; i++) {                    // pilasters, a window between each pair, urns over them
    const a = (i / 16) * Math.PI * 2, at = (r, y, d, w, h, t, mat) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), mat); o.position.set(cx + Math.sin(a + d) * r, y, cz + Math.cos(a + d) * r); o.rotation.y = a + d; world.scene.add(o); return o; };
    at(9.05, 32.9, 0, 0.9, 10.7, 0.5, M.granite); at(9.35, 40.9, 0, 0.5, 1.5, 0.5, M.granite);
    if (i % 2) { at(9.0, 35, Math.PI / 16, 1.5, 3.0, 0.16, M.dark); at(9.02, 36.7, Math.PI / 16, 2.1, 0.3, 0.4, M.granite); }
    for (let k = 1; k < 6; k++) at(9.4, 39.65, (k / 6) * Math.PI / 8, 0.22, 1.1, 0.22, M.granite);
  }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(8.5, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), tile);
  dome.position.set(cx, 39.1, cz); world.scene.add(dome);
  ring(1.5, 1.7, 2.6, 47.2, M.granite, 12); ring(0.2, 1.7, 1.5, 49.8, tile, 12); ring(0.07, 0.07, 1.9, 51.2, M.iron, 6);
  const white = [0.74, 0.71, 0.64], wing = (x1, x2, z1, z2, n, faces, seed) => house(world, x1, x2, z1, z2, 28, n, { faces, seed, solid: false, azulejo: false, paint: white });
  wing(144.6, 152, 99.4, 104, 3, 'nw', 5); wing(152, 163, 99.4, 103.6, 3, 'n', 9); wing(163, 176, 99.4, 104.4, 3, 'n', 14); wing(144.6, 148.4, 104, 124, 2, 'w', 21);

  // Gaia hillside behind the caves
  const gHill = new THREE.Mesh(new THREE.PlaneGeometry(520, 120, 1, 1), M.hillside);
  gHill.rotation.x = -Math.PI / 2 - 0.24;
  gHill.position.set(0, 12, 210);
  world.scene.add(gHill);
  for (let k = 0; k < 150; k++) {
    const hx = -230 + rand() * 440, hz = 156 + rand() * 90;
    if (hx > 128 && hx < 190 && hz < 160) continue;
    farHouse(world, hx, hz, 4.5 + rand() * 5, 6 + rand() * 4, (hz - 154) * 0.24, 5 + rand() * 9, k * 11.7, -1);
  }

  // crows circling the towers
  const crows = [];
  const bodyGeo = new THREE.ConeGeometry(0.1, 0.55, 5);
  const wingGeo = new THREE.BoxGeometry(0.95, 0.03, 0.2);
  const crowMat = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.9 });
  for (let g = 0; g < 8; g++) {
    const crow = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, crowMat);
    body.rotation.x = Math.PI / 2;
    crow.add(body);
    const wings = new THREE.Mesh(wingGeo, crowMat);
    crow.add(wings);
    crow.userData.dynamic = true;    // circles overhead — must not be baked into the city
    world.scene.add(crow);
    crows.push({
      crow, wings,
      cx: -40 + rand() * 160, cz: -80 + rand() * 140,
      r: 10 + rand() * 20, h: 30 + rand() * 22,
      speed: 0.2 + rand() * 0.25, phase: rand() * Math.PI * 2,
    });
  }
  // a repeatable pose for pixel baselines
  (world.stabilisers || (world.stabilisers = [])).push(() => {
    for (const b of crows) {
      const a = b.phase;
      b.crow.position.set(b.cx + Math.cos(a) * b.r, b.h, b.cz + Math.sin(a) * b.r);
      b.crow.rotation.y = -a - Math.PI / 2;
      b.wings.rotation.z = 0;
    }
  });
  world.animated.push({
    update: (t) => {
      for (const b of crows) {
        const a = t * b.speed + b.phase;
        b.crow.position.set(b.cx + Math.cos(a) * b.r, b.h + Math.sin(t * 0.7 + b.phase) * 2, b.cz + Math.sin(a) * b.r);
        b.crow.rotation.y = -a - Math.PI / 2;
        b.wings.rotation.z = Math.sin(t * 6 + b.phase) * 0.5;
      }
    },
  });
}

// ------------------------------------------------------------------ Mercado do Bolhão (L2b)
// Porto's market: a walled rectangle of stalls around an open courtyard, with galleries on
// the upper floor. Survivors turned it into a trading post before it fell — so it is dense
// cover to sneak through, and the richest scavenging in the city.
function buildBolhao(world) {
  const M = world.mats;
  const FY = 22;          // courtyard floor
  const GY = 25.6;        // upper gallery walkway
  const X1 = -12, X2 = 38, Z1 = -198, Z2 = -164;

  // ---- gate: an iron arch over the Sá da Bandeira entrance
  world.box(3, 6.2, 1.4, M.graniteBig, 5.2, FY + 3.1, -164.6, { occlude: true });
  world.box(3, 6.2, 1.4, M.graniteBig, 16.8, FY + 3.1, -164.6, { occlude: true });
  world.box(14, 1.5, 1.4, M.graniteBig, 11, FY + 7, -164.6, { solid: false });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.4),
    new THREE.MeshBasicMaterial({ map: signTexture('MERCADO DO BOLHÃO', '#d8cfae', '#2a251d', true), transparent: true }));
  sign.position.set(11, FY + 7, -163.8);
  world.scene.add(sign);

  // ---- upper galleries: a U around the north half (walkable — you can move above the
  //      infected and drop into the courtyard), reached by a stair at each arm's south end.
  const GN = Z1 + 6;        // -192: where the north gallery meets the two arms
  const GS = -178;          // arms run down to here; the stairs start below this
  //      north gallery (full width)
  world.floorPlane(X1 + 1, X2 - 1, Z1 + 1, GN, GY, M.stoneFloor);
  world.solid(X1 + 1, X2 - 1, GY - 0.4, GY, Z1 + 1, GN);
  //      west + east arms
  world.floorPlane(X1 + 1, X1 + 6, GN, GS, GY, M.stoneFloor);
  world.solid(X1 + 1, X1 + 6, GY - 0.4, GY, GN, GS);
  world.floorPlane(X2 - 6, X2 - 1, GN, GS, GY, M.stoneFloor);
  world.solid(X2 - 6, X2 - 1, GY - 0.4, GY, GN, GS);

  // ---- a stair at the foot of each arm, rising north from the courtyard to the gallery.
  //      rampQuad needs z1 < z2 for CCW winding (ground rays ignore backfaces), so the
  //      north/high edge is passed first.
  world.rampQuad(X1 + 1, X1 + 6, GS, -170, GY, GY, FY, FY, M.granite, 3);
  world.rampQuad(X2 - 6, X2 - 1, GS, -170, GY, GY, FY, FY, M.granite, 3);
  //      stepped mass beneath each stair so its underside is never open air
  world.stepUnderfill(X1 + 1, X1 + 6, -170, GS, FY, GY);
  world.stepUnderfill(X2 - 6, X2 - 1, -170, GS, FY, GY);

  // gallery railings (waist-high iron) on the courtyard-facing edges
  for (const [w, h, d, x, y, z] of [
    [X2 - X1 - 2, 1.0, 0.16, (X1 + X2) / 2, GY + 0.5, GN],
    [0.16, 1.0, GN - GS, X1 + 6, GY + 0.5, (GN + GS) / 2],
    [0.16, 1.0, GN - GS, X2 - 6, GY + 0.5, (GN + GS) / 2],
  ]) world.box(w, h, d, M.iron, x, y, z, { solid: false });

  // gallery undersides + support columns — their tops sit 1cm under the floor planes:
  // at exactly GY the two faces fought and the whole north gallery flickered
  world.box(X2 - X1 - 2, 0.5, 5, M.granite, (X1 + X2) / 2, GY - 0.26, Z1 + 3.5, { solid: false });
  world.box(5, 0.5, GN - GS, M.granite, X1 + 3.5, GY - 0.26, (GN + GS) / 2, { solid: false });
  world.box(5, 0.5, GN - GS, M.granite, X2 - 3.5, GY - 0.26, (GN + GS) / 2, { solid: false });
  // columns sit under the gallery arms only — never in the stair runs, which must stay clear
  for (const [cx, cz] of [[X1 + 6, GN], [X2 - 6, GN], [X1 + 6, GS - 2], [X2 - 6, GS - 2]]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, GY - FY - 0.1, 14), M.iron);
    col.position.set(cx, FY + (GY - FY) / 2 - 0.05, cz);
    col.castShadow = true;
    world.scene.add(col);
    world.solid(cx - 0.3, cx + 0.3, FY, GY, cz - 0.3, cz + 0.3);
  }

  // ---- corrugated iron roof over the galleries, mostly collapsed over the courtyard
  for (const [w, d, x, z, tilt] of [
    [X2 - X1, 7, (X1 + X2) / 2, Z1 + 3.5, 0.16],
    [7, 20, X1 + 3.5, -180, 0],
    [7, 20, X2 - 3.5, -180, 0],
  ]) {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, d), M.metalWide);
    roof.position.set(x, FY + 8.6, z);
    roof.rotation.x = tilt;
    roof.castShadow = true;
    world.scene.add(roof);
  }
  // a fallen roof panel leaning into the courtyard
  const fallen = new THREE.Mesh(new THREE.BoxGeometry(9, 0.25, 6), M.metal);
  fallen.position.set(20, FY + 2.2, -178);
  fallen.rotation.set(0.35, 0.4, -0.9);
  fallen.castShadow = true;
  world.scene.add(fallen);
  world.solid(17, 23, FY, FY + 4, -181, -175);

  // ---- the stalls: rows of granite counters with wooden canopies. This is the cover maze.
  const stallRows = [
    { z: -172, xs: [0, 6, 12, 18, 24] },
    { z: -179, xs: [2, 8, 14, 20, 26] },
    { z: -186, xs: [0, 6, 12, 18, 24] },
    { z: -193, xs: [4, 10, 16, 22, 28] },
  ];
  for (const row of stallRows) {
    for (const x of row.xs) {
      world.box(4.2, 1.1, 2.2, M.granite, x, FY + 0.55, row.z, { occlude: false });          // counter
      world.box(4.4, 0.14, 2.6, M.woodDark, x, FY + 2.6, row.z, { solid: false });           // canopy
      for (const sx of [-1.9, 1.9]) {                                                        // canopy posts
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.5, 6), M.iron);
        post.position.set(x + sx, FY + 1.3, row.z + 1.1);
        world.scene.add(post);
      }
      if (rand() < 0.45) {                                                                   // crates on top
        { const u = (rand() - 0.5) * 2; world.crate(0.8, 0.5, 0.6, x + u, FY + 1.35, row.z, { solid: false, turn: u * 0.3 }); }
      }
      if (rand() < 0.3) world.rubblePile(x + (rand() - 0.5) * 3, row.z + 2.6, FY, 1.3, 0.8, 7);
    }
  }

  // ---- dressing: produce crates, a scale, hanging hooks, moss, ash, ivy on the walls
  for (let i = 0; i < 18; i++) {
    let cx = X1 + 3 + rand() * (X2 - X1 - 6), cz = Z1 + 3 + rand() * (Z2 - Z1 - 6);
    const s = 0.55 + rand() * 0.5;
    // pushed back against the nearest wall, out of the way of anyone running
    const near = [cx - X1, X2 - cx, cz - Z1], w = near.indexOf(Math.min(...near));
    if (w === 0) cx = X1 + 1.15 + s / 2; else if (w === 1) cx = X2 - 1.15 - s / 2; else cz = Z1 + 1.15 + s / 2;
    const dark = rand() < 0.5; if (!world.insideSolid(cx, FY + 0.3, cz)) world.crate(s, s * 0.8, s, cx, FY + s * 0.4, cz, { dark, turn: i * 0.7 });
  }
  world.grassTufts(X1 + 2, X2 - 2, Z1 + 2, Z2 - 2, FY, 90);
  for (const [ix, iz, rot] of [[X1 + 1.4, -180, Math.PI / 2], [X2 - 1.4, -186, -Math.PI / 2], [12, Z1 + 1.4, 0]]) {
    world.ivyPatch(ix, FY + 3.4, iz, 3.2, 5.4, rot);
  }
  world.lamp(2, -168, FY, { light: true });
  world.lamp(30, -194, FY, { broken: true });
  world.lamp(30, -170, FY, { light: true });
  world.lamp(4, -190, FY, { light: true });

  // daylight falling through the holes in the gallery roof — the market reads as a lit
  // space rather than a black box, and the shafts pick out the stall rows
  for (const [sx, sz, r] of [[16, -176, 2.6], [26, -188, 2.0], [6, -182, 2.2]]) {
    world.shaft(sx, sz, FY, r, 10);
    const pool = new THREE.PointLight(0xffe0a8, 7, 17, 2);
    pool.position.set(sx, FY + 3.2, sz);
    world.scene.add(pool);
    world.addCullableLight(pool, 1);   // keep the market readable while you are inside it
  }

  // a dead trader's brazier, still smouldering in the north-west corner
  const brazier = new THREE.PointLight(0xff8038, 13, 13, 1.9);
  brazier.position.set(X1 + 4, FY + 1.4, Z1 + 9);
  world.scene.add(brazier);
  world.addCullableLight(brazier, 1);
  world.animated.push({ update: (t) => { brazier.intensity = 11 + Math.sin(t * 10.3) * 2.2 + Math.sin(t * 21) * 1.2; } });
  world.fire(X1 + 4, FY + 0.66, Z1 + 9, 1.0);
  world.box(1.3, 0.7, 1.3, M.rust, X1 + 4, FY + 0.35, Z1 + 9, { solid: false });

  world.locations.bolhaoGate = new THREE.Vector3(11, FY, -166);
  world.locations.bolhaoHall = new THREE.Vector3(14, FY, -181);
  world.locations.bolhaoGallery = new THREE.Vector3(X1 + 3.5, GY, -181);
}

export function buildDistricts(world) {
  // Terrain meshes exist but have never been rendered, so their world matrices are still
  // stale — every ground raycast during the build would miss. Flush them once up front.
  world.scene.updateMatrixWorld(true);
  buildRibeira(world);
  buildLargo(world);
  buildSaoBento(world);
  buildBolhao(world);
  buildSe(world);
  buildGaia(world);
  buildBackdrop(world);
  dressStreets(world);
  putOutBags(world);
  world.mesher.build(world.scene);
}

// Rubbish gathers where a wall stops it: look for a clear spot with a wall close on one
// side and room to walk past on the other.
function putOutBags(world) {
  let r = 4021; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  for (const [x1, x2, z1, z2, y, want] of [[-100, 40, 6, 24, 0, 6], [-24, 38, -88, -58, 12, 5], [-16, 44, -150, -112, 22, 5], [0, 32, -198, -164, 22, 3], [-30, 38, 104, 140, 0, 3]]) {
    for (let tries = 0, put = 0; tries < 900 && put < want; tries++) {
      const x = x1 + rnd() * (x2 - x1), z = z1 + rnd() * (z2 - z1), g = world.groundAt(x, z, y + 2);
      if (g === null || Math.abs(g - y) > 0.3 || world.insideSolid(x, g + 0.4, z)) continue;
      const wall = (dx, dz, d) => world.insideSolid(x + dx * d, g + 1.7, z + dz * d);
      const side = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dz]) => wall(dx, dz, 0.75) && !wall(dx, dz, 0.55));
      if (!side) continue;
      let room = true;
      for (let d = 0.6; d <= 3.4; d += 0.4) if (wall(-side[0], -side[1], d) || world.insideSolid(x - side[0] * d, g + 0.4, z - side[1] * d)) room = false;
      for (const d of [-0.8, 0.8]) if (world.insideSolid(x + side[1] * d, g + 0.4, z + side[0] * d)) room = false;
      if (!room || Object.values(world.locations).some((l) => l && Math.hypot(l.x - x, l.z - z) < 3.5)) continue;
      world.bags(x, z, g, 3 + Math.floor(rnd() * 4)); put++;
    }
  }
}

// Street dressing runs last, once every district has registered its solids — otherwise
// puddles and debris get scattered into walls that do not exist yet.
function dressStreets(world) {
  world.scene.updateMatrixWorld(true);
  // Ribeira quay
  world.kerb(-110, -60, 12.6, 0, 'x');
  world.kerb(-44, 96, 12.6, 0, 'x');
  world.puddles(-108, 94, 14, 29, 0, 26);
  world.debrisScatter(-108, 94, 13.5, 29, 0, 46);
  world.puddles(-18, 30, -17, 9, 0, 10);
  world.debrisScatter(-18, 30, -17, 9, 0, 20);
  // Largo de São Domingos
  world.kerb(-28, 5.8, -66.3, 12, 'x');      // broken where Rua de São João comes up
  world.kerb(16.2, 38, -66.3, 12, 'x');
  world.puddles(-28, 38, -88, -58, 12, 16);
  world.debrisScatter(-28, 38, -88, -58, 12, 30);
  // Praça de Almeida Garrett
  world.puddles(-16, 44, -150, -114, 22, 16);
  world.debrisScatter(-16, 44, -150, -114, 22, 30);
  // Terreiro da Sé
  world.puddles(58, 112, -82, -32, 28, 14);
  world.debrisScatter(58, 112, -82, -32, 28, 28);
  // Mercado do Bolhão courtyard
  world.puddles(-8, 34, -194, -167, 22, 10);
  world.debrisScatter(-8, 34, -194, -167, 22, 22);
  // Gaia bank
  world.puddles(20, 120, 104, 144, 0, 14);
  world.debrisScatter(20, 120, 104, 144, 0, 26);
}
