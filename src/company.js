// CINZA — Beatriz, between conversations. She keeps an eye on what is behind you, she says
// when she has seen something, and when nothing at all is happening she thinks out loud.
const EVERY = { behind: 14, hush: 55, blind: 70, men: 140, bleeding: 50, clear: 45, wait: 45, found: 60 };

export class Company {
  constructor({ audio, follower, player, world }) { Object.assign(this, { audio, follower, player, world }); this.next = {}; this.t = 0; this.still = 0; this.fight = 0; this.over = 0; this.along = 70; }
  say(kind) { if ((this.next[kind] ?? 0) > this.t) return false; if (!this.audio.voices.her(kind, this.follower.group.position)) return false; this.next[kind] = this.t + (EVERY[kind] ?? 0); this.along = Math.max(this.along, 30); return true; }
  // hunter: whoever is closest of those coming; rel: where they are, from straight ahead
  update(dt, { enemies, hunter, hunterD, rel }) {
    this.t += dt; const F = this.follower, P = this.player; if (!F.active || !F.group.visible || P.health <= 0) return; const p = P.position;
    if (hunter) { this.fight += dt; this.over = 0; this.still = 0; if (hunterD < 9 && Math.abs(rel) > 1.9) this.say('behind'); return; }
    if (this.fight > 0) { this.over += dt; if (this.over > 2.6) { const long = this.fight > 5; this.fight = 0; if (P.health < 40 ? this.say('bleeding') : long && this.say('clear')) return; } return; }
    this.still += dt; if (P.health < 35 && this.still > 6 && this.say('bleeding')) return;
    // one look a second is as often as anybody looks round
    if ((this.look = (this.look ?? 0) - dt) < 0) {
      this.look = 0.9; for (const e of enemies) { if (!e.active || e.dead || e.state === 'chase' || e.cfg.march) continue; const q = e.group.position, d = Math.hypot(q.x - p.x, q.z - p.z); if (d > 20 || d < 3 || Math.abs(q.y + 1.6 - p.y) > 4) continue; if (!this.world.physics.clear(p.x, p.y, p.z, q.x, q.y + 1.5, q.z)) continue; if (this.say(e.type === 'eco' ? 'blind' : e.type === 'corvo' ? 'men' : 'hush')) return; break; }
      const far = F.group.position.distanceTo(p); if (far > 15 && far < 34 && P.running && this.say('wait')) return;
    }
    if (P.moving && this.still > 25 && (this.along -= dt) < 0) { if (this.say('along')) this.along = 95 + Math.random() * 80; else this.along = 6; }
  }
}
