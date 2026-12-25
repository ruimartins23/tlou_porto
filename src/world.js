// CINZA — world core: terrain, sky, water, bridge, shared helpers.
//
// Vertical Porto, compressed but geographically honest (meters):
//   L0  y=0   Cais da Ribeira + Praça da Ribeira          z in [-20, 30]
//   —   ramp  Rua de São João (x 6..16)                   z -58 → -18, y 0 → 12
//   L1  y=12  Largo de São Domingos                       z in [-90, -56]
//   —   ramp  Rua das Flores (x 22..32)                   z -118 → -88, y 12 → 22
//   L2  y=22  Praça Almeida Garrett + São Bento station   z in [-152, -112]
//   —   ramp  alley (x 60..70)                            z -112 → -84, y 22 → 28
//   L3  y=28  Terreiro da Sé                              z in [-84, -28]
//   —   Escadas do Codeçal: two flights + landing down to the bridge (y 6)
//   Bridge deck y=6, x 108..124, z 12..104 over the Douro (water y=-2, z 30..100)
//   Gaia bank y=0, z in [100, 148]
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { azulejoMuralTexture, ivyTexture, azulejoTexture, grassBladeTexture, rand, resetSeed, withSeed } from './textures.js';
import { surface, corrugated } from './engine/materials.js';
import { Mesher } from './engine/mesher.js';
import { makeWater } from './engine/water.js';
import { makeAsh, makeParticles } from './engine/motes.js';
import { prop, brokenBlock, rubbleBed, dock, lightShaft, flame } from './engine/props.js';
import { Physics, BODY, SHOT, SIGHT, ALL } from './engine/physics.js';

export const WATER_Y = -2;

