// A NaN in a transform is invisible in code review and catastrophic on screen: the world
// matrix stops being a number, and the GPU rasterises the mesh as stray poles and shards
// somewhere across the map. Every enemy in the game carried one for the whole run,
// because `windT` started undefined and `undefined <= 0` is false. Nothing in the suite
// could see it. This check watches the whole scene graph, and covers the other defects
// found in the same pass: an unclimbable lip, buried corpses, and pop-in.
import { chromium } from '@playwright/test';

const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
await p.goto('http://127.0.0.1:5188', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });

const results = [];
const check = (name, pass, detail) => results.push({ name, pass, detail });

const scanNaN = () => p.evaluate(() => {
  const g = window.__game;
  const bad = [];
  g.scene.traverse((o) => {
    const v = o.position, r = o.rotation, s = o.scale;
    const finite = Number.isFinite(v.x + v.y + v.z) && Number.isFinite(r.x + r.y + r.z)
      && Number.isFinite(s.x + s.y + s.z) && o.matrixWorld.elements.every(Number.isFinite);
    if (!finite) bad.push({ type: o.type, geo: o.geometry ? o.geometry.type : null,
      enemy: g.enemies.some((e) => e.group === o || e.group === o.parent) });
  });
  return bad;
});

// exercise the systems that write transforms: patrol, chase, attack, death
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
check('no NaN transforms at spawn', (await scanNaN()).length === 0, JSON.stringify((await scanNaN()).slice(0, 3)));

await p.evaluate(async () => {
  const g = window.__game;
  g.enemies.forEach((e) => e.setActive(true));
  g.player.health = 1e6;
  const near = g.enemies.filter((e) => !e.dead).slice(0, 6);
  for (const e of near) {
    e.group.position.set(g.player.position.x + 1.2, g.player.position.y - 1.68, g.player.position.z + 1.2);
    e.state = 'chase';
  }
  const t0 = performance.now();
  while (performance.now() - t0 < 2500) await new Promise((r) => requestAnimationFrame(r));
});
let bad = await scanNaN();
check('no NaN transforms after combat', bad.length === 0, `${bad.length} bad${bad.length ? ': ' + JSON.stringify(bad.slice(0, 2)) : ''}`);

// --- the Sé alley must be walkable: no step over the player's climb limit ------
const alley = await p.evaluate(() => {
  const g = window.__game;
  let worst = { step: 0, z: null }, prev = null, hole = null;
  for (let z = -114; z <= -82; z += 0.25) {
    let top = null;
    for (const x of [62, 65, 68]) { const y = g.world.groundAt(x, z, 40); if (y !== null && (top === null || y > top)) top = y; }
    if (top === null) { hole = z; continue; }
    if (prev !== null && Math.abs(top - prev) > Math.abs(worst.step)) worst = { step: +(top - prev).toFixed(2), z };
    prev = top;
  }
  return { worst, hole };
});
check('the Sé alley has no unclimbable lip', Math.abs(alley.worst.step) <= 0.25 && alley.hole === null,
  `worst step ${alley.worst.step}m at z=${alley.worst.z}${alley.hole !== null ? `, hole at z=${alley.hole}` : ''}`);

// --- a corpse rests on the ground and is searchable ---------------------------
const corpse = await p.evaluate(async () => {
  const g = window.__game, T = g.THREE;
  const e = g.enemies.find((x) => !x.dead);
  const gy = g.world.groundAt(g.player.position.x + 2, g.player.position.z + 2, g.player.position.y + 4);
  e.group.position.set(g.player.position.x + 2, gy, g.player.position.z + 2);
  e.hp = 0; e.dead = true; e.deathT = 0; e.looted = false;
  const t0 = performance.now();
  while (performance.now() - t0 < 1800) await new Promise((r) => requestAnimationFrame(r));
  // a skinned body keeps the box it was first measured with; measure the pose it is in now
  e.group.updateMatrixWorld(true); e.figure.mesh.computeBoundingBox();
  const bb = e.figure.mesh.boundingBox.clone().applyMatrix4(e.figure.mesh.matrixWorld);
  return { floor: +gy.toFixed(2), lowest: +bb.min.y.toFixed(2), highest: +bb.max.y.toFixed(2),
    glow: !!e.lootGlow && e.lootGlow.visible };
});
// the body must sit on the floor, not under it, and still stand above it
check('a corpse rests on the ground rather than sinking into it',
  corpse.lowest > corpse.floor - 0.08 && corpse.highest > corpse.floor + 0.1,
  `floor ${corpse.floor}, body ${corpse.lowest}..${corpse.highest}`);
