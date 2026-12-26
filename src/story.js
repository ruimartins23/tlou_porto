// CINZA — the story, running. The words are in script.js, the found writings in notes.js, the
// places in city/places.js; this is what turns the pages.
import * as THREE from 'three';
import { NPC } from './characters.js';
import { person } from './bodies.js';
import { L as tx, tr } from './lang.js';
import * as S from './script.js';
import { NOTES } from './notes.js';
import { PLACES, place, onDeck, DECK, DECK_YAW } from './city/places.js';
import { prop, partSize, flame } from './engine/props.js';
import { Guide } from './guide.js';
import { rules } from './settings.js';
import { toyBoat } from './city/rooms.js';
import { RIVER } from './city/land.js';

// what is lying about: [kind, how many, first chapter it matters, where]
const st = (x, z, y = 22) => ({ site: 'station', at: [x, y, z] }), mk = (x, z, y = 22) => ({ site: 'market', at: [x, y, z] }), se = (x, z) => ({ site: 'se', at: [x, 28, z] }), cv = (x, z) => ({ site: 'caves', at: [x, 0, z] }), dk = (z, x) => ({ xz: onDeck(z, x), y: DECK });
const FINDS = [
  ['rag', 1, 1, [-41, 45]], ['alcohol', 1, 1, [-8, 33]], ['blade', 1, 1, [9, 12]], ['bricks', 3, 1, [-20, -30]],
  ['bandage', 2, 2, [-116, -240]], ['ammo', 6, 2, [-146, -230]], ['bricks', 3, 2, [-108, -222]], ['scrap', 1, 2, [-74, -166]], ['molotov', 1, 2, [-157, -240]], ['rag', 1, 2, [-86, -192]],
  ['alcohol', 1, 3, [-122, -306]], ['rag', 1, 3, [-72, -345]], ['blade', 1, 3, [-8, -390]], ['ammo', 6, 3, [40, -420]], ['scrap', 1, 3, [96, -458]], ['bricks', 2, 3, [146, -494]], ['alcohol', 1, 3, [166, -528]],
  ['bandage', 1, 4, st(82, -138)], ['bricks', 3, 4, st(55, -119)], ['ammo', 6, 4, st(57, -144)], ['molotov', 1, 4, st(86, -139)], ['rag', 1, 4, st(56, -142)], ['scrap', 1, 4, st(84, -121)],
  ['bandage', 2, 5, [135, -758]], ['ammo', 6, 5, [145, -771]], ['shotgun', 4, 5, [133, -737]], ['shells', 4, 5, [147, -795]], ['alcohol', 2, 5, [140, -800]], ['molotov', 2, 5, [128, -858]], ['blade', 1, 5, [146, -866]], ['rag', 2, 5, [139, -778]], ['bandage', 1, 5, [174, -936]], ['ammo', 6, 5, [226, -941]], ['bricks', 3, 5, [300, -934]], ['scrap', 2, 5, [390, -906]],
  ['rag', 1, 6, mk(6, -172)], ['alcohol', 1, 6, mk(20, -179)], ['blade', 1, 6, mk(12, -186)], ['scrap', 1, 6, mk(26, -193)], ['ammo', 8, 6, mk(34, -185, 25.6)], ['molotov', 1, 6, mk(2, -193)], ['shells', 3, 6, mk(8, -196)],
  ['ammo', 6, 7, [398, -822]], ['bandage', 1, 7, [366, -756]], ['rag', 1, 7, [330, -678]], ['shells', 4, 7, [250, -636]], ['alcohol', 1, 7, [100, -589]], ['molotov', 2, 7, [-60, -562]], ['ammo', 6, 7, [-98, -549]], ['bandage', 2, 7, [-118, -541]], ['shells', 4, 7, [-122, -546]],
  ['bricks', 2, 8, [148, -418]], ['bandage', 1, 8, [135, -350]], ['ammo', 6, 8, [131, -286]], ['shells', 4, 8, se(62, -60)], ['molotov', 2, 8, se(66, -77)], ['alcohol', 1, 8, se(66, -46)], ['blade', 1, 8, se(79.2, -53.5)], ['bandage', 1, 8, se(88, -42)], ['scrap', 1, 8, [150, -256]],
  ['ammo', 6, 9, [236, -196]], ['shells', 4, 9, dk(-112, 2.6)], ['bandage', 2, 9, dk(-60, -2.8)], ['ammo', 6, 9, dk(-24, 2.6)], ['molotov', 2, 9, dk(-10, -2.8)],
  ['rag', 1, 11, [240, 372]], ['shells', 4, 11, [200, 432]], ['alcohol', 1, 11, [150, 467]], ['bandage', 1, 11, [112, 474]], ['ammo', 6, 11, [48, 470]], ['blade', 1, 11, [-14, 500]],
];
const FIND = {   // prompt, toast
  rag: [tx('Grab the rag', 'Apanhar o pano'), (n) => tx(`Rag +${n}.`, `Pano +${n}.`)], alcohol: [tx('Take the alcohol', 'Levar o álcool'), (n) => tx(`Alcohol +${n}.`, `Álcool +${n}.`)], blade: [tx('Take the blade', 'Pegar na lâmina'), (n) => tx(`Blade +${n}.`, `Lâmina +${n}.`)], scrap: [tx('Gather the scrap', 'Juntar a sucata'), (n) => tx(`Scrap +${n}.`, `Sucata +${n}.`)],
  bandage: [tx('Take the bandages', 'Pegar nas ligaduras'), (n) => tx(`Bandages +${n} — [H] binds a wound.`, `Ligaduras +${n} — [H] trata uma ferida.`)], bricks: [tx('Gather bricks', 'Juntar tijolos'), (n) => tx(`Bricks +${n} — throw [Q] to pull the infected somewhere you are not.`, `Tijolos +${n} — atira [Q] para atrair os infetados para longe de ti.`)],
  ammo: [tx('Take the revolver rounds', 'Pegar nas munições do revólver'), (n) => tx(`Revolver rounds +${n}.`, `Munições de revólver +${n}.`)], shells: [tx('Take the shotgun shells', 'Pegar nos cartuchos da caçadeira'), (n) => tx(`Shotgun shells +${n}.`, `Cartuchos de caçadeira +${n}.`)],
  molotov: [tx('Take the molotov', 'Pegar no cocktail molotov'), (n) => tx(`Molotov +${n} — [G]. Fire clears a pack, and everything nearby sees it.`, `Cocktail molotov +${n} — [G]. O fogo limpa um grupo, e tudo à volta o vê.`)],
  shotgun: [tx('Take the sawn-off', 'Pegar na caçadeira'), (n) => tx(`Sawn-off +${n} shells. [3] to draw. Devastating at close range.`, `Caçadeira +${n} cartuchos. [3] para sacar. Devastadora a curta distância.`)],
};
const TURNS = 3, TURN = 2.6;
let seed = 77; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// from the bench on the hill: the Clérigos and the Sé, side by side; and how high its seat is
const VIEW = 0.47, SEAT = 0.5;

