// CINZA — bootstrap and game loop.
import { loadCrags } from './city/crag.js';
import { loadCars } from './city/cars.js';
import * as THREE from 'three';
import { Engine, VIEW_LAYER } from './engine/render.js';
import { Follow } from './engine/follow.js';
import { Ines } from './ines.js';
import { loadSky, stackOf, texturesReady, setProgress, putAway, BASE } from './engine/assets.js';
import { World, WATER_Y } from './world.js';
import { buildDistricts } from './districts.js';
import { loadProps, time as propTime } from './engine/props.js';
import { Player, RECIPES } from './player.js';
import { Story } from './story.js';
import { Follower, keepApart } from './characters.js';
import { muster, due } from './crowd.js';
import { zoneAt } from './city/places.js';
import { WeaponSystem } from './weapons.js';
import { GameAudio } from './audio.js';
import { UI } from './ui.js';
import { Lang, setLang, tr, UI_TEXT } from './lang.js';
import { PaperMap, walked } from './paper.js';
import { Settings, rules, loadSettings, saveSettings, applySettings, pixelRatioFor } from './settings.js';
import { hasSave, saveGame, loadGame, clearSave } from './save.js';
import { Tutorial } from './tutorial.js';
import { Company } from './company.js';
import { Pad } from './pad.js';
import { Weather } from './weather.js';
import { wind } from './engine/wind.js';
import { Strays } from './engine/strays.js';
import { Birds } from './engine/birds.js';
import { Litter } from './engine/litter.js';
import { Meadow } from './engine/meadow.js';
import { Navigator } from './engine/nav.js';
import { light, groundMaterial, clock as gameClock } from './engine/materials.js';
import { stage } from './engine/stage.js';
import { rehearse } from './engine/rehearse.js';
import { clearUp } from './engine/thrift.js';
import { loadCast, eyesOn } from './bodies.js';
import { loadRooms, skyAt, enterRoom } from './engine/skylight.js';
import { Land } from './city/land.js';
import { City } from './city/city.js';
import { LAYER } from './engine/shadows.js';
import { Near } from './engine/near.js';
import { SIGHT } from './engine/physics.js';
import { installTestHooks, installDiagnostics } from './testhooks.js';

// ---------------------------------------------------------------- localization
const CONTROLS = {
  title: {
    en: '<b>W A S D</b> move &nbsp; <b>Shift</b> run &nbsp; <b>Space</b> vault / <span style="color:#c8b06a">dodge</span> &nbsp; <b>C</b> <span style="color:#c8b06a">crouch</span> &nbsp; <b>V</b> <span style="color:#c8b06a">listen</span> &nbsp; <b>Mouse</b> look &nbsp; <b>L-Click</b> attack / fire &nbsp; <b>R-Click</b> aim &nbsp; <b>1 2 3</b> weapons<br><b>E</b> interact / <span style="color:#c8b06a">stealth takedown</span> &nbsp; <b>R</b> reload &nbsp; <b>Q</b> brick &nbsp; <b>G</b> molotov &nbsp; <b>H</b> bandage &nbsp; <b>F</b> torch &nbsp; <b>M</b> map &nbsp; <b>J</b> notebook &nbsp; <b>X</b> craft &nbsp; <b>P</b> fps &nbsp; <b>Esc</b> pause',
    pt: '<b>W A S D</b> mover &nbsp; <b>Shift</b> correr &nbsp; <b>Espaço</b> transpor / <span style="color:#c8b06a">esquivar</span> &nbsp; <b>C</b> <span style="color:#c8b06a">agachar</span> &nbsp; <b>V</b> <span style="color:#c8b06a">escutar</span> &nbsp; <b>Rato</b> olhar &nbsp; <b>Clique-Esq</b> atacar / disparar &nbsp; <b>Clique-Dir</b> mirar &nbsp; <b>1 2 3</b> armas<br><b>E</b> interagir / <span style="color:#c8b06a">execução furtiva</span> &nbsp; <b>R</b> recarregar &nbsp; <b>Q</b> tijolo &nbsp; <b>G</b> molotov &nbsp; <b>H</b> ligadura &nbsp; <b>F</b> lanterna &nbsp; <b>M</b> mapa &nbsp; <b>J</b> caderno &nbsp; <b>X</b> fabricar &nbsp; <b>P</b> fps &nbsp; <b>Esc</b> pausa',
  },
  pause: {
    en: '<b>W A S D</b> move &nbsp; <b>Shift</b> run &nbsp; <b>Space</b> vault / <span style="color:#c8b06a">dodge</span> &nbsp; <b>C</b> crouch &nbsp; <b>V</b> listen &nbsp; <b>L-Click</b> attack / fire &nbsp; <b>R-Click</b> aim &nbsp; <b>1 2 3</b> weapons &nbsp; <b>R</b> reload &nbsp; <b>E</b> interact / takedown<br><b>Q</b> brick &nbsp; <b>G</b> molotov &nbsp; <b>H</b> bandage &nbsp; <b>F</b> torch &nbsp; <b>X</b> craft &nbsp; <b>P</b> fps &nbsp; <b>M</b> map &nbsp; <b>J</b> notebook',
    pt: '<b>W A S D</b> mover &nbsp; <b>Shift</b> correr &nbsp; <b>Espaço</b> transpor / <span style="color:#c8b06a">esquivar</span> &nbsp; <b>C</b> agachar &nbsp; <b>V</b> escutar &nbsp; <b>Clique-Esq</b> atacar / disparar &nbsp; <b>Clique-Dir</b> mirar &nbsp; <b>1 2 3</b> armas &nbsp; <b>R</b> recarregar &nbsp; <b>E</b> interagir / execução<br><b>Q</b> tijolo &nbsp; <b>G</b> molotov &nbsp; <b>H</b> ligadura &nbsp; <b>F</b> lanterna &nbsp; <b>X</b> fabricar &nbsp; <b>P</b> fps &nbsp; <b>M</b> mapa &nbsp; <b>J</b> caderno',
  },
};

// a first visit has every shader to build: say so, rather than let it look stuck
const slow = setTimeout(() => { $('loading-msg').dataset.i18n = 'loadingFirst'; $('loading-msg').textContent = tr(UI_TEXT.loadingFirst); }, 8000);
let gamepad = null;
function applyStaticLang() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (UI_TEXT[key]) el.textContent = tr(UI_TEXT[key]);
  });
  // icon-only HUD slots carry their label in the tooltip instead
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.getAttribute('data-i18n-title');
    if (UI_TEXT[key]) el.title = tr(UI_TEXT[key]);
  });
  const th = document.getElementById('controls-hint-title');
  const ph = document.getElementById('controls-hint-pause');
  // "<b>J</b> notebook" could break between the keycap and its label; keep pairs whole
  const pairs = (html) => html.replace(/<b>(.*?)<\/b>\s*([^&<]*)/g,
    (m, k, label) => `<span class="pair"><b>${k}</b> ${label.trim()}</span>`);
  if (th) th.innerHTML = pairs(gamepad?.active ? gamepad.help() : CONTROLS.title[Lang.cur]);
  if (ph) ph.innerHTML = pairs(gamepad?.active ? gamepad.help() : CONTROLS.pause[Lang.cur]);
  const T = (s) => (gamepad ? gamepad.text(s) : s); $('dialogue-key').textContent = T('[E]'); for (const [id, k] of [['listen-ind', 'V'], ['crouch-ind', 'C']]) $(id).querySelector('.key').textContent = gamepad ? gamepad.key(k) : k;
  // the six a player needs to start; everything else is one keystroke away
  const kl = $('keyline-essential');
  if (kl) {
    kl.innerHTML = ESSENTIALS.map(([k, label]) =>
      `<span class="pair"><kbd>${typeof k === 'string' ? k : tr(k)}</kbd>${tr(label)}</span>`).join('');
  }
  const dt = $('death-tip');
  if (dt) dt.textContent = tr(UI_TEXT.deathTip);
  const lb = document.getElementById('btn-lang');
  if (lb) lb.textContent = tr(UI_TEXT.langLabel);
  const wr = document.getElementById('weapon-reload');
  if (wr) wr.textContent = T('[R] ') + tr(UI_TEXT.reload);
}

// What a player actually needs before the first door. The full reference is behind the
// disclosure on the title screen and printed in full on the pause screen.
const ESSENTIALS = [
  ['W A S D', { en: 'move', pt: 'mover' }],
  ['Shift', { en: 'run', pt: 'correr' }],
  [{ en: 'Space', pt: 'Espaço' }, { en: 'vault / dodge', pt: 'transpor / esquivar' }],
  ['C', { en: 'crouch', pt: 'agachar' }],
  ['V', { en: 'listen', pt: 'escutar' }],
  ['E', { en: 'interact', pt: 'interagir' }],
  ['Esc', { en: 'pause', pt: 'pausa' }],
];

const $ = (id) => document.getElementById(id);

