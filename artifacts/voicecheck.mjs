// Does everybody have a voice? Every line in the script against the recordings; then the
// game itself: a line plays, the mouth opens, the next one follows, pausing holds the word,
// a Corvo shouts from where they stand, the music comes for danger and goes again.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { THROATS } from '../src/barks.js';
const URL = process.env.URL || (process.env.CINZA_URL || 'http://127.0.0.1:5188'), results = []; const check = (name, pass, detail = '') => results.push({ name, pass, detail });
const root = new globalThis.URL('../', import.meta.url).pathname.replaceAll('%20', ' '), lines = JSON.parse(execFileSync('node', [`${root}tools/voices/lines.mjs`], { maxBuffer: 1e8 })), list = JSON.parse(readFileSync(`${root}public/voice/list.json`));
const silent = lines.filter((l) => !list[l.id] || !existsSync(`${root}public/voice/${l.id}.mp3`)); check('every line in the script has been spoken', !silent.length, `${lines.length - silent.length}/${lines.length}${silent.length ? ' e.g. ' + silent.slice(0, 3).map((l) => `${l.lang} ${l.who}: ${l.text.slice(0, 40)}`).join(' | ') : ''}`);
const odd = lines.filter((l) => list[l.id] && (list[l.id] / l.text.length > 260 || list[l.id] / l.text.length < 26)); check('nobody rushes or stalls', odd.length < 8, odd.slice(0, 5).map((l) => `${l.who} ${l.text.slice(0, 24)} ${list[l.id]}ms`).join(' | '));
const want = Object.entries(THROATS).flatMap(([k, n]) => Array.from({ length: n }, (_, i) => `throat/${k}${i}`)); check('the infected have throats', want.every((f) => existsSync(`${root}public/voice/${f}.mp3`)));
const size = (d) => readdirSync(d, { withFileTypes: true }).reduce((n, f) => n + (f.isDirectory() ? size(`${d}/${f.name}`) : statSync(`${d}/${f.name}`).size), 0), mb = (size(`${root}public/voice`) + size(`${root}public/music`)) / 1e6; check('sound fits in 40 MB', mb < 40, `${mb.toFixed(1)} MB`);

