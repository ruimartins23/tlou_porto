// CINZA — bootstrap and game loop.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { CinemaGrade } from './grade.js';
import { World } from './world.js';
import { buildDistricts } from './districts.js';
import { Player, RECIPES } from './player.js';
import { Story } from './story.js';
import { Enemy, Follower } from './characters.js';
import { WeaponSystem } from './weapons.js';
import { GameAudio } from './audio.js';
import { UI } from './ui.js';
import { Lang, setLang, tr, UI_TEXT } from './lang.js';
import { Settings, loadSettings, saveSettings, applySettings, pixelRatioFor } from './settings.js';
import { hasSave, saveGame, loadGame, clearSave } from './save.js';
import { Tutorial } from './tutorial.js';
import { Nav } from './engine/nav.js';
import { SIGHT } from './engine/physics.js';
import { installTestHooks, installDiagnostics } from './testhooks.js';

// ---------------------------------------------------------------- localization
const CONTROLS = {
  title: {
    en: '<b>W A S D</b> move &nbsp; <b>Shift</b> run &nbsp; <b>C</b> <span style="color:#c8b06a">crouch</span> &nbsp; <b>V</b> <span style="color:#c8b06a">listen</span> &nbsp; <b>Mouse</b> look &nbsp; <b>L-Click</b> attack / fire &nbsp; <b>R-Click</b> aim &nbsp; <b>1 2 3</b> weapons<br><b>E</b> interact / <span style="color:#c8b06a">stealth takedown</span> &nbsp; <b>R</b> reload &nbsp; <b>Q</b> brick &nbsp; <b>G</b> molotov &nbsp; <b>H</b> bandage &nbsp; <b>F</b> torch &nbsp; <b>J</b> notebook &nbsp; <b>X</b> craft &nbsp; <b>P</b> fps &nbsp; <b>Esc</b> pause',
    pt: '<b>W A S D</b> mover &nbsp; <b>Shift</b> correr &nbsp; <b>C</b> <span style="color:#c8b06a">agachar</span> &nbsp; <b>V</b> <span style="color:#c8b06a">escutar</span> &nbsp; <b>Rato</b> olhar &nbsp; <b>Clique-Esq</b> atacar / disparar &nbsp; <b>Clique-Dir</b> mirar &nbsp; <b>1 2 3</b> armas<br><b>E</b> interagir / <span style="color:#c8b06a">execução furtiva</span> &nbsp; <b>R</b> recarregar &nbsp; <b>Q</b> tijolo &nbsp; <b>G</b> molotov &nbsp; <b>H</b> ligadura &nbsp; <b>F</b> lanterna &nbsp; <b>J</b> caderno &nbsp; <b>X</b> fabricar &nbsp; <b>P</b> fps &nbsp; <b>Esc</b> pausa',
  },
  pause: {
    en: '<b>W A S D</b> move &nbsp; <b>Shift</b> run &nbsp; <b>C</b> crouch &nbsp; <b>V</b> listen &nbsp; <b>L-Click</b> attack / fire &nbsp; <b>R-Click</b> aim &nbsp; <b>1 2 3</b> weapons &nbsp; <b>R</b> reload &nbsp; <b>E</b> interact / takedown<br><b>Q</b> brick &nbsp; <b>G</b> molotov &nbsp; <b>H</b> bandage &nbsp; <b>F</b> torch &nbsp; <b>X</b> craft &nbsp; <b>P</b> fps &nbsp; <b>J</b> notebook',
    pt: '<b>W A S D</b> mover &nbsp; <b>Shift</b> correr &nbsp; <b>C</b> agachar &nbsp; <b>V</b> escutar &nbsp; <b>Clique-Esq</b> atacar / disparar &nbsp; <b>Clique-Dir</b> mirar &nbsp; <b>1 2 3</b> armas &nbsp; <b>R</b> recarregar &nbsp; <b>E</b> interagir / execução<br><b>Q</b> tijolo &nbsp; <b>G</b> molotov &nbsp; <b>H</b> ligadura &nbsp; <b>F</b> lanterna &nbsp; <b>X</b> fabricar &nbsp; <b>P</b> fps &nbsp; <b>J</b> caderno',
  },
};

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
  if (th) th.innerHTML = pairs(CONTROLS.title[Lang.cur]);
  if (ph) ph.innerHTML = pairs(CONTROLS.pause[Lang.cur]);
  // the six a player needs to start; everything else is one keystroke away
  const kl = $('keyline-essential');
  if (kl) {
    kl.innerHTML = ESSENTIALS.map(([k, label]) =>
      `<span class="pair"><kbd>${k}</kbd>${tr(label)}</span>`).join('');
  }
  const dt = $('death-tip');
  if (dt) dt.textContent = tr(UI_TEXT.deathTip);
  const lb = document.getElementById('btn-lang');
  if (lb) lb.textContent = tr(UI_TEXT.langLabel);
  const wr = document.getElementById('weapon-reload');
  if (wr) wr.textContent = '[R] ' + tr(UI_TEXT.reload);
}