check('an unsearched body is marked', corpse.glow, `glow visible ${corpse.glow}`);

// --- crouch is a toggle -------------------------------------------------------
const crouch = await p.evaluate(async () => {
  const g = window.__game;
  const press = () => document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC', bubbles: true }));
  const release = () => document.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyC', bubbles: true }));
  const frames = async (n) => { for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r)); };
  press(); release(); await frames(4);
  const afterPress = g.player.crouching;
  await frames(30);
  const stillDown = g.player.crouching;      // stays down with the key released
  press(); release(); await frames(4);
  return { afterPress, stillDown, afterSecond: g.player.crouching };
});
check('crouch toggles instead of needing the key held',
  crouch.afterPress && crouch.stillDown && !crouch.afterSecond, JSON.stringify(crouch));

// a takedown must not stand you up and drop you again
const stealth = await p.evaluate(async () => {
  const g = window.__game;
  const frames = async (n) => { for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r)); };
  if (!g.player.crouchToggle) { document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC', bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyC', bubbles: true })); }
  await frames(6);
  const before = g.player.crouching;
  g.player.frozen = true;                 // what a takedown does to the controls
  let stoodUp = false;
  for (let i = 0; i < 20; i++) { await new Promise((r) => requestAnimationFrame(r)); if (!g.player.crouching) stoodUp = true; }
  g.player.frozen = false;
  await frames(4);
  return { before, stoodUp, after: g.player.crouching };
});
check('a silent kill does not stand you up', stealth.before && !stealth.stoodUp && stealth.after,
  JSON.stringify(stealth));

// nothing may materialise inside the player's view
const reveal = await p.evaluate(async () => {
  const g = window.__game;
  const frames = async (n) => { for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r)); };
  g.enemies.forEach((e) => e.setActive(false));
  // open quay, clear line of sight, well beyond the close-range valve
  g.player.teleport(-34, 0, 17, -Math.PI / 2);   // forward is (-sin yaw, -cos yaw): this faces +x
  await frames(6);
  const e = g.enemies.find((x) => !x.dead);
  e.group.position.set(-14, 0, 17);           // 20m dead ahead
  await frames(2);
  const seen = g.seenByPlayer(e.group.position);
  g.armEnemy(e);
  await frames(6);
  const heldBack = !e.active && !e.group.visible;
  g.player.yaw += Math.PI;                     // look away
  await frames(20);
  return { seen, heldBack, revealed: e.active && e.group.visible };
});
check('an enemy in view is not switched on in front of you',
  reveal.seen && reveal.heldBack && reveal.revealed, JSON.stringify(reveal));

// an enemy that walks off a high ledge must fall, not hang in the air
const ledge = await p.evaluate(async () => {
  const g = window.__game;
  const frames = async (n) => { for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r)); };
  await window.__THREE_GAME_TEST_HOOKS__.setState('bolhao');
  const e = g.enemies.find((x) => !x.dead);
  e.setActive(true);
  // put it over the open courtyard at gallery height, as walking off the edge would
  e.group.position.set(9, 25.6, -184);
  e.state = 'chase';
  g.player.teleport(9, 22, -176, 0);
  const startY = e.group.position.y;
  await frames(180);
  const floor = g.world.groundAt(e.group.position.x, e.group.position.z, 40);
  return { startY, endY: +e.group.position.y.toFixed(2), floor: +floor.toFixed(2) };
});
check('an enemy over a drop falls instead of hanging in the air',
  Math.abs(ledge.endY - ledge.floor) < 0.5, `from ${ledge.startY} to ${ledge.endY}, floor ${ledge.floor}`);

check('no console or page errors', errors.length === 0, errors.slice(0, 2).join(' | ') || 'none');

for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name.padEnd(52)} ${r.detail}`);
const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} integrity checks passed`);
await b.close();
process.exit(failed ? 1 : 0);