// how it was left last time, before anything is built or written on the screen
loadSettings();
setLang(Settings.lang ?? (/^pt\b/i.test(navigator.language || '') ? 'pt' : 'en'));
$('loading-msg').textContent = tr(UI_TEXT.loadingBuild);

// ---------------------------------------------------------------- renderer
setProgress((k) => { const bar = $('loading-bar'); if (bar) bar.style.transform = `scaleX(${(k * 0.8).toFixed(3)})`; });
const engine = await new Engine($('app')).init();
const { renderer, scene, camera } = engine;
const VIEWMODEL_LAYER = VIEW_LAYER;
const GRAIN_BASE = engine.u.grain.value;          // restored when reduced motion is off

let seen = 1;                                     // how much sky there is where we stand
const near = new Near(scene);
const _eyeAt = new THREE.Vector3(1e5, 0, 0);
const iris = (v) => Math.min(3.1, 0.98 / (0.17 + 0.88 * Math.pow(Math.max(0, v), 0.6)));
let resScale = 1;                                 // stepped down when frames run long
function resize() { engine.setSize(window.innerWidth, window.innerHeight, pixelRatioFor(Settings.quality)); }
window.addEventListener('resize', resize);

// ---------------------------------------------------------------- systems
const audio = new GameAudio();
const [land] = await Promise.all([Land.load(), loadProps(), loadCrags(), loadCars()]);
const world = new World(scene, engine.u.time, land);
const city = world.city = new City(scene, land, world, { batched: engine.renderer.backend.isWebGPUBackend === true && !location.search.includes('loose') });
city.solids(world.physics);
buildDistricts(world, land);
const soil = await stackOf(['stone_tiles_03', 'large_grey_tiles', 'asphalt_02', 'forest_ground_04', 'leafy_grass', 'rock_face_03', 'leaves_forest_ground'], city.batched && Settings.quality !== 'low' ? 2048 : 1024); land.build(scene, groundMaterial(land, soil), world.mats.graniteBig, city.shape, LAYER, city.batched);
world.crags.build(scene, city.batched, soil); world.fleet?.build(scene, city.batched); await city.raise(); city.arenas(renderer);
// Merge the static city into one mesh per material per spatial cell. The scene is ~2600
// separately-added meshes and almost every one was its own draw call; the triangle count
// was never the problem. Originals stay in the graph (hidden) so ground and line-of-sight
// raycasts, which hold direct mesh references, keep working.
// ?nobake disables the merge so a run can be A/B'd against the unmerged scene
const _q = new URLSearchParams(location.search);
const bakeStats = _q.has('nobake') ? null : world.bakeStatic({ cell: +(_q.get('cell') || 72), stamps: city.batched });
// everything standing in the scene now is the city; whatever arrives later is alive or movable
for (const o of scene.children) o.userData.city = true;
engine.setSun(world.sun);
engine.setSky(await loadSky(Math.atan2(world.toSun.z, world.toSun.x)), world.toSun);
await Promise.all([loadCast(), loadRooms(world)]);
// Everywhere a body can walk, grown out from the shelter door.
const _navT = performance.now();
{ const s = world.locations.shelter; world.nav = new Navigator(world.physics).settle(s.x, s.y, s.z); }
const navStats = { cells: world.nav.count, ms: Math.round(performance.now() - _navT) };
world.navBudget = 2;
world.windups = 0; const SPARE = 0.4;
const ui = new UI(audio);
const player = new Player(camera, world, audio);
player.nav = world.nav;
const follower = new Follower(scene, world);
const weapons = new WeaponSystem(camera, world, audio, player);
const follow = new Follow(camera, world.physics), ines = new Ines(scene, world, player, weapons, audio);
player.view = weapons.view = ines.view = follow; follower.audio = audio; follower.lens = camera.position; player.weapons = weapons; player.show = weapons.ines = ines;
const story = new Story(scene, world, ui, audio, player, follower, weapons);
const weather = new Weather(scene, engine, world, audio);
const company = new Company({ audio, follower, player, world });
audio.voices.caption = (who, line, ms) => { if (!ui.dialogueActive) ui.caption(who, line, ms); };
// A browser will not make a sound until it has been touched: the first touch starts the tune.
const wake = () => { removeEventListener('pointerdown', wake, true); removeEventListener('keydown', wake, true); if (started) return; audio.init(); audio.resume(); audio.listener = follow.ears; applySettings({ engine, audio }); audio.music.moment('title', 3); };
addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true);

// ---------------------------------------------------------------- settings
const applyAll = () => {
  applySettings({ engine, audio });
  world.water.setMirror(engine.quality.mirror);
  resize();
  applyReducedMotion();
};
applyAll();
player.sensitivity = () => Settings.sensitivity;

function syncSettingsUI() {
  $('set-sens').value = Settings.sensitivity;
  $('set-bright').value = Settings.brightness;
  $('set-vol').value = Settings.volume;
  $('set-motion').checked = !!Settings.reducedMotion; $('set-auto').checked = !!Settings.autoplay;
  $('set-voice').value = Settings.voice; $('val-voice').textContent = Math.round(Settings.voice * 100) + '%'; $('set-music').value = Settings.music; $('val-music').textContent = Math.round(Settings.music * 100) + '%';
  $('val-sens').textContent = Number(Settings.sensitivity).toFixed(2);
  $('val-bright').textContent = Number(Settings.brightness).toFixed(2);
  $('val-vol').textContent = Math.round(Settings.volume * 100) + '%';
  document.querySelectorAll('.qbtn[data-q]').forEach((b) => b.classList.toggle('on', b.dataset.q === Settings.quality));
  document.querySelectorAll('.dbtn').forEach((b) => b.classList.toggle('on', b.dataset.d === Settings.difficulty));
  const cap = (v) => v[0].toUpperCase() + v.slice(1), dh = $('difficulty-hint'); if (dh) dh.textContent = tr(UI_TEXT[`dHint${cap(Settings.difficulty)}`] || '');
  $('set-fov').value = Settings.fov; $('val-fov').textContent = Math.round(Settings.fov) + '°';
  // say what the preset actually does, rather than making the player guess from a word
  const qh = $('quality-hint');
  if (qh) qh.textContent = tr(UI_TEXT[`qHint${Settings.quality[0].toUpperCase()}${Settings.quality.slice(1)}`] || '');
}

// Reduced motion is a comfort setting, not a graphics preset: it stops the camera
// moving on its own (bob, shake) and stills the grain.
function applyReducedMotion() {
  player.reducedMotion = !!Settings.reducedMotion;
  engine.u.grain.value = Settings.reducedMotion ? 0 : GRAIN_BASE;
  document.body.classList.toggle('reduced-motion', !!Settings.reducedMotion);
}
function openSettings(on) {
  $('settings').style.display = on ? 'block' : 'none';
  settingsOpen = on;
  if (on) syncSettingsUI();
  syncOverlay?.();
}
let settingsOpen = false;

$('set-sens').addEventListener('input', (e) => { Settings.sensitivity = +e.target.value; syncSettingsUI(); saveSettings(); });
$('set-bright').addEventListener('input', (e) => { Settings.brightness = +e.target.value; applyAll(); syncSettingsUI(); saveSettings(); });
$('set-vol').addEventListener('input', (e) => { Settings.volume = +e.target.value; applyAll(); syncSettingsUI(); saveSettings(); });
for (const k of ['voice', 'music']) $(`set-${k}`).addEventListener('input', (e) => { Settings[k] = +e.target.value; applySettings({ engine, audio }); syncSettingsUI(); saveSettings(); });
$('set-auto').addEventListener('change', (e) => { Settings.autoplay = e.target.checked; saveSettings(); });
document.querySelectorAll('.dbtn').forEach((b) => b.addEventListener('click', () => { Settings.difficulty = b.dataset.d; applyAll(); syncSettingsUI(); saveSettings(); }));
$('set-fov').addEventListener('input', (e) => { Settings.fov = +e.target.value; applyAll(); syncSettingsUI(); saveSettings(); });
document.querySelectorAll('.qbtn[data-q]').forEach((b) => b.addEventListener('click', () => {
  Settings.quality = b.dataset.q; applyAll(); syncSettingsUI(); saveSettings();
}));
$('set-motion').addEventListener('change', (e) => {
  Settings.reducedMotion = e.target.checked; applyAll(); saveSettings();
});
$('btn-settings').addEventListener('click', (e) => { e.currentTarget.blur(); openSettings(true); });
$('btn-settings-pause').addEventListener('click', (e) => { e.currentTarget.blur(); openSettings(true); });
$('btn-settings-close').addEventListener('click', (e) => { e.currentTarget.blur(); openSettings(false); });