// What a player actually needs before the first door. The full reference is behind the
// disclosure on the title screen and printed in full on the pause screen.
const ESSENTIALS = [
  ['W A S D', { en: 'move', pt: 'mover' }],
  ['Shift', { en: 'run', pt: 'correr' }],
  ['C', { en: 'crouch', pt: 'agachar' }],
  ['V', { en: 'listen', pt: 'escutar' }],
  ['E', { en: 'interact', pt: 'interagir' }],
  ['Esc', { en: 'pause', pt: 'pausa' }],
];

const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;   // the ash grade eats a lot of light back
renderer.info.autoReset = false;       // reset once per frame in the loop, not per pass
$('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 1500);
scene.add(camera); // weapon view-models are parented to the camera

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
// The weapon in hand is drawn in a second pass on its own layer, after the depth buffer
// is cleared: pressed against a wall the shotgun barrel used to vanish into the plaster.
// Lights enable the layer too, so the hands are lit by the same world.
export const VIEWMODEL_LAYER = 1;
class ViewmodelPass extends RenderPass {
  constructor(scene, camera) {
    super(scene, camera);
    this.clear = false;
    this.clearDepth = true;
  }
  render(renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
    this.camera.layers.set(VIEWMODEL_LAYER);
    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
    this.camera.layers.set(0);
  }
}
composer.addPass(new ViewmodelPass(scene, camera));
// subtle HDR bloom for embers, sky glow, muzzle flash — tuned low so it never blows out
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.5, 0.55, 1.0);   // only over-white blooms: sun, flame, muzzle, lamps
composer.addPass(bloom);
// tone-map + sRGB (reads renderer.toneMapping); bloom above runs in linear HDR
composer.addPass(new OutputPass());
// cinematic grade in display space: contrast, teal/orange split-tone, vignette, grain
const grade = new ShaderPass(CinemaGrade);
composer.addPass(grade);
// anti-aliasing last, on the finished frame
const smaa = new SMAAPass(window.innerWidth, window.innerHeight);
composer.addPass(smaa);
const GRAIN_BASE = grade.uniforms.uGrain.value;   // restored when reduced motion is off

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pixelRatioFor(Settings.quality) * resScale);   // the pixel budget follows the window
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  grade.uniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------- systems
const audio = new GameAudio();
const world = new World(scene);
buildDistricts(world);
// Merge the static city into one mesh per material per spatial cell. The scene is ~2600
// separately-added meshes and almost every one was its own draw call; the triangle count
// was never the problem. Originals stay in the graph (hidden) so ground and line-of-sight
// raycasts, which hold direct mesh references, keep working.
// ?nobake disables the merge so a run can be A/B'd against the unmerged scene
const _q = new URLSearchParams(location.search);
const bakeStats = _q.has('nobake') ? null : world.bakeStatic({ cell: +(_q.get('cell') || 56) });
world.buildEnvironment(renderer);
// Everywhere a body can walk, grown out from the shelter door.
const _navT = performance.now();
world.nav = new Nav(world.physics, { bounds: { x1: -118, x2: 142, z1: -201, z2: 152 } }).build(-52, 0, 10);
const navStats = { cells: world.nav.count, ms: Math.round(performance.now() - _navT) };
world.navBudget = 2;
world.windups = 0;
const ui = new UI(audio);
const player = new Player(camera, world, audio);
player.nav = world.nav;
const follower = new Follower(scene, world);
const weapons = new WeaponSystem(camera, world, audio, player);
const story = new Story(scene, world, ui, audio, player, follower, weapons);

// ---------------------------------------------------------------- settings
loadSettings();
const applyAll = () => {
  applySettings({ renderer, composer, audio, world, bloomPass: bloom, smaaPass: smaa });
  applyReducedMotion();
};
applyAll();
player.sensitivity = () => Settings.sensitivity;

