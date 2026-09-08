// CINZA — player settings: input feel, brightness, volume, and a quality preset.
// Persisted in localStorage so a returning player keeps their setup.
const KEY = 'cinza.settings';

export const Settings = {
  sensitivity: 1.0,   // multiplier on look speed
  brightness: 1.0,    // multiplier on tone-mapping exposure
  volume: 1.0,        // multiplier on the audio master gain
  quality: 'high',    // high | medium | low
  reducedMotion: false, // no head bob, camera shake or film grain
};

const BASE_EXPOSURE = 1.18;
const BASE_VOLUME = 0.68;

export function loadSettings() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) Object.assign(Settings, JSON.parse(raw));
  } catch (e) { /* private mode / corrupt value — keep defaults */ }
  return Settings;
}

export function saveSettings() {
  try { localStorage.setItem(KEY, JSON.stringify(Settings)); } catch (e) { /* ignore */ }
}

// Quality presets trade resolution and post-processing for frame time, so the game
// stays playable on integrated graphics without punishing a fast machine.
// pixelBudget caps the rendered pixel count, not just the ratio: a 2x ratio on a 5K
// display is 14.7 million pixels through bloom, SMAA and the grade, and measured 46 fps
// on an M4 Pro where a laptop screen at the same ratio ran at 130. The ratio is scaled
// so the frame never exceeds the budget — a laptop keeps its full sharpness, a 5K
// monitor renders at about 1.1x and still looks crisp under SMAA.
const PRESETS = {
  high:   { pixelCap: 2,   pixelBudget: 4.6e6, shadow: 2048, bloom: true,  smaa: true,  shadows: true },
  medium: { pixelCap: 1.5, pixelBudget: 2.6e6, shadow: 1024, bloom: true,  smaa: false, shadows: true },
  low:    { pixelCap: 1,   pixelBudget: 1.5e6, shadow: 512,  bloom: false, smaa: false, shadows: false },
};

export function pixelRatioFor(preset, width = window.innerWidth, height = window.innerHeight) {
  const p = PRESETS[preset] || PRESETS.high;
  const byBudget = Math.sqrt(p.pixelBudget / Math.max(1, width * height));
  return Math.max(0.75, Math.min(window.devicePixelRatio || 1, p.pixelCap, byBudget));
}

export function applySettings({ renderer, composer, audio, world, bloomPass, smaaPass }) {
  // brightness
  if (renderer) renderer.toneMappingExposure = BASE_EXPOSURE * Settings.brightness;
  // volume
  if (audio && audio.master) audio.master.gain.value = BASE_VOLUME * Settings.volume;
  audio && (audio.volumeScale = Settings.volume);

  const p = PRESETS[Settings.quality] || PRESETS.high;
  if (renderer) {
    renderer.setPixelRatio(pixelRatioFor(Settings.quality));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = p.shadows;
    if (composer) composer.setSize(window.innerWidth, window.innerHeight);
  }
  if (bloomPass) bloomPass.enabled = p.bloom;
  if (smaaPass) smaaPass.enabled = p.smaa;

  // resize the sun's shadow map only when the preset actually changes it
  const sun = world && world.sun;
  if (sun && sun.shadow.mapSize.width !== p.shadow) {
    sun.shadow.mapSize.set(p.shadow, p.shadow);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
}
