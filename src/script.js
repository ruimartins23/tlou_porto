// CINZA — the script. Thirteen chapters, from a cellar on the Ribeira to the wine caves
// across the river, by way of everything that is in between.
//
// A beat: b(id, chapter, place, radius, { card, lines, cp, step, act, end })
//   card  the place name that comes up      lines  who says what
//   cp    [place, yaw] save here            step   [objective, place] a nearer goal
//   act   runs as it starts                 end    runs after the last line
import { L as tx } from './lang.js';

const say = (who) => (en, pt) => ({ speaker: who, text: tx(en, pt) });
export const I = say('Inês'), B = say('Beatriz'), R = say('Rui'), A = say(tx('Dr. Amélia', 'Dra. Amélia')), RAD = say(tx('Dr. Amélia, on the radio', 'Dra. Amélia, pelo rádio'));
export const F = say('Falcão'), P = say('Dona Amparo'), V = say('Corvo'), X = (who, en, pt) => ({ speaker: who, text: tx(en, pt) });
const b = (id, ch, at, r, o) => ({ id, ch, at, r, ...o });

export const OBJECTIVES = {
  0: tx('Gather what Rui left you — the notebook, and something to swing', 'Reúne o que o Rui te deixou — o caderno, e algo para bater'),
  1: tx('Cross the Praça da Ribeira to the foot of Rua de São João', 'Atravessa a Praça da Ribeira até ao fundo da Rua de São João'),
  2: tx('Climb Rua de São João to the Largo de São Domingos', 'Sobe a Rua de São João até ao Largo de São Domingos'),
  3: tx('Follow Rua das Flores all the way up to São Bento station', 'Segue a Rua das Flores até lá acima, à estação de São Bento'),
  4: tx('Cross the station hall in silence and reach Rui\'s radio', 'Atravessa o átrio da estação em silêncio e chega ao rádio do Rui'),
  5: tx('Go up the Avenida dos Aliados, through the field hospital', 'Sobe a Avenida dos Aliados, pelo hospital de campanha'),
  6: tx('Find Dona Amparo in the Mercado do Bolhão', 'Encontra a Dona Amparo no Mercado do Bolhão'),
  7: tx('Take the crank to the Torre dos Clérigos', 'Leva a manivela à Torre dos Clérigos'),
  8: tx('The bells are ringing. Get down to the Sé before they stop', 'Os sinos estão a tocar. Desce até à Sé antes que parem'),
  9: tx('Cross the Ponte Luís I by the top deck', 'Atravessa a Ponte Luís I pelo tabuleiro de cima'),
  10: tx('Sit with Beatriz in the Jardim do Morro', 'Senta-te com a Beatriz no Jardim do Morro'),
  11: tx('Go down through Gaia to the wine caves by the river', 'Desce por Gaia até às caves, junto ao rio'),
  12: tx('Find Dr. Amélia in the Caves do Douro', 'Encontra a Dra. Amélia nas Caves do Douro'),
};
// where each chapter is leading, for the marker and the map
// the way through each chapter, corner by corner. The last one is what ends it.
export const ROUTES = {
  1: ['praca', 'saoJoao'], 2: [[-45, -93], 'saoJoaoTop', 'largo', 'floresFoot'], 3: ['floresMid', [18, -406], 'floresTop', 'garrett'], 4: ['radio'],
  5: ['liberdade', 'hospital', 'lab', 'aliadosTop', 'formosa'], 6: ['bolhaoGate', 'amparo'], 7: ['dJoao', 'batalhaSlope', 'clerigosFoot', [-112, -545], 'tower'],
  8: ['caldeireiros', [150, -472], 'souto', 'seNorth', 'seMid', 'seSouth', 'vimara'], 9: ['bridgeGate', 'deckFalcao', 'deckSouth'], 10: ['morro'], 11: ['serraFoot', 'torres', 'cavesDoor'], 12: ['amelia'],
};
// where a chapter picks you up when you start from it: place, and which way you face
export const STARTS = { 1: ['shelterIn', -2.6], 2: ['saoJoao', 0.4], 3: ['floresFoot', -0.65], 4: [[160, -524], -0.9], 5: ['stationHall', 1.4], 6: ['formosa', -1.3], 7: ['bolhaoGate', 0], 8: [[-104, -547], -1.8], 9: [[222, -262], -2.9], 10: ['morroGate', -2.6], 11: ['morro', 0.6], 12: ['cavesDoor', 3.1] };
export const CHAPTERS = {
  1: tx('The Quay', 'O Cais'), 2: tx('The Climb', 'A Subida'), 3: tx('Street of Flowers', 'Rua das Flores'), 4: tx('The Last Train', 'O Último Comboio'), 5: tx('Field Hospital Three', 'Hospital de Campanha 3'), 6: tx('Barter Only', 'Só Troca'), 7: tx('The Bell-Ringer', 'O Sineiro'),
  8: tx('Corvos', 'Corvos'), 9: tx('Page Twelve', 'Página Doze'), 10: tx('The Hill', 'O Morro'), 11: tx('The Far Bank', 'A Outra Margem'), 12: tx('What Crosses', 'O Que Atravessa'),
};