function syncSettingsUI() {
  $('set-sens').value = Settings.sensitivity;
  $('set-bright').value = Settings.brightness;
  $('set-vol').value = Settings.volume;
  $('set-motion').checked = !!Settings.reducedMotion;
  $('val-sens').textContent = Number(Settings.sensitivity).toFixed(2);
  $('val-bright').textContent = Number(Settings.brightness).toFixed(2);
  $('val-vol').textContent = Math.round(Settings.volume * 100) + '%';
  document.querySelectorAll('.qbtn').forEach((b) => b.classList.toggle('on', b.dataset.q === Settings.quality));
  // say what the preset actually does, rather than making the player guess from a word
  const qh = $('quality-hint');
  if (qh) qh.textContent = tr(UI_TEXT[`qHint${Settings.quality[0].toUpperCase()}${Settings.quality.slice(1)}`] || '');
}

// Reduced motion is a comfort setting, not a graphics preset: it stops the camera
// moving on its own (bob, shake) and stills the grain.
function applyReducedMotion() {
  player.reducedMotion = !!Settings.reducedMotion;
  grade.uniforms.uGrain.value = Settings.reducedMotion ? 0 : GRAIN_BASE;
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
document.querySelectorAll('.qbtn').forEach((b) => b.addEventListener('click', () => {
  Settings.quality = b.dataset.q; applyAll(); syncSettingsUI(); saveSettings();
  grade.uniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
}));
$('set-motion').addEventListener('change', (e) => {
  Settings.reducedMotion = e.target.checked; applyAll(); saveSettings();
});
$('btn-settings').addEventListener('click', (e) => { e.currentTarget.blur(); openSettings(true); });
$('btn-settings-pause').addEventListener('click', (e) => { e.currentTarget.blur(); openSettings(true); });
$('btn-settings-close').addEventListener('click', (e) => { e.currentTarget.blur(); openSettings(false); });

// enemy roster — [type, waypoints[[x,y,z]...]]
const HERD = { sightRange: 9, fovCos: Math.cos(THREE.MathUtils.degToRad(48)), hearWalk: 3.2, hearRun: 16, chaseSpeed: 5.5, speed: 0.7 };
const enemies = [
  // Ribeira quay — first contact, a lone stalker among the wrecks
  new Enemy(scene, world, 'errante', [[-24, 0, 18], [-40, 0, 22], [-16, 0, 14]], audio),
  // the climb — São João & the Largo (a small pack)
  new Enemy(scene, world, 'errante', [[11, 5, -36], [12, 8.5, -48]], audio),
  new Enemy(scene, world, 'errante', [[-5, 12, -70], [20, 12, -80], [8, 12, -62]], audio),
  new Enemy(scene, world, 'errante', [[32, 12, -64], [-14, 12, -66]], audio),
  new Enemy(scene, world, 'errante', [[24, 12, -84], [-2, 12, -58]], audio),
  new Enemy(scene, world, 'errante', [[4, 12, -74], [30, 12, -72]], audio),   // Largo — added
  new Enemy(scene, world, 'errante', [[16, 12, -56], [-8, 12, -78]], audio),  // Largo — added
  // Rua das Flores approach
  new Enemy(scene, world, 'errante', [[27, 17, -100], [27, 20, -112]], audio),
  new Enemy(scene, world, 'errante', [[20, 15, -98], [30, 18, -106]], audio), // Flores — added
  // São Bento hall — a nest of ecos (blind, lethal; sound-stealth or die)
  new Enemy(scene, world, 'eco', [[60, 22, -140], [80, 22, -122], [68, 22, -134]], audio),
  new Enemy(scene, world, 'eco', [[72, 22, -116], [56, 22, -128]], audio),
  new Enemy(scene, world, 'eco', [[84, 22, -138], [64, 22, -146]], audio),
  new Enemy(scene, world, 'eco', [[52, 22, -120], [88, 22, -128]], audio),
  new Enemy(scene, world, 'eco', [[76, 22, -144], [62, 22, -124]], audio),    // São Bento — added
  // Mercado do Bolhão — infected shuffling the stall rows; an eco makes the maze lethal.
  // One patrols the upper gallery, so going high is safer but not free.
  new Enemy(scene, world, 'errante', [[4, 22, -172], [24, 22, -186]], audio),
  new Enemy(scene, world, 'errante', [[28, 22, -176], [8, 22, -190]], audio),
  new Enemy(scene, world, 'errante', [[16, 22, -193], [2, 22, -181]], audio),
  new Enemy(scene, world, 'eco', [[20, 22, -181], [10, 22, -176]], audio),
  new Enemy(scene, world, 'errante', [[-8, 25.6, -186], [-8, 25.6, -194]], audio),
  // the Corvos hold the Sé — a coordinated gang
  new Enemy(scene, world, 'corvo', [[64, 28, -52], [80, 28, -68]], audio),
  new Enemy(scene, world, 'corvo', [[88, 28, -38], [70, 28, -38]], audio),
  new Enemy(scene, world, 'corvo', [[66, 28, -77], [75, 28, -63]], audio),
  new Enemy(scene, world, 'corvo', [[76, 28, -80], [60, 28, -42]], audio),
  new Enemy(scene, world, 'corvo', [[94, 28, -37]], audio),
  new Enemy(scene, world, 'corvo', [[86, 28, -81], [68, 28, -50]], audio),    // Sé — added
  new Enemy(scene, world, 'corvo', [[58, 28, -66], [79, 28, -79]], audio),    // Sé — added
  // the herd on the bridge — dormant shamblers: near-blind, slow to rouse,
  // but running wakes the whole deck, and roused they surge
  new Enemy(scene, world, 'errante', [[111, 6, 30], [111, 6, 62]], audio, HERD),
  new Enemy(scene, world, 'errante', [[118, 6, 46], [113, 6, 82]], audio, HERD),
  new Enemy(scene, world, 'errante', [[112, 6, 92], [117, 6, 58]], audio, HERD),
  new Enemy(scene, world, 'errante', [[116, 6, 22], [111, 6, 76]], audio, HERD),
  new Enemy(scene, world, 'errante', [[114, 6, 50], [120, 6, 38]], audio, HERD),
  new Enemy(scene, world, 'errante', [[112, 6, 70], [116, 6, 100]], audio, HERD),
  new Enemy(scene, world, 'errante', [[117, 6, 34], [110, 6, 66]], audio, HERD),  // added
  new Enemy(scene, world, 'errante', [[110, 6, 88], [118, 6, 54]], audio, HERD),  // added
  new Enemy(scene, world, 'errante', [[115, 6, 106], [113, 6, 44]], audio, HERD), // added
  // Gaia bank — stragglers between you and the caves
  new Enemy(scene, world, 'errante', [[94, 0, 112], [72, 0, 108]], audio),
  new Enemy(scene, world, 'errante', [[40, 0, 116], [20, 0, 110]], audio),
];
world.bodies = enemies;       // who else is taking up room
// a Corvo gunshot is loud — it wakes every infected in earshot too
for (const e of enemies) e.onGunNoise = (pos, radius) => { for (const o of enemies) o.hearNoise(pos, radius); };
// spotting the player rallies nearby allies: a Corvo who sees you shouts and the gang
// converges; a roused infected draws the ones around it. They swarm the last-known spot.
for (const e of enemies) e.onSpotted = (pos, type) => {
  const radius = type === 'corvo' ? 30 : 18;
  for (const o of enemies) {
    if (o !== e && o.type === type && !o.dead) o.hearNoise(pos, radius);
  }
};
// keep the shelter safe: nothing hunts you until you step out into the city (stage 1)
let combatArmed = false;
for (const e of enemies) e.setActive(false);

const tutorial = new Tutorial();
let listening = false;
const LISTEN_RANGE = 30;   // how far focus senses the infected
let paused = false;
let ended = false;
let started = false;
let dead = false;
let journalOpen = false;
let craftOpen = false;

player.uiBlocked = () => ui.dialogueActive || paused || journalOpen || craftOpen || settingsOpen || dead;
player.onBrickLand = (pos) => { for (const e of enemies) e.hearNoise(pos, 17); };
// a molotov shattering is loud and bright — it draws the whole block
player.onMolotovLand = (pos) => { for (const e of enemies) e.hearNoise(pos, 28); };
player.onVault = () => { for (const e of enemies) e.hearNoise(player.position, 5); };
player.onSplash = () => ui.toast({ en: 'The Douro grips like a fist. You haul out, soaked and loud — too loud.', pt: 'O Douro agarra como um punho. Sais a custo, encharcada e barulhenta — barulhenta de mais.' });

// weapons wiring
weapons.enemies = enemies;
weapons.onNoise = (pos, radius) => { for (const e of enemies) e.hearNoise(pos, radius); };
weapons.onHudChange = () => ui.setWeapon(weapons);

// Nothing may materialise inside the player's view. Arming the city switches every
// enemy's mesh visible in one frame, and any of them already in your sightline simply
// appeared out of thin air in front of you — the "monsters out of nowhere" the player
// kept hitting on the walk out of the shelter. Enemies in view are held back, frozen
// and hidden, and each is revealed the frame it is out of sight.
const pendingReveal = new Set();
let forcedReveals = 0;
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

function armEnemy(e) {
  if (e.dead) return;
  if (seenByPlayer(e.group.position)) pendingReveal.add(e);   // stays frozen and hidden
  else { pendingReveal.delete(e); e.setActive(true); }
}

function updateReveals() {
  if (pendingReveal.size === 0) return;
  for (const e of pendingReveal) {
    const d = e.group.position.distanceTo(player.position);
    // A body you could walk into is worse than a pop, so there is a close-range valve.
    // It is counted: in a normal run it should never fire.
    const forced = d < 12;
    if (forced || !seenByPlayer(e.group.position)) {
      if (forced) forcedReveals++;
      pendingReveal.delete(e);
      e.setActive(true);
    }
  }
}

story.onCheckpoint = () => autosave();
story.onStageChange = (n) => {
  audio.setDrone(n === 4 || n === 6);
  if (n >= 1) autosave();
  // arm the city the moment you leave the shelter — no cheap deaths mid-prologue
  if (n >= 1 && !combatArmed) {
    combatArmed = true;
    for (const e of enemies) armEnemy(e);
  }
};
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
    if (d < 2.1 && Math.abs(en.group.position.y - (player.position.y - 1.68)) < 1.4 && d < bestD) {
      bestD = d; best = en;
    }
  }
  return best;
}