// everyone out there, each in their own chapter
const enemies = muster(scene, world, audio);
story.enemies = enemies;
world.bodies = enemies;       // who else is taking up room
// a Corvo gunshot is loud — it wakes every infected in earshot too
for (const e of enemies) e.onGunNoise = (pos, radius) => { for (const o of enemies) o.hearNoise(pos, radius); };
// spotting the player rallies nearby allies: a Corvo who sees you shouts and the gang
// converges; a roused infected draws the ones around it. They swarm the last-known spot.
for (const e of enemies) e.onSpotted = (pos, type) => {
  const radius = type === 'corvo' ? 30 : 18;
  for (const o of enemies) {
    if (o !== e && o.type === type && !o.dead && !o.cfg.march) o.hearNoise(pos, radius);
  }
};
// one of theirs has been found: the others come to it from where they are, and fan out
for (const e of enemies) e.onFound = (pos) => {
  for (const o of enemies) if (o !== e && o.type === 'corvo' && o.active && !o.dead && !o.cfg.boss && !o.idle && o.group.position.distanceTo(pos) < 26) o.searchFor(pos, 3 + Math.random() * 5);
  if (player.position.distanceTo(pos) < 34) after(3.2, () => company.say('found'));
};
// keep the shelter safe: nothing hunts you until you step out into the city (stage 1)
let combatArmed = false;

const tutorial = new Tutorial();
let listening = false;
const LISTEN_RANGE = 30;   // how far focus senses the infected
let paused = false;
let ended = false;
let started = false;
let dead = false;
let journalOpen = false;
const trail = [];
let paper = null;                                    // the map, made the first time it is unfolded
gamepad = ui.pad = new Pad({ player, weapons, ui, enemies, world, look: () => Settings.sensitivity, calm: () => Settings.reducedMotion, map: () => (paper?.open ? paper : null), changed: () => { applyStaticLang(); ui._tut = null; },
  fire: () => { weapons.fire(); ui.setWeapon(weapons); }, pause: () => { if (!started || ended || dead) return; if (paused) setPaused(false); else { document.exitPointerLock?.(); setPaused(true); } } });
let craftOpen = false;

player.uiBlocked = () => ui.holding || paused || journalOpen || craftOpen || settingsOpen || dead || !!paper?.open;
player.onBrickLand = (pos) => { for (const e of enemies) e.hearNoise(pos, 17, true); };
// a molotov shattering is loud and bright — it draws the whole block
player.onMolotovLand = (pos) => { for (const e of enemies) e.hearNoise(pos, 28, true); };
player.onVault = () => { for (const e of enemies) e.hearNoise(player.position, 5); };
player.onSplash = () => { for (const o of enemies) o.hearNoise(player.position, 24); ui.toast({ en: 'The Douro grips like a fist. You haul out, soaked and loud — too loud.', pt: 'O Douro agarra como um punho. Sais a custo, encharcada e barulhenta — barulhenta de mais.' }); };

// weapons wiring
weapons.enemies = enemies;
weapons.onNoise = (pos, radius) => { for (const e of enemies) e.hearNoise(pos, radius); if (radius > 12 && birds.flock && Math.hypot(birds.flock.x - pos.x, birds.flock.z - pos.z) < 90) birds.scare(pos.x, pos.z); };
weapons.onHudChange = () => ui.setWeapon(weapons);

// Nothing may materialise inside the player's view. Arming the city switches every
// enemy's mesh visible in one frame, and any of them already in your sightline simply
// appeared out of thin air in front of you — the "monsters out of nowhere" the player
// kept hitting on the walk out of the shelter. Enemies in view are held back, frozen
// and hidden, and each is revealed the frame it is out of sight.
const pendingReveal = new Set();
let cameRound = 0;
const _revFrustum = new THREE.Frustum();
const _revMat = new THREE.Matrix4();
const _revPos = new THREE.Vector3();

function seenByPlayer(pos) {
  _revPos.set(pos.x, pos.y + 1.0, pos.z);
  const dist = _revPos.distanceTo(camera.position);
  if (dist > 90) return false;                      // too far for a pop to register
  camera.updateMatrixWorld();                       // as of now, not as of the last frame drawn
  _revMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  _revFrustum.setFromProjectionMatrix(_revMat);
  if (!_revFrustum.containsPoint(_revPos)) return false;
  const c = camera.position;
  // the head over a parked car counts as seen just as much as the chest
  return world.physics.clear(c.x, c.y, c.z, pos.x, pos.y + 1.0, pos.z, SIGHT, 0.4) ||
    world.physics.clear(c.x, c.y, c.z, pos.x, pos.y + 1.65, pos.z, SIGHT, 0.4);
}

// no closer than this, and only the crowds that come past you on their own errand are let off
const ROOM = 15, latecomer = (e) => !!e.cfg.march || /^surge/.test(e.wave || '');
function armEnemy(e) {
  if (e.dead) return;
  if (!e.idle && (seenByPlayer(e.group.position) || (!latecomer(e) && e.group.position.distanceTo(player.position) < ROOM))) pendingReveal.add(e);   // stays frozen and hidden
  else { pendingReveal.delete(e); e.setActive(true); }
}

function updateReveals() {
  if (pendingReveal.size === 0) return;
  for (const e of pendingReveal) {
    if (!due(e, story)) { pendingReveal.delete(e); continue; }
    const d = e.group.position.distanceTo(player.position);
    // Behind your back is no better than in front of you, if it is close enough to touch.
    const late = latecomer(e), seen = seenByPlayer(e.group.position);
    if (!seen && d > (late ? 8 : ROOM)) { pendingReveal.delete(e); e.setActive(true); }
    else if (!late && d < 48 && (e.triedT || 0) < performance.now()) {
      // You are walking towards a place where somebody ought to be standing. They come round the
      // nearest corner instead, on their way to it.
      e.triedT = performance.now() + 400; const at = roundTheCorner(e);
      if (at) { e.group.position.set(at.x, at.y, at.z); pendingReveal.delete(e); e.setActive(true); cameRound++; }
    }
  }
}

// The nearest spot to where it belongs that you cannot see, that is not on top of you, and that it can walk from.
function roundTheCorner(e) {
  const h = e.home, P = player.position;
  for (const r of [4, 8, 12, 17, 23, 30, 38]) for (let k = 0, n = 8 + (r >> 1), o = h.x + h.z; k < n; k++) {
    const x = h.x + Math.cos(o + (k / n) * 6.283) * r, z = h.z + Math.sin(o + (k / n) * 6.283) * r; if (Math.hypot(x - P.x, z - P.z) < ROOM) continue;
    const y = world.groundAt(x, z, h.y + 3); if (Math.abs(y - h.y) > 5 || !world.nav.reachable(x, y, z)) continue;
    _corner.set(x, y, z); if (!seenByPlayer(_corner) && world.nav.path(x, y, z, h.x, h.y, h.z, 6000)?.length) return _corner;
  }
  return null;
}
const _corner = new THREE.Vector3();

story.onCheckpoint = () => autosave();
story.onStageChange = (n) => {
  audio.setDrone(n === 4 || n === 9);
  weather.setStage(n);
  if (n >= 1) autosave();
  // arm the city the moment you leave the shelter — no cheap deaths mid-prologue
  if (n >= 1) combatArmed = true;
  crowdT = 0;
};
// a wave comes at once, wherever it is standing
story.onWave = () => { crowdT = 0; };

// Who is in play. A body comes out of its box at a hundred metres, which is further than a
// pop can be seen, and goes back when it is well behind you or its chapter is over.
let crowdT = 0;
function updateCrowd(dt) {
  if (!combatArmed || (crowdT -= dt) > 0) return; crowdT = 0.25;
  const p = player.position;
  for (const e of enemies) {
    const q = e.group.position, d = Math.hypot(q.x - p.x, q.z - p.z);
    if (e.dead) { if (e.deathT > 1.5 && d > 120 && e.group.parent) { e.setActive(false); if (e.lootGlow) e.lootGlow.visible = false; } else if (e.deathT < 90 && d < 100 && !e.group.parent) e.setActive(true); continue; }
    // whoever belongs to the next stretch is already there when it comes into sight, and not from the moment you arrive
    const next = !e.wave && !e.idle && e.from === story.stage + 1; if (next && !e.active && d > 42 && d < 100 && !seenByPlayer(q)) { e.setActive(true); continue; }
    const wanted = due(e, story) || (next && e.active);
    if (wanted && d < 100) { if (!e.active && !pendingReveal.has(e)) armEnemy(e); } else if (e.active && (d > 135 || (!wanted && e.state !== 'chase' && !seenByPlayer(q)))) { e.setActive(false); if (d > 135 && !e.cfg.march) e.reset(); } else if (!wanted) pendingReveal.delete(e);
  }
}
story.onGameEnd = (text) => {
  ended = true;
  syncOverlay();
  audio.setHeartbeat(false);
  document.exitPointerLock?.();
  $('end-text').innerHTML = text;
  $('end-screen').classList.remove('hidden');
  $('hud').classList.remove('visible');
};

// ---------------------------------------------------------------- input
// Under automated capture there is no user gesture, so the request rejects and the
// lock-lost handler would pause the game mid-shot. testMode opts out of both.
let testMode = false;
function tryLockPointer() {
  if (testMode) return;
  try { renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); } catch (e) { /* not permitted */ }
}

