// CINZA — bilingual (English / Português) support.
// Displayed text can be a plain string (English) or a {en, pt} object; tr() resolves
// it against the current language at render time, falling back to English.
export const Lang = { cur: 'en' };

export function setLang(l) { Lang.cur = (l === 'pt') ? 'pt' : 'en'; if (typeof document !== 'undefined') document.documentElement.lang = Lang.cur === 'pt' ? 'pt-PT' : 'en'; }

export function tr(v) {
  if (v && typeof v === 'object' && !Array.isArray(v) && ('en' in v || 'pt' in v)) {
    return v[Lang.cur] ?? v.en ?? v.pt ?? '';
  }
  return v;
}

// convenience: build a bilingual pair
export function L(en, pt) { return { en, pt }; }

// static UI strings (title screen, HUD labels, screens) keyed by id
export const UI_TEXT = {
  tagline: L('uma história do Porto', 'uma história do Porto'),
  intro: L(
    "Eight years since the spores came up the river and the bridges closed. Porto is a walled ruin of moss and ash — and you, Inês Moura, know every stone of it. Tonight your oldest friend is dying in a cellar on the Cais da Ribeira, and what he asks of you weighs more than the city: his daughter, and a notebook that could end the plague.",
    "Oito anos desde que os esporos subiram o rio e as pontes fecharam. O Porto é uma ruína murada de musgo e cinza — e tu, Inês Moura, conheces cada pedra dele. Esta noite o teu amigo mais antigo está a morrer numa cave no Cais da Ribeira, e o que te pede pesa mais do que a cidade: a filha dele, e um caderno que podia acabar com a praga."),
  begin: L('Begin', 'Começar'),
  loadingNote: L('Aim for the head. Take them silently from behind. Runners are loud; walkers live longer.',
    'Aponta à cabeça. Apanha-os por trás, em silêncio. Correr faz barulho; quem anda devagar vive mais.'),
  mapCredit: L('Map data © OpenStreetMap contributors (ODbL)', 'Dados do mapa © colaboradores do OpenStreetMap (ODbL)'),
  hillCredit: L('Elevation: Copernicus DEM, © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA',
    'Relevo: Copernicus DEM, © DLR e.V. 2010–2014 e © Airbus Defence and Space GmbH 2014–2018, fornecido no âmbito do COPERNICUS pela União Europeia e pela ESA'),
  soundCredit: L('Voices synthesised with Kokoro and its European Portuguese fine-tune by logus2k; the infected from CC0 recordings by artisticdude and Darsycho',
    'Vozes sintetizadas com o Kokoro e a sua afinação para português europeu por logus2k; os infetados a partir de gravações CC0 de artisticdude e Darsycho'),
  scanCredit: L('Scans by Poly Haven and ambientCG, bodies by MakeHuman, CC0. Running recorded by the CMU Graphics Lab (mocap.cs.cmu.edu, NSF EIA-0196217)', 'Digitalizações da Poly Haven e da ambientCG, corpos do MakeHuman, CC0. Corrida gravada pelo CMU Graphics Lab (mocap.cs.cmu.edu, NSF EIA-0196217)'),
  paused: L('Paused', 'Em pausa'),
  resume: L('Resume', 'Continuar'),
  tryAgain: L('Try Again', 'Tentar de novo'),
  playAgain: L('Play Again', 'Jogar de novo'),
  epilogue: L('Epílogo', 'Epílogo'),
  theEnd: L('Fim', 'Fim'),
  close: L('Close', 'Fechar'),
  notebookCount: L('{n} recorded', '{n} registados'),
  eyebrow: L('Porto · year eight of the ash', 'Porto · ano oito da cinza'),
  allControls: L('All controls', 'Todos os comandos'),
  quitToTitle: L('Quit to title', 'Sair para o início'),
  settingsSub: L('Everything here is saved on this machine.', 'Tudo isto fica guardado nesta máquina.'),
  setGroupInput: L('Input', 'Comandos'),
  setGroupPicture: L('Picture', 'Imagem'),
  setGroupSound: L('Sound', 'Som'),
  setVoice: L('Voices', 'Vozes'),
  setMusic: L('Music', 'Música'),
  setAuto: L('Conversations continue by themselves', 'As conversas avançam sozinhas'),
  setAutoHint: L('When a line has been spoken, the next one follows. E or a click still skips ahead.',
    'Quando uma fala acaba, vem a seguinte. E ou um clique continuam a saltar à frente.'),
  setGroupComfort: L('Comfort', 'Conforto'),
  setBrightnessHint: L('Raise this if the shadowed streets are hard to read.',
    'Aumenta isto se as ruas na sombra forem difíceis de ler.'),
  setReducedMotion: L('Reduced motion', 'Movimento reduzido'),
  setReducedMotionHint: L('Turns off head bob, camera shake and film grain.',
    'Desliga o balanço da câmara, o tremor e o grão de filme.'),
  qHintHigh: L('Sharpest shadows, contact shading, bloom and temporal anti-aliasing.', 'Sombras mais nítidas, sombreado de contacto, bloom e anti-aliasing temporal.'),
  qHintMedium: L('The same light with softer shadows. A good middle ground.', 'A mesma luz com sombras mais suaves. Um bom meio-termo.'),
  qHintLow: L('Simplest shadows and no extra passes, for integrated graphics.', 'Sombras simples e sem passagens extra, para gráficos integrados.'),
  youDied: L('You died', 'Morreste'),
  deathTip: L('Crouch to move quietly. Walkers hear you before they see you.',
    'Agacha-te para andares em silêncio. Os errantes ouvem-te antes de te verem.'),
  deathTitle: L('a cinza leva-te', 'a cinza leva-te'),
  langLabel: L('Português', 'English'),   // the button shows the OTHER language
  // HUD
  bandages: L('Bandages', 'Ligaduras'),
  bricks: L('Bricks', 'Tijolos'),
  molotov: L('Molotov', 'Molotov'),
  torch: L('Torch', 'Lanterna'),
  reload: L('reload', 'recarregar'),
  unarmed: L('Unarmed', 'Desarmado'),
  objectiveLabel: L('Objective', 'Objetivo'),
  mapKeys: L('<b>Mouse</b> move &nbsp; <b>Wheel</b> zoom &nbsp; <b>M</b> fold away', '<b>Rato</b> mover &nbsp; <b>Roda</b> aproximar &nbsp; <b>M</b> dobrar'),
  notebook: L('Notebook', 'Caderno'),
  notebookClose: L('[J] close', '[J] fechar'),
  notebookSub: L("Inês Moura — what's left of the truth", 'Inês Moura — o que resta da verdade'),
  notebookEmpty: L('Nothing written yet.', 'Ainda nada escrito.'),
  interactContinue: L('continue', 'continuar'),
  crouched: L('crouched', 'agachado'),
  listening: L('listening', 'a escutar'),
  shiv: L('Shiv', 'Navalha'),
  // crafting
  craftTitle: L('Craft', 'Fabricar'),
  craftSub: L('Scavenged parts — spend them wisely.', 'Peças recolhidas dos escombros — gasta-as bem.'),
  craftClose: L('[X] close', '[X] fechar'),
  craftCarry: L('carrying', 'levas'),
  // settings + loading + save
  settingsTitle: L('Settings', 'Definições'),
  setSensitivity: L('Mouse sensitivity', 'Sensibilidade do rato'),
  setBrightness: L('Brightness', 'Brilho'),
  setVolume: L('Volume', 'Volume'),
  setGroupPlay: L('Play', 'Jogo'), setDifficulty: L('Difficulty', 'Dificuldade'), setFov: L('Field of view', 'Campo de visão'),
  dStory: L('Story', 'História'), dNormal: L('Survivor', 'Sobrevivente'), dGrim: L('Merciless', 'Impiedoso'),
  dHintStory: L('You are hit half as hard and find more. For the city and the people in it.', 'Os golpes tiram metade e encontras mais. Para a cidade e quem a habita.'),
  dHintNormal: L('Scarce but fair. The way it was meant.', 'Escasso mas justo. Como foi pensado.'),
  dHintGrim: L('They hit harder, hear further, and the shelves are nearly bare.', 'Batem mais, ouvem mais longe, e as prateleiras estão quase vazias.'),
  setQuality: L('Graphics quality', 'Qualidade gráfica'),
  qLow: L('Low', 'Baixa'),
  qMedium: L('Medium', 'Média'),
  qHigh: L('High', 'Alta'),
  setClose: L('Close', 'Fechar'),
  continueRun: L('Continue', 'Continuar'),
  loadingBuild: L('building Porto…', 'a construir o Porto…'),
  loadingFirst: L('Getting the city ready for your graphics card. Only the first visit takes this long.',
    'A preparar a cidade para a tua placa gráfica. Só a primeira visita demora tanto.'),
  saved: L('Progress saved', 'Progresso guardado'),
  craftEmpty: L('You have nothing to build with. Search the ruins for parts.', 'Não tens nada para construir. Vasculha as ruínas por peças.'),
  comp_rag: L('Rag', 'Pano'),
  comp_alcohol: L('Alcohol', 'Álcool'),
  comp_blade: L('Blade', 'Lâmina'),
  comp_scrap: L('Scrap', 'Sucata'),
  item_bandage: L('Bandage', 'Ligadura'),
  item_molotov: L('Molotov', 'Molotov'),
  item_shiv: L('Shiv', 'Navalha'),
  // weapon names
  wpn_plank: L('Plank', 'Tábua'),
  wpn_revolver: L('Revolver', 'Revólver'),
  wpn_shotgun: L('Sawn-off', 'Caçadeira'),
};