export const OPENING = [
  I('The river still smells the same. Salt, silt, and rust. Everything else this city was — the ash took.', 'O rio ainda cheira ao mesmo. Sal, lodo e ferrugem. Tudo o resto que esta cidade foi — a cinza levou.'),
  I('Rui\'s message reached me at the west wall this morning: "Come before dark. Bring nothing. Tell no one." Eight years of smuggling taught me what that grammar means.', 'O recado do Rui chegou-me à muralha oeste esta manhã: "Vem antes de escurecer. Não tragas nada. Não digas a ninguém." Oito anos de contrabando ensinaram-me o que essa gramática quer dizer.'),
  I('It means goodbye.', 'Quer dizer adeus.'),
];
export const PROLOGUE = [
  R('Inês. You came. Don\'t — don\'t look at the arm. We both know the arithmetic of a bite.', 'Inês. Vieste. Não — não olhes para o braço. Ambos sabemos a aritmética de uma dentada.'),
  I('I have bandages. Alcohol. Shut up and let me work.', 'Tenho ligaduras. Álcool. Cala-te e deixa-me trabalhar.'),
  R('Fourteen hours, maybe less. So listen like it\'s the last thing I ask — because it is. Beatriz. The spores don\'t take her. They never have.', 'Catorze horas, se calhar menos. Por isso ouve como se fosse a última coisa que peço — porque é. A Beatriz. Os esporos não lhe pegam. Nunca pegaram.'),
  I('...That\'s not possible. Nobody\'s immune.', '...Isso não é possível. Ninguém é imune.'),
  R('Mariana proved it, before the Corvos burned her out of the hospital. Her notebook survived — it\'s on that crate. A cure starts with that book and my daughter\'s pulse.', 'A Mariana provou-o, antes de os Corvos a correrem do hospital a fogo. O caderno dela sobreviveu — está naquele caixote. Uma cura começa com esse caderno e com o pulso da minha filha.'),
  R('There are doctors in the old wine caves, on the Gaia side. Dr. Amélia Rocha. Get them across the river, Inês.', 'Há médicos nas velhas caves do vinho, do lado de Gaia. A Dra. Amélia Rocha. Leva-os para o outro lado do rio, Inês.'),
  I('The bridge belongs to the dead, Rui. Nobody crosses.', 'A ponte é dos mortos, Rui. Ninguém atravessa.'),
  R('I left a radio in São Bento, behind the ticket windows. Amélia listens at every nightfall. Ask her. If there is a way over, she has spent eight years looking at it.', 'Deixei um rádio em São Bento, atrás das bilheteiras. A Amélia escuta todas as noites, ao escurecer. Pergunta-lhe. Se houver maneira de passar, ela anda há oito anos a olhar para ela.'),
  R('You\'re the best smuggler left inside the walls, and the only person alive I\'d trust with her. ...Bia. Come out, filha. It\'s time.', 'És a melhor contrabandista que resta dentro das muralhas, e a única pessoa viva a quem eu a confiava. ...Bia. Sai, filha. Está na hora.'),
  B('I\'m not leaving you.', 'Não te vou deixar.'),
  R('You\'re not leaving me. You\'re carrying me. Everything of me that matters walks out that door with you. Go. And don\'t look back.', 'Não me estás a deixar. Estás a levar-me. Tudo o que de mim importa sai por aquela porta contigo. Vai. E não olhes para trás.'),
];
export const LEAVING = [
  B('The low road to the bridge fell into the river two winters ago. Dad showed me from the wall.', 'A estrada de baixo da ponte caiu ao rio há dois invernos. O pai mostrou-me da muralha.'),
  I('Then we go up. São João, the Largo, the Flores, and Rui\'s radio in the station. The whole hill, on foot, before dark.', 'Então vamos por cima. São João, o Largo, as Flores, e o rádio do Rui na estação. O monte inteiro, a pé, antes que escureça.'),
];