// nearest enemy set up for a stealth takedown (unaware, player behind/beside it)
function findTakedownTarget() {
  let best = null, bestD = Infinity;
  for (const en of enemies) {
    if (!en.takedownReady(player.position)) continue;
    const d = Math.hypot(en.group.position.x - player.position.x, en.group.position.z - player.position.z);
    if (d < bestD) { bestD = d; best = en; }
  }
  return best;
}

// a shiv lets you kill anything up close — even alert, even face-to-face (great vs the blind
// ecos and cornered Corvos). Only offered when a free takedown isn't already available.
function findShivTarget() {
  if (player.shivs <= 0) return null;
  let best = null, bestD = Infinity;
  for (const en of enemies) {
    if (!en.active || en.dead) continue;
    if (en.takedownReady(player.position)) continue;   // free takedown wins
    const d = Math.hypot(en.group.position.x - player.position.x, en.group.position.z - player.position.z);
    // feet to feet: player.position is the eye, so the same floor is already 1.68 apart
    if (en.idle) continue;
    if (d < 2.1 && Math.abs(en.group.position.y - (player.position.y - 1.68)) < 1.4 && d < bestD) {
      bestD = d; best = en;
    }
  }
  return best;
}

// Which birds live where: gulls along the water, crows about the Sé, pigeons everywhere else. Whoever walks puts them up.
const _who = [], SE = { x: 118, z: -262 };
// Everybody who could put a foot to something lying in the street. Beatriz looks where she walks.
const _feet = [];
function kicked(dt, eye) {
  _feet.length = 0; if (started && !player.seat && player.grounded) _feet.push([ines.group, player.crouching, 'player']); if (follower.group.visible) _feet.push([follower.group, true, 'follower']);
  for (const e of enemies) if (e.active && !e.dead && e.group.visible && e.group.position.distanceToSquared(player.position) < 1200) _feet.push([e.group, false, 'enemy']); litter.update(dt, eye, _feet);
}
// whoever is pressing the grass down: the two of them, and the nearest of the others, on their feet or not
const _stood = [];
function standing() {
  _stood.length = 0; if (started) _stood.push(ines.group.position); if (follower.group.visible) _stood.push(follower.group.position);
  for (const e of enemies) if (_stood.length < 6 && e.group.visible && e.group.position.distanceToSquared(player.position) < 900) _stood.push(e.group.position); return _stood;
}
function fly(dt, eye) {
  _who.length = 0; const f = birds.flock; if (f) { if (started) _who.push([player.position.x, player.position.z, player.crouching ? 2.4 : player.running ? 8 : 5]); if (follower.group.visible) _who.push([follower.group.position.x, follower.group.position.z, 2.2]); for (const e of enemies) if (e.active && !e.dead) _who.push([e.group.position.x, e.group.position.z, 4]); }
  birds.update(dt, eye, camera.rotation.y + Math.PI, _who, seen < 0.45 ? null : eye.y < WATER_Y + 13 ? 'gull' : Math.hypot(eye.x - SE.x, eye.z - SE.z) < 120 ? 'crow' : 'pigeon', weather.fall ?? 0);
}

// Which ambience belongs where you are standing: room tone indoors, the river on the
// quays, wind over the deck.
const zoneFor = (p) => zoneAt(world, p);

// Screen-relative bearing of a world position: 0 = dead ahead, +right, -left.
// The player's forward is (-sin yaw, -cos yaw), i.e. world bearing yaw + PI.
function bearingTo(pos) {
  const dx = pos.x - player.position.x, dz = pos.z - player.position.z;
  let rel = Math.atan2(dx, dz) - (player.yaw + Math.PI);
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  return -rel;   // CSS rotates clockwise, world bearing runs the other way
}

// A body you put down can be searched once — the scavenging half of the crafting loop.
// Corvos carried gear; the infected only have the rags and bottles they died holding.
function findLootTarget() {
  let best = null, bestD = Infinity;
  for (const en of enemies) {
    if (!en.dead || en.looted || en.deathT < 0.6) continue;
    const d = Math.hypot(en.group.position.x - player.position.x, en.group.position.z - player.position.z);
    if (d < 2.4 && Math.abs(en.group.position.y - player.position.y) < 2.5 && d < bestD) { bestD = d; best = en; }
  }
  return best;
}

function doLoot(target) {
  target.markLooted();   // also puts out the unsearched-body glow
  ines.pick();
  audio.play('pickup');
  const got = [];
  const roll = () => Math.random();
  if (target.type === 'corvo') {
    // scavengers came equipped
    if (roll() < 0.55 && weapons.owned.revolver) { weapons.addAmmo('revolver', 2); got.push({ en: 'revolver rounds ×2', pt: 'munições de revólver ×2' }); }
    if (roll() < 0.3 && weapons.owned.shotgun) { weapons.addAmmo('shotgun', 1); got.push({ en: 'a shell', pt: 'um cartucho' }); }
    if (roll() < 0.45) { player.addComponent('blade'); got.push({ en: 'a blade', pt: 'uma lâmina' }); }
    if (roll() < 0.4) { player.addComponent('alcohol'); got.push({ en: 'alcohol', pt: 'álcool' }); }
    if (roll() < 0.35) { player.addComponent('rag'); got.push({ en: 'a rag', pt: 'um pano' }); }
    if (roll() < 0.2) { player.bandages++; got.push({ en: 'a bandage', pt: 'uma ligadura' }); }
  } else {
    if (roll() < 0.4) { player.addComponent('rag'); got.push({ en: 'a rag', pt: 'um pano' }); }
    if (roll() < 0.28) { player.addComponent('scrap'); got.push({ en: 'scrap', pt: 'sucata' }); }
    if (roll() < 0.16) { player.addComponent('alcohol'); got.push({ en: 'alcohol', pt: 'álcool' }); }
  }
  ui.setSupplies(player.bandages, player.bricks, player.molotovs);
  ui.setShivs(player.shivs);
  ui.setWeapon(weapons);
  if (craftOpen) ui.renderCraft(player);
  if (got.length === 0) {
    ui.toast({ en: 'Nothing. Pockets already turned out.', pt: 'Nada. Já lhe viraram os bolsos.' });
  } else {
    const en = got.map((g) => g.en).join(', ');
    const pt = got.map((g) => g.pt).join(', ');
    ui.toast({ en: `Searched the body: ${en}.`, pt: `Revistaste o corpo: ${pt}.` });
  }
}

function doTakedown(target) {
  ines.kill(target); target.silentKill();
  player.frozen = true;
  ui.toast(target.type === 'corvo'
    ? { en: 'You take him from behind — a hand over the mouth, and it is done. No shot, no shout.', pt: 'Apanha-lo por trás — uma mão na boca, e está feito. Sem tiro, sem grito.' }
    : { en: 'You drive the blade home before it can click. Silence holds.', pt: 'Cravas a lâmina antes que ele consiga estalar. O silêncio aguenta-se.' });
  after(0.38, () => { player.frozen = false; });
}

function doShivKill(target) {
  player.shivs--;
  ines.kill(target); target.silentKill();
  ui.setShivs(player.shivs);
  player.frozen = true;
  ui.toast(target.type === 'eco'
    ? { en: 'The shiv goes in before it can screech. It folds without a sound.', pt: 'A navalha entra antes que ele guinche. Dobra-se sem um som.' }
    : { en: 'No angle, no time — just the shiv, quick and final.', pt: 'Sem ângulo, sem tempo — só a navalha, rápida e final.' });
  after(0.38, () => { player.frozen = false; });
}

// craft recipe #i from the open menu
function tryCraft(i) {
  const r = RECIPES[i];
  if (r && player.craft(r.id)) {
    ui.renderCraft(player);
    ui.setSupplies(player.bandages, player.bricks, player.molotovs);
    ui.setShivs(player.shivs);
  } else {
    audio.play('click');   // nothing to build with — soft feedback
  }
}