function glowSpriteTexture(rCol = 255, gCol = 200, bCol = 120) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, `rgba(${rCol},${gCol},${bCol},0.9)`);
  g.addColorStop(0.4, `rgba(${rCol},${gCol},${bCol},0.32)`);
  g.addColorStop(1, `rgba(${rCol},${gCol},${bCol},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class World {
  constructor(scene, time) {
    this.time = time;                       // seconds, on the graphics card
    resetSeed(20260717);
    this.scene = scene;
    this.physics = new Physics();
    this.solids = this.physics.colliders;   // bounds of everything solid, as plain x1..z2 boxes
    this.walkables = [];
    this.occluders = [];
    this.mesher = new Mesher();             // houses are written straight into merged buffers
    this.animated = [];
    this.locations = {};
    // Perf: every extra visible point light costs CPU (light uniforms are re-uploaded
    // per material per frame). We register them all and keep only the nearest few live.
    this.maxLiveLights = 5;
    this._lightTmp = new THREE.Vector3();
    // shared geometry/material caches — cuts thousands of unique GPU objects
    this._geoCache = new Map();
    this._matCache = new Map();
    this.glowTex = glowSpriteTexture();
    this.emberTex = glowSpriteTexture(255, 150, 70);
    this.ivyTex = ivyTexture();

    // Texture generators draw from the same seeded stream as world layout, so building
    // them here used to mean that editing a texture reshuffled the city. Isolated: the
    // materials get their own reproducible randomness and hand the stream back untouched.
    this.mats = withSeed(90210, () => ({
      // ground: squared granite setts on the quay and the squares, older rounded stone on the climbs
      cobble: surface({ scan: 'stone_tiles_03', size: 3.2, wet: 0.95, moss: 0.35, bump: 1.25, tint: '#c9c6c0' }),
      cobbleSmall: surface({ scan: 'stone_tiles_03', size: 2.7, wet: 0.8, moss: 0.4, bump: 1.25, tint: '#cfcabf' }),
      cobbleStreet: surface({ scan: 'cobblestone_square', size: 2.6, wet: 0.45, moss: 0.4, bump: 1.2, tint: '#c4c0b8' }),
      stoneFloor: surface({ scan: 'large_grey_tiles', size: 3, wet: 0.45, vary: 0.3, tint: '#c8c0b2' }),
      // granite: fine-grained for anything carved, coursed blocks for anything built
      granite: surface({ scan: 'white_plaster_02', size: 2.2, name: 'granite', tint: '#8f897d', speckle: 0.55, grime: 0.5, moss: 0.3, wet: 0.2, bump: 1.4, gray: 0.6 }),
      graniteBig: surface({ scan: 'medieval_blocks_03', size: 3.4, moss: 0.45, grime: 0.6, wet: 0.3, tint: '#d3cabb', bump: 1.2 }),
      retaining: surface({ scan: 'stone_wall_04', size: 3.6, moss: 0.6, grime: 0.5, wet: 0.3, bump: 1.2 }),
      roof: surface({ scan: 'clay_roof_tiles_02', size: 2.4, roof: true, moss: 0.35, vary: 0.4, bump: 1.3 }),
      wood: surface({ scan: 'weathered_planks', size: 1.7, vary: 0.35 }),
      woodDark: surface({ scan: 'wood_planks_grey', size: 1.9, vary: 0.35, tint: '#8d7a63' }),
      iron: surface({ scan: 'rusty_metal_04', size: 2.1, name: 'iron', metal: 0.75, rough: 0.82, tint: '#6d7276', gray: 0.75 }),
      rust: surface({ scan: 'rusty_metal_04', size: 1.8, metal: 0.4, tint: '#c4a48c' }),
      dark: new THREE.MeshStandardMaterial({ color: 0x0c0b0a, roughness: 0.95 }),
      plaster: surface({ scan: 'white_plaster_02', size: 2.8, name: 'plaster', tint: '#cfc4ad', grime: 0.8, under: { scan: 'stone_wall_04', size: 2.6, amount: 0.36 } }),
      leaves: new THREE.MeshStandardMaterial({ color: 0x2e4224, roughness: 1 }),
      grass: new THREE.MeshStandardMaterial({ color: 0x4d5c33, roughness: 1 }),
      mural: new THREE.MeshStandardMaterial({ map: azulejoMuralTexture(), roughness: 0.22 }),
      azulejo: new THREE.MeshStandardMaterial({ map: azulejoTexture(3, 3), roughness: 0.22 }),
      hillside: surface({ scan: 'mossy_rock', size: 5, vary: 0.45, moss: 0.3 }),
      earth: surface({ scan: 'rock_ground_02', size: 3.5, moss: 0.35, wet: 0.35 }),
      rubble: surface({ scan: 'concrete_debris', size: 3 }),
      masonry: surface({ scan: 'white_plaster_02', size: 1.9, name: 'masonry', tint: '#a3957d', speckle: 0.7, moss: 0.5, bump: 1.7, gray: 0.35, vary: 0.45 }),
      rubbleRock: surface({ scan: 'medieval_blocks_03', size: 2.9, name: 'rock', moss: 0.35, tint: '#cbc4b8' }),
      metal: corrugated({}),
      metalWide: corrugated({ size: 3.1 }),
    }));

    this.buildLightRig();
    this.buildLights();
    this.buildTerrain();
    this.buildWater();
    this.buildBridge();
    this.buildAsh();
    this.buildParticles();
  }

  // ------------------------------------------------------------- helpers
  // An axis-aligned block of something. `bound` is the same with nothing to see there:
  // it stops people at the edge of the world without stopping bullets in mid-air.
  solid(x1, x2, y1, y2, z1, z2, mask = ALL) {
    return this.physics.addBox((x1 + x2) / 2, (z1 + z2) / 2, (x2 - x1) / 2, (z2 - z1) / 2, y1, y2, 0, mask);
  }

  bound(x1, x2, y1, y2, z1, z2) { return this.solid(x1, x2, y1, y2, z1, z2, BODY); }

  // A mesh the player walks on: drawn, and the same triangles registered as ground.
  walkable(mesh) {
    this.walkables.push(mesh);
    this.physics.addFloor(mesh);
    return mesh;
  }

  // One shared unit cube, scaled per instance — instead of a fresh BoxGeometry each time.
  unitBox() {
    if (!this._unitBox) this._unitBox = new THREE.BoxGeometry(1, 1, 1);
    return this._unitBox;
  }

  // Cached material factory: identical params return the very same material, so Three.js
  // uploads its light uniforms once per frame instead of once per copy.
  mat(key, make) {
    let m = this._matCache.get(key);
    if (!m) { m = make(); this._matCache.set(key, m); }
    return m;
  }

  // ---- light rig -----------------------------------------------------------------
  // Three.js bakes the light count into every shader, so ANY change to how many lights
  // are visible recompiles every material in the scene — a hard hitch. So the scene owns
  // a fixed pool of point lights that is always visible, and each frame we re-point the
  // slots at whichever registered sources are nearest. Constant count, zero recompiles.
  buildLightRig() {
    this.lightSources = [];
    this.lightSlots = [];
    for (let i = 0; i < this.maxLiveLights; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 15, 2);
      l.visible = true;              // ALWAYS visible — never toggle this
      this.scene.add(l);
      this.lightSlots.push(l);
    }
    // one extra slot reserved for gunfire, so a muzzle flash never changes the count
    this.flashSlot = new THREE.PointLight(0xffb060, 0, 14, 2);
    this.flashSlot.visible = true;
    this.scene.add(this.flashSlot);
    this.flashT = 0;
  }

  // Register a light as a *source*. The light object itself is detached from rendering;
  // existing flicker code can keep writing to its .intensity and the rig will pick it up.
  addCullableLight(light, priority = 0) {
    light.layers.enable(1);   // the weapon in hand renders on layer 1 and wants this light too
    light.visible = false;                 // never rendered directly
    light.userData.priority = priority;
    this.lightSources.push(light);
    return light;
  }

  removeCullableLight(light) {
    const i = this.lightSources.indexOf(light);
    if (i >= 0) this.lightSources.splice(i, 1);
  }

  // Fire a muzzle flash from the shared slot (any number of guns, always one light).
  flashAt(worldPos, intensity = 26, color = 0xffb060) {
    this.flashSlot.position.copy(worldPos);
    this.flashSlot.color.setHex(color);
    this.flashSlot.intensity = intensity;
    this.flashT = 0.06;
  }

  updateLights(camPos, dt = 0.016) {
    // muzzle flash decay (intensity only — the light itself stays visible)
    if (this.flashT > 0) {
      this.flashT -= dt;
      this.flashSlot.intensity = Math.max(0, this.flashSlot.intensity - dt * 420);
      if (this.flashT <= 0) this.flashSlot.intensity = 0;
    }

    const src = this.lightSources;
    for (let i = 0; i < src.length; i++) {
      const l = src[i];
      l.getWorldPosition(this._lightTmp);
      l.userData._d = this._lightTmp.distanceTo(camPos) - l.userData.priority * 40;
      l.userData._wx = this._lightTmp.x; l.userData._wy = this._lightTmp.y; l.userData._wz = this._lightTmp.z;
    }
    // nearest-N selection (small N, so a partial selection sort beats a full sort)
    const slots = this.lightSlots;
    const picked = this._picked || (this._picked = []);
    picked.length = 0;
    for (let n = 0; n < slots.length; n++) {
      let best = null, bestD = Infinity;
      for (let i = 0; i < src.length; i++) {
        const l = src[i];
        if (picked.indexOf(l) >= 0) continue;
        if (l.userData._d < bestD) { bestD = l.userData._d; best = l; }
      }
      if (!best) break;
      picked.push(best);
    }
    for (let n = 0; n < slots.length; n++) {
      const slot = slots[n], s = picked[n];
      if (!s) { slot.intensity = 0; continue; }
      slot.position.set(s.userData._wx, s.userData._wy, s.userData._wz);
      slot.color.copy(s.color);
      slot.distance = s.distance;
      slot.decay = s.decay;
      // fade a source out as it leaves its useful radius, so slots swap without a visible pop
      const d = s.userData._d + s.userData.priority * 40;
      const fade = Math.max(0, Math.min(1, (s.distance + 16 - d) / 8));
      slot.intensity = s.intensity * fade;
    }
  }

  box(w, h, d, mat, x, y, z, { shadow = true, solid = true, occlude = false } = {}) {
    const m = new THREE.Mesh(this.unitBox(), mat);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    if (shadow) { m.castShadow = true; m.receiveShadow = true; }
    this.scene.add(m);
    if (solid) this.solid(x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2);
    else if (occlude) this.solid(x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2, SHOT | SIGHT);
    if (occlude) this.occluders.push(m);
    return m;
  }

  // Walkable quad, corner heights hA(x1,z1) hB(x2,z1) hC(x2,z2) hD(x1,z2).
  // CCW winding seen from above (ground raycasts ignore backfaces).
  rampQuad(x1, x2, z1, z2, hA, hB, hC, hD, mat, uvScale = 4) {
    const g = new THREE.BufferGeometry();
    const verts = new Float32Array([
      x1, hA, z1,  x2, hC, z2,  x2, hB, z1,
      x1, hA, z1,  x1, hD, z2,  x2, hC, z2,
    ]);
    const u = uvScale;
    const uvs = new Float32Array([0, 0, u, u, u, 0, 0, 0, 0, u, u, u]);
    g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    this.scene.add(m);
    this.rampBody(x1, x2, z1, z2, hA, hD, mat);
    return this.walkable(m);
  }

  // What is under a ramp. The surface alone is a sheet: where a floor runs in beneath it
  // you could walk under the street from the side, off the end of that floor, and fall.
  rampBody(x1, x2, z1, z2, h1, h2, mat) {
    const rise = Math.abs(h2 - h1), low = Math.min(h1, h2);
    if (rise < 0.5) return;
    const n = Math.ceil(rise / 0.12);
    for (let i = 0; i < n; i++) {
      const a = h1 + ((h2 - h1) * i) / n, b = h1 + ((h2 - h1) * (i + 1)) / n;
      const za = z1 + ((z2 - z1) * i) / n, zb = z1 + ((z2 - z1) * (i + 1)) / n;
      this.physics.addBox((x1 + x2) / 2, (za + zb) / 2, (x2 - x1) / 2, (zb - za) / 2, low - 1, Math.min(a, b) - 0.005);
    }
    // and its two flanks, seen wherever the ramp stands clear of a wall
    const v = [], uv = [];
    const tri = (x, p, q, r) => { for (const [z, y] of [p, q, r]) { v.push(x, y, z); uv.push(z / 3, y / 3); } };
    const f = low - 0.02, A = [z1, h1], B = [z2, h2], C = [z2, f], D = [z1, f];
    tri(x1 + 0.01, A, D, C); tri(x1 + 0.01, A, C, B);        // faces -x
    tri(x2 - 0.01, A, C, D); tri(x2 - 0.01, A, B, C);        // faces +x
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true; m.receiveShadow = true;
    this.scene.add(m);
  }

  floorPlane(x1, x2, z1, z2, y, mat, uv = null) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
    m.receiveShadow = true;
    this.scene.add(m);
    return this.walkable(m);
  }

  // shared ground query for player, enemies, follower, projectiles
  groundAt(x, z, fromY) {
    return this.physics.floorAt(x, z, fromY + 0.1);
  }

  // The floor for a body whose feet are at y. groundAt from eight metres up returns the
  // first surface the ray meets, which under the Bolhão gallery or the bridge deck is the
  // gallery, not the street — an infected below it snapped up onto the walkway and
  // fought the player from five metres overhead. Take the highest floor no more than a
  // step above the feet; only when every floor is above them (the body has slipped
  // under the world) take the lowest one to climb back out.
  // A floor just overhead (under 1.6m) with the feet clearly below it is the body
  // sunk into that floor — the Flores ramp at running speed — and it climbs back out.
  // A floor further overhead is a different storey and is ignored.
  groundNear(x, z, y, stepUp = 0.6, reach = 8) {
    const floors = this.physics.floorsAt(x, z, this._floors || (this._floors = []));
    let above = null, below = null;
    for (const f of floors) {
      if (f > y + reach) continue;
      if (f <= y + stepUp) { below = f; break; }
      above = f;           // lowest floor over the feet so far
    }
    if (below === null) return above;
    if (above !== null && above - y < 1.6 && y - below > 0.3) return above;
    return below;
  }

  ivyPatch(x, y, z, w, h, rotY, depthOffset = 0.06) {
    if (!this._ivyMat) this._ivyMat = new THREE.MeshStandardMaterial({ map: this.ivyTex, alphaTest: 0.5, roughness: 1, side: THREE.DoubleSide });
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      this._ivyMat
    );
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    m.translateZ(depthOffset);
    this.scene.add(m);
    return m;
  }

  // is this point inside a wall/building volume?
  insideSolid(x, y, z) { return this.physics.inside(x, y, z); }

  // Shove a point out of anything it is buried in. Used so a hand-placed pickup or
  // patrol point can never end up sealed inside a wall.
  pushOutOfSolids(x, y, z, margin = 0.55) {
    const b = { x, z, y: y - 0.05, r: margin, h: 0.1, step: 0, nx: 0, nz: 0 };
    for (let i = 0; i < 6 && this.physics.resolve(b); i++) { /* until it stands clear */ }
    if (!this.insideSolid(b.x, y, b.z)) return { x: b.x, z: b.z };
    // wedged between overlapping blocks: look outward for the nearest open spot
    for (let r = 0.5; r < 8; r += 0.5) {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + r;
        const nx = x + Math.cos(a) * r, nz = z + Math.sin(a) * r;
        if (!this.physics.blocked(nx, nz, y - 0.05, margin, 0.1, 0)) return { x: nx, z: nz };
      }
    }
    return { x: b.x, z: b.z };
  }

  // pick a spot in the rect that is clear of geometry and actually has floor under it
  // Can a player actually stand here? Solids are tested at body height, not at a prop's
  // own height — a note can sit in a gap under a beam that the player's chest cannot
  // enter, which leaves it visible, glowing, and impossible to pick up.
  standable(x, z, groundY) {
    return !this.insideSolid(x, groundY + 0.9, z) && !this.insideSolid(x, groundY + 1.6, z);
  }

  // Nearest spot the player can stand, searched outward in rings. Returns null when
  // nothing within maxR works, so the caller can decide rather than silently accept it.
  nearestStandable(x, y, z, maxR = 3.2) {
    if (this.standable(x, z, y)) return { x, y, z, moved: 0 };
    for (let r = 0.45; r <= maxR; r += 0.35) {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + r;        // rotate each ring so samples stagger
        const nx = x + Math.cos(a) * r, nz = z + Math.sin(a) * r;
        const gh = this.groundAt(nx, nz, y + 3);
        if (gh === null || Math.abs(gh - y) > 2.2) continue;
        if (this.standable(nx, nz, gh)) return { x: nx, y: gh, z: nz, moved: r };
      }
    }
    return null;
  }

  freeSpot(x1, x2, z1, z2, y, tries = 12) {
    for (let i = 0; i < tries; i++) {
      const x = x1 + rand() * (x2 - x1), z = z1 + rand() * (z2 - z1);
      if (this.insideSolid(x, y + 0.4, z)) continue;
      const g = this.groundAt(x, z, y + 2.5);
      if (g === null || Math.abs(g - y) > 0.35) continue;
      return { x, z };
    }
    return null;
  }

  // ---- street dressing ------------------------------------------------------------
  // A tiled plane reads as flat no matter how good the tile is. What sells a street is
  // what has collected ON it: standing water that catches the sky, kerbs that cut a
  // shadow line, and eight years of debris drifted into the joints.
  puddles(x1, x2, z1, z2, y, count = 10) {
    // Rain stands where the ground is low: that is in the ground's own material now. The
    // draw stays so the scatter that follows lands where it always has.
    for (let i = 0; i < count; i++) if (this.freeSpot(x1, x2, z1, z2, y)) { rand(); rand(); rand(); }
  }

  // flat scatter: broken roof tile, splintered board, torn paper, drifted grit
  debrisScatter(x1, x2, z1, z2, y, count = 24) {
    const mats = [this.mats.roof, this.mats.woodDark, this.mats.rubbleRock, this.mats.dark];
    for (let i = 0; i < count; i++) {
      const mat = mats[Math.floor(rand() * mats.length)];
      const spot = this.freeSpot(x1, x2, z1, z2, y);
      if (!spot) continue;
      const w = 0.18 + rand() * 0.55, d = 0.14 + rand() * 0.5;
      const m = new THREE.Mesh(this.unitBox(), mat);
      m.scale.set(w, 0.05 + rand() * 0.07, d);
      m.position.set(spot.x, y + 0.03, spot.z);
      m.rotation.y = rand() * Math.PI;
      m.rotation.z = (rand() - 0.5) * 0.12;
      m.castShadow = true; m.receiveShadow = true;
      this.scene.add(m);
    }
  }

  // granite kerb: a raised edge between pavement and road, running along z at fixed x
  // (axis 'x' runs along x at fixed z)
  kerb(a1, a2, fixed, y, axis = 'x', h = 0.16) {
    const len = a2 - a1;
    const m = new THREE.Mesh(this.unitBox(), this.mats.granite);
    if (axis === 'x') { m.scale.set(len, h, 0.42); m.position.set((a1 + a2) / 2, y + h / 2, fixed); }
    else { m.scale.set(0.42, h, len); m.position.set(fixed, y + h / 2, (a1 + a2) / 2); }
    m.castShadow = true; m.receiveShadow = true;
    this.scene.add(m);
    const e = m.scale;
    this.physics.addBox(m.position.x, m.position.z, e.x / 2, e.z / 2, y, y + h);
  }

  lamp(x, z, groundY, { light = false, broken = false } = {}) {
    const K = 1.2, post = prop('street_lamp_01', 'lamp', { dust: 0.2 });
    post.scale.setScalar(K);
    post.position.set(x, groundY - (broken ? 0.05 : 0), z);
    post.rotation.set(0, (x * 1.7 + z) % 3, broken ? 0.13 : 0, 'ZYX');
    this.scene.add(post);
    this.physics.addCylinder(x, z, 0.17, groundY, groundY + 4.6, BODY | SHOT);
    if (!broken && light) {
      const top = groundY + 3.3 * K;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(5.2, 3.0, 1.2) }));
      bulb.scale.y = 1.7;
      bulb.position.set(x, top, z);
      this.scene.add(bulb);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.32,
      }));
      glow.scale.set(1.0, 1.0, 1);
      glow.position.set(x, top, z);
      this.scene.add(glow);
      const pl = new THREE.PointLight(0xffb86b, 12, 15, 1.8);
      pl.position.set(x, top, z);
      this.scene.add(pl);
      this.addCullableLight(pl);
      this.animated.push({ update: (t) => { pl.intensity = 11 + Math.sin(t * 13.7) * 1.2 + Math.sin(t * 7.3) * 0.8; } });
    }
  }

  // A grounded debris mound: every rock sits ON the floor (base layer) or nestled on
  // the rocks below (cap layer). Height comes from stacking, never from floating a rock
  // in mid-air — so no rock ever hovers over a gap.
  rubblePile(x, z, groundY, radius = 2.2, height = 1.4, count = 12) {
    const grp = new THREE.Group();
    let n = Math.abs(Math.round(x * 13 + z * 7));
    const place = (rr, y, s) => {
      const a = rand() * Math.PI * 2, i = n++;
      // mostly blocks out of the walls, lying roughly flat; now and then a mossed boulder
      const rock = i % 6 === 5
        ? prop('rock_moss_set_01', 'rock' + (1 + i % 5), { moss: 0.5 })
        : new THREE.Mesh(brokenBlock(i % 7), i % 3 ? this.mats.granite : this.mats.masonry);
      rock.position.set(x + Math.cos(a) * rr, y, z + Math.sin(a) * rr);
      const tx = rand() * 3, ty = rand() * 3, tz = rand() * 3;
      rock.rotation.set((tx - 1.5) * 0.36, ty * 2.1, (tz - 1.5) * 0.36);
      rock.scale.setScalar(i % 6 === 5 ? s * 0.72 : s);
      rock.castShadow = true;
      rock.receiveShadow = true;
      grp.add(rock);
      // each rock is its own obstacle, so the edge of the heap is where it looks to be
      this.physics.addCylinder(rock.position.x, rock.position.z, s * 0.86, groundY - 0.1, y + s * 0.66);
    };
    // base layer — grounded rocks across the whole footprint (bigger toward the centre)
    for (let i = 0; i < count; i++) {
      const rr = Math.sqrt(rand()) * radius;                 // uniform over the disc
      const centrality = 1 - rr / radius;
      const s = 0.34 + (0.4 + centrality * 0.8) * rand() * radius * 0.4;
      place(rr, groundY + s * 0.3, s * 0.72);                 // sunk a little into what fell with it
    }
    // cap layer — a few larger rocks near the centre, resting on the mound (supported, not floating)
    const caps = Math.max(2, Math.round(count / 4));
    for (let i = 0; i < caps; i++) {
      const rr = rand() * radius * 0.42;                      // stay over the dense centre
      const s = 0.4 + rand() * radius * 0.2;
      place(rr, groundY + Math.min(height, s * 0.7 + 0.2), s);
    }
    // and what broke off them, scattered round the edge
    let q = n * 31 + 7; const rnd = () => ((q = (q * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < count * 2; i++) {
      const a = rnd() * 6.283, d = radius * (0.45 + rnd() * 0.75), k = 0.07 + rnd() * rnd() * 0.17;
      const bit = new THREE.Mesh(brokenBlock(i % 7, true), i % 4 === 1 ? this.mats.roof : i % 3 ? this.mats.masonry : this.mats.granite);
      bit.position.set(x + Math.cos(a) * d, groundY + k * 0.45, z + Math.sin(a) * d); bit.rotation.set(rnd() * 0.6, rnd() * 6, rnd() * 0.6); bit.scale.setScalar(k);
      bit.castShadow = bit.receiveShadow = true; grp.add(bit);
    }
    const bed = new THREE.Mesh(rubbleBed(radius * 1.12, 0.2, n), this.mats.rubble);
    bed.position.set(x, groundY + 0.015, z);
    bed.receiveShadow = true;
    grp.add(bed);
    this.scene.add(grp);
    return grp;
  }

  carWreck(x, z, groundY, rotY = 0) {
    const covers = ['#ffffff', '#c9b79a', '#8fa3a0', '#d0a48c', '#a9ad9b'];
    const car = prop('covered_car', 'car', { paint: covers[Math.abs(Math.round(x + z)) % covers.length], dust: 0.75 });
    const grp = new THREE.Group();
    car.rotation.y = Math.PI / 2;
    car.position.y = -0.03;                                   // the tyres went flat years ago
    grp.add(car);
    grp.position.set(x, groundY, z);
    grp.rotation.y = rotY;
    this.scene.add(grp);
    // turned with the car: the body, then the roof set in from its ends
    this.physics.addBox(x, z, 2.16, 0.88, groundY, groundY + 0.95, rotY);
    this.physics.addBox(x, z, 1.15, 0.74, groundY + 0.9, groundY + 1.36, rotY);
    this.occluders.push(car);
    return grp;
  }

  // Rubbish put out for a collection that never came.
  bags(x, z, y, n = 4) {
    let r = Math.abs(Math.round(x * 31 + z * 17)) + 3; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) {
      const b = prop('trashbag', 'bag', { dust: 0.55 }), k = 0.85 + rnd() * 0.5, a = i * 2.3 + rnd(), d = i ? 0.34 + rnd() * 0.16 : 0;
      b.position.set(x + Math.cos(a) * d, y - 0.02 + (i > 3 ? 0.36 : 0), z + Math.sin(a) * d);
      b.rotation.set((rnd() - 0.5) * 0.3, rnd() * 6, (rnd() - 0.5) * 0.3); b.scale.setScalar(k);
      this.scene.add(b);
    }
    this.physics.addCylinder(x, z, n > 2 ? 0.62 : 0.4, y, y + 0.5);
  }

  // A row of casks on their sides, heads to the aisle, and a second row lying in its hollows.
  casks(x, z, y, n, upper) {
    const K = 1.72, R = 0.36 * K, lay = (cx, cy, i) => {
      const b = prop('wine_barrel_01', 'barrel', { dust: 0.6 });
      b.scale.setScalar(K); b.rotation.set(Math.PI / 2, 0, 0); b.rotation.order = 'XYZ';
      const hold = new THREE.Group(); hold.add(b); b.position.set(0, 0, -0.437 * K);
      hold.position.set(cx, cy, z); hold.rotation.z = (i * 2.39) % 6.28;
      this.scene.add(hold);
    }, gap = R * 2 + 0.1, x0 = x - gap * (n - 1) / 2, lift = Math.sqrt(4 * R * R - gap * gap / 4);
    for (let i = 0; i < n; i++) lay(x0 + i * gap, y + R, i + Math.round(x));
    if (upper) for (let i = 0; i < n - 1; i++) if ((i + Math.round(x + z)) % 4 !== 3) lay(x0 + (i + 0.5) * gap, y + R + lift, i + 5);
  }

  // A few stubs of candle in their own wax, lit.
  candles(x, y, z, n = 4, { power = 8, reach = 11, priority = 0 } = {}) {
    const wax = this._wax ??= new THREE.MeshStandardMaterial({ color: 0xcdbb95, roughness: 0.55, emissive: 0x5a2c0c, emissiveIntensity: 0.5 });
    for (let i = 0; i < n; i++) {
      const h = 0.07 + ((i * 37) % 11) * 0.011, a = i * 2.4, d = i ? 0.08 + (i % 3) * 0.02 : 0, cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d;
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.024, h, 10), wax); c.position.set(cx, y + h / 2, cz); this.scene.add(c);
      const f = flame(0.075, 0.13, i + x); f.position.set(cx, y + h, cz); this.scene.add(f);
    }
    const pl = new THREE.PointLight(0xffa050, power, reach, 2); pl.position.set(x, y + 0.42, z);
    this.scene.add(pl); this.addCullableLight(pl, priority);
    this.animated.push({ update: (t) => { pl.intensity = power * (0.94 + Math.sin(t * 12 + x) * 0.09 + Math.sin(t * 27.3 + z) * 0.05); } });
  }

  // A fire big enough to stand round.
  fire(x, y, z, k = 1) { for (let i = 0; i < 4; i++) { const f = flame((0.75 - i * 0.09) * k, (1.05 - i * 0.16) * k, i * 1.7 + x); f.position.set(x + Math.cos(i * 2.2) * 0.17 * k * (i ? 1 : 0), y, z + Math.sin(i * 2.2) * 0.17 * k * (i ? 1 : 0)); this.scene.add(f); } }

  // A nailed-up crate: boards inside a frame, a brace across two sides.
  crate(w, h, d, x, y, z, { solid = true, turn = 0, dark = false } = {}) {
    const g = new THREE.Group(), T = 0.028, B = Math.min(0.1, w * 0.13), A = dark ? this.mats.wood : this.mats.woodDark, F = dark ? this.mats.woodDark : this.mats.wood;
    const put = (a, b, c, u, v, q, mat = F, rz = 0) => { const m = new THREE.Mesh(this.unitBox(), mat); m.scale.set(a, b, c); m.position.set(u, v, q); m.rotation.z = rz; m.castShadow = m.receiveShadow = true; g.add(m); };
    const rows = Math.max(3, Math.round(h / 0.17)), bh = h / rows;
    for (let i = 0; i < rows; i++) { const v = -h / 2 + (i + 0.5) * bh; for (const s of [-1, 1]) { put(w - T * 2, bh - 0.012, T, 0, v, s * (d / 2 - T * 1.5), A); put(T, bh - 0.012, d - T * 4, s * (w / 2 - T * 1.5), v, 0, A); } }
    const n = Math.max(3, Math.round(w / 0.17)); for (let i = 0; i < n; i++) put(w / n - 0.012, T, d - T * 2, -w / 2 + (i + 0.5) * w / n, h / 2 - T * 1.5, 0, A);
    for (const s of [-1, 1]) for (const q of [-1, 1]) { put(B, h, T, s * (w - B) / 2, 0, q * (d - T) / 2); put(w - B * 2, B, T, 0, s * (h - B) / 2, q * (d - T) / 2); put(T, h, B, s * (w - T) / 2, 0, q * (d - B) / 2 - q * T); put(T, B, d - B * 2, s * (w - T) / 2, q * (h - B) / 2, 0); }
    const len = Math.hypot(w - B * 2, h - B * 2); for (const q of [-1, 1]) put(len, B * 0.9, T * 0.8, 0, 0, q * (d - T) / 2, F, q * Math.atan2(h - B * 2, w - B * 2));
    g.position.set(x, y, z); g.rotation.y = turn; this.scene.add(g);
    if (solid) this.physics.addBox(x, z, w / 2, d / 2, y - h / 2, y + h / 2, turn);
    return g;
  }

  // A slatted waiting-room bench along x, its back to -z.
  bench(x, y, z, w) {
    const put = (a, b, c, u, v, q, mat = this.mats.wood, rx = 0) => { const m = new THREE.Mesh(this.unitBox(), mat); m.scale.set(a, b, c); m.position.set(x + u, y + v, z + q); m.rotation.x = rx; m.castShadow = m.receiveShadow = true; this.scene.add(m); };
    for (let i = 0; i < 5; i++) put(w, 0.035, 0.085, 0, 0.46, -0.21 + i * 0.105);
    for (let i = 0; i < 5; i++) put(w, 0.085, 0.032, 0, 0.60 + i * 0.105, -0.29 - i * 0.022, this.mats.wood, -0.2);
    for (const u of [-w / 2 + 0.12, -w / 6, w / 6, w / 2 - 0.12]) { put(0.05, 0.46, 0.05, u, 0.23, 0.22, this.mats.iron); put(0.05, 1.1, 0.05, u, 0.55, -0.33, this.mats.iron, -0.12); put(0.05, 0.05, 0.56, u, 0.43, -0.03, this.mats.iron); put(0.05, 0.05, 0.44, u, 0.66, 0.0, this.mats.iron); }
    this.solid(x - w / 2, x + w / 2, y, y + 0.5, z - 0.35, z + 0.27); this.solid(x - w / 2, x + w / 2, y, y + 1.1, z - 0.42, z - 0.27);
  }

  // Dusty light under a hole in a roof.
  shaft(x, z, y, r, h) { const s = lightShaft(r, h); s.position.set(x, y + h / 2, z); this.scene.add(s); return s; }

  // A pitched roof with its ridge along x or z, closed by a gable of `wall` at each end.
  gable(x1, x2, z1, z2, y, rise, { axis = 'x', over = 0.7, wall = this.mats.plaster, inset = 0, holes = null } = {}) {
    const alongX = axis === 'x', L = alongX ? x2 - x1 : z2 - z1, half = (alongX ? z2 - z1 : x2 - x1) / 2;
    const grp = new THREE.Group(), slope = rise / half, a = Math.atan(slope), run = (half + over) / Math.cos(a), T = 0.24;
    for (const s of [-1, 1]) {
      // whole, or in patches with the ones over a hole left out
      const nx = holes ? Math.round((L + over * 2) / 1.6) : 1, nz = holes ? Math.round(run / 1.6) : 1, w = (L + over * 2) / nx, d = run / nz;
      for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
        const lx = -L / 2 - over + (i + 0.5) * w, along = (k + 0.5) * d, lz = s * along * Math.cos(a);
        const X = (x1 + x2) / 2 + (alongX ? lx : lz), Z = (z1 + z2) / 2 + (alongX ? lz : -lx);
        if (holes?.some(([hx, hz, r]) => Math.hypot(X - hx, Z - hz) < r + 0.5 + Math.sin(i * 5.1 + k * 3.7) * 0.5)) continue;
        const slab = new THREE.Mesh(new THREE.BoxGeometry(w, T, d), this.mats.roof);
        slab.position.set(lx, rise - along * Math.sin(a) + T / 2, lz);
        slab.rotation.x = s * a;
        slab.castShadow = slab.receiveShadow = true;
        grp.add(slab);
      }
    }
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, L + over * 2, 10), this.mats.roof);
    cap.rotation.z = Math.PI / 2; cap.position.y = rise + T * 0.8; cap.castShadow = true; grp.add(cap);
    const tri = new THREE.Shape(); tri.moveTo(-half, 0); tri.lineTo(half, 0); tri.lineTo(0, rise); tri.closePath();
    for (const s of [-1, 1]) {
      const end = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 0.5, bevelEnabled: false }).translate(0, 0, -0.25).rotateY(Math.PI / 2), wall);
      end.position.x = s * (L / 2 - 0.25 - inset); end.castShadow = end.receiveShadow = true; grp.add(end);
    }
    if (!alongX) grp.rotation.y = Math.PI / 2;
    grp.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
    this.scene.add(grp);
    return grp;
  }

  barricade(x, z, groundY, width, rotY = 0) {
    const grp = new THREE.Group();
    for (let i = 0; i < Math.ceil(width / 0.5); i++) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2 + rand() * 0.9, 0.08), this.mats.wood);
      plank.position.set(-width / 2 + i * 0.5, 1.1 + rand() * 0.3, (rand() - 0.5) * 0.15);
      plank.rotation.z = (rand() - 0.5) * 0.2;
      plank.castShadow = true;
      grp.add(plank);
    }
    const cross = new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, 0.25, 0.1), this.mats.woodDark);
    cross.position.set(0, 1.5, 0.12);
    cross.rotation.z = 0.06;
    grp.add(cross);
    grp.position.set(x, groundY, z);
    grp.rotation.y = rotY;
    this.scene.add(grp);
    this.physics.addBox(x, z, width / 2 + 0.2, 0.16, groundY, groundY + 2.4, rotY);
    return grp;
  }

  // Weeds through the cobbles: cross-billboard tufts with an alpha grass texture.
  grassTufts(x1, x2, z1, z2, y, count) {
    if (!this._grassGeo) {
      // two crossed quads, pivot at the base (y from 0..1)
      const quad = (rot) => {
        const g = new THREE.PlaneGeometry(0.6, 0.55);
        g.translate(0, 0.275, 0);
        g.rotateY(rot);
        return g;
      };
      this._grassGeo = mergeGeometries([quad(0), quad(Math.PI / 2)]);
      this._grassMat = new THREE.MeshStandardMaterial({
        map: grassBladeTexture(), transparent: true, alphaTest: 0.35,
        side: THREE.DoubleSide, roughness: 1, depthWrite: true,
      });
    }
    const inst = new THREE.InstancedMesh(this._grassGeo, this._grassMat, count);
    inst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    for (let i = 0; i < count; i++) {
      dummy.position.set(x1 + rand() * (x2 - x1), y, z1 + rand() * (z2 - z1));
      dummy.rotation.y = rand() * Math.PI;
      const s = 0.55 + rand() * 0.9;
      dummy.scale.set(s, 0.6 + rand() * 0.9, s);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      // vary each tuft between mossy green and dry straw
      const dry = rand();
      col.setRGB(0.28 + dry * 0.28, 0.34 + dry * 0.14, 0.16 + dry * 0.06);
      inst.setColorAt(i, col);
    }
    inst.instanceColor.needsUpdate = true;
    this.scene.add(inst);
    // and broad-leaved dock among it, where there is a little more soil
    const D = dock(), n = Math.max(3, Math.round(count / 4)), leaves = new THREE.InstancedMesh(D.g, D.m, n);
    leaves.receiveShadow = true;
    let r = Math.abs(Math.round(x1 * 11 + z1 * 5)) + 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) {
      dummy.position.set(x1 + rnd() * (x2 - x1), y, z1 + rnd() * (z2 - z1));
      dummy.rotation.y = rnd() * 6.28; dummy.scale.setScalar(0.6 + rnd() * 0.8); dummy.updateMatrix();
      if (this.insideSolid(dummy.position.x, y + 0.3, dummy.position.z)) dummy.matrix.makeScale(0, 0, 0);
      leaves.setMatrixAt(i, dummy.matrix);
    }
    this.scene.add(leaves);
    return inst;
  }

  // ------------------------------------------------------------- light
  buildLights() {
    // The skylight comes from the captured sky, measured against how much of it each point
    // can see. What is left to place is the sun: low, over the mouth of the river.
    const sun = new THREE.DirectionalLight(0xffc387, 6.2);
    this.sunDir = new THREE.Vector3(160, -76, -95).normalize();       // the way the light travels
    this.toSun = this.sunDir.clone().negate();
    sun.position.copy(this.toSun).multiplyScalar(150);
    this.scene.add(sun, sun.target);
    this.sun = sun;
  }

  // ------------------------------------------------------------- terrain
  buildTerrain() {
    const M = this.mats;

    // L0 — quay + praça
    this.floorPlane(-115, 100, -20, 30, 0, M.cobble);
    // quay stone edge along the water — its top stands 3cm proud of the cobbles: level
    // with them, the 0.4m where it overlapped the floor plane flickered along the whole
    // river front, a line between the mooring posts that never sat still
    this.box(215, 1.6, 1.6, M.granite, -7, -0.77, 30.4, { solid: false });
    // the ends of the quay
    this.rim(-113.7, -19, -113.7, 29.6, 0, { h: 1.6 });
    this.rim(97.7, 3, 97.7, 29.6, 0, { h: 1.6 });
    // mooring posts
    const postGeo = new THREE.CylinderGeometry(0.22, 0.28, 0.9, 8);
    for (let x = -100; x <= 90; x += 12) {
      const p = new THREE.Mesh(postGeo, this.mats.dark);
      p.position.set(x, 0.45, 29.3);
      p.castShadow = true;
      this.scene.add(p);
      this.physics.addCylinder(x, 29.3, 0.27, 0, 0.9);
    }

    // Rua de São João — ramp up, stepped granite underfill below
    this.rampQuad(6, 16, -58, -18, 12, 12, 0, 0, M.cobbleStreet, 11);
    this.stepUnderfill(6, 16, -18, -58, 0, 12);

    // L1 — Largo de São Domingos. The street comes up through a notch in the floor: laid
    // over the top of the ramp, the square put a ledge across the last two metres of it.
    this.floorPlane(-30, 6, -90, -56, 12, M.cobbleSmall);
    this.floorPlane(16, 40, -90, -56, 12, M.cobbleSmall);
    this.floorPlane(6, 16, -90, -58, 12, M.cobbleSmall);
    // retaining wall south of largo — split around the São João street mouth (x 6..16)
    this.box(35.6, 13, 1.2, M.graniteBig, -12.2, 5.46, -55.6, { solid: true, occlude: true });
    this.box(23.6, 13, 1.2, M.graniteBig, 28.2, 5.46, -55.6, { solid: true, occlude: true });
    // hillside mass between L0 and L1, split around the São João corridor (x 6..16)
    this.rampQuadVisual(-30, 1, -55, -21, 12, 12, 0, 0, M.hillside);
    this.rampQuadVisual(21, 40, -55, -21, 12, 12, 0, 0, M.hillside);
    // west and east sides of the square look out over the drop
    this.rim(-29.7, -90, -29.7, -56, 12);
    this.rim(39.7, -90, 39.7, -56, 12);

    // Rua das Flores — ramp to L2
    this.rampQuad(22, 32, -118, -88, 22, 22, 12, 12, M.cobbleStreet, 9);
    this.stepUnderfill(22, 32, -88, -118, 12, 22);
    // largo north edge walls beside the Flores street mouth
    this.bound(-30, 22, 10, 26, -92, -90);
    this.bound(32, 44, 10, 26, -92, -90);

    // L2 — Praça Almeida Garrett + station floor. Open where Rua das Flores arrives:
    // carried straight across, this floor ran over the top ten metres of the ramp, so
    // you climbed a street with a square over your head and popped up through it.
    this.floorPlane(-20, 22, -152, -108, 22, M.cobbleSmall);
    this.floorPlane(32, 92, -152, -108, 22, M.cobbleSmall);
    this.floorPlane(22, 32, -152, -118, 22, M.cobbleSmall);
    // and railed off down both sides of that opening
    this.rim(21.75, -118, 21.75, -108, 22);
    this.rim(32.25, -118, 32.25, -108, 22);
    // The praça floor runs 8m south of its retaining walls, which ended in an unfenced
    // 22m drop. A square sitting above a street has a parapet along the edge; this is it,
    // open where the ramp comes up (x 22..32) and where the Sé alley does (x 60..70).
    this.rim(-20, -108.4, 21.5, -108.4, 22);
    this.rim(32.5, -108.4, 60, -108.4, 22);
    this.rim(70, -108.4, 92, -108.4, 22);
    this.rim(-19.7, -152, -19.7, -108.4, 22);
    this.rim(46.5, -151.7, 92, -151.7, 22, { h: 1.5 });
    this.rim(91.7, -151.7, 91.7, -108.4, 22, { h: 1.5 });
    // south retaining walls with the Flores mouth open at x 22..32
    this.box(42, 11, 1.2, M.graniteBig, 1, 16.4, -115.6, { solid: true, occlude: true });
    this.box(58, 11, 1.2, M.graniteBig, 63, 16.4, -117.0, { solid: true, occlude: true });
    // plaza east edge
    this.bound(92, 96, 18, 40, -156, -104);

    // L2b — Rua de Sá da Bandeira, running north off the praça to the market gate
    this.floorPlane(6, 16, -164, -152, 22, M.cobbleStreet, 3);
    this.bound(3.6, 6, 21, 38, -165, -152);    // street west flank
    this.bound(16, 18.4, 21, 38, -165, -152);  // street east flank

    // L2b — Mercado do Bolhão floor (the market quarter)
    this.floorPlane(-12, 38, -198, -164, 22, M.cobbleSmall);
    // outer market walls — south face split around the gate (x 6..16)
    this.box(18, 9, 1.2, M.graniteBig, -3, 26.5, -164.6, { solid: true, occlude: true });
    this.box(22, 9, 1.2, M.graniteBig, 27, 26.5, -164.6, { solid: true, occlude: true });
    this.box(50, 9, 1.2, M.graniteBig, 13, 26.5, -197.4, { solid: true, occlude: true });   // north
    this.box(1.2, 9, 12, M.graniteBig, -11.4, 26.5, -191.5, { solid: true, occlude: true }); // west, upper
    this.box(1.2, 9, 20.5, M.graniteBig, -11.4, 26.5, -175.3, { solid: true, occlude: true }); // west, lower
    this.box(1.2, 9, 34, M.graniteBig, 37.4, 26.5, -181, { solid: true, occlude: true });    // east
    // keep the player inside the quarter
    this.bound(-16, -11, 20, 40, -199, -164);
    this.bound(37, 42, 20, 40, -199, -164);
    this.bound(-16, 42, 20, 40, -201, -197);

    // Alley to the Sé — climbs south from the station's flank. The climb finishes at
    // z=-86 and the last three metres are a flat landing: the Sé terrace floor starts at
    // 28 around z=-85.5, so a ramp still climbing there met it as a 0.43m lip.
    this.rampQuad(60, 70, -112, -86, 22, 22, 28, 28, M.cobbleStreet, 8);
    this.rampQuad(60, 70, -86.5, -83, 28, 28, 28, 28, M.cobbleStreet, 8);
    this.stepUnderfill(60, 70, -112, -84, 22, 28);

    // L3 — Terreiro da Sé
    this.floorPlane(55, 60, -86, -28, 28, M.cobbleSmall);           // round the landing, not over it
    this.floorPlane(60, 70, -83, -28, 28, M.cobbleSmall);
    this.floorPlane(70, 118, -86, -28, 28, M.cobbleSmall);
    // the terrace is a bastion: a parapet on every open side
    this.rim(55, -85.7, 60, -85.7, 28);
    this.rim(70, -85.7, 114, -85.7, 28);
    this.rim(55.3, -85.7, 55.3, -28, 28);
    this.rim(113.7, -85.7, 113.7, -77, 28);
    this.rim(113.7, -43, 113.7, -28, 28);
    this.bound(55, 60, 26, 44, -88, -86);
    this.bound(70, 118, 26, 44, -88, -86);

    // Escadas do Codeçal: flight 1 (south), landing, flight 2 (south to bridge)
    this.rampQuad(96, 108, -28, -6, 28, 28, 16, 16, M.granite, 6);
    this.floorPlane(96, 126, -6, 0, 16, M.granite);
    this.rampQuad(108, 126, 0, 12, 16, 16, 6, 6, M.granite, 6);
    // muralha masses under/around the stairs
    this.box(30, 26, 34, M.graniteBig, 111, 0.5, -14, { solid: false, shadow: false });
    this.box(18, 14, 12, M.graniteBig, 117, -1.02, 6, { solid: false, shadow: false });   // 2cm under the deck: same-height tops fought
    // Sé terrace south parapet, open at the stairs (x 96..108)
    this.rim(55, -28.2, 95.7, -28.2, 28);
    this.rim(108.3, -28.2, 114, -28.2, 28);
    this.bound(55, 96, 27.8, 40, -28, -27.6);
    this.bound(108, 118, 27.8, 40, -28, -27.6);
    // the stairs get parapets that go down with them
    this.slopeWall(95.8, -28, 28, -6, 16);
    this.slopeWall(108.2, -28, 28, -6, 16);
    this.bound(95, 95.9, 15, 34, -30, 0);
    this.bound(108.1, 109, 18, 34, -28, -6.4);
    // landing: wall along the north edge east of flight 1's exit, plus outer lips
    this.rim(108.4, -6.2, 126, -6.2, 16);
    this.rim(95.8, -6, 95.8, 0, 16);
    this.rim(96, -0.2, 107.8, -0.2, 16);
    this.rim(125.8, -6, 125.8, 0, 16);
    this.bound(108.5, 126, 16, 26, -6.9, -6.2);
    this.bound(96, 107.8, 14, 26, -0.2, 0.5);
    this.bound(125.9, 126.8, 5, 26, -6, 14);
    // flight 2 side parapets + catch at the deck entry sliver (x 124..126)
    this.slopeWall(107.8, 0, 16, 12, 6);
    this.slopeWall(125.8, 0, 16, 12, 6);
    this.bound(107, 107.8, 5, 26, 0, 12);
    this.solid(124, 126.8, 5, 7.4, 11.4, 14);

    // Gaia bank
    this.floorPlane(-60, 140, 100, 150, 0, M.cobble);
    this.box(200, 1.6, 1.6, M.granite, 40, -0.77, 100.6, { solid: false });
    this.rim(-57.7, 101, -57.7, 147.7, 0, { h: 1.6 });
    this.rim(137.7, 101, 137.7, 147.7, 0, { h: 1.6 });
    this.rim(-57.7, 147.7, 40, 147.7, 0, { h: 2.4 });
    this.rim(85, 147.7, 137.7, 147.7, 0, { h: 2.4 });

    // praça north edge walls beside the São João street mouth (x 6..16)
    this.bound(-115, 6, -1, 26, -21, -19);
    this.bound(16, 100, -1, 26, -21, -19);

    // ---- SOLID HILLSIDE under every terrace so the city never floats.
    // Porto is one continuous rock hill; each terrace is the top of a retaining
    // mass. Fill the volume below each platform (leaving the street corridors open).
    const T = 0.12;
    // under L1 Largo (y12) — split around the Rua de São João corridor (x 6..16)
    this.hillMass(-31, 5.9, -91, -54, 12 - T);
    this.hillMass(16.1, 41, -91, -54, 12 - T);
    this.hillMass(5.9, 16.1, -87.9, -58, 12 - T);      // the middle, north of the ramp top
    // under L2 Praça/São Bento (y22) — split around the Flores ramp (x22..32)
    // and the Sé alley (x60..70)
    this.hillMass(-21, 21.84, -153, -108, 22 - T);
    this.hillMass(32.16, 60, -153, -108, 22 - T);
    this.hillMass(70, 93, -153, -108, 22 - T);
    this.hillMass(22, 32, -153, -118, 22 - T);   // north of the Flores ramp top
    // the hill the Rua das Flores houses are built against
    this.hillMass(-21, 14, -108, -90, 22 - T);
    this.hillMass(40, 60, -108, -90, 22 - T);
    this.hillMass(70, 93, -108, -88, 22 - T);
    // under the Sá da Bandeira street + the Bolhão market quarter
    this.hillMass(3.6, 18.4, -165, -152, 22 - T);
    this.hillMass(-16, 42, -199, -164, 22 - T);
    this.hillMass(60, 70, -153, -112, 22 - T);   // north of the Sé-alley ramp foot
    // under L3 Terreiro da Sé (y28) — carries the cathedral
    this.hillMass(52, 119, -86, -28.2, 28 - T);

    // sea walls / play bounds (invisible, but each one now stands behind a rim)
    this.bound(-118, -113.9, -4, 40, -60, 40);   // west
    this.bound(97.9, 102, -4, 14, -20, 32);      // east end of quay (below codeçal massif)
    this.bound(-64, 140, -4, 30, 147.9, 152);    // south behind Gaia
    this.bound(-62, -57.9, -4, 30, 96, 152);     // west end Gaia
    this.bound(137.9, 142, -4, 30, 96, 152);     // east end Gaia
    // north behind São Bento plaza — split around the Sá da Bandeira street mouth (x 6..16)
    this.bound(-24, 6, 8, 40, -156, -152);
    this.bound(16, 96, 8, 40, -156, -152);
    this.bound(-34, -29.9, 8, 26, -94, -52);     // west of largo
    this.bound(39.9, 44, 8, 26, -94, -52);       // east of largo
    this.bound(-24, -19.9, 16, 36, -156, -104);  // west of plaza
    this.bound(113.9, 120, 24, 44, -90, -24);    // east of Sé terrace
    this.bound(51, 55.1, 24, 44, -88, -26);      // west edge of Sé terrace
  }

  // A granite parapet along a drop. Every edge of the playable city used to be an
  // invisible wall in open air; a rim is the same wall with a reason to be there.
  rim(x1, z1, x2, z2, y, { h = 1.05, t = 0.45, mat = this.mats.granite } = {}) {
    const alongX = Math.abs(x2 - x1) >= Math.abs(z2 - z1);
    const len = alongX ? Math.abs(x2 - x1) : Math.abs(z2 - z1);
    const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
    this.box(alongX ? len : t, h + 0.1, alongX ? t : len, mat, cx, y + h / 2 - 0.05, cz);
    // the coping stone, a hand's width proud on both faces
    this.box(alongX ? len + 0.1 : t + 0.16, 0.14, alongX ? t + 0.16 : len + 0.1, mat, cx, y + h + 0.05, cz, { solid: false });
  }

  // The same thing beside a stair or a steep street: vertical sides, a top that follows
  // the slope. `yA`/`yB` are the ground heights at each end.
  slopeWall(x, zA, yA, zB, yB, { h = 1.0, t = 0.45, below = 0.6, mat = this.mats.granite } = {}) {
    const a = x - t / 2, b = x + t / 2;
    const p = [
      [a, yA - below, zA], [b, yA - below, zA], [b, yA + h, zA], [a, yA + h, zA],
      [a, yB - below, zB], [b, yB - below, zB], [b, yB + h, zB], [a, yB + h, zB],
    ];
    // zA < zB is assumed; faces wound outward
    const quads = [[1, 0, 3, 2], [4, 5, 6, 7], [0, 4, 7, 3], [5, 1, 2, 6], [3, 7, 6, 2]];
    const v = [], uv = [];
    for (const [i, j, k, l] of quads) {
      for (const n of [i, j, k, i, k, l]) { v.push(...p[n]); uv.push(0, 0); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true; m.receiveShadow = true;
    this.scene.add(m);
    const n = Math.max(1, Math.ceil(Math.abs(yB - yA) / 0.5));
    for (let i = 0; i < n; i++) {
      const z0 = zA + (zB - zA) * (i / n), z1 = zA + (zB - zA) * ((i + 1) / n);
      const y = yA + (yB - yA) * ((i + 0.5) / n);
      this.solid(a, b, y - below, y + h, Math.min(z0, z1), Math.max(z0, z1));
    }
    return m;
  }

  // solid hillside block filling the volume under an elevated terrace
  hillMass(x1, x2, z1, z2, yTop, yBottom = -3) {
    const h = yTop - yBottom;
    const m = new THREE.Mesh(new THREE.BoxGeometry(x2 - x1, h, z2 - z1), this.mats.hillside);
    m.position.set((x1 + x2) / 2, yBottom + h / 2, (z1 + z2) / 2);
    m.castShadow = true;
    m.receiveShadow = true;
    this.scene.add(m);
    this.occluders.push(m);
    this.solid(x1, x2, yBottom, yTop, z1, z2);
    return m;
  }

  // stepped granite mass under a street ramp so its underside is never open air
  stepUnderfill(x1, x2, zLow, zHigh, yLow, yHigh) {
    const steps = 5;
    const dz = (zHigh - zLow) / steps;
    for (let i = 0; i < steps; i++) {
      const z0 = zLow + i * dz;
      const top = yLow + (yHigh - yLow) * (i / steps) - 0.09; // sunk below the ramp face — no z-fighting
      if (top <= 0.05) continue;
      const h = top + 2;
      this.box(x2 - x1, h, Math.abs(dz) + 0.2, this.mats.graniteBig,
        (x1 + x2) / 2, top - h / 2, z0 + dz / 2, { solid: false, shadow: false });
    }
  }

  // visual-only sloped quad (not walkable)
  rampQuadVisual(x1, x2, z1, z2, hA, hB, hC, hD, mat) {
    const g = new THREE.BufferGeometry();
    const verts = new Float32Array([
      x1, hA, z1,  x2, hC, z2,  x2, hB, z1,
      x1, hA, z1,  x1, hD, z2,  x2, hC, z2,
    ]);
    const uvs = new Float32Array([0, 0, 6, 6, 6, 0, 0, 0, 0, 6, 6, 6]);
    g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    this.scene.add(m);
    return m;
  }

  buildWater() {
    this.water = makeWater({ x1: -480, x2: 520, z1: 29.5, z2: 103, y: WATER_Y, time: this.time });
    this.scene.add(this.water.mesh);
  }

  // ------------------------------------------------------------- Ponte Luís I
  buildBridge() {
    const iron = this.mats.iron;
    const X1 = 108, X2 = 124, ZA = 12, ZB = 104;
    const DECK_Y = 6;

    const deck = this.box(X2 - X1, 0.8, ZB - ZA, iron, (X1 + X2) / 2, DECK_Y - 0.4, (ZA + ZB) / 2, { solid: false });
    this.walkable(deck);
    this.occluders.push(deck);
    const deckTop = new THREE.Mesh(
      new THREE.PlaneGeometry(X2 - X1 - 1, ZB - ZA),
      this.mats.cobbleSmall
    );
    deckTop.rotation.x = -Math.PI / 2;
    deckTop.position.set((X1 + X2) / 2, DECK_Y + 0.01, (ZA + ZB) / 2);
    deckTop.receiveShadow = true;
    this.scene.add(deckTop);

    // rails (full length both sides; entry is the open north edge, exit the south edge)
    for (const rx of [X1 + 0.3, X2 - 0.3]) {
      this.box(0.25, 1.15, ZB - ZA, iron, rx, DECK_Y + 0.55, (ZA + ZB) / 2);
      for (let z = ZA + 3; z < ZB; z += 6) {
        this.box(0.14, 1.1, 0.14, iron, rx, DECK_Y + 0.55, z, { solid: false, shadow: false });
      }
    }

    // girder shelters on the deck (cover for the herd crossing) — inboard enough
    // to leave a clean walking gap along both rails
    for (const [gx, gz] of [[X1 + 3, 34], [X2 - 3, 52], [X1 + 3, 70], [X2 - 3, 86]]) {
      const gird = this.box(1.44, 3.2, 1.44, iron, gx, DECK_Y + 1.6, gz, { occlude: true });
      gird.castShadow = true;
      // a riveted post: angle irons up the corners, plates across, a foot and a cap
      const put = (w, h, d, x, y, z) => this.box(w, h, d, iron, gx + x, DECK_Y + y, gz + z, { solid: false, shadow: false });
      for (const a of [-1, 1]) for (const b of [-1, 1]) put(0.24, 3.0, 0.24, a * 0.68, 1.6, b * 0.68);
      for (const y of [0.09, 1.13, 2.17, 3.17]) put(y < 0.2 || y > 3 ? 1.86 : 1.66, y < 0.2 || y > 3 ? 0.18 : 0.26, y < 0.2 || y > 3 ? 1.86 : 1.66, 0, y, 0);
      const rivet = new THREE.SphereGeometry(0.026, 6, 4), rivets = [];
      for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const y of [1.07, 1.19, 2.11, 2.23, 0.4, 0.62, 0.84, 1.42, 1.64, 1.86, 2.46, 2.68, 2.9]) {
        const plate = (y > 1 && y < 1.2) || (y > 2.1 && y < 2.3), far = plate ? 0.83 : 0.8;
        for (const u of plate ? [-0.72, -0.48, -0.24, 0, 0.24, 0.48, 0.72] : [-0.68, 0.68]) rivets.push(rivet.clone().translate(gx + nx * far + nz * u, DECK_Y + y, gz + nz * far + nx * u));
      }
      this.scene.add(new THREE.Mesh(mergeGeometries(rivets, false), iron));
    }

    // ---- Ponte Luís I ironwork: a single crescent arch carrying two level decks,
    // built as merged box lattice (Eiffel-school truss) — one draw call for the lot.
    // All little members collected into `parts`, merged at the end.
    const parts = [];
    const addBox = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const g = new THREE.BoxGeometry(w, h, d);
      const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz));
      m.setPosition(x, y, z);
      g.applyMatrix4(m);
      parts.push(g);
    };
    // a strut connecting two points at a fixed x (in the z–y plane)
    const strut = (x, z0, y0, z1, y1, thick) => {
      const len = Math.hypot(z1 - z0, y1 - y0);
      addBox(thick, thick, len + thick * 0.5, x, (y0 + y1) / 2, (z0 + z1) / 2, -Math.atan2(y1 - y0, z1 - z0));
    };
    // a transverse member across x between the two ribs (in the x–y plane)
    const cross = (x0, x1, y0, y1, z, thick) => {
      const len = Math.hypot(x1 - x0, y1 - y0);
      addBox(len + thick * 0.5, thick, thick, (x0 + x1) / 2, (y0 + y1) / 2, z, 0, 0, Math.atan2(y1 - y0, x1 - x0));
    };

    // crescent arch profile: springs at deck level (y=6) by both banks, crown high;
    // depth of the rib swells toward the crown, tapering to the hinges.
    const AZC = (ZA + ZB) / 2, AH = (ZB - ZA) / 2;
    const par = (z) => Math.max(0, 1 - ((z - AZC) / AH) ** 2);
    const bY = (z) => DECK_Y + 26 * par(z);          // bottom chord
    const depth = (z) => 1.0 + 2.6 * par(z);          // rib depth (crescent)
    const tY = (z) => bY(z) + depth(z);               // top chord
    const UPPER_Y = 36.5;                             // upper (metro) deck level
    const RX = [X1 - 1.7, X2 + 1.7];                  // arch ribs, outboard of the roadway
    const N = 22;

    for (const rx of RX) {
      let pbz = ZA, pby = bY(ZA), pty = tY(ZA);
      for (let s = 1; s <= N; s++) {
        const z = ZA + (s / N) * (ZB - ZA);
        const by = bY(z), ty = tY(z);
        strut(rx, pbz, pby, z, by, 0.55);            // bottom chord
        strut(rx, pbz, pty, z, ty, 0.5);             // top chord
        addBox(0.4, ty - by, 0.4, rx, (by + ty) / 2, z); // vertical web post
        strut(rx, pbz, pby, z, ty, 0.28);            // lattice diagonal (zig)
        strut(rx, pbz, pty, z, by, 0.28);            // lattice diagonal (zag) → X pattern
        // hangers: lower deck (y=6) up to the arch where it rises above the deck
        if (by > DECK_Y + 1.2) {
          const hx = rx > 116 ? X2 - 0.5 : X1 + 0.5;
          addBox(0.32, by - DECK_Y, 0.32, hx, (DECK_Y + by) / 2, z);
          this.physics.addCylinder(hx, z, 0.17, DECK_Y, by, BODY | SHOT);
        }
        // spandrel columns: arch top chord up to the upper deck
        if (UPPER_Y - ty > 1.0) addBox(0.42, UPPER_Y - ty, 0.42, rx, (ty + UPPER_Y) / 2, z);
        pbz = z; pby = by; pty = ty;
      }
    }
    // transverse portal bracing across the arch crown (rib-to-rib X-braces)
    for (const z of [40, 50, 58, 66, 76]) {
      const y = tY(z) + 0.3;
      cross(RX[0], RX[1], y, y, z, 0.34);
      cross(RX[0], RX[1], y - 1.6, y + 1.6, z, 0.24);
      cross(RX[0], RX[1], y + 1.6, y - 1.6, z, 0.24);
    }
    // portal frames at both ends of the upper deck (the iconic gateways)
    for (const z of [ZA + 2, ZB - 2]) {
      addBox(0.6, UPPER_Y - DECK_Y, 0.6, RX[0], (DECK_Y + UPPER_Y) / 2, z);
      addBox(0.6, UPPER_Y - DECK_Y, 0.6, RX[1], (DECK_Y + UPPER_Y) / 2, z);
      cross(RX[0], RX[1], UPPER_Y, UPPER_Y, z, 0.5);
      cross(RX[0], RX[1], DECK_Y + 3, UPPER_Y - 1, z, 0.3);
      cross(RX[0], RX[1], UPPER_Y - 1, DECK_Y + 3, z, 0.3);
    }

    // upper deck (metro level) — straight, level, running bank to bank past the arch
    const UZ0 = -8, UZ1 = ZB + 18;
    for (const gx of [X1 - 0.7, X2 + 0.7]) {
      addBox(0.7, 2.0, UZ1 - UZ0, gx, UPPER_Y + 1.0, (UZ0 + UZ1) / 2);   // side girder
      addBox(0.25, 1.2, UZ1 - UZ0, gx, UPPER_Y + 2.6, (UZ0 + UZ1) / 2);  // railing
    }
    addBox(X2 - X1 + 1.4, 0.35, UZ1 - UZ0, (X1 + X2) / 2, UPPER_Y + 2.0, (UZ0 + UZ1) / 2); // deck slab
    // cross-bracing beneath the upper deck
    for (let z = UZ0 + 6; z < UZ1; z += 8) {
      cross(X1 - 0.7, X2 + 0.7, UPPER_Y + 0.3, UPPER_Y + 1.7, z, 0.2);
      cross(X1 - 0.7, X2 + 0.7, UPPER_Y + 1.7, UPPER_Y + 0.3, z, 0.2);
    }

    const ironwork = new THREE.Mesh(mergeGeometries(parts, false), iron);
    ironwork.castShadow = true;
    ironwork.receiveShadow = true;
    this.scene.add(ironwork);
    for (const g of parts) g.dispose();

    // monumental granite abutment towers at the four corners (outboard of the roadway)
    for (const [tx, tz] of [[X1 - 4.5, ZA + 1], [X2 + 4.5, ZA + 1], [X1 - 4.5, ZB - 1], [X2 + 4.5, ZB - 1]]) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(5.5, 24, 7), this.mats.graniteBig);
      tower.position.set(tx, WATER_Y + 12, tz);
      tower.castShadow = true; tower.receiveShadow = true;
      this.scene.add(tower);
      // cornice cap
      const cap = new THREE.Mesh(new THREE.BoxGeometry(6.3, 1.2, 7.8), this.mats.granite);
      cap.position.set(tx, WATER_Y + 24.4, tz);
      this.scene.add(cap);
    }

    // Gaia descent ramp from the deck south end
    this.rampQuad(X1, X2, 104, 120, 6, 6, 0, 0, this.mats.granite, 6);
    this.slopeWall(X1, 104, 6, 120, 0);
    this.slopeWall(X2, 104, 6, 120, 0);
    // the ramp's own masonry: without it the bank could be walked under the slope
    for (let i = 0; i < 8; i++) {
      const z0 = 104 + i * 2, top = 6 - (i + 1) * 0.75;
      if (top > 0.45) this.box(X2 - X1, top + 0.1, 2, this.mats.graniteBig, (X1 + X2) / 2, (top + 0.1) / 2 - 0.12, z0 + 1, { shadow: false });
    }

    this.locations.bridgeNorth = new THREE.Vector3(116, 6, 16);
    this.locations.bridgeMid = new THREE.Vector3(116, 6, 58);
    this.locations.bridgeSouth = new THREE.Vector3(116, 6, 100);
  }

  // ------------------------------------------------------------- ash particles
  buildAsh() {
    this.scene.add(makeAsh(this.time));
  }

  // ------------------------------------------------------------- particles
  // One pooled Points object for every burst in the game: impacts, spore release,
  // blood, pickups. The previous impact effect allocated a Sprite and a material per
  // hit and drove its own requestAnimationFrame loop, so particles kept animating
  // through hitstop and through the pause screen. This is one draw call, no allocation
  // after startup, and it advances on the simulation clock like everything else.
  buildParticles(max = 320) {
    this.pMax = max;
    this.pPos = new Float32Array(max * 3);
    this.pCol = new Float32Array(max * 3);
    this.pSize = new Float32Array(max);
    this.pAlpha = new Float32Array(max);
    this.pVel = new Float32Array(max * 3);
    this.pLife = new Float32Array(max);
    this.pMaxLife = new Float32Array(max);
    this.pGrav = new Float32Array(max);
    this.pDrag = new Float32Array(max);
    this.pPeak = new Float32Array(max);
    this.pNext = 0;
    this.particles = makeParticles({ pos: this.pPos, col: this.pCol, size: this.pSize, alpha: this.pAlpha, max });
    this.scene.add(this.particles.mesh);
  }

  // What each kind of burst looks like and how it behaves once it is in the air.
  static get BURSTS() {
    return {
      // stone and wood take a pale dust puff that hangs, plus a little grit that falls
      dust:   { n: 12, col: [0.72, 0.68, 0.60], size: 0.10, spd: 2.6, life: 0.6, grav: 2.2, drag: 3.4, spread: 0.8, a: 0.5 },
      // the infected are fungal — they release spores, not blood
      spore:  { n: 14, col: [0.78, 0.72, 0.42], size: 0.085, spd: 1.5, life: 1.3, grav: -0.25, drag: 1.5, spread: 1.0, a: 0.42 },
      blood:  { n: 9,  col: [0.34, 0.05, 0.04], size: 0.055, spd: 3.0, life: 0.5, grav: 7.0, drag: 1.2, spread: 0.55, a: 0.85 },
      spark:  { n: 6,  col: [1.0, 0.74, 0.36], size: 0.035, spd: 5.0, life: 0.26, grav: 9.0, drag: 2.0, spread: 0.9, a: 0.9 },
      // a pickup collapses inward as motes rather than bursting outward
      pickup: { n: 14, col: [0.86, 0.74, 0.40], size: 0.05, spd: -1.5, life: 0.6, grav: -0.8, drag: 2.6, spread: 1.0, a: 0.8 },
      ash:    { n: 16, col: [0.62, 0.60, 0.56], size: 0.11, spd: 1.1, life: 1.6, grav: 0.5, drag: 1.1, spread: 1.0, a: 0.4 },
    };
  }

  // Emit a burst at a world position. `normal` biases the spray off a surface.
  burst(kind, pos, normal = null, scale = 1) {
    if (!this.particles) return;
    const b = (this._bursts || (this._bursts = World.BURSTS))[kind];
    if (!b) return;
    const n = Math.max(1, Math.round(b.n * scale));
    for (let i = 0; i < n; i++) {
      const k = this.pNext = (this.pNext + 1) % this.pMax;   // ring buffer: oldest recycles
      const j = k * 3;
      // a pickup pulls inward, so its particles start out on a shell and travel back
      const inward = b.spd < 0;
      let dx = (Math.random() - 0.5) * 2, dy = (Math.random() - 0.5) * 2, dz = (Math.random() - 0.5) * 2;
      const len = Math.hypot(dx, dy, dz) || 1;
      dx /= len; dy /= len; dz /= len;
      if (normal) {
        dx = dx * b.spread + normal.x; dy = dy * b.spread + normal.y; dz = dz * b.spread + normal.z;
      }
      const sp = Math.abs(b.spd) * (0.55 + Math.random() * 0.9);
      this.pPos[j] = pos.x + (inward ? dx * 0.55 : 0);
      this.pPos[j + 1] = pos.y + (inward ? dy * 0.55 : 0);
      this.pPos[j + 2] = pos.z + (inward ? dz * 0.55 : 0);
      this.pVel[j] = (inward ? -dx : dx) * sp;
      this.pVel[j + 1] = (inward ? -dy : dy) * sp;
      this.pVel[j + 2] = (inward ? -dz : dz) * sp;
      const tint = 0.82 + Math.random() * 0.36;
      this.pCol[j] = b.col[0] * tint; this.pCol[j + 1] = b.col[1] * tint; this.pCol[j + 2] = b.col[2] * tint;
      this.pSize[k] = b.size * (0.7 + Math.random() * 0.7) * scale;
      this.pAlpha[k] = this.pPeak[k] = (b.a ?? 0.7);
      this.pMaxLife[k] = this.pLife[k] = b.life * (0.7 + Math.random() * 0.6);
      this.pGrav[k] = b.grav; this.pDrag[k] = b.drag;
    }
    this.pDirty = true;
  }

  updateParticles(dt) {
    if (!this.particles || dt <= 0) return;
    let live = false;
    for (let k = 0; k < this.pMax; k++) {
      if (this.pLife[k] <= 0) continue;
      live = true;
      this.pLife[k] -= dt;
      const j = k * 3;
      if (this.pLife[k] <= 0) { this.pAlpha[k] = 0; continue; }
      const d = Math.max(0, 1 - this.pDrag[k] * dt);
      this.pVel[j] *= d; this.pVel[j + 2] *= d;
      this.pVel[j + 1] = this.pVel[j + 1] * d - this.pGrav[k] * dt;
      this.pPos[j] += this.pVel[j] * dt;
      this.pPos[j + 1] += this.pVel[j + 1] * dt;
      this.pPos[j + 2] += this.pVel[j + 2] * dt;
      const t = this.pLife[k] / this.pMaxLife[k];
      this.pAlpha[k] = this.pPeak[k] * t * t;   // fade out, never fade in from nothing
    }
    if (live || this.pDirty) {
      this.particles.dirty();
      this.pDirty = false;
    }
  }

  // ------------------------------------------------------------- static bake
  // The city is ~2600 individually-added meshes. Almost every one is its own draw call,
  // which is what actually costs frames here — the triangle count is tiny by comparison.
  // Merging every static mesh that shares a material into one mesh per material per
  // spatial cell collapses the call count while keeping frustum culling meaningful.
  //
  // Originals are hidden rather than removed: `walkables`, `occluders` and the ground
  // query hold direct references and raycast them as arrays, and three's raycaster does
  // not skip invisible objects — so hiding keeps every gameplay query working unchanged.
  bakeStatic({ cell = 56 } = {}) {
    this.scene.updateMatrixWorld(true);
    const groups = new Map();
    const skip = (o) => {
      let p = o;
      while (p) { if (p.userData && p.userData.dynamic) return true; p = p.parent; }
      return false;
    };
    this.scene.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      if (Array.isArray(o.material) || !o.material || o.material.isShaderMaterial) return;
      if (!o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      if (!o.geometry.attributes.normal || !o.geometry.attributes.uv) return;
      if (o.isInstancedMesh || o.isSkinnedMesh) return;
      if (skip(o)) return;
      const c = new THREE.Vector3();
      o.geometry.computeBoundingBox();
      o.geometry.boundingBox.getCenter(c).applyMatrix4(o.matrixWorld);
      const key = `${o.material.uuid}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}` +
        `|${Math.floor(c.x / cell)},${Math.floor(c.y / cell)},${Math.floor(c.z / cell)}`;
      let g = groups.get(key);
      if (!g) { g = { mat: o.material, cast: o.castShadow, recv: o.receiveShadow, list: [] }; groups.set(key, g); }
      g.list.push(o);
    });

    let merged = 0, hidden = 0, failed = 0;
    for (const g of groups.values()) {
      if (g.list.length < 2) continue;
      // mergeGeometries needs a uniform index state across the batch
      const anyNonIndexed = g.list.some((m) => !m.geometry.index);
      const parts = [];
      for (const m of g.list) {
        let geo = m.geometry.clone();
        if (anyNonIndexed && geo.index) geo = geo.toNonIndexed();
        geo.applyMatrix4(m.matrixWorld);
        for (const name of Object.keys(geo.attributes)) {
          if (name !== 'position' && name !== 'normal' && name !== 'uv' && !(name === 'color' && g.mat.userData.painted)) geo.deleteAttribute(name);
        }
        geo.morphAttributes = {};
        geo.clearGroups();
        parts.push(geo);
      }
      const combined = mergeGeometries(parts, false);
      for (const geo of parts) geo.dispose();
      if (!combined) { failed++; continue; }
      const mesh = new THREE.Mesh(combined, g.mat);
      mesh.castShadow = g.cast;
      mesh.receiveShadow = g.recv;
      mesh.matrixAutoUpdate = false;      // world-space geometry: the transform is identity
      mesh.userData.baked = true;
      this.scene.add(mesh);
      merged++;
      for (const m of g.list) { m.visible = false; m.userData.bakedAway = true; hidden++; }
    }
    this.bakeStats = { merged, hidden, failed, groups: groups.size };
    return this.bakeStats;
  }

  // Freeze the world into a repeatable frame. Stopping the simulation is not enough for
  // a pixel baseline: the states settle by running live frames, so the ash, the crows and
  // the sky's own clock all land somewhere slightly different on every run, and the
  // comparison is then against noise rather than against the render.
  stabilise(seed = 1234) {
    resetSeed(seed);
    for (let i = 0; i < this.pMax; i++) this.pLife[i] = this.pAlpha[i] = 0;
    this.particles?.dirty();
    for (const f of this.stabilisers || []) f();
  }

  update(t, dt) {
    for (const a of this.animated) a.update(t, dt);
    this.updateParticles(dt);
  }
}