// Which ambience belongs where you are standing. Interiors get room tone, the quays get
// the river, the bridge gets the herd under the wind.
function zoneFor(p) {
  if (p.z > 96) return 'caves';                                  // Gaia bank + cellars
  if (p.x > 104 && p.z > 8 && p.z < 100) return 'bridge';        // the deck
  if (p.z < -160) return 'market';                               // Bolhão
  if (p.x > 48 && p.x < 92 && p.z < -110 && p.z > -152) return 'station';
  if (p.y > 25 && p.z > -90 && p.z < -26) return 'se';           // Sé terrace
  if (p.y < 4 && p.z > -22) return 'ribeira';                    // the quay
  return 'city';
}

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
  target.silentKill();
  player.frozen = true;
  ui.toast(target.type === 'corvo'
    ? { en: 'You take him from behind — a hand over the mouth, and it is done. No shot, no shout.', pt: 'Apanha-lo por trás — uma mão na boca, e está feito. Sem tiro, sem grito.' }
    : { en: 'You drive the blade home before it can click. Silence holds.', pt: 'Cravas a lâmina antes que ele consiga estalar. O silêncio aguenta-se.' });
  after(0.38, () => { player.frozen = false; });
}

function doShivKill(target) {
  player.shivs--;
  target.silentKill();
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
  if (e.code === 'KeyE' || e.code === 'Enter') {
    if (ui.dialogueActive) {
      if (!ui.choiceMode) ui.advanceDialogue();
      e.preventDefault();
      return;
    }
    const td = findTakedownTarget();
    if (td) { doTakedown(td); return; }
    const sv = findShivTarget();
    if (sv) { doShivKill(sv); return; }
    const it = story.currentInteractable(player.position, player.forward());
    if (it) { it.action(); return; }
    const body = findLootTarget();
    if (body) doLoot(body);
  } else if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
    const n = Number(e.code.slice(-1));
    if (ui.dialogueActive && ui.choiceMode) { ui.pickChoice(n - 1); return; }
    if (craftOpen) { tryCraft(n - 1); return; }        // in the craft menu, 1/2/3 build
    if (!ui.dialogueActive) weapons.switchTo(['plank', 'revolver', 'shotgun'][n - 1]);
  } else if (e.code === 'KeyR') {
    if (!ui.dialogueActive && weapons.reload()) ui.setWeapon(weapons);
  } else if (e.code === 'KeyX') {
    // crafting menu — only with full control (not mid-dialogue/pause)
    if (craftOpen) { craftOpen = ui.toggleCraft(player, false); }
    else if (player.canControl) { craftOpen = ui.toggleCraft(player, true); }
  } else if (e.code === 'KeyJ') {
    if (!ui.dialogueActive) journalOpen = ui.toggleJournal();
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
    if (!ui.dialogueActive) setPaused(!paused);
  }
});