document.addEventListener('keydown', (e) => {
  if (!started || ended || dead) return;
  // Behind the pause screen only Escape means anything. Before this the number keys
  // swapped weapons, F lit the torch and J opened the notebook over the menu.
  if (paused || settingsOpen) {
    if (e.code === 'Escape' && !document.pointerLockElement) {
      if (settingsOpen) openSettings(false); else setPaused(false);
    }
    return;
  }
  if (paper?.open) {
    if (e.code === 'KeyM' || e.code === 'Tab' || (e.code === 'Escape' && !document.pointerLockElement)) { paper.toggle(false); syncOverlay(); e.preventDefault(); } else if (paper.key(e.code)) e.preventDefault();
    return;
  }
  if (e.code === 'KeyM' || e.code === 'Tab') {
    e.preventDefault();
    if (!ui.holding && !craftOpen && !journalOpen && story.stage >= 0) { paper ||= new PaperMap({ world, story, player, audio, trail }); paper.toggle(true); syncOverlay(); }
    return;
  }
  if (e.code === 'KeyE' || e.code === 'Enter') {
    if (ui.holding || (ui.dialogueActive && e.code === 'Enter')) {
      if (!ui.choiceMode) ui.advanceDialogue();
      e.preventDefault();
      return;
    }
    const td = findTakedownTarget();
    if (td) { doTakedown(td); return; }
    const sv = findShivTarget();
    if (sv) { doShivKill(sv); return; }
    const it = story.currentInteractable(player.position, player.forward());
    if (it) { story.use(it); return; }
    const body = findLootTarget();
    if (body) doLoot(body); else if (ui.dialogueActive) ui.advanceDialogue();   // nothing here to touch: on with the conversation
  } else if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
    const n = Number(e.code.slice(-1));
    if (ui.dialogueActive && ui.choiceMode) { ui.pickChoice(n - 1); return; }
    if (craftOpen) { tryCraft(n - 1); return; }        // in the craft menu, 1/2/3 build
    if (!ui.holding) weapons.switchTo(['plank', 'revolver', 'shotgun'][n - 1]);
  } else if (e.code === 'KeyR') {
    if (!ui.holding && weapons.reload()) ui.setWeapon(weapons);
  } else if (e.code === 'KeyX') {
    // crafting menu — only with full control (not mid-dialogue/pause)
    if (craftOpen) { craftOpen = ui.toggleCraft(player, false); }
    else if (player.canControl) { craftOpen = ui.toggleCraft(player, true); }
  } else if (e.code === 'KeyJ') {
    if (!ui.holding) journalOpen = ui.toggleJournal();
  } else if (e.code === 'KeyQ') {
    if (player.throwBrick(scene)) {
      ui.setSupplies(player.bandages, player.bricks, player.molotovs);
      for (const en of enemies) en.hearNoise(player.position.clone(), 6); // the throw itself is a small sound
    }
  } else if (e.code === 'KeyG') {
    if (player.throwMolotov(scene)) {
      ui.setSupplies(player.bandages, player.bricks, player.molotovs);
      for (const en of enemies) en.hearNoise(player.position.clone(), 6); // the throw itself
    }
  } else if (e.code === 'KeyH') {
    if (player.heal()) {
      ui.setSupplies(player.bandages, player.bricks, player.molotovs);
      ui.setHealth(player.health, player.maxHealth);
      ui.toast({ en: 'You bind the wound tight. It will hold.', pt: 'Apertas bem a ligadura. Vai aguentar.' });
    }
  } else if (e.code === 'KeyF') {
    player.setTorch(!player.torchOn);
    ui.setTorch(player.torchOn);
  } else if (e.code === 'KeyP') {
    setFpsShown(!fpsShown);
  } else if (e.code === 'Escape' && !document.pointerLockElement) {
    if (settingsOpen) { openSettings(false); return; }
    setPaused(!paused);
  }
});

document.addEventListener('mousedown', (e) => {
  if (!started || ended || paused || dead) return;
  if (ui.holding) {
    if (!ui.choiceMode) ui.advanceDialogue();
    return;
  }
  if (!document.pointerLockElement) { tryLockPointer(); return; }
  if (!player.canControl) return;   // a click with the kit or the notebook open is not a shot
  if (e.button === 0) { weapons.fire(); ui.setWeapon(weapons); }
  else if (e.button === 2) { weapons.aiming = true; }
});
document.addEventListener('mouseup', (e) => {
  if (e.button === 2) weapons.aiming = false;
});
document.addEventListener('contextmenu', (e) => { if (started) e.preventDefault(); });

// Hit feedback: crosshair pip, plus a beat of hitstop. Freezing the simulation for a
// few frames on contact is what makes a hit land — without it a kill is bookkeeping.
// Scaled so the strongest event is unmistakable and a body shot stays subtle.
player.onDeath = () => onPlayerDeath();

let hitstopT = 0;
const hitstop = (sec) => { hitstopT = Math.max(hitstopT, Settings.reducedMotion ? sec * 0.4 : sec); };
weapons.onHit = (headshot, killed) => {
  gamepad.rumble(killed ? 0.6 : 0.3, 0.35, 90);
  ui.hitMarker(headshot, killed);
  hitstop(headshot ? 0.085 : (killed ? 0.065 : 0.03));
};

document.addEventListener('wheel', (e) => {
  if (!started || ended || paused || dead || ui.holding || !player.canControl) return;
  if (!document.pointerLockElement) return;
  weapons.cycle(e.deltaY > 0 ? 1 : -1);
}, { passive: true });

document.addEventListener('pointerlockchange', () => {
  if (!started || ended || dead || testMode) return;
  if (!document.pointerLockElement && !paused) setPaused(true);     // in the middle of a sentence too: it is held, and picked up again
});

// autosave on every checkpoint, and surface it quietly
function autosave() {
  if (!started || ended || dead) return;
  if (saveGame({ story, player, weapons, ui, enemies, trail })) ui.toast(UI_TEXT.saved, 1800);
}

// A full-screen overlay owns the frame — the HUD steps out of the way rather than
// printing the objective bar and the kit strip through the middle of the menu.
function syncOverlay() {
  // Read the sheets from the DOM, not from craftOpen/journalOpen: the toggle calls this
  // before its return value is assigned, so the flag it would read is the stale one —
  // and the HUD stayed hidden after every notebook until the next pause.
  const sheet = $('craft').style.display === 'block' || $('journal').style.display === 'block' || !!paper?.open;
  document.body.classList.toggle('overlay', paused || dead || ended || settingsOpen || sheet);
}

function setPaused(on) {
  paused = on; audio.voices.hold(on);
  if (on && craftOpen) craftOpen = ui.toggleCraft(player, false);  // Esc/blur closes the kit too
  if (on) paper?.toggle(false);
  $('pause-screen').classList.toggle('hidden', !on);
  if (!on) ui.wakeObjective(5000);
  syncOverlay();
  if (!on) tryLockPointer();
}

// language toggle — flips EN/PT and re-renders every visible string live
applyStaticLang();
$('btn-lang').addEventListener('click', (e) => {
  e.currentTarget.blur();
  setLang(Lang.cur === 'en' ? 'pt' : 'en'); Settings.lang = Lang.cur; saveSettings(); audio.voices.learn();
  applyStaticLang();
  ui.refreshObjective();
  ui.renderJournal();
  if (craftOpen) ui.renderCraft(player);
});

// a finished or abandoned run can be resumed from the last checkpoint
if (hasSave()) $('btn-continue').style.display = '';
$('btn-continue').addEventListener('click', (e) => {
  e.currentTarget.blur();
  pendingLoad = true;
  $('btn-start').click();
});
let pendingLoad = false;

$('btn-start').addEventListener('click', (e) => {
  e.currentTarget.blur();
  started = true;
  audio.init();
  audio.resume();
  audio.music.stop('title', 5);
  applyAll();               // the audio context exists now — honour the saved volume
  audio.sounds.land = world.land; audio.sounds.inside = (p) => world.land.skyAt(p.x, p.y + 1, p.z) < 0.12; audio.sounds.blocked = (p) => { const e = follow.ears.position; return !world.physics.clear(e.x, e.y, e.z, p.x, (p.y ?? 0) + 0.9, p.z, 2, 0.4); };
  audio.listener = follow.ears; // positional audio: from where she stands, turned the way you look
  $('title-screen').classList.add('hidden');
  ui.showHud();
  ui.setHealth(player.health, player.maxHealth);
  ui.setSupplies(player.bandages, player.bricks, player.molotovs);
  ui.setShivs(player.shivs);
  ui.setWeapon(weapons);
  tryLockPointer();
  player.enabled = true;
  if (pendingLoad) {
    pendingLoad = false;
    const ok = loadGame({ story, player, weapons, ui, follower, enemies, trail,
      onStage: (n) => { combatArmed = n >= 1; crowdT = 0; } });
    if (ok) {
      weather.setStage(story.stage, true);
      ui.setHealth(player.health, player.maxHealth);
      ui.setSupplies(player.bandages, player.bricks, player.molotovs);
      ui.setShivs(player.shivs);
      ui.setWeapon(weapons);
      tutorial.skipAll();
      ui.toast({ en: 'Picking up where you left off.', pt: 'A retomar de onde ficaste.' });
    } else {
      story.begin();
    }
  } else {
    clearSave();
    story.begin();
  }
});

// the sheets are modal enough that the HUD should step out from under them too
ui.onSheetToggle = () => syncOverlay();
$('craft-close').addEventListener('click', () => { craftOpen = ui.toggleCraft(player, false); });
$('journal-close').addEventListener('click', () => { journalOpen = ui.toggleJournal(false); });
// craft rows are buttons now, so the mouse can do what the number keys always could
$('craft-recipes').addEventListener('click', (e) => {
  const row = e.target.closest('[data-recipe]');
  if (row && !row.disabled) tryCraft(+row.dataset.recipe);
});

$('btn-controls').addEventListener('click', (e) => {
  const b = e.currentTarget;
  const open = b.getAttribute('aria-expanded') !== 'true';
  b.setAttribute('aria-expanded', String(open));
  $('controls-panel').classList.toggle('open', open);
});

