// CINZA — checkpoint save. A run is roughly three quarters of an hour; losing it to a
// closed tab is not acceptable, so the game writes a save every time it sets a checkpoint
// and offers Continue on the title screen.
const KEY = 'cinza.save';
const VERSION = 2;           // 2: the city at its real size, thirteen chapters

export function hasSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return false;
    const d = JSON.parse(raw);
    return d && d.v === VERSION && typeof d.stage === 'number';
  } catch (e) { return false; }
}

export function clearSave() {
  try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
}

export function saveGame({ story, player, weapons, ui, enemies, trail = [] }) {
  try {
    const props = {};
    for (const id in story.props) if (story.props[id].taken) props[id] = 1;
    const data = {
      v: VERSION,
      savedAt: Date.now(),
      stage: story.stage,
      checkpoint: {
        x: story.checkpoint.pos.x, y: story.checkpoint.pos.y, z: story.checkpoint.pos.z,
        yaw: story.checkpoint.yaw, stage: story.checkpoint.stage, leg: story.checkpoint.leg ?? 0,
      },
      flags: { ...story.flags },
      s: structuredClone(story.s),
      goal: story.goal ? [story.goal.x, story.goal.y, story.goal.z] : null, objective: story.objective ?? null,
      dead: enemies ? enemies.map((e, i) => (e.dead ? i : -1)).filter((i) => i >= 0) : [],
      props,
      story: {
        hasNotebook: story.hasNotebook, notesFound: story.notesFound, mercy: story.mercy ?? null,
        timesDied: story.timesDied, infectedKilled: story.infectedKilled, corvosKilled: story.corvosKilled,
      },
      player: {
        health: player.health, bandages: player.bandages, bricks: player.bricks,
        molotovs: player.molotovs, shivs: player.shivs, components: { ...player.components },
      },
      weapons: {
        owned: { ...weapons.owned }, active: weapons.active,
        ammoInMag: { ...weapons.ammoInMag }, ammoReserve: { ...weapons.ammoReserve },
      },
      trail: trail.slice(-1600),
      journal: (ui.journalEntries || []).map((e) => ({ title: e.title, text: e.text })),
    };
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch (e) { return false; }
}

// The streets have been levelled since some saves were written. Whoever stopped on the old ground
// wakes on the new: if there is nothing underfoot at the height that was saved, the nearest floor will do.
function footing(world, v) {
  const y = world.groundAt(v.x, v.z, v.y + 0.5); if (y !== null && Math.abs(y - v.y) < 0.4) return v;
  const g = world.groundAt(v.x, v.z, v.y + 5); if (g !== null && Math.abs(g - v.y) < 5) v.y = g; return v;
}

// Restore into a freshly-built game. Returns true if a save was applied.
export function loadGame({ story, player, weapons, ui, follower, enemies, trail = [], onStage }) {
  let d;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return false;
    d = JSON.parse(raw);
    if (!d || d.v !== VERSION) return false;
  } catch (e) { return false; }

  trail.splice(0, trail.length, ...(d.trail || []));
  // props already collected disappear from the world
  for (const id in d.props || {}) {
    const p = story.props[id];
    if (p && !p.taken) { p.taken = true; story.scene.remove(p.mesh, p.glow); }
  }
  Object.assign(story.flags, d.flags || {});
  Object.assign(story.s, d.s || {});
  for (const i of d.dead || []) enemies[i]?.gone();
  story.hasNotebook = d.story.hasNotebook;
  story.notesFound = d.story.notesFound || 0;
  story.mercy = d.story.mercy ?? null;
  story.timesDied = d.story.timesDied || 0;
  story.infectedKilled = d.story.infectedKilled || 0;
  story.corvosKilled = d.story.corvosKilled || 0;

  Object.assign(player, {
    health: d.player.health, bandages: d.player.bandages, bricks: d.player.bricks,
    molotovs: d.player.molotovs, shivs: d.player.shivs,
  });
  player.components = { rag: 0, alcohol: 0, blade: 0, scrap: 0, ...(d.player.components || {}) };

  Object.assign(weapons.owned, d.weapons.owned || {});
  Object.assign(weapons.ammoInMag, d.weapons.ammoInMag || {});
  Object.assign(weapons.ammoReserve, d.weapons.ammoReserve || {});
  if (d.weapons.active && weapons.owned[d.weapons.active]) {
    weapons.active = d.weapons.active;
    for (const k in weapons.models) weapons.models[k].visible = (k === weapons.active);
  }

  ui.journalEntries = (d.journal || []).slice();
  ui.renderJournal();

  const cp = d.checkpoint, V = player.position.constructor; cp.y = footing(story.world, new V(cp.x, cp.y, cp.z)).y;
  story.checkpoint = { pos: new player.position.constructor(cp.x, cp.y, cp.z), yaw: cp.yaw, stage: cp.stage, leg: cp.leg ?? 0 };
  story.setStage(d.stage);
  if (d.objective && d.stage === cp.stage) { story.objective = d.objective; story.s.leg = d.s?.leg ?? 0; story.goal = d.goal ? footing(story.world, new V(...d.goal)) : null; ui.setObjective(d.objective); }
  onStage?.(d.stage);
  player.teleport(cp.x, cp.y, cp.z, cp.yaw);
  follower.setActive(d.stage >= 1, new player.position.constructor(cp.x + 1, cp.y, cp.z + 1));
  for (const e of enemies) e.reset();
  story.resumeScene();
  return true;
}