export class Story {
  constructor(scene, world, ui, audio, player, follower, weapons) {
    Object.assign(this, { scene, world, ui, audio, player, follower, weapons });
    this.stage = -1; this.hasNotebook = false; this.timesDied = 0; this.infectedKilled = 0; this.corvosKilled = 0; this.endingChoice = null; this.notesFound = 0; this.mercy = null; this.flags = {};
    // everything the run has decided, saved as it is
    this.s = { waves: {}, rings: false, letter: false, crank: false, wound: 0, amparo: null, bells: false, falcao: null, page: null, crossed: false, leg: 0 };
    this.onStageChange = null; this.onCheckpoint = null; this.onGameEnd = null; this.enemies = [];
    this.goal = null; this.route = []; this.cpDeaths = 0; this.pendingBeat = null; this.turning = 0; this.queue = [];
    const at = (p, dy) => this.at(p, dy); this.guide = new Guide(world);
    this.checkpoint = { pos: at('shelterIn'), yaw: 2.6, stage: 0 };

    // --- Rui, on the mattress in the cellar: on their back, head towards the wall
    const sy = world.sites.shelter.yaw; this.ruiBody = person('man6', { dirt: 0.55, blood: 0.55, rot: 0.25, seed: 4 }); Object.assign(this.ruiBody.s, { nod: 0.12, look: 0.35, t: 2 }); this.ruiBody.pose(0); this.rui = this.ruiBody.group; this.rui.position.copy(at('mattress'));
    this.rui.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeRotationY(sy).multiply(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0)))); scene.add(this.rui);
    // --- the living
    const npc = (cast, look, p, yaw) => { const v = at(p); return new NPC(scene, cast, look, v.x, v.y, v.z, yaw); };
    this.amelia = npc('amelia', { dirt: 0.12 }, 'amelia', Math.PI + world.sites.caves.yaw); this.aide = npc('man4', { dirt: 0.25, tint: '#b7b09f' }, cv(70, 139), Math.PI + 0.5); this.amparo = npc('amparo', { dirt: 0.3, tint: '#8f8a86' }, 'amparo', 1.2); this.npcs = [this.amelia, this.aide, this.amparo];

    this.props = {}; this.interactables = [];
    const take = (id, prompt, onTake, when) => this.interactables.push(this.pickup(id, prompt, onTake, when)), use = (id, p, radius, prompt, when, action) => this.interactables.push({ id, pos: at(p), radius, prompt, when, action });
    // --- the cellar
    use('rui', { site: 'shelter', at: [-55.5, 0, 6.2] }, 2.6, tx('Kneel beside Rui', 'Ajoelhar-te ao lado do Rui'), () => this.stage === -1, () => this.prologue());
    this.makeProp('notebook', at('crateTop'), this.scan('binder_notebook', 1.1)); take('notebook', tx('Take the notebook', 'Pegar no caderno'), () => { this.hasNotebook = true; ui.addJournal(tx("Mariana's notebook", 'O caderno da Mariana'), tx('Beatriz\'s mother filled every page: blood counts, spore cultures, lists of names, one word underlined three times — "imune". The Corvos burned her hospital for this. Now it goes to Gaia.', 'A mãe da Beatriz encheu todas as páginas: análises, culturas de esporos, listas de nomes, uma palavra sublinhada três vezes — "imune". Os Corvos queimaram-lhe o hospital por isto. Agora vai para Gaia.')); this.checkPrologueDone(); }, () => this.stage === 0);
    this.makeProp('plank', at({ site: 'shelter', at: [-52.5, 0.62, 10.5] }), new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 1.1), world.mats.wood)); take('plank', tx('Take the nailed plank', 'Pegar na tábua com pregos'), () => { weapons.give('plank'); ui.toast(tx('A plank with old nails. [1] to hold it, click to swing. It is not much — swing like it is.', 'Uma tábua com pregos velhos. [1] para a empunhar, clique para bater. Não é grande coisa — mas bate como se fosse.')); this.checkPrologueDone(); }, () => this.stage === 0);
    this.makeProp('revolver', at({ site: 'shelter', at: [-49.5, 0.72, 10.4] }), this.revolverMesh()); take('revolver', tx("Take Rui's revolver", 'Pegar no revólver do Rui'), () => { weapons.give('revolver', 6); ui.addJournal(tx("Rui's revolver", 'O revólver do Rui'), tx('An old service revolver and a half-box of rounds. "Six shots and a bad temper," Rui used to say. Loud enough to bring the whole street — save it for when the plank is not enough.', 'Um velho revólver de serviço e meia caixa de munições. "Seis tiros e mau feitio", dizia o Rui. Barulhento o suficiente para trazer a rua inteira — guarda-o para quando a tábua não chegar.')); ui.toast(tx('Revolver +6 rounds. [2] to draw, [R] to reload. A gunshot wakes every infected in earshot.', 'Revólver +6 munições. [2] para sacar, [R] para recarregar. Um tiro acorda todos os infetados por perto.')); }, () => this.stage >= 0);
    this.makeProp('shelfBandage', at({ site: 'shelter', at: [-47.6, 1.185, 6] }), this.scan('medical_box', 0.7)); take('shelfBandage', FIND.bandage[0], () => { this.give('bandage', 1); }, () => this.stage >= 0);
    use('marks', { site: 'shelter', at: [-47.2, 0, 10.75] }, 1.35, tx('Look at the marks on the wall', 'Ver os riscos na parede'), () => (this.stage === 0 || this.stage === 1) && !this.flags.marks, () => { this.flags.marks = true; this.say(S.MARKS, { onEnd: () => ui.addJournal(tx('Eight marks and a guess', 'Oito riscos e um palpite'), tx('Rui measured Beatriz against the cellar wall every year, at the first rain. The ninth line is higher than she is. It has nothing written beside it.', 'O Rui media a Beatriz na parede da cave todos os anos, à primeira chuva. O nono risco está mais alto do que ela. Não tem nada escrito ao lado.')) }); });
    this.makeProp('boat', at({ site: 'shelter', at: [-46.62, 1.256, 8.72] }), toyBoat(world, false)); this.props.boat.mesh.scale.setScalar(1.25); this.props.boat.mesh.rotation.y = world.sites.shelter.yaw + 1.75; take('boat', tx('Take the boat without a sail', 'Pegar no barco sem vela'), () => { this.s.boat = true; this.say(S.BOAT, { onEnd: () => ui.addJournal(tx('A boat without a sail', 'Um barco sem vela'), tx('A rabelo as long as a forearm, the last of eight and the biggest. Rui carved one every winter. They are meant for the river, and not one has ever been in it. Beatriz is carrying it wrapped in her spare socks.', 'Um rabelo do tamanho de um antebraço, o último de oito e o maior. O Rui talhava um todos os invernos. São para o rio, e nenhum lá entrou. A Beatriz leva-o embrulhado nas meias de reserva.')) }); }, () => this.stage === 0 || this.stage === 1);
    // --- the rest of the city
    FINDS.forEach(([kind, n, ch, p], i) => { const id = `f${i}_${kind}`; this.makeProp(id, at(p, 0.02), this.findMesh(kind)); take(id, FIND[kind][0], () => this.give(kind, n, i === 0), () => this.stage >= ch); });
    this.makeProp('rings', at([25, -410], 0.02), this.ringsMesh()); take('rings', tx('Take the rings', 'Pegar nos anéis'), () => { this.s.rings = true; ui.addJournal(tx('Two gold rings', 'Dois anéis de ouro'), tx('From an open safe on Rua das Flores. The note asked only that somebody take them. They weigh nothing. They are the heaviest thing in the bag.', 'De um cofre aberto na Rua das Flores. O recado só pedia que alguém ficasse com eles. Não pesam nada. São a coisa mais pesada do saco.')); }, () => this.stage >= 3);
    for (const n of NOTES) { this.makeProp(n.id, at(n.at.deck ? dk(...n.at.deck) : n.at, 0.02), this.noteMesh()); this.interactables.push({ id: n.id, pos: this.props[n.id].anchor, radius: 2.2, prompt: tx('Read the writing', 'Ler o escrito'), when: () => this.stage >= Math.min(n.ch, 1) && !this.props[n.id].taken, action: () => { this.takeProp(n.id); this.notesFound++; this.say(n.lines.map((t) => ({ speaker: n.src, text: t })), { onEnd: () => ui.addJournal(n.title, n.journal) }); } }); }
    // --- the people and machines the story turns on
    use('radio', 'radio', 2.6, tx('Switch on Rui\'s radio', 'Ligar o rádio do Rui'), () => this.stage === 4, () => this.radio());
    use('desk', [139, -840], 2.8, tx('Open Mariana\'s drawer', 'Abrir a gaveta da Mariana'), () => this.stage === 5 && !this.s.letter, () => this.desk());
    use('amparo', 'amparo', 3, tx('Speak to Dona Amparo', 'Falar com a Dona Amparo'), () => this.stage === 6 && !this.s.crank, () => this.barter());
    use('crank', 'tower', 2.8, tx('Turn the handle', 'Dar à manivela'), () => this.stage === 7 && this.flags.towerFoot && this.turning <= 0 && this.s.wound < TURNS, () => this.wind());
    use('bench', 'bench', 3.4, tx('Sit down with Beatriz', 'Sentar-te com a Beatriz'), () => this.stage === 10, () => this.hill());
    use('launch', [-30, 308.4], 3.2, tx('Let Beatriz put the boat in the river', 'Deixar a Beatriz pôr o barco no rio'), () => this.stage === 11 && this.s.boat && !this.s.sailed, () => this.launch());
    use('amelia', 'amelia', 3, tx('Speak to Dr. Amélia', 'Falar com a Dra. Amélia'), () => this.stage === 12, () => this.finale());
    this.sets();

    // --- a Corvo you left alive at the Sé
    this.woundedBody = person('man5', { dirt: 0.6, blood: 0.95, seed: 9, tint: '#6f6a62' }); Object.assign(this.woundedBody.s, { sit: 1, nod: 0.45, look: 0.2 }); this.woundedBody.pose(0); this.wounded = this.woundedBody.group; this.wounded.position.copy(at('wounded')); this.wounded.rotation.y = 0.6; this.wounded.visible = false; scene.add(this.wounded);
    use('wounded', 'wounded', 2.6, tx('The wounded Corvo', 'O Corvo ferido'), () => this.stage === 8 && this.flags.woundedReveal && this.mercy === null && this.wounded.visible, () => this.woundedChoice());

    this.talks = []; this.busy = new Set(); this.early = this.waiting = this.using = null;
    this.triggers = S.BEATS.map((b) => { const [lo, hi] = Array.isArray(b.ch) ? b.ch : [b.ch, b.ch]; return { id: b.id, pos: at(b.at), radius: b.r, quiet: !b.lines, when: () => this.stage >= lo && this.stage <= hi && !this.flags[b.id], action: () => this.play(b) }; });
    this.triggers.push({ id: 'toRiver', pos: at([61, 470]), radius: 13, when: () => this.stage === 11 && this.s.boat && !this.s.sailed && !this.flags.toRiver, action: () => { this.flags.toRiver = true; this.say(S.TO_RIVER, { onEnd: () => this.step(S.RIVER_STEP, this.at([-30, 308.4])) }); } });
    this.triggers.push({ id: 'shut', quiet: true, pos: at('deckSouth'), radius: 6, when: () => this.stage === 9 && this.s.falcao && !this.flags.shut, action: () => { this.flags.shut = true; this.shutGate(); } });
  }

  at(p, dy = 0) { return place(this.world, p, dy); }

  // ------------------------------------------------------------ set pieces
  sets() {
    const w = this.world, M = w.mats, box = (sx, sy, sz, m, x, y, z, g) => { const o = new THREE.Mesh(w.unitBox(), m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    // the radio, on a crate behind the ticket windows
    { const v = this.at('radio'), g = new THREE.Group(), c = this.scan('old_military_crate', 1); g.add(c); const r = this.scan('vintage_radio_transceiver', 1.5); r.position.y = 0.29; g.add(r); g.position.copy(v); g.rotation.y = w.sites.station.yaw + 0.4; this.scene.add(g); this.lampAt(v, 1.1, 0xffb060, 3.2, 6); }
    // Mariana's desk, in the last tent, scorched
    { const v = this.at([139, -841]), d = this.scan('metal_office_desk', 1), k = this.scan('chemistry_set', 0.8), n = new THREE.Group(); k.position.set(-0.35, 0.79, 0); n.add(d, k); n.position.copy(v); n.rotation.y = 0.12; this.scene.add(n); w.physics.addBox(v.x, v.z, 1.0, 0.48, v.y, v.y + 0.8, 0.12); }
    // Amparo's corner of the gallery
    { const v = this.at('amparo'), c = Math.cos(w.sites.market.yaw), s = Math.sin(w.sites.market.yaw), put = (id, dx, dz, y, k, r) => { const o = this.scan(id, k); o.position.set(v.x + dx * c + dz * s, v.y + y, v.z - dx * s + dz * c); o.rotation.y = r; this.scene.add(o); }; put('painted_wooden_bench', -1.6, -1.3, 0, 1, 0.3); 
      // the lamp stands in front and to one side, so that it is the face it lights and not the back
      const f = 1.2, lx = Math.sin(f) * 0.75 - Math.cos(f) * 0.8, lz = Math.cos(f) * 0.75 + Math.sin(f) * 0.8, dx = lx * c - lz * s, dz = lx * s + lz * c; put('vintage_oil_lamp', dx, dz, 0.45, 1, 0); put('wooden_crate_02', dx, dz, 0, 1, 0.2); put('wicker_basket_01', -1.5, 0.6, 0, 1.4, 1); put('wicker_basket_01', -1.1, 1.8, 0, 1.4, 0.2); this.lampAt(new THREE.Vector3(v.x + lx, v.y, v.z + lz), 0.72, 0xffa850, 5, 9); }
    // the clockwork at the foot of the tower: drum, weight, handle
    { const v = this.at('tower'), T = this.at('clerigosTower'), yaw = Math.atan2(v.x - T.x, v.z - T.z), g = new THREE.Group(); box(1.5, 0.16, 0.9, M.graniteBig, 0, 0.08, 0, g); for (const x of [-0.62, 0.62]) { box(0.09, 1.35, 0.09, M.iron, x, 0.75, -0.25, g); box(0.09, 1.35, 0.09, M.iron, x, 0.75, 0.25, g); box(0.09, 0.09, 0.6, M.iron, x, 1.42, 0, g); } const wheel = (r, t, x, y, m) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, t, 28), m); o.rotation.z = Math.PI / 2; o.position.set(x, y, 0); o.castShadow = true; return o; }; this.drum = new THREE.Group(); this.drum.position.y = 0.92; this.drum.add(wheel(0.21, 0.9, 0, 0, M.wood), wheel(0.36, 0.05, -0.5, 0, M.rust), wheel(0.36, 0.05, 0.5, 0, M.rust)); g.add(this.drum);
      this.handle = new THREE.Group(); this.handle.position.set(0.72, 0.92, 0); box(0.04, 0.42, 0.05, M.iron, 0.05, 0.19, 0, this.handle); box(0.26, 0.05, 0.05, M.woodDark, 0.17, 0.38, 0, this.handle); this.handle.visible = false; g.add(this.handle); const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 9, 6), M.wood); rope.position.set(0, 5.4, -0.16); g.add(rope); g.position.copy(v); g.rotation.y = yaw; this.scene.add(g); w.physics.addBox(v.x, v.z, 0.8, 0.4, v.y, v.y + 1.45, yaw); this.lampAt(v, 1.9, 0xffb060, 2.6, 7); this.towerYaw = yaw; }
    // a bench with a view
    { const v = this.at('bench'), o = this.bench = this.scan('painted_wooden_bench', 1); o.scale.set(1.25, 0.76, 0.96); o.position.copy(v); o.rotation.y = VIEW + Math.PI; this.scene.add(o); w.physics.addBox(v.x, v.z, 0.74, 0.25, v.y, v.y + 0.5, VIEW); }
    // the two gates on the deck
    const gate = (z) => { const [x, zz] = onDeck(z), g = new THREE.Group(); for (let i = 0; i < 3; i++) box(0.86, 3.0, 0.06, M.metal, (i - 1) * 0.84, 1.5, 0, g); box(2.6, 0.12, 0.1, M.woodDark, 0, 0.7, 0.07, g); box(2.6, 0.12, 0.1, M.woodDark, 0, 2.3, 0.07, g); g.position.set(x, DECK, zz); g.rotation.y = DECK_YAW; this.scene.add(g); const b = w.physics.addBox(x, zz, 1.3, 0.12, DECK - 0.5, DECK + 3, DECK_YAW); return { g, b, x, z: zz, mask: b.mask }; };
    this.gateN = gate(-120); this.gateS = gate(228); this.setGate(this.gateS, false);
  }
  setGate(q, shut) { q.g.position.x = q.x + (shut ? 0 : Math.cos(DECK_YAW) * 2.5); q.g.position.z = q.z - (shut ? 0 : Math.sin(DECK_YAW) * 2.5); q.b.mask = shut ? q.mask : 0; this.world.nav?.refresh?.(); }
  lampAt(v, dy, color, power, reach) { const l = new THREE.PointLight(color, power, reach, 2); l.position.set(v.x, v.y + dy, v.z); this.scene.add(l); this.world.addCullableLight(l); return l; }
  scan(id, k = 1) { const s = partSize(id, 'all'), o = prop(id, 'all', { dust: 0.25 }), g = new THREE.Group(); o.scale.setScalar(k); o.position.set(-((s.min[0] + s.max[0]) / 2) * k, -s.min[1] * k, -((s.min[2] + s.max[2]) / 2) * k); g.add(o); return g; }
  findMesh(kind) { switch (kind) { case 'bandage': return this.scan('medical_box', 0.75); case 'ammo': return this.scan('ammo_box', 1.25); case 'shells': return this.scan('ammo_box', 1.1); case 'bricks': return this.brickPileMesh(); case 'molotov': return this.molotovMesh(); case 'shotgun': return this.shotgunMesh(); default: return this.componentMesh(kind); } }
  ringsMesh() { const g = new THREE.Group(), c = this.scan('cardboard_box_01', 0.6), m = new THREE.MeshStandardMaterial({ color: 0xd8a83c, metalness: 1, roughness: 0.25 }); g.add(c); for (const [x, z] of [[-0.03, 0], [0.035, 0.02]]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.006, 8, 20), m); r.rotation.x = Math.PI / 2; r.position.set(x, 0.215, z); g.add(r); } return g; }

  give(kind, n, first = false) {
    const p = this.player, w = this.weapons;
    if (kind === 'ammo' || kind === 'shells') n = Math.max(1, Math.round(n * rules().finds)); else if (kind === 'bandage' && rules().finds > 1.3) n++;
    if (kind === 'bandage') p.bandages += n; else if (kind === 'bricks') p.bricks += n; else if (kind === 'molotov') p.molotovs += n; else if (kind === 'ammo') w.addAmmo('revolver', n); else if (kind === 'shells') w.addAmmo('shotgun', n); else if (kind === 'shotgun') { w.give('shotgun', n); this.ui.addJournal(tx('Sawn-off shotgun', 'Caçadeira de canos serrados'), tx('Leaning against the guard post at Hospital Three. Two barrels, brutal up close, near-useless past a room\'s length. Deafening — but sometimes deafening is the point.', 'Encostada ao posto da guarda do Hospital 3. Dois canos, brutal de perto, quase inútil além do comprimento de uma sala. Ensurdecedora — mas às vezes ensurdecer é a intenção.')); } else p.addComponent(kind, n);
    this.ui.setSupplies(p.bandages, p.bricks, p.molotovs); this.ui.setWeapon(w); this.ui.toast(first ? tx('Rag +1. Scavenged parts craft into bandages, molotovs and shivs — open the kit with [X].', 'Pano +1. As peças recolhidas fabricam ligaduras, molotovs e navalhas — abre o kit com [X].') : FIND[kind][1](n));
  }

  // ------------------------------------------------------------ props
  brickPileMesh() {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x7a4a38, roughness: 1 });
    for (let i = 0; i < 5; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.34), mat);
      b.position.set((rnd() - 0.5) * 0.5, 0.06 + (i > 2 ? 0.13 : 0), (rnd() - 0.5) * 0.4);
      b.rotation.y = rnd();
      b.castShadow = true;
      g.add(b);
    }
    return g;
  }

  noteMesh() {
    const g = new THREE.Group();
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.44),
      new THREE.MeshStandardMaterial({ color: 0xcabfa0, roughness: 0.95, side: THREE.DoubleSide }));
    paper.rotation.x = -Math.PI / 2 + 0.15;
    paper.rotation.z = (rnd() - 0.5) * 0.5;
    paper.castShadow = true;
    g.add(paper);
    // scrawled lines
    for (let i = 0; i < 4; i++) {
      const ln = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.014),
        new THREE.MeshStandardMaterial({ color: 0x2a2318, side: THREE.DoubleSide }));
      ln.rotation.x = -Math.PI / 2 + 0.15;
      ln.rotation.z = paper.rotation.z;
      ln.position.set(0, 0.012, -0.12 + i * 0.07);
      g.add(ln);
    }
    return g;
  }

  molotovMesh() {
    const g = new THREE.Group();
    const glass = new THREE.MeshStandardMaterial({ color: 0x2f5238, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.72 });
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.32, 10), glass);
    bottle.position.y = 0.16;
    bottle.castShadow = true;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 0.12, 8), glass);
    neck.position.y = 0.38;
    const rag = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), new THREE.MeshStandardMaterial({ color: 0xd8c89a, roughness: 0.9 }));
    rag.position.y = 0.46;
    g.add(bottle, neck, rag);
    return g;
  }

  componentMesh(kind) {
    const g = new THREE.Group();
    if (kind === 'rag') {
      const m = new THREE.MeshStandardMaterial({ color: 0x9a8f7a, roughness: 1 });
      const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 0.2), m);
      cloth.position.y = 0.04; cloth.rotation.y = 0.3; cloth.castShadow = true;
      const fold = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.16), m);
      fold.position.set(0.03, 0.1, 0.02); fold.rotation.y = -0.2;
      g.add(cloth, fold);
    } else if (kind === 'alcohol') {
      const glass = new THREE.MeshStandardMaterial({ color: 0x7a5a2a, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.7 });
      const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.28, 10), glass);
      bottle.position.y = 0.14; bottle.castShadow = true;
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.1, 8), glass);
      neck.position.y = 0.33;
      g.add(bottle, neck);
    } else if (kind === 'blade') {
      const steel = new THREE.MeshStandardMaterial({ color: 0xb8bcc0, roughness: 0.35, metalness: 0.85 });
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.32), steel);
      blade.position.y = 0.06; blade.castShadow = true;
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.12),
        new THREE.MeshStandardMaterial({ color: 0x3a2a20, roughness: 0.9 }));
      handle.position.set(0, 0.06, 0.19);
      g.add(blade, handle);
    } else { // scrap — a little heap of rusted metal bits
      const rust = new THREE.MeshStandardMaterial({ color: 0x6a5540, roughness: 0.85, metalness: 0.5 });
      for (let i = 0; i < 4; i++) {
        const bit = new THREE.Mesh(new THREE.BoxGeometry(0.08 + rnd() * 0.08, 0.05, 0.1 + rnd() * 0.08), rust);
        bit.position.set((rnd() - 0.5) * 0.2, 0.03 + rnd() * 0.04, (rnd() - 0.5) * 0.2);
        bit.rotation.set(rnd(), rnd() * 3, rnd());
        bit.castShadow = true;
        g.add(bit);
      }
    }
    return g;
  }

  revolverMesh() {
    const g = new THREE.Group();
    const gm = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.42, metalness: 0.85 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x4a3320, roughness: 0.7 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.16), gm);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.22, 10), gm);
    barrel.rotation.z = Math.PI / 2; barrel.position.set(-0.18, 0.02, 0);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.11, 0.055), wood);
    grip.position.set(0.06, -0.08, 0); grip.rotation.z = 0.35;
    g.add(frame, barrel, grip);
    g.scale.setScalar(1.3);
    return g;
  }

  shotgunMesh() {
    const g = new THREE.Group();
    const gm = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.45, metalness: 0.8 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x4a3320, roughness: 0.7 });
    for (const oz of [-0.02, 0.02]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 10), gm);
      barrel.rotation.z = Math.PI / 2; barrel.position.set(-0.15, 0.01, oz);
      g.add(barrel);
    }
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.05), wood);
    stock.position.set(0.2, -0.03, 0); stock.rotation.z = -0.15;
    g.add(stock);
    g.rotation.y = 0.5;
    return g;
  }

  makeProp(id, pos, mesh) {
    // Buried in a wall, or where nobody can stand to reach it, a thing might as well not
    // exist: it goes to the nearest place that works.
    const w = this.world; if (w.insideSolid(pos.x, pos.y + 0.25, pos.z)) { const o = w.pushOutOfSolids(pos.x, pos.y + 0.25, pos.z), g = w.groundAt(o.x, o.z, pos.y + 2.5); pos = new THREE.Vector3(o.x, g ?? pos.y, o.z); }
    const stand = w.nearestStandable(pos.x, pos.y, pos.z); if (stand && stand.moved > 1.8) pos = new THREE.Vector3(stand.x, stand.y + 0.02, stand.z);
    mesh.position.copy(pos); mesh.traverse((o) => { if (o.isMesh) o.castShadow = true; }); this.scene.add(mesh);
    const glow = new THREE.Sprite(this.glowMat ||= new THREE.SpriteMaterial({ map: w.glowTex, color: 0xb8a05c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 })); glow.scale.set(0.8, 0.8, 1); glow.position.set(pos.x, pos.y + 0.4, pos.z); this.scene.add(glow);
    this.props[id] = { mesh, glow, anchor: pos.clone(), taken: false, baseY: pos.y };
  }
  takeProp(id) { const p = this.props[id]; p.taken = true; this.world.burst?.('pickup', p.anchor, null, 1); this.scene.remove(p.mesh, p.glow); this.audio.play('pickup'); }
  pickup(id, prompt, onTake, when) { return { id, pos: this.props[id].anchor, radius: 2.3, prompt, when: () => !this.props[id].taken && when(), action: () => { this.takeProp(id); onTake(); } }; }

  // ------------------------------------------------------------ turning pages
  // One conversation at a time. A scene that stops the world does not wait for small talk to
  // finish: whatever that talk was leading to simply happens. Anything else takes its turn.
  say(lines, opts = {}) {
    const U = this.ui, P = this.player, hold = P.frozen; if (this.using) { opts = { ...opts, by: this.using }; this.busy.add(this.using); }
    if (U.dialogueActive && !hold) { this.talks.push([lines, opts]); return; }
    if (U.dialogueActive) { this.finishTalk(); P.frozen = true; }
    const end = opts.onEnd; let told = false; const over = () => { if (told) return; told = true; this.early = null; this.busy.delete(opts.by); end?.(); };
    this.early = hold || opts.choices ? null : over; this.talkFrom = P.position.clone(); if (!P.moving) P.handsOn = false;
    U.startDialogue(lines, { ...opts, hold, onEnd: () => { over(); if (!U.dialogueActive && this.talks.length) this.say(...this.talks.shift()); } });
  }
  // What you put your hand to may set somebody talking, and until that is over there is nothing
  // more to be had from it: a second press is for getting on with the conversation.
  use(it) { this.using = it.id; try { it.action(); } finally { this.using = null; } }
  // everything still waiting to be said is taken as said, and what follows from it follows
  finishTalk() { for (let i = 0; i < 12 && this.ui.dialogueActive && !this.ui.holding; i++) this.ui.endDialogue(); this.talks.length = 0; this.busy.clear(); }
  // Whoever is talking to you is who you look at, and you go on looking at them while you
  // answer. A voice on a radio, or somebody round a corner, is nobody to look at; and Beatriz,
  // who is forever at your shoulder, is not worth spinning round for.
  regard() {
    const U = this.ui, q = U.dialogueQueue, i = U.dialogueIndex, name = (l) => l && (typeof l.speaker === 'string' ? l.speaker : l.speaker.en); if (!U.dialogueActive) { this.eyesOn = null; return null; }
    const people = { Rui: this.ruiBody, Corvo: this.woundedBody, 'Falcão': this.falcao?.figure, Beatriz: this.follower.figure, 'Dr. Amélia': this.amelia.figure, 'Dona Amparo': this.amparo.figure };
    const f = people[name(q[i])] || (!this.eyesOn && people[name(q[i + 1])]); if (f) this.eyesOn = f;
    if (!this.eyesOn?.group.visible) return null;
    const at = this.eyesOn.bones.head.getWorldPosition(this.eyes ||= new THREE.Vector3()), c = this.player.camera.position, d = at.distanceTo(c); at.y += 0.06;
    if (d < 0.5 || d > 9 || !this.world.physics.clear(c.x, c.y, c.z, at.x, at.y, at.z, 4, 0.4)) return null;
    if (this.eyesOn === this.follower.figure) { let a = Math.atan2(c.x - at.x, c.z - at.z) - this.player.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) > 1.6) return null; }
    return at;
  }
  // Whoever is talking moves their mouth to it, and everybody else keeps theirs shut.
  mouths(dt) {
    const v = this.audio.voices, who = v.now?.src ? v.now.who : null, flap = 0.08 + 0.08 * Math.sin(v.audio.ctx?.currentTime * 23) * Math.sin(v.audio.ctx?.currentTime * 7.7);
    const set = (f, open) => { if (!f) return; const was = f.s.jaw || 0, to = open ?? 0; f.s.jaw = was + (to - was) * Math.min(1, dt * 22); if (f.s.jaw < 0.002) f.s.jaw = 0; };
    const B = this.follower.figure; set(B, who === 'Beatriz' ? v.level * 0.14 : v.live.has(v.herSaid) ? flap : 0); set(this.amelia.figure, who === 'Dr. Amélia' ? v.level * 0.17 : 0); set(this.amparo.figure, who === 'Dona Amparo' ? v.level * 0.15 : 0);
    // these three lie or sit still, and nobody else is moving them
    for (const [name, f] of [['Rui', this.ruiBody], ['Corvo', this.woundedBody], ['Falcão', this.falcao?.figure]]) { if (!f) continue; const on = who === name; set(f, on ? v.level * 0.17 : name === 'Falcão' && v.live.has(this.falcao.said) ? flap : 0); if (on || f.s.jaw > 0) f.pose(on && name !== 'Falcão' ? dt * 0.6 : 0); }
    for (const e of this.enemies) if (e.said && e !== this.falcao && e.type === 'corvo') { set(e.figure, v.live.has(e.said) ? flap : 0); if (!e.figure.s.jaw) e.said = null; }
  }
  sound(name, p) { this.audio.play(name, Array.isArray(p) || typeof p === 'string' || p.site ? this.at(p, 1.5) : p); }
  play(b) {
    this.flags[b.id] = true; if (b.card) this.ui.areaCard(...b.card); b.act?.(this); if (b.step) this.step(b.step[0], this.at(b.step[1]));
    if (b.cp) this.setCheckpoint(this.at(b.cp[0]), b.cp[1], this.stage);
    if (b.lines) this.say(b.lines, { onEnd: () => b.end?.(this) }); else b.end?.(this);
  }
  setCheckpoint(pos, yaw, stage = this.stage) { this.checkpoint = { pos: pos.clone(), yaw, stage, leg: this.s.leg }; this.cpDeaths = 0; this.player.mercy = 1; this.onCheckpoint?.(); }
  step(objective, goal = null) {
    this.objective = objective; this.goal = goal; this.ui.setObjective(objective);
    const i = goal ? this.route.findIndex((v) => v.distanceToSquared(goal) < 1) : -1; if (i >= 0) this.s.leg = i;
  }
  // reached one corner of the chapter, or cut ahead to a later one: on to the next
  follow(p) { if (!this.goal) return; for (let i = this.route.length - 2; i >= this.s.leg; i--) { const v = this.route[i]; if (Math.hypot(p.x - v.x, p.z - v.z) < 13 && Math.abs(p.y - 1.68 - v.y) < 6) { this.s.leg = i + 1; this.goal = this.route[i + 1]; return; } } }
  setStage(n) {
    this.stage = n; this.route = (S.ROUTES[n] || []).map((q) => this.at(q)); this.s.leg = 0; this.goal = this.route[0] || null; if (S.OBJECTIVES[n]) { this.objective = S.OBJECTIVES[n]; this.ui.setObjective(this.objective); }
    this.follower.setActive(n >= 0 && n < 13, n === 0 && !this.follower.active ? this.at({ site: 'shelter', at: [-54, 0, 9] }) : null); this.onStageChange?.(n);
  }
  // where the arrow points: Rui first, then the goal by way of the streets
  markerTarget(dt = 1 / 60) { const g = this.stage === -1 ? this.rui.position : this.goal; return this.guide.update(g, this.player.position, dt); }

  begin() { const v = this.at('shelterIn'); this.player.teleport(v.x, v.y, v.z, 2.6 + this.world.sites.shelter.yaw); this.ui.areaCard('Cais da Ribeira', tx('Porto — year 8 of the Cinza', 'Porto — ano 8 da Cinza')); this.ui.setObjective(tx('Turn around — Rui is behind you, on the mattress', 'Vira-te — o Rui está atrás de ti, no colchão')); this.say(S.OPENING); }
  prologue() { this.say(S.PROLOGUE, { onEnd: () => { this.ui.addJournal('Rui', tx('Bitten, dying, and still giving orders. Take Beatriz and Mariana\'s notebook to Dr. Amélia in the Gaia caves. There is a radio in São Bento, behind the ticket windows. The last run, traded to me.', 'Mordido, a morrer, e ainda a dar ordens. Levar a Beatriz e o caderno da Mariana à Dra. Amélia, nas caves de Gaia. Há um rádio em São Bento, atrás das bilheteiras. A última entrega, passada a mim.')); this.setStage(0); } }); }
  checkPrologueDone() { if (this.hasNotebook && this.weapons.owned.plank && this.stage === 0) this.say(S.LEAVING, { onEnd: () => { this.setStage(1); this.setCheckpoint(this.at('shelterIn'), -2.6, 1); } }); }

  // ---- São Bento
  radio() { this.audio.play('radio'); this.say(S.RADIO, { onEnd: () => { this.ui.addJournal(tx('The radio', 'O rádio'), tx('The low deck is in the river. The top deck is full of the dead, but they go to the bells of the Clérigos whenever they ring. Somebody stopped the bells. The crank is with a flower seller at the Bolhão: Amparo.', 'O tabuleiro de baixo está no rio. O de cima está cheio de mortos, mas vão aos sinos dos Clérigos sempre que tocam. Alguém os calou. A manivela está com uma vendedora de flores no Bolhão: a Amparo.')); this.setStage(5); this.setCheckpoint(this.at('stationHall'), 1.4, 5); } }); }
  // ---- Aliados
  // down the quay wall on a string, round once, and away with the current
  launch() {
    this.say(S.LAUNCH, { onEnd: () => {
      this.audio.music.moment('river', 2);
      this.s.sailed = true; const b = toyBoat(this.world, true), q = this.at([-30, 304.6]), top = this.at([-30, 308.4]).y + 0.1; b.scale.setScalar(1.75); this.scene.add(b); const lit = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.world.glowTex, color: 0xffb060, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, opacity: 0 })), pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.world.glowTex, color: 0xffa65a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 })), wick = flame(0.022, 0.05, 5); wick.position.set(-0.03, 0.03, 0); lit.position.set(-0.03, 0.055, 0); b.add(wick, lit); this.scene.add(pool); let t = 0, wet = false;
      const drift = { update: (_, dt) => { t += dt; const fall = Math.min(1, t / 3.4), w = Math.max(0, t - 3.4), go = w * w / (w + 5) * 0.55; b.position.set(q.x - go, top + (RIVER + 0.01 - top) * fall + (w > 0 ? Math.sin(t * 1.9) * 0.014 : 0), q.z - 5.6 * (1 - Math.exp(-w / 3.2)) - go * 0.12); { const on = Math.min(1, w / 1.5), f = 1 + Math.sin(t * 11) * 0.06 + Math.sin(t * 17.3) * 0.04; lit.material.opacity = 0.5 * on * f; lit.scale.setScalar(0.2 + Math.min(0.5, w * 0.012)); pool.material.opacity = 0.3 * on * f; pool.position.set(b.position.x, RIVER + 0.045, b.position.z); pool.scale.set(2.3, 1, 3.1); } b.rotation.set(Math.sin(t * 1.7) * 0.05, 0.4 + Math.PI + Math.min(1, w / 6) * 5.9, Math.sin(t * 1.3 + 1) * 0.045);
        if (!wet && w > 0) { wet = true; this.audio.play('plop', b.position); this.queue.push({ t: 2.6, fn: () => this.say(S.SAILED, { onEnd: () => { this.step(S.OBJECTIVES[11], this.at('cavesDoor')); this.setCheckpoint(this.at([-30, 310]), 3.1, 11); } }) }); }
        if (t > 150) { this.scene.remove(b, pool); this.world.animated.splice(this.world.animated.indexOf(drift), 1); } } };
      this.world.animated.push(drift);
    } });
  }
  desk() { this.s.letter = true; this.say(S.DESK, { onEnd: () => { this.ui.addJournal(tx('A letter in a drawer', 'Uma carta numa gaveta'), tx('Mariana\'s last letter to Beatriz, in the one drawer that didn\'t burn. "It is yours to give or to keep. Not even for all of Porto." Beatriz has it folded inside her jacket. She has checked twice that it is still there.', 'A última carta da Mariana para a Beatriz, na única gaveta que não ardeu. "É teu, para dar ou para guardar. Nem pelo Porto inteiro." A Beatriz tem-na dobrada dentro do casaco. Já viu duas vezes se ainda lá está.')); this.s.leg = 3; this.goal = this.route[3]; } }); }
  // ---- the Bolhão
  barter() {
    this.player.frozen = true; const done = (kind, lines) => () => { this.s.amparo = kind; this.s.crank = true; if (kind === 'bandage') { this.player.bandages -= 2; } this.ui.setSupplies(this.player.bandages, this.player.bricks, this.player.molotovs); this.say(lines, { onEnd: () => { this.player.frozen = false; if (kind === 'rings') this.give('shells', 6); this.audio.play('pickup'); this.ui.addJournal(tx('The crank', 'A manivela'), tx('Iron, as long as a forearm, wrapped in a flowered tablecloth. A man in a black coat paid Dona Amparo to keep it hidden, and wept. It fits the works at the foot of the Torre dos Clérigos.', 'De ferro, do comprimento de um antebraço, embrulhada numa toalha às flores. Um homem de casaco preto pagou à Dona Amparo para a esconder, e chorou. Serve no mecanismo ao pé da Torre dos Clérigos.')); this.setStage(7); this.setCheckpoint(this.at('bolhaoGate'), 0, 7); } }); };
    const c = []; if (this.s.rings) c.push({ label: tx('Give her the jeweller\'s rings.', 'Dar-lhe os anéis do joalheiro.'), onPick: done('rings', S.AMPARO_RINGS) }); if (this.player.bandages >= 2) c.push({ label: tx('Give her two clean bandages.', 'Dar-lhe duas ligaduras lavadas.'), onPick: done('bandage', S.AMPARO_BANDAGE) }); c.push({ label: tx('"We don\'t have anything."', '"Não temos nada."'), onPick: done('promise', S.AMPARO_PROMISE) });
    this.say(S.AMPARO, { choices: c });
  }
  // ---- the tower
  wind() { if (!this.s.wound && !this.flags.fitted) { this.flags.fitted = true; this.handle.visible = true; this.say(S.CRANK, { onEnd: () => this.startTurn() }); } else this.startTurn(); }
  startTurn() { this.turning = TURN; this.audio.play('winch', this.at('tower')); this.wave(`wind${this.s.wound + 1}`); }
  ring() {
    this.s.bells = true; this.world.nav?.refresh?.(); this.wave('bells'); this.audio.bells(true); this.setGate(this.gateN, false);
    this.queue.push({ t: 2.2, fn: () => this.say(S.BELLS, { onEnd: () => { this.wave('march'); this.setStage(8); this.setCheckpoint(this.at([-104, -547]), -1.8, 8); } }) });
  }
  // ---- the Sé
  showWounded() { this.wounded.visible = true; }
  woundedChoice() {
    this.player.frozen = true; const pick = (k) => () => { this.mercy = k; this.afterWounded(); };
    this.say(S.WOUNDED, { choices: [{ label: tx('Leave him a bandage and his life.', 'Deixar-lhe uma ligadura e a vida.'), onPick: pick('spare') }, { label: tx('Finish it — quick. He\'d have done the same to Beatriz.', 'Acabar — depressa. Ele teria feito o mesmo à Beatriz.'), onPick: pick('kill') }] });
  }
  afterWounded() {
    this.player.frozen = false;
    if (this.mercy === 'spare') { this.player.bandages = Math.max(0, this.player.bandages - 1); this.ui.setSupplies(this.player.bandages, this.player.bricks, this.player.molotovs); this.woundedBody.s.nod = 0.05; this.woundedBody.pose(0); this.ui.addJournal(tx('The wounded Corvo', 'O Corvo ferido'), tx('I left him alive. Beatriz watched me choose it. Whatever it costs later, she saw that it was a choice.', 'Deixei-o vivo. A Beatriz viu-me escolher isso. Custe o que custar mais tarde, viu que era uma escolha.')); this.ui.toast(tx('He says the gate on the bridge isn\'t locked, only heavy. At your side, Beatriz\'s fist slowly unclenches.', 'Ele diz que o portão da ponte não está trancado, só é pesado. Ao teu lado, o punho da Beatriz vai-se abrindo devagar.')); }
    else { this.wounded.visible = false; this.audio.play('hitFlesh', this.wounded.position); this.ui.addJournal(tx('The wounded Corvo', 'O Corvo ferido'), tx('I finished him. Quick, at least. Beatriz looked away — but she did not argue. The city teaches that lesson early, and cheap.', 'Acabei com ele. Depressa, ao menos. A Beatriz desviou o olhar — mas não discutiu. A cidade ensina essa lição cedo, e barata.')); this.ui.toast(tx('It is done. Beatriz says nothing for a long while.', 'Está feito. A Beatriz fica muito tempo sem dizer nada.')); }
  }
  // ---- the bridge
  get falcao() { return this.enemies.find((e) => e.id === 'falcao'); }
  meetFalcao() { this.audio.play('corvoAlert', this.falcao?.group.position); }
  fightFalcao() { const f = this.falcao; if (!f || f.dead) return this.falcaoDown(); f.idle = false; f.state = 'chase'; f.suspicion = 1; f.lastSeenT = 0; f.noiseTarget = this.player.position.clone(); this.step(tx('Stop Falcão', 'Pára o Falcão'), null); this.setCheckpoint(this.at('deckFalcao'), DECK_YAW + Math.PI, 9); }
  falcaoDown() {
    if (this.s.falcao) return; this.s.falcao = 'down'; this.player.frozen = true; const f = this.falcao; if (f) { f.idle = true; Object.assign(f.figure.s, { sit: 0.8, aim: 0, crouch: 0, lunge: 0 }); }
    this.queue.push({ t: 0.9, fn: () => this.say(S.FALCAO_DOWN, { choices: [{ label: tx('Let Beatriz give him the page.', 'Deixar a Beatriz dar-lhe a folha.'), onPick: () => this.silence('given', S.FALCAO_PAGE) }, { label: tx('Keep the notebook whole.', 'Manter o caderno inteiro.'), onPick: () => this.silence('kept', S.FALCAO_KEEP) }] }) });
  }
  silence(page, lines) {
    this.s.page = page; this.say(lines, { onEnd: () => { this.audio.bells(false); this.queue.push({ t: 2.4, fn: () => { this.audio.play('chaseRoar', this.at({ xz: onDeck(-50), y: DECK })); this.say([...S.SILENCE, ...(page === 'given' ? S.FALCAO_HOLDS : S.FALCAO_LEFT)], { onEnd: () => {
      this.player.frozen = false; this.s.bells = false; this.setCheckpoint(this.at({ xz: onDeck(46, 1.4), y: DECK }), DECK_YAW + Math.PI, 9); this.wave('surge'); if (page !== 'given') this.wave('surgeMore'); this.step(tx('RUN — south, to the hill', 'CORRE — para sul, para o monte'), this.at('deckSouth')); } }); } }); } });
  }
  shutGate() { this.setGate(this.gateS, true); this.s.crossed = true; this.audio.play('gateSlam', this.at('deckSouth')); delete this.s.waves.surge; delete this.s.waves.surgeMore; for (const e of this.enemies) if (/^surge/.test(e.wave || '')) e.setActive(false); this.setStage(10); this.setCheckpoint(this.at({ xz: onDeck(236), y: DECK }), DECK_YAW + Math.PI, 10); this.ui.toast(tx('You drag the iron shut. They hit it like the sea.', 'Arrastas o portão. Batem nele como o mar.')); }
  // ---- the hill
  hill() {
    this.audio.music.moment('hill', 3); this.sit(true);
    this.say(S.HILL, { onEnd: () => { this.sit(false); this.setStage(11); this.setCheckpoint(this.at('morro'), VIEW, 11); } });
  }
  // The two of them on the bench, with the river below and everything they have come through on the other side of
  // it. The body sits; where you stand does not change until you get up.
  sit(on, now = false) {
    const P = this.player, F = this.follower, B = this.bench, cut = (fn) => { if (now) return fn(); this.ui.fade(true); setTimeout(() => { fn(); this.ui.fade(false); }, 820); };
    if (on === !!this.seated) return; this.seated = on;
    if (!on) { cut(() => { document.body.classList.remove('seated'); P.seat = F.seat = null; F.teleportTo(this.at('morro').add(new THREE.Vector3(-1.3, 0, 0.7))); }); return; }
    cut(() => {
      if (!this.seated) return; const c = Math.cos(VIEW), s = Math.sin(VIEW), seat = (side, back) => ({ x: B.position.x + c * side + s * back, y: B.position.y, z: B.position.z - s * side + c * back, yaw: VIEW, top: SEAT, at: B.position }), m = this.at('morro');
      P.teleport(m.x, m.y, m.z, VIEW); P.pitch = 0; document.body.classList.add('seated'); P.seat = seat(0.33, 0.03); F.seat = seat(-0.33, 0.03);
    });
  }
  // ---- the caves
  finale() { this.player.frozen = true; this.say(S.FINALE(this.s), { choices: [{ label: tx('She stays. Make the cure. (I\'ll stay with her.)', 'Ela fica. Façam a cura. (Eu fico com ela.)'), onPick: () => { this.endingChoice = 'stay'; this.epilogue(); } }, { label: tx('The notebook stays. Beatriz comes with me.', 'O caderno fica. A Beatriz vem comigo.'), onPick: () => { this.endingChoice = 'leave'; this.epilogue(); } }] }); }
  epilogue() {
    this.stage = 13;
    this.player.frozen = true;
    this.audio.setDrone(false);
    this.audio.music.moment('ending', 0.8);
    this.ui.fade(true);
    const cleanLine = this.infectedKilled === 0
      ? tr(tx('You crossed a dead city without adding one body to its count. Rui would have called that art.',
        'Atravessaste uma cidade morta sem lhe acrescentar um único corpo à conta. O Rui teria chamado a isso arte.'))
      : tr(tx(`The plank is notched ${this.infectedKilled} times over. You stopped counting; the wood didn't.`,
        `A tábua tem ${this.infectedKilled} entalhes. Tu deixaste de contar; a madeira não.`));
    const deathLine = this.timesDied === 0 ? '' : '<br><br>' + tr(tx(
      'You still dream of the times the ash nearly had you. In the dream, Beatriz keeps walking south, like she promised.',
      'Ainda sonhas com as vezes em que a cinza quase te apanhou. No sonho, a Beatriz continua a andar para sul, como prometeu.'));
    // the mercy you showed (or didn't) at the Sé follows you into the epilogue
    const mercyLine = this.mercy === 'spare'
      ? tr(tx('The Corvo you spared at the Sé lived. A year on he walked into the Gaia caves with two others and asked, without meeting anyone\'s eye, whether the cure took volunteers. Beatriz was the one who said yes.',
        'O Corvo que poupaste na Sé sobreviveu. Um ano depois entrou nas caves de Gaia com outros dois e perguntou, sem olhar ninguém nos olhos, se a cura aceitava voluntários. Foi a Beatriz quem disse que sim.'))
      : this.mercy === 'kill'
        ? tr(tx('Beatriz never mentions the Corvo you finished on the terrace. But she has her mother\'s habit of writing everything down, and some pages she keeps turned face to the wall.',
          'A Beatriz nunca fala do Corvo que acabaste no terreiro. Mas tem o hábito da mãe de escrever tudo, e há páginas que mantém viradas para a parede.'))
        : '';
    const pageLine = this.s.page === 'given'
      ? tr(tx('Nobody found a body on the top deck. But on Sundays, at ten, when the wind is from the north, they can hear a bell from the caves — one bell, the small one, rung by someone who does not need to jump.',
        'Ninguém encontrou um corpo no tabuleiro de cima. Mas aos domingos, às dez, quando o vento vem do norte, ouve-se um sino nas caves — um só, o pequenino, tocado por alguém que não precisa de saltar.'))
      : tr(tx('Page twelve is still in the notebook. Amélia reads the seven names aloud before every trial, all of them, slowly. The first time she got to Tiago, Beatriz made her stop and say it again.',
        'A página doze continua no caderno. A Amélia lê os sete nomes em voz alta antes de cada ensaio, todos, devagar. Da primeira vez que chegou ao Tiago, a Beatriz mandou-a parar e dizer outra vez.'));
    const boatLine = this.s.sailed
      ? tr(tx('In April a fisherman at Afurada found a wooden rabelo in his net, as long as his forearm, with a bandage for a sail and a candle burnt down to nothing. He looked at it for some time. Then he leaned out and put it back in the water, on the other side of the net.',
        'Em abril, um pescador da Afurada encontrou na rede um rabelo de madeira, do tamanho do antebraço, com uma ligadura a fazer de vela e uma vela de cera gasta até ao fim. Ficou a olhar para ele um bocado. Depois debruçou-se e voltou a pô-lo na água, do outro lado da rede.'))
      : this.s.boat
        ? tr(tx('The boat without a sail stands on the windowsill, facing the river. Beatriz says it isn\'t ready.', 'O barco sem vela está no parapeito da janela, virado para o rio. A Beatriz diz que ainda não está pronto.')) : '';
    const amparoLine = this.s.amparo === 'promise'
      ? tr(tx('In March a packet of seeds went north in the lining of a coat. By June there were white carnations on the gallery of the Bolhão, and a cockerel who bit anyone that came too near them.',
        'Em março seguiu para norte um pacote de sementes no forro de um casaco. Em junho havia cravos brancos na galeria do Bolhão, e um galo que bicava quem se chegasse perto.'))
      : this.s.amparo === 'rings'
        ? tr(tx('Dona Amparo wears Adelaide\'s ring on the wrong hand, "so God doesn\'t get confused". She has opened the stall again. There are three customers. She is rude to all of them.',
          'A Dona Amparo usa o anel da Adelaide na mão errada, "para Deus não se baralhar". Voltou a abrir a banca. Tem três clientes. É malcriada com todos.')) : '';
    // reading the city's writings changes what Beatriz carries out of it
    const loreLine = this.notesFound >= 14
      ? tr(tx('Beatriz read every scrap the dead Porto left behind — the chalk, the ledgers, the letter her mother left in a drawer. She is twelve and she knows exactly what was taken, and from whom. That knowledge will be its own kind of weapon.',
        'A Beatriz leu cada pedaço que o Porto morto deixou para trás — o giz, os livros, a carta que a mãe deixou numa gaveta. Tem doze anos e sabe exatamente o que foi tirado, e a quem. Esse conhecimento será a sua própria arma.'))
      : this.notesFound >= 6
        ? tr(tx('Between you, you carried out a handful of the city\'s last writings — enough that Beatriz will not grow up believing the Porto beyond the walls was always a graveyard.',
          'Entre as duas, levaram convosco alguns dos últimos escritos da cidade — o suficiente para que a Beatriz não cresça a acreditar que o Porto para lá das muralhas foi sempre um cemitério.'))
        : tr(tx('You carried out almost nothing of what the city wrote in its final days. Beatriz will have to take the ruin\'s word for what it was — and the ruin lies.',
          'Não levaste quase nada do que a cidade escreveu nos seus últimos dias. A Beatriz terá de acreditar na palavra da ruína sobre o que ela foi — e a ruína mente.'));
    const endings = {
      stay: [
        tr(tx('Beatriz stayed. So did you — Amélia found she had two uses for a smuggler: needles come up the river now, glass and reagents and stolen generators, every run yours.',
          'A Beatriz ficou. Tu também — a Amélia descobriu que tinha dois usos para uma contrabandista: agora as agulhas sobem o rio, vidro e reagentes e geradores roubados, cada entrega tua.')),
        tr(tx('On the wall of the cellar, Beatriz keeps a tally in chalk: not of days, but of draws. "Every line is a street we get back," she says. She sounds like her mother, according to Amélia. She sounds like her father, according to you.',
          'Na parede da cave, a Beatriz mantém uma conta a giz: não de dias, mas de colheitas. "Cada risco é uma rua que recuperamos", diz ela. Parece a mãe, segundo a Amélia. Parece o pai, segundo tu.')),
        tr(tx('In the spring of the ninth year, a rabelo crossed at dawn flying a white rag — the first vaccine lot, going north. Up on the hill somebody rang it across, all the bells at once, and for an hour the river belonged to the living.',
          'Na primavera do nono ano, um rabelo atravessou de madrugada com um trapo branco içado — o primeiro lote de vacina, a subir para norte. Lá em cima alguém o acompanhou com os sinos, todos ao mesmo tempo, e durante uma hora o rio foi dos vivos.')),
        cleanLine + deathLine,
        tr(tx('<br><i>O Porto ainda respira. — Porto still breathes.</i>', '<br><i>O Porto ainda respira.</i>')),
      ],
      leave: [
        tr(tx('You left the notebook weighted under a lamp, and the two of you went back over the top deck on the next Sunday\'s bells — nobody running, her hand in yours, the whole city laid out underneath like something that could still be fixed.',
          'Deixaste o caderno preso debaixo de um candeeiro, e voltaram as duas pelo tabuleiro de cima com os sinos do domingo seguinte — sem correr, a mão dela na tua, a cidade inteira lá em baixo como uma coisa que ainda se pode arranjar.')),
        tr(tx('The doctors work from Mariana\'s pages. Slower, blinder — but every month a runner brings a vial of Beatriz\'s blood down the wall at Matosinhos, drawn at her aunt\'s kitchen table, labelled in a twelve-year-old\'s handwriting: "para o Porto, com juros".',
          'Os médicos trabalham a partir das páginas da Mariana. Mais devagar, mais às cegas — mas todos os meses um mensageiro traz um frasco do sangue da Beatriz pela muralha de Matosinhos, colhido na mesa da cozinha da tia, rotulado pela letra de uma miúda de doze anos: "para o Porto, com juros".')),
        tr(tx('Amélia says paper and post may take ten years. Beatriz says her mother started with less. You say nothing; you\'re a smuggler, and you\'ve learned what always crosses in the end: everything, if someone carries it.',
          'A Amélia diz que o papel e o correio podem levar dez anos. A Beatriz diz que a mãe começou com menos. Tu não dizes nada; és contrabandista, e aprendeste o que acaba sempre por atravessar: tudo, se alguém o levar.')),
        cleanLine + deathLine,
        tr(tx('<br><i>O rio guarda segredos. As pessoas, não. — The river keeps secrets. People don\'t.</i>', '<br><i>O rio guarda segredos. As pessoas, não.</i>')),
      ],
    };
    // stitch the moral/lore reflections into the chosen ending
    const chosen = endings[this.endingChoice].slice();
    chosen.splice(chosen.length - 1, 0, [mercyLine, pageLine, amparoLine, boatLine, loreLine].filter(Boolean).join('<br><br>'));
    setTimeout(() => {
      if (this.onGameEnd) this.onGameEnd(chosen.filter(Boolean).join('<br><br>'));
    }, 1700);
  }
  // Begin at chapter n with what somebody who had walked there would be carrying.
  skipTo(n) {
    const s = this.s, W = this.weapons, p = this.player; for (const b of S.BEATS) if ((Array.isArray(b.ch) ? b.ch[0] : b.ch) < n) this.flags[b.id] = true;
    this.hasNotebook = true; for (const id of ['notebook', 'plank', 'revolver', 'shelfBandage']) if (!this.props[id].taken) { this.props[id].taken = true; this.scene.remove(this.props[id].mesh, this.props[id].glow); }
    if (!W.owned.plank) W.give('plank'); if (!W.owned.revolver) W.give('revolver', 6 + Math.min(4, n) * 6); if (n > 5 && !W.owned.shotgun) W.give('shotgun', 8); p.bandages = Math.max(p.bandages, Math.min(4, n - 1)); p.bricks = Math.max(p.bricks, 3); p.molotovs = Math.max(p.molotovs, n > 2 ? 2 : 0);
    if (n > 5) s.letter = true; if (n > 6) { s.crank = true; s.amparo ||= 'promise'; } if (n > 7) { Object.assign(s, { wound: 3, bells: n < 10 }); this.flags.fitted = true; Object.assign(s.waves, { wind1: true, wind2: true, wind3: true, bells: true, march: true }); } if (n > 8) this.mercy ||= 'spare'; if (n > 9) { this.flags.shut = true; Object.assign(s, { falcao: 'down', page: s.page || 'given', crossed: true }); }
    this.talks.length = 0; this.busy.clear(); this.early = null; this.ui.onDialogueEnd = null; this.ui.endDialogue(); this.player.frozen = false; this.setStage(n); const [at, yaw] = S.STARTS[n], v = this.at(at); p.teleport(v.x, v.y, v.z, yaw); this.follower.setActive(true, new THREE.Vector3(v.x + 0.8, v.y, v.z + 0.8)); this.resumeScene(); this.setCheckpoint(v, yaw, n); this.ui.setSupplies(p.bandages, p.bricks, p.molotovs); this.ui.setWeapon(W);
  }

  // a wave is a set of bodies whose moment has come
  wave(name) { this.s.waves[name] = true; this.onWave?.(name); }

  // Some way on from the last one, and nobody about: this will do. To die should cost you a street, not a chapter.
  // Not on the deck, where the run is the whole point.
  breathe(dt, p) {
    this.ease = this.combatHot ? 0 : (this.ease ?? 0) + dt; if (this.ease < 3 || this.stage < 1 || this.stage === 9 || this.player.health <= 0) return; this.ease = 2;
    const c = this.checkpoint.pos, y = p.y - 1.68, near = (q, r) => Math.hypot(q.x - p.x, q.z - p.z) < r && Math.abs(q.y - y) < 8; if (Math.hypot(p.x - c.x, p.z - c.z) < 75) return;
    if (this.enemies.some((e) => !e.dead && !e.idle && (e.active && near(e.group.position, 22) || this.stage >= e.from && this.stage <= e.to && !e.wave && near(e.home, 18)))) return;
    if (Math.abs(this.world.groundAt(p.x, p.z, y + 0.5) - y) > 0.15 || !(this.world.nav.near(p.x, y, p.z) >= 0)) return;
    this.setCheckpoint(new THREE.Vector3(p.x, y, p.z), this.player.yaw);
  }
  onDeath() { this.finishTalk(); this.waiting = null; this.combatHot = false; this.timesDied++; this.turning = 0; this.audio.play('death'); this.audio.setHeartbeat(false); }
  respawn() {
    const cp = this.checkpoint; this.player.health = this.player.maxHealth;
    // the same corner has killed you more than once: somebody has been saving things for you
    const n = ++this.cpDeaths, W = this.weapons; this.player.mercy = n >= 5 ? 0.6 : n >= 3 ? 0.8 : 1; if (n >= 2 && this.stage > 0) { const want = n >= 4 ? 2 : 1, rounds = W.owned.revolver ? Math.max(0, 6 * want - W.ammoInMag.revolver - W.ammoReserve.revolver) : 0, b = Math.max(0, want - this.player.bandages); if (rounds || b) { this.player.bandages += b; if (rounds) W.addAmmo('revolver', rounds); this.ui.setSupplies(this.player.bandages, this.player.bricks, this.player.molotovs); this.ui.setWeapon(W); this.ui.toast(tx('Beatriz presses something into your hand. She had been saving it.', 'A Beatriz mete-te qualquer coisa na mão. Andava a guardá-la.')); } }
    this.player.teleport(cp.pos.x, cp.pos.y, cp.pos.z, cp.yaw); this.follower.teleportTo(new THREE.Vector3(cp.pos.x + 1, cp.pos.y, cp.pos.z + 1)); if (this.stage < cp.stage) this.setStage(cp.stage); if (this.goal && cp.stage === this.stage && cp.leg < this.s.leg) { this.s.leg = cp.leg; this.goal = this.route[cp.leg]; } this.resumeScene();
  }
  // put the furniture back the way the run has it: after a death, and after loading
  resumeScene() {
    this.sit(false, true); const s = this.s; this.queue.length = 0; this.player.frozen = false; this.handle.visible = !!this.flags.fitted; this.setGate(this.gateN, !s.waves.bells); this.setGate(this.gateS, s.crossed); this.audio.bells(s.bells); this.wounded.visible = !!this.flags.woundedReveal && this.mercy !== 'kill';
    if (s.falcao && !s.page) s.falcao = null; const f = this.falcao; if (f && !f.dead) { f.idle = !this.flags.falcao || !!s.falcao; f.downed = false; f.hp = f.cfg.hp; f.figure.s.sit = s.falcao ? 0.8 : 0; if (this.stage === 9 && this.flags.falcao && !s.falcao) { f.state = 'chase'; f.noiseTarget = this.player.position.clone(); } }
  }

  // ------------------------------------------------------------ frame
  update(t, dt, playerPos) {
    for (const n of this.npcs) n.update(t, playerPos);
    this.follow(playerPos);
    if (this.glowMat) this.glowMat.opacity = 0.42 + Math.sin(t * 2.4) * 0.16;
    for (let i = this.queue.length - 1; i >= 0; i--) if ((this.queue[i].t -= dt) <= 0) this.queue.splice(i, 1)[0].fn();
    if (this.turning > 0) {
      const v = this._tw ||= this.at('tower'); if (Math.hypot(playerPos.x - v.x, playerPos.z - v.z) > 3.6) this.turning = 0; else { this.turning -= dt; this.handle.rotation.x -= dt * 4.6; this.drum.rotation.x -= dt * 1.5; if (this.turning <= 0) { this.s.wound++; if (this.s.wound >= TURNS) this.winding = true; else this.ui.toast(tx(`${this.s.wound} of ${TURNS}. Something heard that.`, `${this.s.wound} de ${TURNS}. Alguma coisa ouviu isto.`)); } }
    }
    this.hold = this.combatHot ? (this.hold ?? 0) + dt : 0;
    if (this.winding && !this.combatHot && !this.ui.dialogueActive) { this.winding = false; this.ring(); }
    const p = this.falcao; if (p && this.stage === 9 && p.downed && !this.s.falcao) this.falcaoDown();
    // A beat takes the controls away, so it never opens in the middle of a fight. It is
    // put off, not cancelled, and never for more than a dozen seconds: a fight that does
    // not end must not be a story that does not go on.
    const held = this.combatHot && this.hold < 12;
    if (this.player.frozen || this.ui.holding) return;
    this.breathe(dt, playerPos);
    const talk = this.ui.dialogueActive, inside = (b, more = 0) => { const dx = playerPos.x - b.pos.x, dz = playerPos.z - b.pos.z; return dx * dx + dz * dz < (b.radius + more) ** 2 && Math.abs(playerPos.y - 1.68 - b.pos.y) < 6; };
    if (talk) {
      this.calm = this.combatHot ? 0 : (this.calm ?? 0) + dt; this.ui.hush(this.calm < 1.6 && (this.ui.hushed || this.combatHot));
      // walked off with the talk still going: what it leads to does not wait for the last word
      if (this.early && this.talkFrom.distanceTo(playerPos) > 22) this.early();
      // Come to the next thing before this one was done. If it can be said afterwards it is;
      // but walk out of the far side of it and it is said now, because it is about that place.
      const b = this.triggers.find((q) => inside(q) && q.when());
      if (b?.quiet) { b.action(); return; }
      if (b) this.waiting = b; else if (this.waiting && !inside(this.waiting, 2)) { const w = this.waiting; this.waiting = null; if (w.when()) { if (held) this.pendingBeat = w; else { this.finishTalk(); w.action(); } } }
      return;
    }
    this.waiting = null; this.calm = 9;
    if (!held && this.pendingBeat) { const b = this.pendingBeat; this.pendingBeat = null; if (b.when()) { b.action(); return; } }
    for (const b of this.triggers) { const dx = playerPos.x - b.pos.x, dz = playerPos.z - b.pos.z; if (dx * dx + dz * dz < b.radius * b.radius && Math.abs(playerPos.y - 1.68 - b.pos.y) < 6 && b.when()) { if (held && b.id !== 'shut') this.pendingBeat = b; else b.action(); break; } }
  }

  currentInteractable(playerPos, playerForward) {
    if (this.ui.holding || this.player.frozen) return null;
    let best = null;
    let bestD = Infinity;
    for (const it of this.interactables) {
      if (this.busy.has(it.id) || !it.when()) continue;
      const d = Math.hypot(playerPos.x - it.pos.x, playerPos.z - it.pos.z);
      if (Math.abs(playerPos.y - it.pos.y) > 4) continue;
      if (d < it.radius + 0.6 && d < bestD) {
        const to = new THREE.Vector3(it.pos.x - playerPos.x, 0, it.pos.z - playerPos.z).normalize();
        if (d < 1.2 || to.dot(playerForward) > 0.25) {
          best = it;
          bestD = d;
        }
      }
    }
    return best;
  }
}