$('btn-resume').addEventListener('click', (e) => { e.currentTarget.blur(); setPaused(false); });
$('btn-quit').addEventListener('click', () => window.location.reload());
$('btn-restart').addEventListener('click', () => window.location.reload());
$('btn-respawn').addEventListener('click', (e) => {
  e.currentTarget.blur();
  dead = false; ines.wake(); follow.fresh = true;
  syncOverlay();
  $('death-screen').classList.add('hidden');
  story.respawn();
  for (const en of enemies) { en.reset(); if (!en.dead) { en.setActive(false); pendingReveal.delete(en); } }
  crowdT = 0;
  ui.setHealth(player.health, player.maxHealth);
  ui.fade(false);
  tryLockPointer();
});

function onPlayerDeath() {
  if (dead || !started || ended) return;
  dead = true; ines.die();
  syncOverlay();
  weapons.aiming = false;
  // drop focus mode cleanly
  listening = false; player.focusing = false;
  engine.u.listen.value = engine.u.hurt.value = 0;
  for (const e of enemies) e.setGhost(false);
  story.onDeath();
  ui.fade(true);
  document.exitPointerLock?.();
  setTimeout(() => {
    $('death-screen').classList.remove('hidden');
    const n = story.stage;
    $('death-sub').textContent = tr(n >= 11 ? { en: 'so close that Beatriz can see the light they left on', pt: 'tão perto que a Beatriz já vê a luz que deixaram acesa' }
      : n >= 9 ? { en: 'the river is a long way down — the far bank stays a rumor', pt: 'o rio fica muito lá em baixo — a outra margem fica um boato' }
      : n === 8 ? { en: 'the bells go on without you — Beatriz\'s footsteps fade into the rain', pt: 'os sinos continuam sem ti — os passos da Beatriz somem-se na chuva' }
      : n === 7 ? { en: 'the tower stays silent — nobody else knows the handle was found', pt: 'a torre continua calada — mais ninguém sabe que a manivela apareceu' }
      : n >= 5 ? { en: 'one more bed on the avenue — Beatriz pulls the blanket up, like her mother did', pt: 'mais uma cama na avenida — a Beatriz puxa o cobertor para cima, como a mãe fazia' }
      : n === 4 ? { en: 'twenty thousand tiles, and nobody left to count them', pt: 'vinte mil azulejos, e ninguém para os contar' }
      : { en: 'the ash takes you — Beatriz\'s footsteps fade uphill, alone', pt: 'a cinza leva-te — os passos da Beatriz somem-se pela subida, sozinha' });
  }, 900);
}

// ---------------------------------------------------------------- loop
const clock = new THREE.Timer();
// screenshot freeze: simulation stops on the next frame boundary, rendering does not.
// Everything time-driven reads `simT`, so freezing it also stills the sky, the ash,
// the grain and the title drift — the frame a capture gets is the frame it asked for.
let frozen = false;
let simT = 0, blownAt = 0;

// Dynamic resolution. The target is 60 frames a second: when a second averages longer than
// that, the city is drawn a step smaller before it is rebuilt at full size. A 60Hz screen
// never shows a frame faster than 16.7ms, so "there is room" cannot be read off the clock.
// Instead it tries the step back up now and then, and waits longer after each try that fails.
// The capture harness runs on a fixed step and keeps its exact resolution.
let resEma = 16.7, resHold = 0, resTry = 6, resWait = 6, resUp = false;
function adaptResolution(delta) {
  if (testMode || frozen || paused || !started) return;
  resEma += (Math.min(delta, 0.05) * 1000 - resEma) * 0.05;
  resHold += delta; resTry -= delta;
  if (resHold < 1.2) return;
  resHold = 0;
  let next = resScale;
  if (resEma > 18 && resScale > 0.62) {
    next = Math.max(0.62, resScale * 0.9);
    if (resUp) resWait = Math.min(60, resWait * 2);          // the last step up did not hold
    resTry = resWait; resUp = false;
  } else if (resScale < 1 && (resEma < 11 || (resEma < 17.2 && resTry <= 0))) {
    next = Math.min(1, resScale * 1.1); resTry = resWait; resUp = true;
  } else resUp = false;
  if (next === resScale) return;
  resScale = next; resEma = 16.7;
  engine.setScale(resScale);
}

// Things that happen a moment from now, in game time: they wait out a pause and a
// hitstop the way everything else does, which a setTimeout never did.
const pending = [];
function after(sec, fn) { pending.push({ t: sec, fn }); }

const _lie = new THREE.Vector3(), viewNow = () => (weapons.aiming ? 'aim' : ui.holding || (player.regard && !player.moving) ? 'talk' : player.crouching ? 'low' : player.running ? 'run' : 'walk');

