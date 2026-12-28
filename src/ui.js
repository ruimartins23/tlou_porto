// CINZA — DOM HUD: vitals, supplies, dialogue, notebook, area cards, marker.
import * as THREE from 'three';
import { tr, Lang, UI_TEXT } from './lang.js';
import { RECIPES, COMPONENTS } from './player.js';
import { Settings } from './settings.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor(audio) {
    this.audio = audio;
    this.dialogueActive = false;
    this.dialogueQueue = [];
    this.dialogueIndex = 0;
    this.onDialogueEnd = null;
    this.choiceMode = false;
    this.dialogueChoices = null;
    this.journalEntries = [];
    this.toastTimer = null;
    this.cardTimer = null;
    this._proj = new THREE.Vector3();
  }

  showHud() { $('hud').classList.add('visible'); }

  setObjective(text) {
    this.lastObjective = text;
    $('objective-text').textContent = tr(text);
    $('pause-obj').textContent = tr(text);
    this.audio?.play('objective');
    this.wakeObjective();
  }

  // Full strength while it is new, then it steps back so it stops being furniture.
  // Pausing or changing objective brings it forward again.
  wakeObjective(restAfter = 7000) {
    const el = $('objective');
    el.classList.remove('resting');
    clearTimeout(this._objT);
    this._objT = setTimeout(() => el.classList.add('resting'), restAfter);
  }

  // re-render language-dependent live text after a language switch
  refreshObjective() {
    if (this.lastObjective) {
      $('objective-text').textContent = tr(this.lastObjective);
      $('pause-obj').textContent = tr(this.lastObjective);
    }
  }

  prompt(text, key = 'E') {
    const el = $('prompt');
    if (text) {
      el.querySelector('b').textContent = this.pad ? this.pad.key(key) : key;
      $('prompt-text').textContent = tr(text);
      el.style.display = 'block';
    } else {
      el.style.display = 'none';
    }
  }

  // Hit feedback lives on the centre pip so the ticks keep reading accuracy while it
  // fires. White for a body hit, amber for a kill, red and larger for a headshot.
  hitMarker(headshot, killed) {
    const c = $('crosshair');
    c.classList.remove('hit', 'kill', 'head');
    void c.offsetWidth;                       // restart the transition
    c.classList.add(headshot ? 'head' : (killed ? 'kill' : 'hit'));
    clearTimeout(this._hitT);
    this._hitT = setTimeout(() => c.classList.remove('hit', 'kill', 'head'), headshot ? 190 : 130);
  }

  setMeleeReady(on) {
    if (this._meleeReady === on) return;
    this._meleeReady = on;
    $('crosshair').classList.toggle('melee', !!on);
  }

  // The ticks spread with everything that costs you accuracy — running, hip fire — and
  // draw in when you aim, so the reticle is a live readout instead of decoration.
  setSpread(px, aiming) {
    const c = $('crosshair');
    const v = Math.round(Math.max(3, Math.min(26, px)));
    if (this._spread !== v) { this._spread = v; c.style.setProperty('--spread', `${v}px`); }
    if (this._aiming !== aiming) { this._aiming = aiming; c.classList.toggle('aim', !!aiming); }
  }

  // a gun carried low is not pointed at anything: the reticle steps back until it is raised,
  // and warms when what is under it is alive
  setTarget(on, rest) {
    const c = $('crosshair'); if (this._onT !== on) { this._onT = on; c.classList.toggle('on', !!on); } if (this._rest !== rest) { this._rest = rest; c.classList.toggle('rest', !!rest); }
  }

  setCrosshairVisible(on) {
    $('crosshair').classList.toggle('hidden', !on);
  }

  setCrouched(on) {
    if (this._crouched === on) return;
    this._crouched = on;
    $('crouch-ind').classList.toggle('on', !!on);
  }

  // the opening lessons — a persistent line that clears when the player does the thing
  setTutorial(text) {
    const el = $('tutorial');
    if (!el) return;
    const said = text ? tr(text) : '', str = this.pad ? this.pad.text(said) : said;
    if (str === this._tut) return;
    this._tut = str;
    if (str) {
      el.innerHTML = str.replace(/\[([^\]]+)\]/g, '<b>$1</b>');
      el.classList.add('show');
    } else {
      el.classList.remove('show');
    }
  }

  setListening(on) {
    if (this._listening === on) return;
    this._listening = on;
    $('listen-ind').classList.toggle('on', !!on);
  }

  toast(text, ms = 4200) {
    const el = $('toast');
    el.textContent = this.pad ? this.pad.text(tr(text)) : tr(text);
    el.style.opacity = 1;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { el.style.opacity = 0; }, ms);
  }

  // TLOU-style location card (place name + subtitle)
  areaCard(place, sub) {
    $('areacard-pt').textContent = tr(place);
    $('areacard-sub').textContent = tr(sub);
    const el = $('areacard');
    el.style.opacity = 1;
    clearTimeout(this.cardTimer);
    this.cardTimer = setTimeout(() => { el.style.opacity = 0; }, 3600);
  }

  hideAreaCard() {
    clearTimeout(this.cardTimer);
    $('areacard').style.opacity = 0;
  }

  setHealth(hp, max) {
    const pct = Math.max(0, Math.min(100, (hp / max) * 100));
    $('healthbar').firstElementChild.style.transform = `scaleX(${pct / 100})`;
    this.failing = hp <= 30;
  }

  setStamina(v, max, locked) {
    const bar = $('stambar');
    if (!bar) return;
    const pct = Math.max(0, Math.min(100, (v / max) * 100));
    bar.firstElementChild.style.transform = `scaleX(${pct / 100})`;
    bar.classList.toggle('spent', locked);          // amber while you catch your breath
    bar.style.opacity = pct >= 99 && !locked ? 0 : 1; // hide when full, surface when draining
  }

  // A kit slot dims at zero rather than vanishing, so its place on the belt stays
  // learnable, and pops once when the count goes up so a pickup is felt without a toast.
  setSlot(id, count) {
    const item = $(id);
    if (!item) return;
    const b = item.querySelector('b');
    const had = this._slotCounts || (this._slotCounts = {});
    if (b) b.textContent = count;
    item.classList.toggle('empty', count <= 0);
    item.classList.toggle('ready', count > 0);
    if (had[id] !== undefined && count > had[id]) {
      item.classList.remove('pop');
      void item.offsetWidth;              // restart the animation
      item.classList.add('pop');
    }
    had[id] = count;
  }

  setSupplies(bandages, bricks, molotovs = 0) {
    this.setSlot('bandage-item', bandages);
    this.setSlot('brick-item', bricks);
    if ($('cnt-molotov')) {
      this.setSlot('molotov-item', molotovs);
      $('molotov-item').style.display = molotovs > 0 ? '' : 'none';  // only appears once you have one
    }
  }

  setShivs(n) {
    if (!$('cnt-shiv')) return;
    this.setSlot('shiv-item', n);
    $('shiv-item').style.display = n > 0 ? '' : 'none';
  }

  setTorch(on) {
    const item = $('torch-item');
    if (!item) return;
    item.classList.toggle('ready', !!on);
    item.classList.toggle('empty', !on);
    const b = item.querySelector('b');
    if (b) b.innerHTML = on ? '&bull;' : '&middot;';
  }

  setWeapon(weapons) {
    const w = weapons.activeWeapon;
    if (!w) {
      $('weapon-name').textContent = tr(UI_TEXT.unarmed);
      $('weapon-ammo').textContent = '';
      $('weapon-reload').style.display = 'none';
      return;
    }
    $('weapon-name').textContent = tr(UI_TEXT[`wpn_${weapons.active}`] || w.name);
    const ammo = $('weapon-ammo');
    if (w.kind === 'melee') {
      ammo.textContent = '';
      ammo.classList.remove('low');
    } else {
      // magazine reads as the number that matters; the reserve sits back a step
      const inMag = weapons.ammoInMag[weapons.active];
      const reserve = weapons.ammoReserve[weapons.active];
      ammo.innerHTML = `${inMag}<span class="res"> / ${reserve}</span>`;
      ammo.classList.toggle('low', inMag === 0 || inMag / w.mag <= 0.34);
    }
    $('weapon-reload').style.display = weapons.canReload() ? 'inline' : 'none';
  }

  // 0 = unnoticed, 1 = spotted. The bracket closes and warms as something narrows in.
  // `hunted` is the state past that: something has committed and is coming. The meter
  // used to report zero for exactly those enemies, so it filled while you were being
  // noticed and went blank the moment you were actually in danger.
  setDetection(v, hunted = false) {
    const wrap = $('detect');
    const on = hunted || v > 0.03;
    wrap.style.display = on ? 'block' : 'none';
    if (!on) return;
    const k = hunted ? 1 : Math.max(0, Math.min(1, v));
    wrap.style.setProperty('--gap', `${Math.round((1 - k) * 16)}px`);
    wrap.style.setProperty('--alert', k > 0.72 ? '#e2503a' : (k > 0.34 ? '#d8a13c' : 'rgba(230,221,200,0.8)'));
    wrap.firstElementChild.style.transform = `scaleY(${k.toFixed(3)})`;
    wrap.classList.toggle('hot', hunted || k > 0.72);
  }

  // Where the nearest committed hunter is, while it is off screen. rel is screen-relative
  // bearing in radians; null clears it.
  setThreat(rel, close = false) {
    const el = $('threat-dir');
    if (!el) return;
    if (rel === null) { el.classList.remove('on'); return; }
    el.style.transform = `rotate(${(rel * 180 / Math.PI).toFixed(1)}deg)`;
    el.classList.add('on');
    el.classList.toggle('close', close);
  }

  // swing the damage arc toward the attacker (radians, 0 = dead ahead)
  showDamageFrom(rel) {
    const el = $('dmg-dir');
    if (!el) return;
    el.style.transform = `rotate(${(rel * 180 / Math.PI).toFixed(1)}deg)`;
    el.style.opacity = 1;
    clearTimeout(this._dmgDirT);
    this._dmgDirT = setTimeout(() => { el.style.opacity = 0; }, 620);
  }

  flashDamage() { this.struckFor = 0; }

  // Red for a third of a second when she is struck; and with little left of her a pulse, which is the tell: a red frame
  // that keeps still is not read any more after ten seconds. The engine paints both (`_grade` in src/engine/render.js).
  glass(dt, u, calm) {
    const s = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }, t = this.struckFor = Math.min(9, (this.struckFor ?? 9) + dt);
    u.struck.value = s(t / 0.35) * (1 - s((t - 0.32) / 0.35));
    this.faint = Math.max(0, Math.min(1, (this.faint || 0) + (this.failing ? dt : -dt) / 0.8)); this.beat = this.faint ? ((this.beat || 0) + dt / 1.15) % 1 : 0;
    u.failing.value = s(this.faint) * (calm ? 0.85 : 0.55 + 0.45 * (this.beat < 0.45 ? s(this.beat / 0.45) : 1 - s((this.beat - 0.45) / 0.55)));
  }

  fade(dark) {
    $('fade').classList.toggle('dark', dark);
  }

  // ---- dialogue -------------------------------------------------------------
  // People talk while the world goes on: you walk, search and fight, and they keep talking.
  // Only a scene that is waiting for an answer from you (`hold`) stops everything else.
  get holding() { return this.dialogueActive && (this.held || this.choiceMode); }
  _pose() { const on = this.dialogueActive && !this.hushed, c = document.body.classList; c.toggle('talking', this.holding); c.toggle('chatting', on && !this.holding); $('dialogue').style.display = on ? 'block' : 'none'; }
  // Somebody is trying to kill you: the sentence is dropped, and taken up again afterwards.
  hush(on) {
    if (on === !!this.hushed || !this.dialogueActive || this.holding) return; this.hushed = on; this._pose();
    if (on) this.audio?.voices?.stop(); else this.renderDialogueLine();
  }
  startDialogue(lines, { choices = null, onEnd = null, hold = false } = {}) {
    this.dialogueQueue = lines;
    this.dialogueIndex = 0;
    this.dialogueChoices = choices;
    this.onDialogueEnd = onEnd;
    this.dialogueActive = true; $('caption').classList.remove('on'); this.audio?.voices?.shush();   // whatever was being shouted, this matters more
    this.choiceMode = false; this.held = hold; this.hushed = false; this._pose();
    this.renderDialogueLine();
  }

  renderDialogueLine() {
    const line = this.dialogueQueue[this.dialogueIndex];
    this.lineT = 0;
    $('dialogue-speaker').textContent = tr(line.speaker);
    $('dialogue-text').textContent = tr(line.text);
    $('dialogue-choices').style.display = 'none';
    $('dialogue-next').style.display = 'block';
    if (!this.audio?.voices?.say(line, this.dialogueQueue.slice(this.dialogueIndex + 1, this.dialogueIndex + 3))) this.audio?.play('dialogue');
  }
  // Once a line has been heard to the end, and a breath after it, the next one follows.
  // A browser that has gone deaf never hears the end of anything, and the story hangs on the end
  // of some of these, so in passing no line lasts longer than it would take to read aloud slowly.
  tickDialogue(dt = 0) {
    if (!this.dialogueActive || this.hushed || this.choiceMode || (this.held && !Settings.autoplay)) return;
    this.lineT += dt; if ((this.audio?.voices?.quiet || 0) > 0.6 || (!this.held && this.lineT > 3 + $('dialogue-text').textContent.length / 8)) this.advanceDialogue();
  }

  // Something said in passing, with nobody stopping to listen.
  caption(who, line, ms = 2500) {
    const el = $('caption'), said = tr(line); el.replaceChildren(); if (who) { const b = document.createElement('b'); b.textContent = who; el.append(b, ' '); } el.append(who ? said : `“${said}”`); el.classList.toggle('lost', !who); el.classList.add('on'); clearTimeout(this._cap); this._cap = setTimeout(() => el.classList.remove('on'), ms);
  }

  advanceDialogue() {
    if (!this.dialogueActive || this.choiceMode || this.hushed) return;
    if (this.dialogueIndex < this.dialogueQueue.length - 1) {
      this.dialogueIndex++;
      this.renderDialogueLine();
    } else if (this.dialogueChoices) {
      this.showChoices();
    } else {
      this.endDialogue();
    }
  }

  showChoices() {
    this.choiceMode = true; this.audio?.voices?.stop(); this._pose();
    const wrap = $('dialogue-choices');
    wrap.innerHTML = '';
    $('dialogue-next').style.display = 'none';
    this.dialogueChoices.forEach((c, i) => {
      const div = document.createElement('div');
      div.className = 'choice';
      div.innerHTML = `<span class="num">${i + 1}.</span>${tr(c.label)}`;
      div.addEventListener('click', () => this.pickChoice(i));
      wrap.appendChild(div);
    });
    wrap.style.display = 'block';
  }

  pickChoice(i) {
    if (!this.choiceMode || !this.dialogueChoices || !this.dialogueChoices[i]) return;
    const choice = this.dialogueChoices[i];
    this.dialogueChoices = null;
    this.choiceMode = false;
    this.endDialogue();
    if (choice.onPick) choice.onPick();
  }

  endDialogue() {
    this.dialogueActive = this.held = this.hushed = false; this.audio?.voices?.stop(); this._pose();
    if (this.onDialogueEnd) {
      const cb = this.onDialogueEnd;
      this.onDialogueEnd = null;
      cb();
    }
  }

  // ---- notebook -------------------------------------------------------------
  addJournal(title, text) {
    this.journalEntries.push({ title, text });
    this.renderJournal();
    this.toast({ en: `Notebook updated — ${tr(title)}  [J]`, pt: `Caderno atualizado — ${tr(title)}  [J]` });
    this.audio?.play('pickup');
  }

  renderJournal() {
    const n = this.journalEntries.length;
    const count = $('journal-count');
    if (count) count.textContent = n ? tr(UI_TEXT.notebookCount).replace('{n}', n) : '';
    $('journal-entries').innerHTML = this.journalEntries
      .map((e, i) => `<div class="journal-entry"><span class="idx">${String(i + 1).padStart(2, '0')}</span>` +
        `<div><h3>${tr(e.title)}</h3><p>${tr(e.text)}</p></div></div>`)
      .join('') || `<div class="journal-empty">${tr(UI_TEXT.notebookEmpty)}</div>`;
  }

  toggleJournal(force) {
    const el = $('journal');
    const show = force !== undefined ? force : el.style.display !== 'block';
    el.style.display = show ? 'block' : 'none';
    if (show) this.renderJournal();
    this.onSheetToggle?.();
    return show;
  }

  // ---- crafting menu --------------------------------------------------------
  renderCraft(player) {
    $('craft-mats').innerHTML = COMPONENTS.map((k) => {
      const n = player.components[k] || 0;
      return `<span class="mat ${n === 0 ? 'zero' : ''}">${tr(UI_TEXT['comp_' + k])}<b>${n}</b></span>`;
    }).join('');

    $('craft-recipes').innerHTML = RECIPES.map((r, i) => {
      const able = player.canCraft(r.id);
      const cost = Object.entries(r.need).map(([k, v]) => {
        const short = (player.components[k] || 0) < v ? 'short' : '';
        return `<span class="${short}">${tr(UI_TEXT['comp_' + k])} ×${v}</span>`;
      }).join(' + ');
      // a real button: it can be clicked, focused and reached by keyboard, and it says
      // when it is unavailable instead of just looking dim
      return `<button type="button" class="recipe ${able ? 'able' : 'unable'}" data-recipe="${i}"` +
        `${able ? '' : ' disabled aria-disabled="true"'}>
        <span class="key">${i + 1}</span>
        <span class="info"><span class="rname">${tr(UI_TEXT['item_' + r.id])}</span><span class="rcost">${cost}</span></span>
        <span class="rhave">${tr(UI_TEXT.craftCarry)} ${player[r.out] || 0}</span>
      </button>`;
    }).join('');
  }

  toggleCraft(player, force) {
    const el = $('craft');
    const show = force !== undefined ? force : el.style.display !== 'block';
    el.style.display = show ? 'block' : 'none';
    if (show) this.renderCraft(player);
    this.onSheetToggle?.();
    return show;
  }

  // ---- 3D objective marker --------------------------------------------------
  // the name of the street you have just turned into, on an enamel plate like the ones on
  // the corners
  streetPlate(name) {
    const el = $('street'); if (!el) return; el.firstElementChild.textContent = name; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  }

  updateMarker(camera, worldPos, playerPos, left = null) {
    const el = $('marker');
    if (!worldPos) { el.classList.remove('on'); return; }
    this._proj.set(worldPos.x, worldPos.y + 1.7, worldPos.z);
    this._proj.project(camera);
    const behind = this._proj.z > 1;
    if (behind || Math.abs(this._proj.x) > 1.05) {
      const x = Math.max(-0.92, Math.min(0.92, this._proj.x * (behind ? -1 : 1)));
      el.style.left = `${(x * 0.5 + 0.5) * 100}%`;
      el.style.top = '50%';
    } else {
      el.style.left = `${(this._proj.x * 0.5 + 0.5) * 100}%`;
      el.style.top = `${(-this._proj.y * 0.5 + 0.5) * 100}%`;
    }
    el.classList.add('on');
    const d = Math.round(left ?? Math.hypot(worldPos.x - playerPos.x, worldPos.z - playerPos.z));
    el.querySelector('.dist').textContent = `${d}m`;
  }
}
