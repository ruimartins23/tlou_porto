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
// so the frame never exceeds the budget.
// lit, ao and air.lit say how many points the city, the soft shadows and the haze are really
// worked out at; temporal.js puts the picture together at full size from many such frames, and
// `sharpen` gives back the edge that putting together takes off. Counted in points and not as a
// share of the screen, so a small window is drawn in full and a large one costs no more.
const PRESETS = {
  high:   { pixelCap: 2,   pixelBudget: 7.4e6, shadow: 2048, rings: [14, 60], lit: 3.3e6, ao: 0.82e6,  aoSamples: 16, taa: true,  sharpen: 0.8, bloom: true,  mirror: 0.5,  air: { lit: 0.54e6, steps: 18 } },
  medium: { pixelCap: 1.5, pixelBudget: 3.6e6, shadow: 1536, rings: [14, 60], lit: 1.3e6, ao: 0.42e6,  aoSamples: 8,  taa: true,  sharpen: 0.8, bloom: true,  mirror: 0.25, air: { lit: 0.2e6, steps: 12 } },
  low:    { pixelCap: 1,   pixelBudget: 1.5e6, shadow: 1024, rings: [16, 64],  lit: 9e6,   ao: 0,       aoSamples: 8,  taa: false, sharpen: 0,   bloom: false, mirror: 0,    air: null },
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