// One step of the world. No drawing in here: the loop runs it once or twice a frame, and
// the test harness can run a minute of play in a second.
function tick(dt) {
  // Hitstop scales the simulation only; the frame keeps rendering and the timer runs
  // on real time, or the freeze would extend itself.
  if (hitstopT > 0) { hitstopT = Math.max(0, hitstopT - dt); dt *= 0.14; }
  simT += dt;
  const t = simT;
  for (let i = pending.length - 1; i >= 0; i--) {
    if ((pending[i].t -= dt) <= 0) pending.splice(i, 1)[0].fn();
  }

  world.update(t, dt); gamepad.update(dt);
  if (!started) audio.tick(dt);        // the river, and the tune, under the title
  if (started && !ended && !dead) {
    if (!paused && !frozen && !paper?.open) {          // unfolding a map stops the clock
      // listen mode (hold V) — focus to sense the infected through walls; roots you to a creep
      const wasListening = listening;
      listening = (!!player.keys['KeyV'] || window.__forceListen) && player.canControl;
      player.focusing = listening;
      walked(trail, player.position);
      if (listening && !wasListening) audio.play('focusIn');
      engine.u.listen.value += ((listening ? 0.9 : 0) - engine.u.listen.value) * Math.min(1, dt * 7);
      { const h = Math.max(0, Math.min(1, (40 - player.health) / 28)); engine.u.hurt.value += (h - engine.u.hurt.value) * Math.min(1, dt * 2.5); }
      const pulse = 0.5 + 0.5 * Math.sin(t * 5);

      player.regard = story.regard(); ines.body.regard = player.regard; eyesOn(ines.body); player.update(dt, scene, enemies);
      weapons.atEase = ui.holding || (ui.dialogueActive && !ui.hushed && !weapons.busy && !player.running);
      follow.update(dt, player, viewNow(), { baseFov: Settings.fov, calm: Settings.reducedMotion }); weapons.update(dt); ines.sight = weapons.aiming || ines.front > 0 ? weapons.sight : null; ines.update(dt);
      story.update(t, dt, player.position);
      follower.low = player.crouching;
      follower.update(dt, t, player.position, player.yaw, player.moving); if (player.seat) follower.figure.mesh.userData.look.thin = 0; else follow.past(dt, follower.group, follower.figure.mesh.userData.look);
      story.mouths(dt); ui.tickDialogue(dt);
      audio.tick(dt);
      audio.setZone(zoneFor(player.position), weather.outdoors); audio.sounds.wet = weather.fall ?? 0;
      ui.setWeapon(weapons); // keep reload/ammo readout live
      audio.setHeartbeat(player.health > 0 && player.health <= 30);

      updateCrowd(dt);
      updateReveals();
      world.nav.update(player.position.x, player.feet, player.position.z);
      world.nav.updateField(player.position.x, player.feet, player.position.z, dt);
      world.navBudget = 2;
      world.windups = 0;
      // A change of weapons takes as long as it takes a person, and that is not held against her: nobody sets out on a
      // blow meanwhile. Only so long, and it has to be earned again, or changing to and fro would be a shield.
      const full = weapons.drawing && (world.spare ?? SPARE) > 0; world.spare = Math.min(SPARE, (world.spare ?? SPARE) + (full ? -dt : dt * 0.15));
      world.nextBlow = full ? Math.max(dt * 1.5, world.nextBlow ?? 0) : Math.max(0, (world.nextBlow ?? 0) - dt);
      for (const e of enemies) if (e.active && !e.dead && e.windT > 0) world.windups++;

      // enemies
      let maxSuspicion = 0;
      let hunter = null, hunterD = Infinity;
      let deadInfected = 0, deadCorvos = 0;
      // Whatever takes the controls away stops everybody else too: a runner mid-chase when
      // a scene began was a death you could only watch. Talk in passing takes nothing away.
      const holdEnemies = ui.holding || player.frozen;
      for (const e of enemies) {
        const d = e.group.position.distanceTo(player.position);
        if (holdEnemies && !e.dead) { e.setGhost(false); continue; }
        if (e.dead) {
          if (!e.mourned) { e.mourned = true; if (e.type === 'corvo' && e.deathT < 2) { const f = enemies.find((o) => o !== e && o.type === 'corvo' && o.active && !o.dead && o.state === 'chase' && o.group.position.distanceTo(e.group.position) < 28); if (f) after(0.6, () => { if (!f.dead && f.active) audio.voices.bark(f, 'down'); }); } }
          if (e.deathT < 98) { if (e.type === 'corvo') deadCorvos++; else deadInfected++; }
          if (e.deathT < 2) e.update(dt, t, player.position, false, false, () => {});
          e.setGhost(false);
          continue;
        }
        if (!e.active || (d > 95 && !e.cfg.march)) { e.setGhost(false); continue; } // not in play
        e.preyLow = player.crouching;
        e.perceiveSteps(player.position, player.running, player.moving, player.crouching, dt);
        e.update(dt, t, player.position, player.moving, player.running, (dmg) => {
          if (!player.takeDamage(dmg)) return;
          ui.flashDamage(); gamepad.rumble(0.8, 0.5, 190);
          ui.showDamageFrom(bearingTo(e.group.position));   // which way the hit came from
          ui.setHealth(player.health, player.maxHealth);
          if (player.health <= 0) onPlayerDeath();
        });
        // An enemy that has committed to the chase reported zero here, so the meter went
        // blank at the exact moment you were in danger. Track the two states separately.
        if (d < 46) {
          if (e.state === 'chase') { if (d < hunterD) { hunterD = d; hunter = e; } }
          else maxSuspicion = Math.max(maxSuspicion, e.suspicion >= 1 ? 0 : e.suspicion);
        }
        // reveal within focus range, coloured by how alert it is
        if (listening && e.active && d < LISTEN_RANGE) {
          const col = e.state === 'chase' ? 0xff4634 : (e.suspicion > 0.4 ? 0xffb648 : 0xcfe0ff);
          e.setGhost(true, col, pulse);
        } else {
          e.setGhost(false);
        }
      }
      if (!holdEnemies) keepApart(dt, player, ines.pack.group, enemies, follower);
      story.infectedKilled = Math.max(story.infectedKilled, deadInfected);
      story.corvosKilled = Math.max(story.corvosKilled, deadCorvos);
      ui.setDetection(maxSuspicion, !!hunter);
      // A hunter close enough to actually be on you, or a hit taken in the last half
      // second, holds story beats back. Any chase within 46m was too wide: a corvo
      // across the terrace could keep a beat suppressed forever and the stage could
      // never advance.
      story.combatHot = (!!hunter && hunterD < 14) || player.hurtT > 0; weapons.alarmed = !!hunter && hunterD < 22; ines.foe = player.foe = hunter && hunterD < 5 ? hunter : null; world.slip = player.slipT;
      audio.music.danger = hunter ? 1 : maxSuspicion;
      if (!holdEnemies) company.update(dt, { enemies, hunter, hunterD, rel: hunter ? bearingTo(hunter.group.position) : 0 });
      // Point at the nearest hunter while it is off screen. Something sprinting at your
      // back with no cue is what "it appeared out of nowhere" actually means.
      if (hunter) {
        const rel = bearingTo(hunter.group.position);
        const offScreen = Math.abs(rel) > 0.55;      // roughly outside the view cone
        ui.setThreat(offScreen ? rel : null, hunterD < 9);
      } else {
        ui.setThreat(null);
      }

      // aim-down-sights only makes sense with a gun and full control
      if (!player.canControl || !weapons.activeWeapon || weapons.activeWeapon.kind !== 'gun') weapons.aiming = false;

      // prompt: stealth takedown takes priority over story interactions
      const td = findTakedownTarget();
      if (td) {
        ui.prompt({ en: 'Silent takedown', pt: 'Execução silenciosa' }, 'E');
      } else if (findShivTarget()) {
        ui.prompt({ en: 'Shiv kill', pt: 'Matar com a navalha' }, 'E');
      } else {
        const it = story.currentInteractable(player.position, player.forward());
        if (it) ui.prompt(it.prompt);
        else if (findLootTarget()) ui.prompt({ en: 'Search the body', pt: 'Revistar o corpo' }, 'E');
        else ui.prompt(null);
      }
      // crosshair tells you when the plank will actually connect
      ui.setMeleeReady(weapons.meleeReady());
      // and how wide the shot will actually go: the weapon's own cone, opened up by
      // running and hip fire, drawn in by aiming
      const aw = weapons.activeWeapon;
      if (aw && aw.kind === 'gun') {
        const cone = aw.spread * (weapons.aiming ? 0.28 : 1);
        const move = player.running ? 9 : (player.moving ? 4 : 0);
        ui.setSpread(5 + cone * 620 + move, weapons.aiming); ui.setTarget(weapons.aiming && !!weapons.onTarget, !weapons.aiming);
      } else {
        ui.setSpread(7, false); ui.setTarget(false, !weapons.meleeReady());
      }
      ui.setCrouched(player.crouching);
      ui.setListening(listening);
      ui.setStamina(player.stamina, player.maxStamina, player.staminaLock);
      ui.setTutorial(tutorial.update(dt, {
        stage: story.stage, crouching: player.crouching, listening,
        craftOpen, mapSeen: !!paper, foeClose: !!player.foe && player.foe.group.position.distanceTo(player.position) < 4.2, slipping: !!player.slip, components: Object.values(player.components).reduce((a, b) => a + b, 0),
      }));
      ui.updateMarker(camera, story.markerTarget(dt), player.position, story.guide.left);
      const st = story.stage >= 1 && seen > 0.3 ? story.guide.turned(player.position.x, player.position.z, player.position.y, dt) : null;
      if (st) ui.streetPlate(st);
    }
  } else if (started && dead && !paused && !frozen) {
    // she goes down, and the city goes on without her for a moment
    ines.update(dt); player.pitch += (-0.62 - player.pitch) * Math.min(1, dt * 1.6); player.trauma = Math.max(0, (player.trauma || 0) - dt * 1.7); follow.update(dt, player, 'fall', { baseFov: Settings.fov, calm: Settings.reducedMotion, spot: ines.body.bones.chest.getWorldPosition(_lie) });
  } else if (!started) {
    // title screen drift over the rooftops
    // out over the river, looking back at the Ribeira with the bridge coming in on the right
    const a = t * 0.03;
    camera.position.set(-46 + Math.sin(a) * 16, 15 + Math.sin(a * 0.6) * 1.5, 176 + Math.cos(a * 0.7) * 6);
    camera.lookAt(96 + Math.sin(a * 0.5) * 6, 30, -30);
  }
}

