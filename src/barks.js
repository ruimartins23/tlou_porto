// CINZA — what is shouted, muttered and half remembered. Read by the game and by
// tools/voices, which speaks every line of it aloud.
import { L as tx } from './lang.js';

// The Corvos talk to each other. In whichever language you are reading.
export const CORVO = {
  idle: [
    tx('Cold tonight.', 'Está frio.'),
    tx('Falcão says two more weeks.', 'O Falcão diz mais duas semanas.'),
    tx('My brother used to live on this street.', 'O meu irmão morava nesta rua.'),
    tx('If it moves and it isn\'t ours, it burns.', 'Se mexe e não é nosso, arde.'),
    tx('Did you eat? I didn\'t eat.', 'Comeste? Eu não comi.'),
    tx('I don\'t like how quiet it is.', 'Não gosto deste sossego.'),
  ],
  wary: [
    tx('What was that?', 'Que foi isto?'),
    tx('Somebody there?', 'Está aí alguém?'),
    tx('I heard something. Quiet.', 'Ouvi qualquer coisa. Calem-se.'),
    tx('Go and look. Go on.', 'Vai lá ver. Anda.'),
  ],
  alert: [
    tx('There! By the wall!', 'Ali! Ao pé da parede!'),
    tx('It\'s the smuggler!', 'É a contrabandista!'),
    tx('She\'s got the girl! Don\'t let them pass!', 'Traz a miúda! Não as deixem passar!'),
    tx('Here! They\'re here!', 'Aqui! Estão aqui!'),
  ],
  fight: [
    tx('Go round! Go round!', 'Dá a volta! Dá a volta!'),
    tx('Leave the book and walk away!', 'Larga o caderno e vai-te embora!'),
    tx('Stay down!', 'Fica no chão!'),
    tx('Nobody crosses!', 'Ninguém atravessa!'),
  ],
  lost: [
    tx('Where did she go?', 'Para onde é que ela foi?'),
    tx('She can\'t have gone far.', 'Não pode ter ido longe.'),
  ],
  hurt: [
    tx('Ah! She got me!', 'Ai! Acertou-me!'),
    tx('Damn you!', 'Raios te partam!'),
  ],
  // one of their own, on the ground, and nobody had said a word
  found: [
    tx('Manel? Manel! He\'s dead.', 'Manel? Manel! Está morto.'),
    tx('One of ours. He\'s still warm.', 'É um dos nossos. Ainda está quente.'),
    tx('Nuno\'s down! Somebody\'s in here with us!', 'O Nuno está no chão! Está aqui alguém connosco!'),
    tx('She was here. Spread out!', 'Ela esteve aqui. Espalhem-se!'),
  ],
  search: [
    tx('Check the doorways.', 'Vejam as portas.'),
    tx('Two and two. Nobody goes alone.', 'Dois a dois. Ninguém vai sozinho.'),
    tx('I know you\'re there.', 'Eu sei que estás aí.'),
    tx('He had a daughter. Did you know that?', 'Ele tinha uma filha. Sabias?'),
  ],
  down: [
    tx('Man down! Man down!', 'Homem no chão! Homem no chão!'),
    tx('They killed him!', 'Mataram-no!'),
  ],
};

// The errantes say what was in their mouths when it took them. Always in the language they
// had, whatever yours is, and never to you. The English is only for the caption.
export const ERRANTE = [
  tx('close the door', 'fecha a porta'), tx('don\'t make any noise', 'não faças barulho'), tx('mum', 'mãe'), tx('it\'s so cold', 'está tanto frio'),
  tx('where is the key', 'onde está a chave'), tx('coming, coming', 'já vou, já vou'), tx('don\'t run', 'não corras'), tx('the bridge is closed', 'a ponte está fechada'),
  tx('the train is nearly here', 'o comboio vem já'), tx('I\'m thirsty', 'tenho sede'), tx('who\'s there', 'quem está aí'), tx('just a little longer', 'é só mais um bocado'),
  tx('tell Ana I\'m coming back', 'diz à Ana que eu volto'), tx('it hurts', 'dói'), tx('go home', 'volta para casa'), tx('count to ten', 'conta até dez'),
];

// What Beatriz says when nobody has stopped to talk.
export const HER = {
  behind: [tx('Behind you!', 'Atrás de ti!'), tx('Inês, look out!', 'Inês, cuidado!'), tx('Turn round! Turn round!', 'Vira-te! Vira-te!')],
  hush: [tx('Shh. There\'s one over there.', 'Chiu. Está ali um.'), tx('Slowly. It hasn\'t seen us.', 'Devagar. Ainda não nos viu.')],
  blind: [tx('Don\'t step on anything. It listens.', 'Não pises nada. Ele ouve.'), tx('That one can\'t see. It doesn\'t need to.', 'Aquele não vê. Nem precisa.')],
  found: [tx('They found him. They know we\'re here.', 'Encontraram-no. Já sabem que estamos aqui.')],
  men: [tx('Those aren\'t sick. Those are people.', 'Aqueles não estão doentes. São pessoas.')],
  bleeding: [tx('You\'re bleeding. Stop for a second.', 'Estás a sangrar. Para um bocado.'), tx('Inês, your arm. Please.', 'Inês, o teu braço. Por favor.')],
  clear: [tx('Is that all of them?', 'Eram todos?'), tx('Are you okay? Say something.', 'Estás bem? Diz alguma coisa.'), tx('Breathe. Dad always says that.', 'Respira. O pai diz sempre isso.')],
  wait: [tx('Wait for me!', 'Espera por mim!'), tx('You walk too fast.', 'Andas muito depressa.')],
  along: [
    tx('I\'m counting the windows that still have curtains. Eleven.', 'Estou a contar as janelas que ainda têm cortinas. Onze.'),
    tx('Do you think the fish know?', 'Achas que os peixes sabem?'),
    tx('My shoes are wet.', 'Tenho os sapatos molhados.'),
    tx('You walk like Dad. Loud on the left foot.', 'Andas como o pai. Fazes barulho com o pé esquerdo.'),
    tx('Somebody watered those plants. Look. Somebody did.', 'Alguém regou aquelas plantas. Olha. Alguém regou.'),
    tx('If I had a house, I\'d want one of the blue ones.', 'Se eu tivesse uma casa, queria uma das azuis.'),
    tx('What did it sound like? Before?', 'Como é que isto soava? Antes?'),
    tx('I\'m not tired. I\'m only saying I\'m not.', 'Não estou cansada. Só estou a dizer que não estou.'),
  ],
};

// recordings of throats, for the ones with no words left: how many there are of each
export const THROATS = { moan: 7, snarl: 6, roar: 4, die: 4 };
export const HITS = { plank: 6, shot: 4, hurt: 4 };
export const VOICES = { corvo: 3, errante: 3 };

// The name of the recording of a line: who, in which language, and exactly which words.
export function voiceId(lang, who, text) { let h = 0x811c9dc5, g = 0x9e3779b9; for (const c of `${lang}|${who}|${text}`) { const k = c.codePointAt(0); h = Math.imul(h ^ k, 0x01000193) >>> 0; g = Math.imul(g ^ k, 0x85ebca6b) >>> 0; g ^= g >>> 13; } return h.toString(36) + (g >>> 0).toString(36).slice(0, 4); }
