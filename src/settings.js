// CINZA — player settings: input feel, brightness, volume, and a quality preset.
// Persisted in localStorage so a returning player keeps their setup.
const KEY = 'cinza.settings';

export const Settings = {
  sensitivity: 1.0,   // multiplier on look speed
  brightness: 1.0,    // multiplier on tone-mapping exposure
  volume: 1.0,        // multiplier on the audio master gain
  voice: 1.0,         // spoken lines, on top of that
  music: 0.7,
  autoplay: true,     // a line that has been spoken makes way for the next by itself
  quality: 'high',    // high | medium | low
  difficulty: 'normal', // story | normal | grim
  fov: 72,            // vertical field of view, degrees
  lang: null,         // en | pt; until somebody chooses, whatever the browser speaks
  reducedMotion: false, // no head bob, camera shake or film grain
};

// what each difficulty changes: how hard you are hit, how soon you can be hit again, and
// how much is left lying about
export const DIFFICULTY = {
  story:  { hurt: 0.55, grace: 0.9,  finds: 1.6, sense: 0.8 },
  normal: { hurt: 1,    grace: 0.5,  finds: 1,   sense: 1 },
  grim:   { hurt: 1.45, grace: 0.25, finds: 0.6, sense: 1.15 },
};
export const rules = () => DIFFICULTY[Settings.difficulty] || DIFFICULTY.normal;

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
  high:   { pixelCap: 2,   pixelBudget: 4.6e6, shadow: 2048, rings: [14, 60], scale: 0.72, ao: true,  aoScale: 0.42, aoSamples: 16, taa: true,  bloom: true,  mirror: 0.5,  air: { scale: 0.34, steps: 18 } },
  medium: { pixelCap: 1.5, pixelBudget: 2.6e6, shadow: 1536, rings: [14, 60], scale: 0.66, ao: true,  aoScale: 0.4, aoSamples: 8,  taa: true,  bloom: true,  mirror: 0.25, air: { scale: 0.28, steps: 12 } },
  low:    { pixelCap: 1,   pixelBudget: 1.5e6, shadow: 1024, rings: [16, 64],  scale: 1,    ao: false, aoScale: 0.5, aoSamples: 8,  taa: false, bloom: false, mirror: 0,    air: null },
};

export function pixelRatioFor(preset, width = window.innerWidth, height = window.innerHeight) {
  const p = PRESETS[preset] || PRESETS.high;
  const byBudget = Math.sqrt(p.pixelBudget / Math.max(1, width * height));
  return Math.max(0.75, Math.min(window.devicePixelRatio || 1, p.pixelCap, byBudget));
}

export function applySettings({ engine, audio }) {
  engine.u.exposure.value = BASE_EXPOSURE * Settings.brightness;
  engine.baseFov = Settings.fov;
  if (audio && audio.master) audio.master.gain.value = BASE_VOLUME * Settings.volume;
  if (audio) { audio.volumeScale = Settings.volume; audio.levels.voice = Settings.voice; audio.levels.music = Settings.music; audio.mix(); }
  const p = PRESETS[Settings.quality] || PRESETS.high;
  if (engine.quality !== p) engine.build(p);
}