// Nothing moves while the game is paused, so nothing needs drawing: once the still picture has
// gathered itself, a few frames a second are enough to notice a window that was resized. The
// same goes for a title screen nobody is looking at: left open in another tab, it kept the
// graphics card so busy that nothing else in the browser could get hold of it.
let still = 0; addEventListener('resize', () => { still = 0; });
function frame(at) {
  requestAnimationFrame(frame);
  const away = !document.hasFocus(); still = !testMode && !frozen && ((paused && (!settingsOpen || away)) || (!started && away)) ? still + 1 : 0; if (still > 120 && still % 24) return;
  const cpu0 = performance.now();
  // one frame = several renderer.render calls (shadow map, scene, post quads). Let the
  // counters accumulate across all of them and reset once, so the diagnostics report
  // the real per-frame cost instead of whatever the last fullscreen quad happened to be.
  renderer.info.reset();
  // Under automated capture the simulation runs on a fixed step. States settle by
  // running a counted number of frames, and with a wall-clock delta those frames advance
  // the world by a slightly different amount every run — enough for enemy AI to land
  // somewhere else and for a pixel baseline to compare against noise rather than render.
  // Time is the screen's, not the moment this line is reached: that wanders by milliseconds
  // from frame to frame, and every step taken by it is a little too long or too short.
  const raw = Math.max(0, Math.min(clock.update(at).getDelta(), 0.05));
  const dt = frozen ? 0 : (testMode ? 1 / 60 : raw);
  // A slow frame is simulated as several short steps, never as one long one.
  const steps = Math.max(1, Math.ceil(dt / 0.024));
  for (let n = 0; n < steps; n++) tick(dt / steps);
  const t = simT; ui.glass(dt, engine.u, Settings.reducedMotion);
  // keep only the nearby lights live and the shadow frustum tight around the player
  world.updateLights(camera.position, dt);

  engine.u.time.value = propTime.value = gameClock.value = t;
  near.update(camera.position, dt);
  city.update(camera.position, engine.shadows); staged.batch?.sort(camera.position); meadow?.update(camera, standing());
  const eye = started ? player.position : camera.position;
  enterRoom(eye);
  engine.u.floor.value = land.at(camera.position.x, camera.position.z) - 4;
  // the eye opens up in the dark and the haze stays out of doors
  seen += (skyAt(eye) - seen) * (_eyeAt.distanceToSquared(eye) > 36 ? 1 : Math.min(1, dt * 1.6));     // at once after a jump
  _eyeAt.copy(eye);
  engine.u.exposure.value = iris(seen) * Settings.brightness;
  engine.u.haze.value = 0.10 + 0.90 * Math.min(1, seen * 2.2);
  weather.calm = Settings.reducedMotion; { const gone = frozen ? 0 : Math.max(0, Math.min(0.05, t - blownAt)); weather.blow(gone); strays.update(gone, eye); fly(gone, eye); kicked(gone, eye); blownAt = t; }      // on the game's clock: it stops when the game does
  weather.update(dt, camera.position, Math.min(1, seen * 1.8));
  if (!window.__simOnly) engine.render();      // the checks run the game without drawing it
  adaptResolution(raw);
  // Work actually done this frame. Frame *delta* is pinned to the display refresh, so
  // it looks identical at 60fps whether there is 2ms of headroom or none; this is the
  // number that says how close the game is to missing a frame.
  cpuTimes.push(performance.now() - cpu0);
  if (cpuTimes.length > 180) cpuTimes.shift();

  // rolling FPS + worst-frame tracking (the counter reports both — an average alone
  // hides the stutter that actually gets noticed)
  fpsFrames++;
  frameTimes.push(dt * 1000);
  if (frameTimes.length > 180) frameTimes.shift();
  const now = performance.now();
  if (now - fpsLast >= 500) {
    fpsValue = Math.round((fpsFrames * 1000) / (now - fpsLast));
    fpsFrames = 0;
    fpsLast = now;
    if (fpsShown) {
      const sorted = [...frameTimes].sort((a, b) => a - b);
      const med = sorted[Math.floor(sorted.length / 2)] || 0;
      const p99 = sorted[Math.floor(sorted.length * 0.99)] || 0;
      const cls = (v) => (v > 33 ? 'bad' : v > 17 ? 'warn' : '');
      $('fps').innerHTML =
        `<span class="${cls(med)}">${fpsValue} fps</span> <small>${med.toFixed(1)} ms</small><br>` +
        `<small>worst</small> <span class="${cls(p99)}">${p99.toFixed(1)} ms</span>`;
    }
  }
}
// Warm the shader cache before the first frame — otherwise the first time each material
// is seen the driver compiles it mid-frame and the game hitches as you enter new areas.
await texturesReady();                              // the scans, the city's and everybody's
light(scene);
const strays = new Strays(scene, world.land, world.physics), birds = new Birds(scene, world.land, world.physics, (x, z, y) => world.groundAt(x, z, y + 0.9) ?? world.land.at(x, z)), litter = new Litter(scene, world.land, world.physics); birds.dry = litter.dry = WATER_Y + 1.2;
const meadow = city.batched && Settings.quality !== 'low' ? new Meadow(scene, world.land, { reach: Settings.quality === 'medium' ? 32 : 44 }) : null; meadow?.update(camera);
litter.onTap = (p, kind, loud) => audio.play(`${kind}Tap`, p, { loud: 0.25 + loud * 0.75 });
litter.onKick = (p, kind, v, who) => { if (!v) return; audio.play(`${kind}Tap`, p, { loud: Math.min(1.2, 0.35 + v * 0.2) }); if (who === 'player') for (const e of enemies) e.hearNoise(p, Math.min(15, 5 + v * 2)); if (birds.flock && Math.hypot(birds.flock.x - p.x, birds.flock.z - p.z) < 9) birds.scare(p.x, p.z); }; birds.onRise = (p, name) => { audio.play('wings', p); if (name !== 'pigeon') audio.play(name === 'crow' ? 'crowUp' : 'gullUp', p); };
const staged = stage(scene, { batched: city.batched });
engine.shadows.reset();
engine.render();
// every light placed at build time also lights the weapon layer (lights added later go
// through world.addCullableLight, which does the same)
scene.traverse((o) => { if (o.isLight) o.layers.enable(VIEWMODEL_LAYER); });
if (!window.__simOnly && !window.__cold) await rehearse(engine, { water: world.water.mesh, extra: [...world.city.samples(), ...enemies.filter((e) => !e.group.parent).map((e) => e.group)], progress: (k) => { const bar = $('loading-bar'); if (bar) bar.style.transform = `scaleX(${(0.8 + k * 0.2).toFixed(3)})`; } });
// the world is built and the shaders are warm — drop the loading veil
city.dismiss(); putAway(); clearUp();
{
  const bar = $('loading-bar');
  if (bar) bar.style.transform = 'scaleX(1)';
  requestAnimationFrame(() => requestAnimationFrame(() => {
    clearTimeout(slow);
    $('loading').classList.add('done');
    setTimeout(() => { $('loading').style.display = 'none'; }, 700);
  }));
}

let fpsFrames = 0, fpsLast = performance.now(), fpsValue = 0, fpsShown = false;
const frameTimes = [];
const cpuTimes = [];

// FPS counter toggle (P) — remembered between sessions
function setFpsShown(on) {
  fpsShown = on;
  $('fps').classList.toggle('show', on);
  try { localStorage.setItem('cinza.fps', on ? '1' : '0'); } catch (e) { /* private mode */ }
}
try { if (localStorage.getItem('cinza.fps') === '1') setFpsShown(true); } catch (e) { /* ignore */ }
frame();

// Debug/testing hooks. Present in dev, and in a production build only when the URL asks
// for them (?qa), so release verification can drive the real built artifact while the
// player-facing build exposes no console shortcuts.
const QA_HOOKS = import.meta.env.DEV || new URLSearchParams(location.search).has('qa');
if (QA_HOOKS) installQaHooks();

function installQaHooks() {
window.__settings = Settings;
window.__game = { birds, litter, meadow, ines, follow, THREE, weather, player, story, world, enemies, follower, weapons, ui, camera, scene, audio, engine, renderer, armEnemy, seenByPlayer, getFps: () => fpsValue };

// Canvas-inspector / visual-harness contract. Real implementations only: a no-op
// hook captures a live animating scene and then every rerun diffs against noise.
installDiagnostics({
  renderer,
  debugState: () => ({
    started, paused, dead, ended, frozen,
    stage: story.stage,
    zone: zoneFor(player.position),
    player: { x: +player.position.x.toFixed(2), y: +player.position.y.toFixed(2), z: +player.position.z.toFixed(2),
      health: player.health, stamina: Math.round(player.stamina), crouching: player.crouching },
    weapon: weapons.activeWeapon ? weapons.activeWeapon.id : null,
    enemies: { total: enemies.length, alive: enemies.filter((e) => !e.dead).length,
      active: enemies.filter((e) => e.active && !e.dead).length },
    fps: fpsValue,
    simT: +simT.toFixed(3),
    hitstop: +hitstopT.toFixed(3),
    cpuMs: (() => { const a = [...cpuTimes].sort((x, y) => x - y);
      return a.length ? { median: +a[a.length >> 1].toFixed(2),
        p95: +a[Math.floor(a.length * 0.95)].toFixed(2) } : null; })(),
    quality: Settings.quality,
    resScale: +resScale.toFixed(2),
    pendingReveal: pendingReveal.size,
    cameRound,
    bake: bakeStats,
    nav: navStats,
  }),
});

window.__save = () => saveGame({ story, player, weapons, ui, enemies, trail });

installTestHooks({
  ines, follow, weather, player, story, world, enemies, follower, weapons, ui, camera, scene, audio,
  start: async () => {
    if (!started) $('btn-start').click();
    // the title screen fades out over 1s; capturing through it measures the overlay
    $('title-screen').style.transition = 'none';
    await new Promise((r) => requestAnimationFrame(r));
  },
  setOverlays: ({ pause, settings, craft, death }) => {
    if (craftOpen !== craft) craftOpen = ui.toggleCraft(player, craft);
    openSettings(settings);
    setPaused(pause);
    $('death-screen').classList.toggle('hidden', !death);
    dead = death;
    syncOverlay();
  },
  setEnemiesActive: (on) => { combatArmed = on; for (const e of enemies) if (!e.dead) e.setActive(on && due(e, story) && e.group.position.distanceTo(player.position) < 100); },
  setTestMode: (on) => { testMode = on; if (on) document.exitPointerLock?.(); },
  clearanceAhead: () => {
    const o = player.position, d = player.forward(), h = world.physics.raycast(o.x, o.y, o.z, d.x, d.y, d.z, 60);
    return h ? h.t : 60;
  },
  // run the game forward without drawing it
  advance: (sec) => { for (let n = Math.round(sec * 60); n > 0; n--) tick(1 / 60); },
  setFrozen: (on) => {
    frozen = on;
    // freezing for a capture also pins the clock and re-poses everything that drifts,
    // so the same state renders the same frame on every run
    if (on) { simT = 120; wind.pin(); weather.lull = 120; strays.hide(); birds.hide(); litter.hide(); world.stabilise(); world.update(simT, 0); engine.u.time.value = propTime.value = simT; $('toast').style.opacity = 0; }
  },
  setReducedMotion: (on) => {
    player.reducedMotion = on;
    engine.u.grain.value = on ? 0 : GRAIN_BASE;
  },
  applyReducedMotion,
  hideDebugUi: () => setFpsShown(false),
});
}