export const BEATS = [
  // ------------------------------------------------------------ 1 · the quay
  b('ruiGrief', 1, [-38, 43], 6, { lines: [
    B('You didn\'t close his eyes. My father\'s.', 'Não lhe fechaste os olhos. Ao meu pai.'),
    I('I don\'t close the eyes of the living. While you walk, he walks.', 'Não fecho os olhos aos vivos. Enquanto tu andas, ele anda.'),
    B('That doesn\'t make sense.', 'Isso não faz sentido.'),
    I('Nothing kind ever does. Stay close, and step where I step.', 'Nada de bom faz. Fica perto, e pisa onde eu piso.'),
  ] }),
  b('praca', 1, 'praca', 13, { card: ['Praça da Ribeira', tx('the old square', 'a praça velha')], lines: [
    B('The cube. Dad used to sit me on top of it and call me the ugliest statue in Porto.', 'O cubo. O pai sentava-me lá em cima e chamava-me a estátua mais feia do Porto.'),
    I('He wasn\'t wrong. Keep close, Bia. São João is that gap between the houses, at the back of the square.', 'Não estava errado. Fica perto, Bia. São João é aquela aberta entre as casas, ao fundo da praça.'),
  ] }),
  b('firstErrante', 1, [2, 2], 9, { lines: [
    I('There. See it swaying? An errante. They hear before they see.', 'Ali. Vês como oscila? Um errante. Ouvem antes de ver.'),
    B('Do we go around?', 'Damos a volta?'),
    I('We go quiet. Crouch when I crouch. If it turns — the plank, fast, before it screams.', 'Vamos caladas. Agacha-te quando eu me agachar. Se se virar — a tábua, depressa, antes que grite.'),
  ] }),
  b('saoJoao', 1, 'saoJoao', 9, { card: ['Rua de São João', tx('the climb', 'a subida')], cp: ['saoJoao', 0.4], act: (s) => s.setStage(2) }),
  // ------------------------------------------------------------ 2 · the climb
  b('howWeMet', 2, [-45, -93], 9, { lines: [
    I('I ran cigarettes and penicillin up this hill for six years. I knew every doorway to duck into.', 'Seis anos a subir este monte com tabaco e penicilina. Conhecia cada portal onde me enfiar.'),
    B('Is that how you knew my dad?', 'Foi assim que conheceste o meu pai?'),
    I('He was the man who bought the penicillin. For your mother\'s patients. He always paid too much. I should have known then he\'d be expensive.', 'Era o homem que comprava a penicilina. Para os doentes da tua mãe. Pagava sempre de mais. Eu devia ter percebido logo que me ia sair caro.'),
  ] }),
  b('curfew', 2, [-79, -178], 8, { lines: [
    B('Were people allowed out? At the end?', 'As pessoas podiam sair? No fim?'),
    I('Two hours a day, then one, then none. The soldiers read the times out loud, house by house. By the last week they were reading them to empty houses.', 'Duas horas por dia, depois uma, depois nenhuma. Os soldados liam os horários em voz alta, casa a casa. Na última semana já os liam a casas vazias.'),
  ] }),
  b('largo', 2, [-100, -224], 9, { card: ['Largo de São Domingos', tx('the merchants\' square', 'o largo dos mercadores')], cp: [[-88, -196], 0.45], lines: [
    B('There are more of them than you said.', 'Há mais deles do que disseste.'),
    I('There always are. Sound is a door, Bia — keep it shut. Rua das Flores is on the far side, going up to the right.', 'Há sempre. O som é uma porta, Bia — mantém-na fechada. A Rua das Flores é do outro lado, a subir para a direita.'),
    B('And if they hear us?', 'E se nos ouvirem?'),
    I('Then I throw a brick somewhere else, and we are not there any more.', 'Então atiro um tijolo para outro lado qualquer, e nós já lá não estamos.'),
  ], step: [tx('Slip across the Largo to the foot of Rua das Flores', 'Atravessa o Largo até ao fundo da Rua das Flores'), 'floresFoot'] }),
  b('floresFoot', 2, 'floresFoot', 9, { card: ['Rua das Flores', tx('the street of flowers', 'a rua das flores')], cp: ['floresFoot', -0.65], act: (s) => s.setStage(3), lines: [
    I('The jewellers\' street. Gold is worthless now — but people left the useful things. Rags, bottles, blades.', 'A rua dos ourives. O ouro já não vale nada — mas deixaram as coisas úteis. Panos, garrafas, lâminas.'),
    I('Pick up what you find and press X. Two scraps make a bandage, a molotov, a shiv. Out here, junk is the difference between us and them.', 'Apanha o que encontrares e carrega em X. Duas peças fazem uma ligadura, um molotov, uma navalha. Aqui fora, o lixo é a diferença entre nós e eles.'),
  ] }),
  // ------------------------------------------------------------ 3 · Rua das Flores
  b('floresClick', 3, [-46, -364], 9, { act: (s) => s.sound('eco', [-20, -383]), lines: [
    B('(whisper) What is that clicking?', '(sussurro) Que estalido é este?'),
    I('(whisper) An eco. Your father\'s word. It has no eyes left. It throws the sound out and listens to what comes back.', '(sussurro) Um eco. Palavra do teu pai. Já não tem olhos. Atira o som para a frente e ouve o que volta.'),
    I('(whisper) If it touches you, that is all. So we do not let it touch us. Crouch, and go wide.', '(sussurro) Se te toca, acabou. Por isso não o deixamos tocar. Agacha-te, e passa ao largo.'),
  ] }),
  b('jeweller', 3, [18, -406], 8, { lines: [
    B('That shop still has everything in the window.', 'Aquela loja ainda tem tudo na montra.'),
    I('Because nobody ever got hungry enough to eat a necklace.', 'Porque nunca ninguém teve fome que chegasse para comer um colar.'),
  ] }),
  b('garrett', 3, 'garrett', 15, { card: ['Praça de Almeida Garrett', tx('before the station', 'diante da estação')], cp: [[160, -524], -0.9], act: (s) => s.setStage(4), lines: [
    I('São Bento. The most beautiful waiting room in the world, and nobody\'s train ever came.', 'São Bento. A sala de espera mais bonita do mundo, e o comboio de ninguém chegou a vir.'),
    B('The radio is inside?', 'O rádio está lá dentro?'),
    I('Behind the ticket windows, at the back on the left. So are they. From that door on, we do not speak. We do not even breathe loudly.', 'Atrás das bilheteiras, ao fundo à esquerda. E eles também. Daquela porta para dentro, não se fala. Nem se respira alto.'),
  ] }),
  // ------------------------------------------------------------ 4 · São Bento
  b('station', 4, 'stationDoor', 4.5, { card: ['Estação de São Bento', tx('twenty thousand tiles', 'vinte mil azulejos')], cp: ['stationDoor', -1.69], lines: [
    B('(whisper) There are five. I can count five.', '(sussurro) São cinco. Eu conto cinco.'),
    I('(whisper) Then count them again every few steps, and tell me if it changes.', '(sussurro) Então conta-os outra vez a cada passo, e avisa-me se mudar.'),
  ] }),
  b('stationScare', 4, 'stationHall', 6, { act: (s) => s.sound('eco', { site: 'station', at: [76, 22, -132] }), lines: [
    B('(whisper) That one is just... standing. Listening.', '(sussurro) Aquele está só... parado. A ouvir.'),
    I('(whisper) Don\'t. Move. Let it pass. Look at the walls. Count the tiles.', '(sussurro) Não. Te. Mexas. Deixa-o passar. Olha para as paredes. Conta os azulejos.'),
  ] }),
  // ------------------------------------------------------------ 5 · the avenue
  b('liberdade', 5, 'liberdade', 17, { card: ['Praça da Liberdade', tx('Freedom Square', 'a praça e o cavalo')], cp: [[140, -606], 0], lines: [
    B('I remember the horse.', 'Eu lembro-me do cavalo.'),
    I('You were four.', 'Tinhas quatro anos.'),
    B('I remember the horse, and a tent, and mum\'s coat. She smelled of... it burned my nose. She said it was the smell of things being clean.', 'Lembro-me do cavalo, e de uma tenda, e da bata da mãe. Cheirava a... picava-me o nariz. Ela dizia que era o cheiro de as coisas estarem limpas.'),
    I('Then we are going the right way.', 'Então vamos no caminho certo.'),
  ] }),
  b('hospital', 5, 'hospital', 12, { card: ['Avenida dos Aliados', tx('Field Hospital Three', 'Hospital de Campanha 3')], cp: [[141, -716], 0], lines: [
    I('Hospital Three. Four hundred beds in the middle of the avenue. The first weeks, there was a queue down to the river.', 'O Hospital Três. Quatrocentas camas no meio da avenida. Nas primeiras semanas, a fila chegava ao rio.'),
    B('Which tent was hers?', 'Qual era a tenda dela?'),
    I('The last one before the town hall. Bia — it burned. There may be nothing to see.', 'A última antes da Câmara. Bia — aquilo ardeu. Pode não haver nada para ver.'),
    B('I want to see the nothing, then.', 'Então quero ver o nada.'),
  ], step: [tx('Find Mariana\'s tent, further up the avenue', 'Encontra a tenda da Mariana, mais acima na avenida'), 'lab'] }),
  b('lab', 5, 'lab', 9, { step: [tx('Look through what is left on Mariana\'s desk, then go on up the avenue', 'Vê o que resta na secretária da Mariana, e continua pela avenida acima'), 'aliadosTop'], lines: [
    B('It\'s so small.', 'É tão pequena.'),
    I('She worked in there for two years. With a microscope from a school and a refrigerator that ran on a bus battery.', 'Trabalhou ali dois anos. Com um microscópio de uma escola e um frigorífico ligado à bateria de um autocarro.'),
    B('Somebody wrote "Mariana tried" on the wall over there. Is that... good or bad?', 'Alguém escreveu ali na parede "a Mariana tentou". Isso é... bom ou mau?'),
    I('It\'s true. That\'s better than either.', 'É verdade. É melhor que as duas coisas.'),
  ] }),
  b('scouts', 5, [150, -884], 11, { act: (s) => s.sound('corvo', [168, -938]), lines: [
    X(tx('A voice, by the town hall', 'Uma voz, junto à Câmara'), 'Every drawer, he said. Every drawer, every desk. He wants the notebook on the fire before the rain.', 'Todas as gavetas, disse ele. Todas as gavetas, todas as secretárias. Quer o caderno na fogueira antes da chuva.'),
    I('(whisper) Corvos. Three of them. These ones shoot, and these ones think. Stay low, stay behind something heavy.', '(sussurro) Corvos. São três. Estes disparam, e estes pensam. Fica em baixo, e atrás de uma coisa pesada.'),
  ] }),
  b('formosa', 5, 'formosa', 13, { card: ['Rua Formosa', tx('to the market', 'para o mercado')], cp: ['formosa', -1.3], act: (s) => s.setStage(6), lines: [
    B('What if she doesn\'t want to give it to us? The crank?', 'E se ela não nos quiser dar a manivela?'),
    I('Then we do what everyone did at the Bolhão. We offer her something she misses.', 'Então fazemos o que toda a gente fazia no Bolhão. Oferecemos-lhe uma coisa de que tenha saudades.'),
  ] }),
  // ------------------------------------------------------------ 6 · the market
  b('bolhao', 6, 'bolhaoGate', 7, { card: ['Mercado do Bolhão', tx('barter only', 'só troca')], cp: ['bolhaoGate', Math.PI - 0.3], lines: [
    I('Weapons were left at this gate once. Keep yours. Stalls make good cover — for them too.', 'Antigamente deixavam-se as armas neste portão. Guarda a tua. As bancas são bom abrigo — e também lhes servem a eles.'),
    B('There\'s smoke. Up on the gallery. Somebody\'s cooking.', 'Há fumo. Lá em cima, na galeria. Está alguém a cozinhar.'),
  ], step: [tx('Clear a way up to the gallery', 'Abre caminho até à galeria'), 'amparo'] }),
  // ------------------------------------------------------------ 7 · to the tower
  b('jorge', 7, 'dJoao', 14, { card: ['Praça de Dom João I', tx('the way back down', 'de volta para baixo')], cp: [[410, -850], 2.7], lines: [
    B('She called you by your whole name. Like a teacher.', 'Ela chamou-te pelo nome todo. Como uma professora.'),
    I('She sold my mother flowers every Friday for twenty years. Then I sold her batteries. It is the same relationship, really.', 'Vendeu flores à minha mãe todas as sextas-feiras durante vinte anos. Depois vendi-lhe eu pilhas. No fundo é a mesma relação.'),
  ] }),
  b('batalha', 7, 'batalhaSlope', 13, { cp: ['batalhaSlope', 2.2], lines: [
    B('A man in a black coat, crying. Who gives something away and cries?', 'Um homem de casaco preto, a chorar. Quem é que dá uma coisa e chora?'),
    I('Someone who thinks he is burying it.', 'Alguém que julga que a está a enterrar.'),
  ] }),
  b('clerigosFoot', 7, 'clerigosFoot', 13, { card: ['Rua dos Clérigos', tx('the ringers\' hill', 'a ladeira dos sineiros')], cp: ['clerigosFoot', 1.5], lines: [
    B('"Don\'t touch the bells." They wrote it everywhere.', '"Não toquem nos sinos." Escreveram isto por todo o lado.'),
    I('In the first year the tower still kept the hours. On the hour, every hour, half the dead in Porto turned round and walked uphill. It took people a while to notice what was calling them.', 'No primeiro ano a torre ainda dava as horas. À hora certa, a cada hora, metade dos mortos do Porto virava-se e subia o monte. As pessoas demoraram a perceber o que os chamava.'),
    B('And we\'re going to do it on purpose.', 'E nós vamos fazê-lo de propósito.'),
  ] }),
  b('towerFoot', 7, [-112, -545], 9, { card: ['Torre dos Clérigos', tx('seventy-five metres of bells', 'setenta e cinco metros de sinos')], cp: [[-112, -545], 1.4], lines: [
    I('The works are at the bottom: a drum, a weight, and a square hole where the handle goes. Wind it and it plays by itself.', 'O mecanismo está cá em baixo: um tambor, um peso, e um buraco quadrado para a manivela. Dá-se corda e toca sozinho.'),
    I('It will also shriek like a stuck pig, because nobody has oiled it in six years. They will come before the first bell. Have something in your hands.', 'Também vai guinchar como um porco, porque há seis anos que ninguém lhe põe óleo. Eles vêm antes do primeiro toque. Tem alguma coisa nas mãos.'),
  ], step: [tx('Fit the crank and wind the bells', 'Encaixa a manivela e dá corda aos sinos'), 'tower'] }),
  // ------------------------------------------------------------ 8 · against the current
  b('procession', 8, [24, -510], 11, { lines: [
    B('(whisper) They\'re not even looking at us.', '(sussurro) Nem sequer olham para nós.'),
    I('(whisper) They\'re not looking at anything. They are going to church. Let them by. Keep to the wall, and do not touch one.', '(sussurro) Não olham para nada. Vão à missa. Deixa-os passar. Encosta-te à parede, e não toques em nenhum.'),
  ], cp: ['caldeireiros', -1.6] }),
  b('bakers', 8, [150, -472], 11, { lines: [
    B('That one had an apron. A baker\'s apron.', 'Aquele tinha um avental. De padeiro.'),
    I('I know.', 'Eu sei.'),
    B('Do you think they know where they\'re going? Some part of them?', 'Achas que sabem para onde vão? Alguma parte deles?'),
    I('I think a bell means the same thing to everybody. Come here. Come home. Come and see who died.', 'Acho que um sino quer dizer o mesmo para toda a gente. Vem cá. Vem para casa. Vem ver quem morreu.'),
  ] }),
  b('escura', 8, 'souto', 11, { card: ['Bairro da Sé', tx('the oldest streets', 'as ruas mais velhas')], cp: ['souto', -0.3], act: (s) => s.sound('corvo', [139, -330]), lines: [
    X(tx('A shout, further up', 'Um grito, mais acima'), 'Who is ringing? WHO IS RINGING? He said nobody could ring them!', 'Quem está a tocar? QUEM ESTÁ A TOCAR? Ele disse que ninguém os podia tocar!'),
    I('And now everyone is looking at the tower, and nobody at the stairs. That is worth more than a gun.', 'E agora estão todos a olhar para a torre, e ninguém para as escadas. Isto vale mais do que uma arma.'),
  ] }),
  b('se', 8, 'seNorth', 8, { card: ['Terreiro da Sé', tx('the cathedral terrace', 'o terreiro da catedral')], cp: ['seNorth', 0.2], act: (s) => s.sound('corvo', 'seMid'), lines: [
    X(tx('Voice, from the camp', 'Voz, do acampamento'), 'WHO GOES THERE? ...That\'s Barbosa\'s smuggler. And the girl! Falcão wants that notebook — TAKE THEM!', 'QUEM VEM LÁ? ...É a contrabandista do Barbosa. E a miúda! O Falcão quer esse caderno — APANHEM-NAS!'),
    I('Across the terrace, Bia, and out by the gate on the far side. GO!', 'Atravessa o terreiro, Bia, e sai pelo portão do outro lado. VAI!'),
  ], step: [tx('Get across the terrace to the Calçada de Vandoma', 'Atravessa o terreiro até à Calçada de Vandoma'), 'seSouth'] }),
  b('falcaoTaunt', 8, 'seMid', 7, { act: (s) => s.sound('corvoAlert', [128, -207]), lines: [
    F('Six years. SIX YEARS I kept those bells quiet for you people! Do you hear what she has done? Do you hear them coming up the hill?', 'Seis anos. SEIS ANOS calei aqueles sinos por vossa causa! Ouvem o que ela fez? Ouvem-nos a subir o monte?'),
    F('The notebook burns tonight, and whoever carries it! I will be on the bridge!', 'O caderno arde esta noite, e quem o trouxer com ele! Estou na ponte!'),
    I('Keep moving, Bia. Let him preach. Preachers run out of breath.', 'Não pares, Bia. Deixa-o pregar. Os pregadores ficam sem fôlego.'),
  ] }),
  b('woundedReveal', 8, { site: 'se', at: [76, 28, -67] }, 8, { act: (s) => s.showWounded(), lines: [
    B('(pulling your sleeve) Inês — that one. He\'s still moving. He\'s not getting up.', '(a puxar-te a manga) Inês — aquele. Ainda se mexe. Não se consegue levantar.'),
    I('Stay back, Bia. Let me see him.', 'Fica para trás, Bia. Deixa-me vê-lo.'),
  ] }),
  b('vandoma', 8, 'vimara', 13, { card: ['Avenida de Vímara Peres', tx('the road to the bridge', 'a estrada da ponte')], cp: [[222, -262], -2.9], act: (s) => s.setStage(9), lines: [
    B('It\'s coming down so hard I can\'t hear my own feet.', 'Chove tanto que nem oiço os meus próprios passos.'),
    I('Then neither can they. Under thunder they\'d miss a gunshot. Watch for the flash, wait for the sound — then move.', 'Então eles também não. Debaixo de um trovão nem um tiro ouviam. Vês o clarão, esperas pelo som — e só depois avanças.'),
  ] }),
  // ------------------------------------------------------------ 9 · the bridge
  b('gate', 9, 'bridgeGate', 9, { card: ['Ponte de Dom Luís I', tx('the top deck', 'o tabuleiro de cima')], cp: [[246, -140], -2.9], lines: [
    B('It\'s empty. Inês. The whole bridge. It worked.', 'Está vazia. Inês. A ponte toda. Funcionou.'),
    I('Sixty metres of air under us and four hundred to walk. As long as we can hear the bells, it stays empty.', 'Sessenta metros de ar por baixo e quatrocentos para andar. Enquanto ouvirmos os sinos, continua vazia.'),
    B('And when we can\'t?', 'E quando deixarmos de os ouvir?'),
    I('Then you run south, and you don\'t wait for me to say it.', 'Então corres para sul, e não esperas que eu diga.'),
  ] }),
  b('falcao', 9, "deckFalcao", 9, { act: (s) => s.meetFalcao(), lines: [
    F('That\'s far enough.', 'Já chega.'),
    F('Do you know what it takes to stop a bell, smuggler? You have to climb up and hold it. With your arms. You hold it against your chest until it forgets.', 'Sabes o que é preciso para parar um sino, contrabandista? É preciso subir lá acima e segurá-lo. Com os braços. Segura-se contra o peito até ele se esquecer.'),
    I('You were the ringer.', 'O sineiro eras tu.'),
    F('Give me the book, and the girl can walk back down the hill. I have nothing against her. I had one of my own.', 'Dá-me o caderno, e a miúda pode voltar para baixo. Não tenho nada contra ela. Eu também tive um.'),
    I('Behind the tram, Bia. Stay down until I call you.', 'Para trás do metro, Bia. Fica em baixo até eu te chamar.'),
  ], end: (s) => s.fightFalcao() }),
  // ------------------------------------------------------------ 10 · the hill
  b('across', [9, 10], 'morroGate', 14, { card: ['Vila Nova de Gaia', tx('the far bank', 'a outra margem')], act: (s) => { if (s.stage === 9) s.setStage(10); }, cp: ['morroGate', -2.6], lines: [
    B('We crossed. Inês — we actually crossed. Nobody crosses.', 'Atravessámos. Inês — atravessámos mesmo. Ninguém atravessa.'),
    I('Your father did, thirty times. He just never told anyone it was possible. He said people would try it.', 'O teu pai atravessou, trinta vezes. Só nunca disse a ninguém que dava. Dizia que as pessoas iam tentar.'),
  ] }),
  // ------------------------------------------------------------ 11 · down through Gaia
  b('serra', 11, 'serraFoot', 13, { card: ['Calçada da Serra', tx('down through Gaia', 'a descer por Gaia')], cp: ['serraFoot', 2.6], lines: [
    B('It looks the same as our side.', 'É igual ao nosso lado.'),
    I('It is the same. That was always the joke about the river.', 'É igual. Foi sempre essa a graça do rio.'),
  ] }),
  b('torres', 11, 'torres', 13, { card: ['Rua de General Torres', tx('the old road south', 'a velha estrada para sul')], cp: ['torres', 1.6], lines: [
    I('Your father had a rule for this stretch. "On the way down, talk." He said that is when people get careless — when they can smell the end.', 'O teu pai tinha uma regra para este bocado. "A descer, conversa-se." Dizia que é quando as pessoas se descuidam — quando já lhes cheira ao fim.'),
    B('What do you want to talk about?', 'Queres conversar sobre o quê?'),
    I('Anything. What are you going to do, when it\'s over?', 'Qualquer coisa. O que é que vais fazer, quando isto acabar?'),
    B('...I want to see a train that goes somewhere.', '...Quero ver um comboio que vá para algum lado.'),
  ] }),
  b('caves', 11, 'cavesDoor', 7, { card: ['Caves do Douro', tx('the resistance cellars', 'as caves da resistência')], cp: ['cavesDoor', 3.1], act: (s) => s.setStage(12), lines: [
    B('There are lights. Electric ones.', 'Há luzes. Elétricas.'),
    I('Put your hands where they can see them, and let me go first. ...Bia. Whatever they tell us in there, we hear it together.', 'Mãos onde as possam ver, e deixa-me ir à frente. ...Bia. Digam-nos o que disserem lá dentro, ouvimos as duas.'),
  ] }),
];

