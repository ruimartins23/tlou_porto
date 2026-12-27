// A save is a player's 45-minute run. Build a rich mid-game state, save it, reload the
// page, load it back, and compare every field that matters.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chromium' });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(String(e).split('\n')[0]));
p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188'), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
await p.evaluate(async () => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));

const before = await p.evaluate(async () => {
  const g = window.__game, T = g.THREE;
  g.enemies.forEach((e) => e.setActive(false));
  // a state with something in every field the save claims to carry
  g.story.setStage(5);
  g.story.hasNotebook = true;
  g.story.notesFound = 3;
  g.story.mercy = 'spared';
  g.story.timesDied = 2;
  g.story.flags.corvoBeaten = true;
  g.story.flags.cardSe = true;
  g.player.health = 61;
  g.player.bandages = 2; g.player.bricks = 4; g.player.molotovs = 1; g.player.shivs = 3;
  g.player.components = { rag: 2, alcohol: 3, blade: 1, scrap: 4 };
  for (const k of ['plank', 'revolver', 'shotgun']) g.weapons.give(k, 10);
  g.weapons.switchTo('shotgun');
  g.weapons.ammoInMag.revolver = 3; g.weapons.ammoReserve.revolver = 9;
  g.weapons.ammoInMag.shotgun = 1; g.weapons.ammoReserve.shotgun = 7;
  g.ui.addJournal('Rui', 'His last run, traded to me.');
  g.ui.addJournal('Chalk on a quay wall', 'DAY 40.');
  // mark a couple of props taken
  const ids = Object.keys(g.story.props).slice(0, 3);
  ids.forEach((id) => { g.story.props[id].taken = true; });
  g.story.setCheckpoint(new T.Vector3(108.5, 76, -226), Math.PI, 5);
  await new Promise((r) => requestAnimationFrame(r));
  const snap = () => ({
    stage: g.story.stage, hasNotebook: g.story.hasNotebook, notesFound: g.story.notesFound,
    mercy: g.story.mercy, timesDied: g.story.timesDied,
    flags: Object.keys(g.story.flags).filter((k) => g.story.flags[k]).sort(),
    takenProps: Object.keys(g.story.props).filter((k) => g.story.props[k].taken).sort(),
    health: g.player.health, bandages: g.player.bandages, bricks: g.player.bricks,
    molotovs: g.player.molotovs, shivs: g.player.shivs, components: { ...g.player.components },
    owned: { ...g.weapons.owned }, active: g.weapons.active,
    ammoInMag: { ...g.weapons.ammoInMag }, ammoReserve: { ...g.weapons.ammoReserve },
    journal: (g.ui.journalEntries || []).length,
    checkpoint: [g.story.checkpoint.pos.x, g.story.checkpoint.pos.z, g.story.checkpoint.stage],
  });
  const s = snap();
  const wrote = window.__save ? window.__save() : null;
  return { snap: s, wrote };
});

// reload the page and continue from the save, the way a returning player does
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
const after = await p.evaluate(async () => {
  const hasBtn = document.getElementById('btn-continue');
  const visible = hasBtn && hasBtn.style.display !== 'none';
  document.getElementById('btn-continue').click();
  await new Promise((r) => setTimeout(r, 1400));
  const g = window.__game;
  return { continueOffered: visible, snap: {
    stage: g.story.stage, hasNotebook: g.story.hasNotebook, notesFound: g.story.notesFound,
    mercy: g.story.mercy, timesDied: g.story.timesDied,
    flags: Object.keys(g.story.flags).filter((k) => g.story.flags[k]).sort(),
    takenProps: Object.keys(g.story.props).filter((k) => g.story.props[k].taken).sort(),
    health: g.player.health, bandages: g.player.bandages, bricks: g.player.bricks,
    molotovs: g.player.molotovs, shivs: g.player.shivs, components: { ...g.player.components },
    owned: { ...g.weapons.owned }, active: g.weapons.active,
    ammoInMag: { ...g.weapons.ammoInMag }, ammoReserve: { ...g.weapons.ammoReserve },
    journal: (g.ui.journalEntries || []).length,
    checkpoint: [g.story.checkpoint.pos.x, g.story.checkpoint.pos.z, g.story.checkpoint.stage],
  },
  standingOn: g.world.groundAt(g.player.position.x, g.player.position.z, g.player.position.y + 2),
  insideWall: g.world.insideSolid(g.player.position.x, g.player.position.y - 0.8, g.player.position.z) };
});

// a save from before the streets were levelled: written three metres under the ground there is now, and three over it
const old = []; for (const dy of [-3, 3]) {
  await p.evaluate(async (dy) => { const g = window.__game, d = JSON.parse(localStorage.getItem('cinza.save')); d.checkpoint.x = 160; d.checkpoint.z = -700; d.checkpoint.y = g.world.city.land.at(160, -700) + dy; localStorage.setItem('cinza.save', JSON.stringify(d)); }, dy);
  await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 40000 });
  old.push(await p.evaluate(async () => { document.getElementById('btn-continue').click(); await new Promise((r) => setTimeout(r, 1400)); const g = window.__game, q = g.player.position; return +(q.y - 1.68 - g.world.city.land.at(q.x, q.z)).toFixed(2); }));
}

const results = [];
const check = (n, pass, d) => results.push({ n, pass, d });
check('Continue is offered after a save', after.continueOffered, `${after.continueOffered}`);
const A = before.snap, B = after.snap;
const diffs = Object.keys(A).filter((k) => JSON.stringify(A[k]) !== JSON.stringify(B[k]));
check('every saved field restores', diffs.length === 0,
  diffs.length ? diffs.map((k) => `${k}: ${JSON.stringify(A[k])} -> ${JSON.stringify(B[k])}`).join(' | ')
    : `${Object.keys(A).length} fields identical`);
check('you resume on solid ground', after.standingOn !== null && !after.insideWall,
  `ground=${after.standingOn}, insideWall=${after.insideWall}`);
check('a save from the old ground wakes on the new', old.every((v) => Math.abs(v) < 0.3), `${old.join(' and ')} m off the ground`);
check('no console or page errors', errors.length === 0, errors.slice(0, 3).join(' | ') || 'none');
for (const c of results) console.log(`${c.pass ? 'PASS' : 'FAIL'}  ${c.n.padEnd(32)} ${c.d}`);
const failed = results.filter((c) => !c.pass);
console.log(`\n${results.length - failed.length}/${results.length} save checks passed`);
await b.close();
process.exit(failed.length ? 1 : 0);