const browser = await chromium.launch({ channel: 'chromium', args: ['--autoplay-policy=no-user-gesture-required', '--enable-unsafe-webgpu'] }), page = await browser.newPage({ viewport: { width: 960, height: 540 } }), errors = []; page.on('pageerror', (e) => errors.push(String(e).split('\n')[0])); setTimeout(() => { console.log('FAIL  took too long'); process.exit(1); }, 150000).unref();
await page.addInitScript(() => { window.__cold = true; window.__simOnly = true; }); await page.goto(URL, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__, null, { timeout: 60000 });
await page.evaluate(async () => { await window.__THREE_GAME_TEST_HOOKS__.setState('active-play'); window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false); const g = window.__game; g.enemies.forEach((e) => e.setActive(false)); g.story.update = () => {}; g.ui.endDialogue(); });
const live = await page.evaluate(async () => { const c = window.__game.audio.ctx, t = c.currentTime; await new Promise((r) => setTimeout(r, 500)); return c.currentTime - t > 0.1; });
if (!live) console.log('SKIP  this machine renders no audio: only the files were checked'); else {
  await page.waitForFunction(() => { const v = window.__game.audio.voices; return v.list && v.kept.size > 90 && [...v.kept.values()].every((k) => k.buffer); }, null, { timeout: 40000 }).catch(() => {});
  const r = await page.evaluate(async () => {
    const g = window.__game, A = g.audio, V = A.voices, wait = (ms) => new Promise((r) => setTimeout(r, ms)), out = {}; const S = await import('/src/script.js');
    const until = async (f, ms) => { const t = performance.now(); while (performance.now() - t < ms) { if (f()) return performance.now() - t; await wait(30); } return null; };
    const lines = [S.LEAVING.find((l) => l.speaker === 'Beatriz') || S.LEAVING[0], S.LEAVING[1]]; g.follower.setActive(true); g.ui.startDialogue(lines);
    out.starts = await until(() => V.now?.src, 4000); let open = 0, jaw = 0; const F = g.follower.figure.s; const t0 = performance.now(); while (performance.now() - t0 < 900) { open = Math.max(open, V.level); jaw = Math.max(jaw, F.jaw || 0); await wait(16); } out.open = open; out.jaw = jaw; out.who = V.now?.who;
    V.hold(true); await wait(250); const at = V.now.from; out.held = !V.now.src && at > 0.2; await wait(300); V.hold(false); await wait(120); out.resumed = !!V.now.src && Math.abs(A.ctx.currentTime - V.now.at - at) < 0.4;
    out.long = V.now.buffer.duration; out.next = await until(() => g.ui.dialogueIndex === 1 || !g.ui.dialogueActive, out.long * 1000 + 3000); g.ui.endDialogue(); await wait(60); out.shut = !V.now;
    g.ui.startDialogue([{ speaker: 'Beatriz', text: '...' }, lines[0]]); out.silence = await until(() => g.ui.dialogueIndex === 1, 5000); g.ui.endDialogue();
    // a Corvo, off to the right
    const e = g.enemies.find((x) => x.type === 'corvo' && !x.cfg.boss), p = g.player.position, y = g.player.yaw, cap = document.getElementById('caption'); e.setActive(true); const hold = () => { e.group.position.set(p.x + Math.cos(y) * 8, p.y - 1.68, p.z - Math.sin(y) * 8); }; hold(); e.update = () => {}; V.hush = 0; out.bark = V.bark(e, 'alert'); await wait(150); const b = [...V.live].find((v) => v.who); out.pan = b?.pan.pan.value; out.gain = b?.g.gain.value; out.cap = cap.classList.contains('on') ? cap.textContent : ''; out.twice = V.bark(e, 'alert'); e.setActive(false); await until(() => !V.talkers(), 5000);
    V.hush = 0; V.herT = 0; out.her = V.her('hush', g.follower.group.position); await wait(400); out.herCap = cap.textContent; await until(() => !V.talkers(), 5000);
    // danger, and then not
    const real = g.enemies.map((x) => x); A.music.danger = 1; const set = setInterval(() => { A.music.danger = window.__danger; }, 4); window.__danger = 1; out.hunt = await until(() => A.music.playing.includes('hunted'), 3000); await wait(900); out.huntGain = A.music.layers.get('hunted')?.g?.gain.value ?? 0; window.__danger = 0; A.music.calm = 3.2; out.gone = await until(() => !A.music.layers.has('hunted'), 9000); clearInterval(set);
    // what the room does: the same click in the street and in the caves, each room by itself. Through the live
    // game it was the wind and whatever else was sounding just then that got measured. Then: is it the one switched on?
    const ring = async (zone) => {
      A.echo.set(zone, 1); await wait(1300); const k = A.echo.on, r = A.echo.room(k), sr = A.ctx.sampleRate, o = new OfflineAudioContext(1, sr * 2, sr), s = o.createBufferSource(), c = o.createConvolver(), g2 = o.createGain(), b2 = o.createBuffer(1, Math.floor(sr * 0.05), sr), d = b2.getChannelData(0); let q = 1; for (let i = 0; i < d.length; i++) { q = (q * 16807) % 2147483647; d[i] = (q / 1073741823 - 1) * 0.9; }
      s.buffer = b2; c.buffer = r.conv.buffer; g2.gain.value = r.wet; s.connect(c).connect(g2).connect(o.destination); s.start(); const h = (await o.startRendering()).getChannelData(0); let sum = 0; const a = Math.floor(sr * 0.7), z = Math.floor(sr * 1.3); for (let i = a; i < z; i++) sum += h[i] * h[i]; return { k, on: r.g.gain.value > r.wet * 0.8, tail: Math.sqrt(sum / (z - a)) };
    };
    const zone = A.setZone; A.setZone = () => {}; out.street = await ring('city'); out.caves = await ring('caves'); A.setZone = zone; return out;
  });
  check('a line of dialogue is spoken', r.starts !== null, `${Math.round(r.starts)} ms after it appears, ${r.who}`); check('the mouth opens to it', r.open > 0.15 && r.jaw > 0.02, `voice ${r.open.toFixed(2)}, jaw ${r.jaw.toFixed(3)} rad`); check('pausing holds the word, and picks it up again', r.held && r.resumed); check('the next line follows by itself', r.next !== null, `line of ${r.long.toFixed(1)} s`); check('a silence is a silence, and then goes on', r.silence > 900, `${Math.round(r.silence)} ms`); check('closing the conversation stops the voice', r.shut);
  check('a Corvo shouts, from where they stand', r.bark && r.pan > 0.4 && r.gain > 0.1, `pan ${r.pan?.toFixed(2)}, gain ${r.gain?.toFixed(2)}, caption "${r.cap}"`); check('and not over themselves', r.twice === false); check('the shout is captioned', /Corvo/.test(r.cap)); check('Beatriz speaks in passing', r.her && /Beatriz/.test(r.herCap), r.herCap);
  check('danger brings the drums', r.hunt !== null && r.huntGain > 0.2, `gain ${r.huntGain.toFixed(2)}`); check('and they leave when it does', r.gone !== null); check('the caves ring longer than the street', r.street.on && r.caves.on && r.caves.k !== r.street.k && r.caves.tail > r.street.tail * 3, `${r.caves.k} ${r.caves.tail.toExponential(1)} against ${r.street.k} ${r.street.tail.toExponential(1)}`);
}
// The very first thing a new player does is press Begin, and the first line is right behind it. Here even
// the list of recordings only turns up a second and a half later, as it might on a slow line.
{
  const cold = await browser.newPage({ viewport: { width: 960, height: 540 } }); cold.on('pageerror', (e) => errors.push(String(e).slice(0, 160))); let let_go; const late = new Promise((r) => { let_go = r; });
  await cold.route('**/voice/list.json', async (r) => { await late; await r.continue(); }); await cold.addInitScript(() => { window.__cold = true; });
  await cold.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188'), { waitUntil: 'domcontentloaded' }); await cold.waitForFunction(() => document.getElementById('loading').classList.contains('done') && !!window.__game, null, { timeout: 60000 });
  await cold.click('#btn-start'); setTimeout(let_go, 1500);
  const first = await cold.waitForFunction(() => window.__game.ui.audio.voices.now?.src && window.__game.ui.audio.voices.now.id, null, { timeout: 9000 }).then((h) => h.jsonValue()).catch(() => null);
  const on = first && await cold.waitForFunction((id) => { const n = window.__game.ui.audio.voices.now; return n?.src && n.id !== id; }, first, { timeout: 14000 }).then(() => true).catch(() => false);
  check('the first line of the game is spoken, however soon you begin', !!first); check('and the second follows it', !!on); await cold.close();
}
check('no errors', !errors.length, errors.slice(0, 3).join(' | ')); await browser.close();
for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  (${r.detail})` : ''}`); console.log(`${results.filter((r) => r.pass).length}/${results.length}`); process.exit(results.every((r) => r.pass) ? 0 : 1);