// ------------------------------------------------------------------ the big scenes
export const RADIO = [
  I('...Rui Barbosa\'s frequency. Is anyone there? This is Inês Moura. I have his daughter.', '...Frequência do Rui Barbosa. Está aí alguém? Fala Inês Moura. Tenho a filha dele.'),
  RAD('...Say that again. Slowly.', '...Repita isso. Devagar.'),
  I('I have Beatriz. And the notebook. Rui is — Rui asked me to bring them to you.', 'Tenho a Beatriz. E o caderno. O Rui está — o Rui pediu-me que os levasse até si.'),
  RAD('Then listen, because this battery has perhaps two minutes in it. The low deck is in the river. The top deck is standing, but there are three hundred of them on it. They went up there in the first winter and they have never come down.', 'Então ouça, que esta bateria tem se calhar dois minutos. O tabuleiro de baixo está no rio. O de cima está de pé, mas tem trezentos deles em cima. Subiram para lá no primeiro inverno e nunca mais desceram.'),
  I('So it can\'t be done.', 'Então não dá.'),
  RAD('I have watched that bridge through a telescope for eight years. It has been empty exactly four hundred and eleven times. Always for the same reason. The bells of the Clérigos.', 'Há oito anos que olho para aquela ponte por um telescópio. Esteve vazia exatamente quatrocentas e onze vezes. Sempre pela mesma razão. Os sinos dos Clérigos.'),
  RAD('They go to the bells, all of them, and they stay as long as they ring. Then somebody silenced the tower. The crank that winds it was carried to the Bolhão, years ago, and left with a flower seller. Amparo. If she is alive, she has it.', 'Vão aos sinos, todos, e ficam enquanto eles tocarem. Depois alguém calou a torre. A manivela que lhe dá corda foi levada para o Bolhão, há anos, e ficou com uma vendedora de flores. A Amparo. Se estiver viva, é ela que a tem.'),
  B('(into the microphone) Doctor? Did you know my mother?', '(ao microfone) Doutora? Conheceu a minha mãe?'),
  RAD('...I taught her to hold a pipette, menina. She taught me everything else. Ring the bells. I will leave a light on.', '...Ensinei-a a segurar numa pipeta, menina. Tudo o resto ensinou-me ela a mim. Toque os sinos. Eu deixo uma luz acesa.'),
];
export const DESK = [
  B('There\'s a drawer that didn\'t burn.', 'Há uma gaveta que não ardeu.'),
  I('...It\'s addressed to you.', '...É para ti.'),
  X(tx('Mariana, in her own hand', 'Mariana, pela letra dela'), 'My Bia. If you are reading this, I did not get out in time, and your father kept his promise.', 'Minha Bia. Se estás a ler isto, eu não consegui sair a tempo, e o teu pai cumpriu a promessa.'),
  X(tx('Mariana, in her own hand', 'Mariana, pela letra dela'), 'You are not an experiment. I did terrible things in this tent, to people who asked me to, and you are not one of them. I took your blood once, while you slept, and I cried so hard I had to do it twice.', 'Tu não és uma experiência. Fiz coisas terríveis nesta tenda, a pessoas que mas pediram, e tu não és uma delas. Tirei-te sangue uma vez, enquanto dormias, e chorei tanto que tive de repetir.'),
  X(tx('Mariana, in her own hand', 'Mariana, pela letra dela'), 'If they ask you for more, it is yours to give or to keep. Nobody else\'s. Not even for all of Porto. I love you. Eat something.', 'Se te pedirem mais, é teu, para dar ou para guardar. De mais ninguém. Nem pelo Porto inteiro. Amo-te. Come alguma coisa.'),
  B('...', '...'),
  B('She always said that. "Eat something."', 'Ela dizia sempre isso. "Come alguma coisa."'),
  I('Here. Half an apple. Doctor\'s orders.', 'Toma. Meia maçã. Ordens da doutora.'),
];
export const AMPARO = [
  P('That is far enough, or I set the cockerel on you.', 'Já chega, ou solto-vos o galo.'),
  I('Dona Amparo?', 'Dona Amparo?'),
  P('Inês Maria Moura. You owe me eleven batteries.', 'Inês Maria Moura. Deves-me onze pilhas.'),
  I('I thought you were dead.', 'Julgava-a morta.'),
  P('I sell flowers, filha. I have been to more funerals than the priest. One learns not to be the one lying down. And who is this?', 'Eu vendo flores, filha. Fui a mais enterros que o padre. Uma pessoa aprende a não ser a que está deitada. E esta quem é?'),
  B('Beatriz. We need the handle for the bells.', 'Beatriz. Precisamos da manivela dos sinos.'),
  P('...Do you. A man brought it to me, six winters back. Black coat, big hands. He paid me to keep it, not to sell it. He put it on the counter as if it were a child, and he cried, and I pretended to be counting carnations.', '...Ai precisam. Um homem trouxe-ma, há seis invernos. Casaco preto, mãos grandes. Pagou-me para a guardar, não para a vender. Pousou-a no balcão como se fosse uma criança, e chorou, e eu fiz de conta que contava cravos.'),
  P('But the rule is the rule, and it was my husband who wrote it on that board. Barter only. What have you got for me?', 'Mas a regra é a regra, e foi o meu marido que a escreveu naquela tábua. Só troca. O que é que me trazem?'),
];
export const AMPARO_RINGS = [
  P('...Where did you find these?', '...Onde é que encontraram isto?'),
  I('Rua das Flores. A safe with the door open. He asked that someone take them. They were his wife\'s.', 'Na Rua das Flores. Um cofre com a porta aberta. Ele pedia que alguém ficasse com eles. Eram da mulher.'),
  P('Adelaide. I did her wedding. White carnations, because he couldn\'t afford roses, and he never told her why.', 'A Adelaide. Fiz-lhe eu o casamento. Cravos brancos, porque ele não tinha dinheiro para rosas, e nunca lhe disse porquê.'),
  P('Take the handle. Take these cartridges too, I am too old to be frightened. And ring them properly, do you hear? Not like an alarm. Like a Sunday.', 'Levem a manivela. Levem estes cartuchos também, já não tenho idade para ter medo. E toquem-nos como deve ser, ouviram? Não como um alarme. Como um domingo.'),
];
export const AMPARO_BANDAGE = [
  P('Clean linen. It has been a long time since I saw something white that wasn\'t a bone. Done. Take the handle.', 'Pano lavado. Há muito tempo que não via uma coisa branca que não fosse um osso. Está feito. Levem a manivela.'),
  P('And ring them properly, do you hear? Not like an alarm. Like a Sunday.', 'E toquem-nos como deve ser, ouviram? Não como um alarme. Como um domingo.'),
];
export const AMPARO_PROMISE = [
  B('We don\'t have anything. But if it works, I\'ll come back. I\'ll bring you seeds.', 'Não temos nada. Mas se der certo, eu volto. Trago-lhe sementes.'),
  P('Seeds.', 'Sementes.'),
  B('Carnations. Dr. Amélia must know somebody.', 'De cravos. A doutora Amélia deve conhecer alguém.'),
  P('...In fifty years nobody ever tried to pay me with next spring. Take it, before I come to my senses.', '...Em cinquenta anos nunca ninguém me quis pagar com a primavera que vem. Leva-a, antes que eu ganhe juízo.'),
];
export const CRANK = [
  I('It fits. Of course it fits. Three good turns, and mind your ears.', 'Encaixa. Claro que encaixa. Três voltas das boas, e cuidado com os ouvidos.'),
];
export const BELLS = [
  B('Listen...', 'Ouve...'),
  I('I\'d forgotten. I\'d actually forgotten what it sounds like.', 'Já me tinha esquecido. Tinha-me mesmo esquecido de como era.'),
  B('It\'s not like an alarm.', 'Não parece um alarme.'),
  I('No. It\'s like a Sunday. ...Now we go down the back streets, quickly, because the whole city is about to walk in through the front. Caldeireiros, Mouzinho, and up to the Sé.', 'Não. Parece um domingo. ...Agora descemos pelas ruas de trás, depressa, que a cidade inteira vai entrar pela frente. Caldeireiros, Mouzinho, e subimos à Sé.'),
];
export const FALCAO_DOWN = [
  F('...Enough. Enough. The knee is gone.', '...Chega. Chega. O joelho já foi.'),
  F('Has the girl read it? The book? Has anyone read her page twelve?', 'A miúda já o leu? O caderno? Já alguém lhe leu a página doze?'),
  I('Be quiet.', 'Cala-te.'),
  B('(opening the notebook) "Page twelve. First trial. Seven volunteers. All dead by the fourth day." There\'s a list. "...Tiago Falcão, nine years old. He asked me whether it would hurt and I said no. Forgive me."', '(a abrir o caderno) "Página doze. Primeiro ensaio. Sete voluntários. Todos mortos ao quarto dia." Há uma lista. "...Tiago Falcão, nove anos. Perguntou-me se ia doer e eu disse que não. Perdoa-me."'),
  F('He used to ring the small one. On Sundays. He had to jump to reach the rope.', 'Ele tocava o pequenino. Aos domingos. Tinha de saltar para chegar à corda.'),
  F('After, he got up with the others. And every hour, when I rang, he came up the hill to me. Every hour. So I climbed up, and I held the bells, and I made them stop.', 'Depois, levantou-se com os outros. E a cada hora, quando eu tocava, ele subia o monte até mim. A cada hora. Por isso subi, e segurei os sinos, e fi-los parar.'),
  F('You call it a cure. It is a list of children. It gets one longer, and it is always somebody else\'s.', 'Vocês chamam-lhe cura. É uma lista de crianças. Fica com mais uma, e é sempre a de outra pessoa.'),
  B('She wrote his name down. Nobody else did.', 'Ela escreveu o nome dele. Mais ninguém escreveu.'),
];
export const FALCAO_PAGE = [
  B('(tearing it out, carefully) It\'s not for the doctors. It\'s yours.', '(a rasgar a folha, com cuidado) Esta não é para os médicos. É sua.'),
  F('...', '...'),
  F('She had bad handwriting.', 'Ela tinha a letra feia.'),
];
export const FALCAO_KEEP = [
  I('The book stays whole. All of it. The worst page most of all.', 'O caderno fica inteiro. Todo. A pior página mais do que as outras.'),
  F('Then somebody had better read it.', 'Então que alguém o leia.'),
];
export const SILENCE = [
  B('Inês. The bells.', 'Inês. Os sinos.'),
  I('...They\'ve stopped.', '...Pararam.'),
];
export const FALCAO_HOLDS = [
  F('I know what comes next better than you do. Take her. I\'ll hold the narrow place between the trams. I\'ve held heavier things.', 'Sei melhor do que vocês o que vem a seguir. Leva-a. Eu seguro a passagem entre os metros. Já segurei coisas mais pesadas.'),
  I('RUN, Bia! South! Don\'t look round!', 'CORRE, Bia! Para sul! Não olhes para trás!'),
];
export const FALCAO_LEFT = [
  F('Go on, then. Run. I\'d like to hear them once more anyway.', 'Vão, então. Corram. De qualquer maneira gostava de os ouvir outra vez.'),
  I('RUN, Bia! South! Don\'t look round!', 'CORRE, Bia! Para sul! Não olhes para trás!'),
];
export const HILL = [
  I('Sit. One minute. We earned one minute.', 'Senta-te. Um minuto. Merecemos um minuto.'),
  B('I\'ve never seen it from here. Eight years I looked at this hill from the wall. I didn\'t know the hill was looking back.', 'Nunca a tinha visto daqui. Oito anos a olhar para este monte da muralha. Não sabia que o monte olhava para cá.'),
  I('That\'s the Clérigos. That\'s the Sé. That smudge by the water is the cellar where your father taught you to read.', 'Aquilo são os Clérigos. Aquilo é a Sé. Aquela mancha ao pé da água é a cave onde o teu pai te ensinou a ler.'),
  B('He\'ll have turned by now.', 'Ele já se deve ter transformado.'),
  I('...Yes.', '...Sim.'),
  B('Did he hear the bells, do you think?', 'Achas que ouviu os sinos?'),
  I('Everybody heard the bells, Bia.', 'Toda a gente ouviu os sinos, Bia.'),
  B('Then maybe he walked up the hill. He\'d like that. He always said I walked too slowly for him.', 'Então se calhar subiu o monte. Ele ia gostar. Dizia sempre que eu andava devagar de mais para ele.'),
  B('What if the doctors can\'t do anything with me? What if I came all this way and I\'m just... a girl?', 'E se os médicos não conseguirem fazer nada comigo? E se andei este caminho todo e sou só... uma miúda?'),
  I('Then you\'re a girl who rang the bells of Porto and crossed the bridge nobody crosses. I\'ve met kings with less.', 'Então és uma miúda que tocou os sinos do Porto e atravessou a ponte que ninguém atravessa. Conheci reis com menos.'),
  B('You never met a king.', 'Nunca conheceste um rei.'),
  I('I met a man with a horse.', 'Conheci um homem com um cavalo.'),
  B('...Okay. Okay. Let\'s go and meet your doctors.', '...Está bem. Está bem. Vamos lá conhecer os teus médicos.'),
];
// ------------------------------------------------------------ the pencil marks, and the boat
export const MARKS = [
  I('Eight of them. One a year.', 'Oito. Uma por ano.'),
  B('Every first rain after the summer. He said the rain was the only calendar nobody could burn.', 'Na primeira chuva a seguir ao verão. Dizia que a chuva era o único calendário que ninguém podia queimar.'),
  I('There\'s a line up here with nothing written next to it.', 'Há aqui um risco em cima, sem nada escrito ao lado.'),
  B('That\'s next year\'s. He was guessing.', 'Esse é o do ano que vem. Estava a adivinhar.'),
];
export const BOAT = [
  B('He makes me one every winter. ...Made.', 'Faz-me um todos os invernos. ...Fazia.'),
  I('This one has no sail.', 'Este não tem vela.'),
  B('He didn\'t get to the sail. You\'re supposed to put them in the river. I never did. I told him they weren\'t ready.', 'Não chegou à vela. A ideia é deitá-los ao rio. Nunca deitei nenhum. Dizia-lhe que não estavam prontos.'),
  I('Then bring the one that\'s least ready.', 'Então traz o menos pronto de todos.'),
];
export const TO_RIVER = [
  B('Inês. The river\'s down there. I can smell it.', 'Inês. O rio é lá em baixo. Já lhe sinto o cheiro.'),
  I('The caves are straight on. Ten minutes.', 'As caves são sempre em frente. Dez minutos.'),
  B('I\'ve still got the boat.', 'Ainda tenho o barco.'),
  I('...Down to the water, then. Then the caves.', '...Até à água, então. E depois as caves.'),
];
export const LAUNCH = [
  B('I made it a sail. It\'s one of your bandages. And there\'s a candle end in it, so it can be seen.', 'Fiz-lhe uma vela. É uma das tuas ligaduras. E pus-lhe um coto de velinha, para se ver.'),
  I('Best use any of them ever had.', 'Nunca nenhuma teve melhor uso.'),
  B('Do you think it\'s ready?', 'Achas que está pronto?'),
  I('No. Put it in anyway.', 'Não. Deita-o na mesma.'),
];
export const SAILED = [
  B('...It floats. Dad. It floats.', '...Flutua. Pai. Flutua.'),
  I('It\'s going to the sea.', 'Vai para o mar.'),
  B('Nobody gets to the sea. There are nets. And men with guns.', 'Ninguém chega ao mar. Há redes. E homens com armas.'),
  I('It\'s as long as my forearm, Bia. Let them try.', 'É do tamanho do meu braço, Bia. Eles que tentem.'),
];
export const RIVER_STEP = tx('Take Beatriz and her boat down to the river', 'Leva a Beatriz e o barco dela até ao rio');
export const WOUNDED = [
  V('Wait— wait. I have nothing. Falcão took all of it. Please, don\'t.', 'Espera— espera. Não tenho nada. O Falcão levou tudo. Por favor, não.'),
  B('(quiet) He\'s younger than you said they\'d be.', '(baixinho) É mais novo do que disseste que eram.'),
  I('He\'s a Corvo, Bia. His people burned your mother\'s tent.', 'É um Corvo, Bia. A gente dele queimou a tenda da tua mãe.'),
  V('I burned nothing. I was ten when this started. Just... don\'t leave me here for the ecos to find. Either finish it, or help me.', 'Eu não queimei nada. Tinha dez anos quando isto começou. Só... não me deixem aqui para os ecos me encontrarem. Ou acabem, ou ajudem.'),
];
export const FINALE = (s) => [
  A('Stop there. ...A smuggler, armed with a fence post, and a child. You\'re very late, Inês Moura. I left the light on for two nights.', 'Alto aí. ...Uma contrabandista, armada com uma estaca de cerca, e uma criança. Vem muito atrasada, Inês Moura. Deixei a luz acesa duas noites.'),
  I('This is Beatriz. And this—', 'Esta é a Beatriz. E isto—'),
  A('...Her handwriting. God. She always pressed too hard on the pen. Child, do you know what this is?', '...A letra dela. Meu Deus. Carregava sempre de mais na caneta. Menina, sabes o que é isto?'),
  B('It\'s me. Page forty-one. I\'m what\'s left of her experiment.', 'Sou eu. Página quarenta e um. Sou o que resta da experiência dela.'),
  ...(s.page === 'given' ? [A('There is a page missing. Twelve.', 'Falta uma página. A doze.'), B('It went back to the person it belonged to.', 'Voltou para a pessoa de quem era.'), A('...Yes. All right. I remember what was on it.', '...Sim. Está bem. Eu lembro-me do que lá estava.')] : []),
  A('With the notebook we can begin. But the cultures need her — months of draws, spinal fluid, marrow. She would stay here, inside the caves, until it\'s done. Perhaps years.', 'Com o caderno podemos começar. Mas as culturas precisam dela — meses de colheitas, líquido da espinha, medula. Teria de ficar aqui, dentro das caves, até estar feito. Talvez anos.'),
  A('Or you take her, leave the book, and we work from paper alone — slower, blinder, maybe never. I won\'t force a child. I did that once, by keeping quiet.', 'Ou leva-a, deixa o caderno, e trabalhamos só a partir do papel — mais devagar, mais às cegas, talvez nunca. Não obrigo uma criança. Já o fiz uma vez, por ficar calada.'),
  B('Mum said it\'s mine. To give or to keep.', 'A mãe disse que é meu. Para dar ou para guardar.'),
  I('It is. So you say it, and I\'ll carry it. Whichever it is. ...Bia?', 'É. Por isso dizes tu, e eu carrego. Seja o que for. ...Bia?'),
  B('(she looks at you for a long time) ...I know what I want. I want to know if you\'ll still be there if I say it.', '(olha para ti durante muito tempo) ...Eu sei o que quero. Quero saber se ainda cá estás se eu o disser.'),
];