document.addEventListener('mousedown', (e) => {
  if (!started || ended || paused || dead) return;
  if (ui.dialogueActive) {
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
  ui.hitMarker(headshot, killed);
  hitstop(headshot ? 0.085 : (killed ? 0.065 : 0.03));
};

document.addEventListener('wheel', (e) => {
  if (!started || ended || paused || dead || ui.dialogueActive || !player.canControl) return;
  if (!document.pointerLockElement) return;
  weapons.cycle(e.deltaY > 0 ? 1 : -1);
}, { passive: true });

document.addEventListener('pointerlockchange', () => {
  if (!started || ended || dead || testMode) return;
  if (!document.pointerLockElement && !ui.dialogueActive) setPaused(true);
});

// autosave on every checkpoint, and surface it quietly
function autosave() {
  if (!started || ended || dead) return;
  if (saveGame({ story, player, weapons, ui })) ui.toast(UI_TEXT.saved, 1800);
}

// A full-screen overlay owns the frame — the HUD steps out of the way rather than
// printing the objective bar and the kit strip through the middle of the menu.
function syncOverlay() {
  // Read the sheets from the DOM, not from craftOpen/journalOpen: the toggle calls this
  // before its return value is assigned, so the flag it would read is the stale one —
  // and the HUD stayed hidden after every notebook until the next pause.
  const sheet = $('craft').style.display === 'block' || $('journal').style.display === 'block';
  document.body.classList.toggle('overlay', paused || dead || ended || settingsOpen || sheet);
}

function setPaused(on) {
  paused = on;
  if (on && craftOpen) craftOpen = ui.toggleCraft(player, false);  // Esc/blur closes the kit too
  $('pause-screen').classList.toggle('hidden', !on);
  if (!on) ui.wakeObjective(5000);
  syncOverlay();
  if (!on) tryLockPointer();
}

// language toggle — flips EN/PT and re-renders every visible string live
applyStaticLang();
$('btn-lang').addEventListener('click', (e) => {
  e.currentTarget.blur();
  setLang(Lang.cur === 'en' ? 'pt' : 'en');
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
  applyAll();               // the audio context exists now — honour the saved volume
  audio.listener = camera; // positional audio: pan/attenuate by enemy world position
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
    const ok = loadGame({ story, player, weapons, ui, follower, enemies,
      onStage: (n) => { combatArmed = n >= 1; for (const en of enemies) { if (n >= 1) armEnemy(en); else en.setActive(false); } } });
    if (ok) {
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
  dead = false;
  syncOverlay();
  $('death-screen').classList.add('hidden');
  story.respawn();
  for (const en of enemies) en.reset();
  ui.setHealth(player.health, player.maxHealth);
  ui.fade(false);
  tryLockPointer();
});

function onPlayerDeath() {
  if (dead || !started || ended) return;
  dead = true;
  syncOverlay();
  weapons.aiming = false;
  // drop focus mode cleanly
  listening = false; player.focusing = false;
  grade.uniforms.uListen.value = 0;
  for (const e of enemies) e.setGhost(false);
  story.onDeath();
  ui.fade(true);
  document.exitPointerLock?.();
  setTimeout(() => {
    $('death-screen').classList.remove('hidden');
    $('death-sub').textContent = story.stage >= 6
      ? tr({ en: 'the herd closes over you — the far bank stays a rumor', pt: 'a horda fecha-se sobre ti — a outra margem fica um boato' })
      : tr({ en: 'the ash takes you — Beatriz\'s footsteps fade uphill, alone', pt: 'a cinza leva-te — os passos da Beatriz somem-se pela subida, sozinha' });
  }, 900);
}

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
// screenshot freeze: simulation stops on the next frame boundary, rendering does not.
// Everything time-driven reads `simT`, so freezing it also stills the sky, the ash,
// the grain and the title drift — the frame a capture gets is the frame it asked for.
let frozen = false;
let simT = 0;

// Dynamic resolution. The presets pick a pixel ratio for the display, but the display
// is not the machine: a 5K monitor on integrated graphics, or a browser without the
// fast paths, still drops under 60. Watch the real frame delta and trade pixels for
// frames — down a notch when a second averages worse than 17.5ms, back up when it
// averages under 10 — never below 60% of the preset, never above it. The capture
// harness runs on a fixed step and keeps its exact resolution.
let resScale = 1, resEma = 16.7, resHold = 0;
function adaptResolution(delta) {
  if (testMode || frozen || paused || !started) return;
  resEma += (delta * 1000 - resEma) * 0.05;
  resHold += delta;
  if (resHold < 1) return;
  resHold = 0;
  let next = resScale;
  if (resEma > 17.5 && resScale > 0.6) next = Math.max(0.6, resScale * 0.88);
  else if (resEma < 10 && resScale < 1) next = Math.min(1, resScale * 1.08);
  if (next === resScale) return;
  resScale = next;
  renderer.setPixelRatio(pixelRatioFor(Settings.quality) * resScale);
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  grade.uniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
}

// Things that happen a moment from now, in game time: they wait out a pause and a
// hitstop the way everything else does, which a setTimeout never did.
const pending = [];
function after(sec, fn) { pending.push({ t: sec, fn }); }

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

  world.update(t, dt);
  if (started && !ended && !dead) {
    if (!paused && !frozen) {
      // listen mode (hold V) — focus to sense the infected through walls; roots you to a creep
      const wasListening = listening;
      listening = (!!player.keys['KeyV'] || window.__forceListen) && player.canControl;
      player.focusing = listening;
      if (listening && !wasListening) audio.play('focusIn');
      grade.uniforms.uListen.value += ((listening ? 0.9 : 0) - grade.uniforms.uListen.value) * Math.min(1, dt * 7);
      const pulse = 0.5 + 0.5 * Math.sin(t * 5);

      player.update(dt, scene, enemies);
      weapons.update(dt, player.moving, player.running);
      story.update(t, dt, player.position);
      follower.update(dt, t, player.position, player.yaw, player.moving);
      audio.tick(dt);
      audio.setZone(zoneFor(player.position));
      ui.setWeapon(weapons); // keep reload/ammo readout live
      audio.setHeartbeat(player.health > 0 && player.health <= 30);

      updateReveals();
      world.nav.updateField(player.position.x, player.feet, player.position.z, dt);
      world.navBudget = 2;
      world.windups = 0;
      world.nextBlow = Math.max(0, (world.nextBlow ?? 0) - dt);
      for (const e of enemies) if (!e.dead && e.windT > 0) world.windups++;

      // enemies
      let maxSuspicion = 0;
      let hunter = null, hunterD = Infinity;
      let deadInfected = 0, deadCorvos = 0;
      // A line of dialogue takes the controls away, so nothing may close on the player
      // while it plays: a runner mid-chase when a trigger fired was a death you could
      // only watch. The infected hold their pose for the sentence and resume after.
      const holdEnemies = ui.dialogueActive || player.frozen;
      for (const e of enemies) {
        const d = e.group.position.distanceTo(player.position);
        if (holdEnemies && !e.dead) { e.setGhost(false); continue; }
        if (e.dead) {
          if (e.type === 'corvo') deadCorvos++; else deadInfected++;
          if (e.deathT < 2) e.update(dt, t, player.position, false, false, () => {});
          e.setGhost(false);
          continue;
        }
        if (d > 85) { e.setGhost(false); continue; } // too far to matter this frame
        e.preyLow = player.crouching;
        e.perceiveSteps(player.position, player.running, player.moving, player.crouching, dt);
        e.update(dt, t, player.position, player.moving, player.running, (dmg) => {
          player.takeDamage(dmg);
          ui.flashDamage();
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
      story.infectedKilled = deadInfected;
      story.corvosKilled = deadCorvos;
      ui.setDetection(maxSuspicion, !!hunter);
      // A hunter close enough to actually be on you, or a hit taken in the last half
      // second, holds story beats back. Any chase within 46m was too wide: a corvo
      // across the terrace could keep a beat suppressed forever and the stage could
      // never advance.
      story.combatHot = (!!hunter && hunterD < 14) || player.hurtT > 0;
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
      const targetFov = weapons.aiming ? 52 : 72;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 12);
        camera.updateProjectionMatrix();
      }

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
        ui.setSpread(5 + cone * 620 + move, weapons.aiming);
      } else {
        ui.setSpread(7, false);
      }
      ui.setCrouched(player.crouching);
      ui.setListening(listening);
      ui.setStamina(player.stamina, player.maxStamina, player.staminaLock);
      ui.setTutorial(tutorial.update(dt, {
        stage: story.stage, crouching: player.crouching, listening,
        craftOpen, components: Object.values(player.components).reduce((a, b) => a + b, 0),
      }));
      ui.updateMarker(camera, story.markerTarget(), player.position);
    }
  } else if (!started) {
    // title screen drift over the rooftops
    const a = t * 0.035;
    camera.position.set(10 + Math.sin(a) * 14, 14, 44 + Math.cos(a * 0.7) * 8);
    camera.lookAt(20, 8, -30);
  }
}

function frame() {
  requestAnimationFrame(frame);
  const cpu0 = performance.now();
  // one frame = several renderer.render calls (shadow map, scene, post quads). Let the
  // counters accumulate across all of them and reset once, so the diagnostics report
  // the real per-frame cost instead of whatever the last fullscreen quad happened to be.
  renderer.info.reset();
  // Under automated capture the simulation runs on a fixed step. States settle by
  // running a counted number of frames, and with a wall-clock delta those frames advance
  // the world by a slightly different amount every run — enough for enemy AI to land
  // somewhere else and for a pixel baseline to compare against noise rather than render.
  const raw = Math.min(clock.getDelta(), 0.05);
  const dt = frozen ? 0 : (testMode ? 1 / 60 : raw);
  // A slow frame is simulated as several short steps, never as one long one.
  const steps = Math.max(1, Math.ceil(dt / 0.024));
  for (let n = 0; n < steps; n++) tick(dt / steps);
  const t = simT;
  // keep only the nearby lights live and the shadow frustum tight around the player
  world.updateLights(camera.position, dt);
  world.updateShadowCamera(player.position);

  grade.uniforms.uTime.value = t;
  if (!window.__simOnly) composer.render();      // the checks run the game without drawing it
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
try { renderer.compile(scene, camera); } catch (e) { /* non-fatal */ }
// the world is built and the shaders are warm — drop the loading veil
{
  const bar = $('loading-bar');
  if (bar) bar.style.transform = 'scaleX(1)';
  requestAnimationFrame(() => requestAnimationFrame(() => {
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
// every light placed at build time also lights the weapon layer (lights added later go
// through world.addCullableLight, which does the same)
scene.traverse((o) => { if (o.isLight) o.layers.enable(VIEWMODEL_LAYER); });
frame();

// Debug/testing hooks. Present in dev, and in a production build only when the URL asks
// for them (?qa), so release verification can drive the real built artifact while the
// player-facing build exposes no console shortcuts.
const QA_HOOKS = import.meta.env.DEV || new URLSearchParams(location.search).has('qa');
if (QA_HOOKS) installQaHooks();

function installQaHooks() {
window.__settings = Settings;
window.__game = { THREE, player, story, world, enemies, follower, weapons, ui, camera, scene, audio, grade, renderer, composer, armEnemy, seenByPlayer, getFps: () => fpsValue };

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
    forcedReveals,
    bake: bakeStats,
    nav: navStats,
  }),
});

window.__save = () => saveGame({ story, player, weapons, ui });

installTestHooks({
  player, story, world, enemies, follower, weapons, ui, camera, scene, audio,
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
  setEnemiesActive: (on) => { combatArmed = on; for (const e of enemies) e.setActive(on); },
  setTestMode: (on) => { testMode = on; if (on) document.exitPointerLock?.(); },
  clearanceAhead: () => {
    const rc = new THREE.Raycaster(camera.position.clone(), player.forward(), 0.2, 60);
    rc.camera = camera;
    const inCam = (o) => { let q = o; while (q) { if (q === camera) return true; q = q.parent; } return false; };
    const hit = rc.intersectObjects(scene.children, true)
      .filter((h) => h.object.isMesh && h.object.visible && !inCam(h.object))[0];
    return hit ? hit.distance : 60;
  },
  // run the game forward without drawing it
  advance: (sec) => { for (let n = Math.round(sec * 60); n > 0; n--) tick(1 / 60); },
  setFrozen: (on) => {
    frozen = on;
    // freezing for a capture also pins the clock and re-poses everything that drifts,
    // so the same state renders the same frame on every run
    if (on) { simT = 120; world.stabilise(); world.update(simT, 0); grade.uniforms.uTime.value = simT; }
  },
  setReducedMotion: (on) => {
    player.reducedMotion = on;
    grade.uniforms.uGrain.value = on ? 0 : GRAIN_BASE;
  },
  applyReducedMotion,
  hideDebugUi: () => setFpsShown(false),
});
}
