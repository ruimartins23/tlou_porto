// CINZA — playing it from the sofa. A controller presses the same keys a keyboard would,
// so every rule about when a key means something holds for both; only looking, walking and
// the menus are its own. Whichever was touched last is the one the prompts talk about.
import { Lang } from './lang.js';

const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const NAMES = {
  xbox: { A: 'A', B: 'B', X: 'X', Y: 'Y', LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT', VIEW: 'View', MENU: 'Menu', L3: 'L3', R3: 'R3', UP: '▲', DOWN: '▼', LEFT: '◀', RIGHT: '▶' },
  ps: { A: '✕', B: '○', X: '□', Y: '△', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', VIEW: 'Share', MENU: 'Options', L3: 'L3', R3: 'R3', UP: '▲', DOWN: '▼', LEFT: '◀', RIGHT: '▶' },
};
// which button stands in for which key, in the texts that name one
const FOR = { E: 'X', C: 'B', V: 'LB', R: 'Y', X: 'DOWN', H: 'UP', M: 'VIEW', Q: 'RB', F: 'R3', Space: 'A', Espaço: 'A' };
const curve = (v) => Math.sign(v) * Math.min(1, Math.max(0, (Math.abs(v) - 0.12) / 0.86)) ** 1.8;

export class Pad {
  constructor(game) { Object.assign(this, game); this.active = false; this.was = []; this.stick = { x: 0, y: 0 }; this.edge = 0; this.held = {}; this.step = 0; this.kind = 'xbox';
    const mine = () => { if (this.active && performance.now() - (this.sent ?? 0) > 60) this.use(false); }; addEventListener('keydown', (e) => { if (e.isTrusted) mine(); }, true); addEventListener('mousemove', (e) => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) mine(); }, true); }
  name(b) { return NAMES[this.kind][b]; }
  // "[C]" as it should read right now
  text(s) { return this.active ? s.replace(/\[([^\]]+)\]/g, (m, k) => (FOR[k] ? `[${this.name(FOR[k])}]` : k === 'J' ? `[${this.name('VIEW')} …]` : m)) : s; }
  key(k) { return this.active && FOR[k] ? this.name(FOR[k]) : k; }
  help() { const n = (b) => `<b>${this.name(b)}</b>`, pt = Lang.cur === 'pt', w = (en, p) => (pt ? p : en); return [[`<b>L</b>`, w('move', 'mover')], [n('L3'), w('run', 'correr')], [`<b>R</b>`, w('look', 'olhar')], [n('RT'), w('attack / fire', 'atacar / disparar')], [n('LT'), w('aim', 'mirar')], [n('X'), w('interact / takedown', 'interagir / execução')], [n('A'), w('vault / hop', 'transpor / saltar')], [n('B'), w('crouch', 'agachar')], [n('LB'), w('listen (hold)', 'escutar (manter)')], [n('Y'), w('reload', 'recarregar')], [n('RB'), w('brick', 'tijolo')], [`${n('LB')} + ${n('RB')}`, 'molotov'], [n('UP'), w('bandage', 'ligadura')], [n('DOWN'), w('craft', 'fabricar')], [`${n('LEFT')} ${n('RIGHT')}`, w('weapons', 'armas')], [n('R3'), w('torch', 'lanterna')], [n('VIEW'), w('map (hold: notebook)', 'planta (manter: caderno)')], [n('MENU'), w('pause', 'pausa')]].map(([k, l]) => `${k} ${l}`).join(' &nbsp; '); }
  use(on) { if (this.active === on) return; this.active = on; document.body.classList.toggle('pad', on); if (!on) { this.stick.x = this.stick.y = 0; this.player.stick = null; this.up('ShiftLeft'); this.up('KeyV'); document.querySelectorAll('.padon').forEach((e) => e.classList.remove('padon')); } this.changed?.(); }

  down(code) { if (this.held[code]) return; this.held[code] = true; this.sent = performance.now(); document.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true })); }
  up(code) { if (!this.held[code]) return; this.held[code] = false; document.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true })); }
  tap(code) { this.down(code); this.up(code); }
  rumble(strong, weak, ms) { if (this.active && !this.calm?.()) this.pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {}); }

  update(dt) {
    const p = [...(navigator.getGamepads?.() ?? [])].find((g) => g && g.connected && g.buttons.length >= 12); this.pad = p; if (!p) { if (this.active) this.use(false); return; }
    const on = p.buttons.map((b) => b.pressed || b.value > 0.45), hit = (b) => on[B[b]] && !this.was[B[b]], off = (b) => !on[B[b]] && this.was[B[b]], [lx = 0, ly = 0, rx = 0, ry = 0] = p.axes;
    if (!this.active && (on.some((v, i) => v && !this.was[i]) || Math.hypot(lx, ly) > 0.5 || Math.hypot(rx, ry) > 0.5)) { this.kind = /054c|sony|dualsense|dualshock|playstation/i.test(p.id) ? 'ps' : 'xbox'; this.use(true); }
    if (!this.active) { this.was = on; return; }
    if (this.player.canControl) this.play(dt, on, hit, off, lx, ly, rx, ry); else this.menu(dt, on, hit, lx, ly, rx, ry);
    if (off('A')) this.up('Space'); if (!on[B.LB]) this.up('KeyV'); this.was = on;
  }

  play(dt, on, hit, off, lx, ly, rx, ry) {
    const P = this.player, W = this.weapons, m = Math.hypot(lx, ly), k = m > 0.16 ? Math.min(1, (m - 0.16) / 0.74) / m : 0; this.stick.x = lx * k; this.stick.y = -ly * k; P.stick = this.stick; if (m > 0.2 || Math.hypot(rx, ry) > 0.2) P.handsOn = true;
    if (hit('L3')) this.run = !this.run; if (m < 0.45 || ly > 0.5) this.run = false; if (this.run) this.down('ShiftLeft'); else this.up('ShiftLeft');
    // looking: slow in the middle, quick at the rim, quicker if it is held there; and it drags a little over somebody
    const r = Math.hypot(rx, ry); this.edge = r > 0.94 ? Math.min(1, this.edge + dt * 2.6) : 0; const s = this.look() * (W.aiming ? 0.42 : 1) * (this.sticky(rx, ry) ? 0.55 : 1) * dt; P.yaw -= curve(rx) * (2.9 + 1.9 * this.edge) * s; P.pitch = Math.max(-1.45, Math.min(1.45, P.pitch - curve(ry) * 2.1 * s));
    if (on[B.LT] !== this.aim) { this.aim = on[B.LT]; W.aiming = this.aim; if (this.aim) this.snap(); }
    if (hit('RT')) { this.fire(); }
    if (hit('A')) this.down('Space'); if (hit('B')) this.tap('KeyC'); if (hit('X')) this.tap('KeyE'); if (hit('Y')) this.tap('KeyR'); if (on[B.LB]) this.down('KeyV'); if (hit('RB')) this.tap(on[B.LB] ? 'KeyG' : 'KeyQ');
    if (hit('UP')) this.tap('KeyH'); if (hit('DOWN')) this.tap('KeyX'); if (hit('LEFT')) W.cycle(-1); if (hit('RIGHT')) W.cycle(1); if (hit('R3')) this.tap('KeyF'); if (hit('MENU')) this.pause();
    if (on[B.VIEW]) { this.viewT = (this.viewT ?? 0) + dt; if (this.viewT > 0.42 && this.viewT < 9) { this.viewT = 99; this.tap('KeyJ'); } } else { if (off('VIEW') && this.viewT < 9) this.tap('KeyM'); this.viewT = 0; }
  }
  // the closest thing to the middle of the picture, measured from the lens, that she can see, within `wide` radians
  target(wide) { const P = this.player, p = P.position, c = this.weapons.camera.position; let best = null; for (const e of this.enemies) { if (!e.active || e.dead || !e.group.visible) continue; const q = e.group.position, dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d > 34 || d < 0.6) continue; const lx = q.x - c.x, lz = q.z - c.z; let y = Math.atan2(-lx, -lz) - P.yaw; y = Math.atan2(Math.sin(y), Math.cos(y)); const t = Math.atan2(q.y + 1.3 * (e.tall ?? 1) - c.y, Math.hypot(lx, lz)) - P.pitch, a = Math.hypot(y, t); if (a < wide && (!best || a < best.a) && this.world.physics.clear(p.x, p.y, p.z, q.x, q.y + 1.4, q.z)) best = { e, a, y, t }; } return best; }
  sticky(rx, ry) { if ((this.stickT = (this.stickT ?? 0) - 1) < 0) { this.stickT = 5; this.over = !!this.weapons.activeWeapon && Math.hypot(rx, ry) < 0.9 && !!this.target(0.07); } return this.over; }
  snap() { const t = this.target(0.17); if (t) { this.player.yaw += t.y * 0.75; this.player.pitch += t.t * 0.6; } }

  // ---- anything with buttons in it
  sheet() { return ['settings', 'craft', 'journal', 'pause-screen', 'death-screen', 'end-screen', 'title-screen'].map((i) => document.getElementById(i)).find((e) => e && !e.classList.contains('hidden') && getComputedStyle(e).display !== 'none'); }
  menu(dt, on, hit, lx, ly, rx, ry) {
    this.player.stick = null; this.up('ShiftLeft'); this.aim = false; const ui = this.ui, rep = (v) => { if (!v) return false; if (this.dir !== v) { this.dir = v; this.step = 0.38; return true; } if ((this.step -= dt) < 0) { this.step = 0.11; return true; } return false; };
    const y = on[B.UP] || ly < -0.6 ? 'up' : on[B.DOWN] || ly > 0.6 ? 'down' : '', x = on[B.LEFT] || lx < -0.6 ? 'left' : on[B.RIGHT] || lx > 0.6 ? 'right' : '', go = rep(y || x) ? y || x : ''; if (!y && !x) this.dir = '';
    if (ui.holding && !this.sheet()) {
      if (!ui.choiceMode) { if (hit('A') || hit('X') || hit('RT')) this.tap('KeyE'); if (hit('MENU')) this.pause(); return; }
      const c = [...document.querySelectorAll('#dialogue-choices .choice')]; if (!c.length) return; if (this.choices !== c[0]) { this.choices = c[0]; this.pickAt = 0; } if (go === 'down') this.pickAt = (this.pickAt + 1) % c.length; if (go === 'up') this.pickAt = (this.pickAt + c.length - 1) % c.length; c.forEach((e, i) => e.classList.toggle('padon', i === this.pickAt)); if (hit('A') || hit('X')) ui.pickChoice(this.pickAt); return;
    }
    const map = this.map(); if (map) { if (hit('B') || hit('VIEW') || hit('MENU')) { this.tap('KeyM'); return; } const f = 620 * dt; map.x += curve(lx + rx) * f / map.k; map.z += curve(ly + ry) * f / map.k; if (Math.hypot(lx + rx, ly + ry) > 0.15) map.pan(0, 0); const z = (on[B.RT] ? 1 : 0) - (on[B.LT] ? 1 : 0); if (z) map.zoom(Math.exp(z * dt * 1.6)); return; }
    const box = this.sheet(); if (!box) return;
    const all = [...box.querySelectorAll('button, input, [tabindex="0"], .recipe')].filter((e) => !e.disabled && e.getClientRects().length); let i = all.indexOf(this.at); if (i < 0 || this.box !== box) { this.box = box; i = Math.max(0, all.findIndex((e) => e.id === 'btn-continue' || e.id === 'btn-start' || e.id === 'btn-resume')); this.mark(all[i]); }
    const e = all[i]; if (go === 'down' || go === 'up') this.mark(all[(i + (go === 'down' ? 1 : all.length - 1)) % all.length]); else if (go && e?.type === 'range') { e.value = +e.value + (go === 'right' ? 1 : -1) * Math.max(+e.step || 0.05, (e.max - e.min) / 20); e.dispatchEvent(new Event('input', { bubbles: true })); } else if (go) this.mark(all[(i + (go === 'right' ? 1 : all.length - 1)) % all.length]);
    if ((hit('A') || hit('X')) && e) { this.sent = performance.now(); e.click(); }
    if (hit('B') || hit('MENU')) { if (box.id === 'settings') document.getElementById('btn-settings-close').click(); else if (box.id === 'craft') this.tap('KeyX'); else if (box.id === 'journal') this.tap('KeyJ'); else if (box.id === 'pause-screen') this.pause(); }
  }
  mark(e) { document.querySelectorAll('.padon').forEach((o) => o !== e && o.classList.remove('padon')); this.at = e; if (e) { e.classList.add('padon'); e.scrollIntoView?.({ block: 'nearest' }); } }
}
