// Hill stories: eight errands for the people of the hill, each built from the same rules as the other modes.
// who = the character model that tells it. ride = see rideFor() in list.js. fail = what they say, by reason.
import { route } from '../core/route.js';
import { STOPS } from './list.js';

const P = route.pinEnd, TOP = route.finishS, START = route.startS;
export const PEOPLE_OF_THE_HILL = {
  chaya: { name: 'Kunjoottan', mal: 'കുഞ്ഞൂട്ടൻ', job: 'Tea stall, Kallar' }, sir: { name: 'Raghavan sir', mal: 'രാഘവൻ സാർ', job: 'Headmaster' }, picker: { name: 'Selvi', mal: 'സെൽവി', job: 'Tea picker' },
  ammavan: { name: 'Gopalan ammavan', mal: 'ഗോപാലൻ അമ്മാവൻ', job: 'Retired bus driver' }, chechi: { name: 'Divya chechi', mal: 'ദിവ്യ ചേച്ചി', job: 'Nurse' }, amma: { name: 'Lathika amma', mal: 'ലതിക അമ്മ', job: 'Flower seller' }, student: { name: 'Arun', mal: 'അരുൺ', job: 'Fastest on the hill, he says' }, chettan: { name: 'Sabu chettan', mal: 'സാബു ചേട്ടൻ', job: 'Tea factory' },
};
export const CHAPTERS = [
  { id: 'milk', who: 'chaya', vehicle: 'kaadan', title: 'Milk before the first tea', task: 'Take the milk cans to the Kallar tea stall.',
    intro: ['The milk van broke down in the village, and my first customers are already rubbing their hands.', 'Bring me the cans, mone. Gently! Milk does not like to be shaken.'],
    done: 'Not a drop wasted. Sit, the first glass is yours.', fail: { cargo: 'That is not milk any more, that is butter. Try again?', time: 'They all went home without tea.' },
    ride: { start: START, goal: P[4] + 60, cargo: 'milk', pace: 10 } },
  { id: 'school', who: 'sir', vehicle: 'ksrtc', title: 'The school bus', task: 'Stop for everyone as far as the rubber-tea border.',
    intro: ['Our driver is at his sister\'s wedding, and there is an exam at ten.', 'Four stops. Do not leave a single child behind.'],
    done: 'All present, and nobody is sick. You have a teacher\'s thanks.', fail: { missed: 'You drove past the children! Go back to the start of the line.' },
    ride: { start: START, goal: null, stops: STOPS.slice(0, 4), needAll: true, pace: 9.1 } },
  { id: 'elephants', who: 'picker', vehicle: 'splendor', title: 'They were here first', task: 'Reach the tea gardens without sounding the horn.',
    intro: ['The elephants are crossing near the top of the forest today, with a small one.', 'If you meet them, stop and switch off your hurry. Never, never the horn.'],
    done: 'You waited for them. The hill will remember that.', fail: { horn: 'You frightened the little one. Come back when you can be quiet.', time: 'The weighing is over. Next time leave earlier.' },
    ride: { start: P[4] + 90, goal: P[9] + 60, herd: { kind: 'elephant', at: P[7] - 60 }, noHorn: true, pace: 11 } },
  { id: 'tea', who: 'chettan', vehicle: 'kaadan', title: 'Tea down before the rain', task: 'Carry the tea chests down to the Kallar tea stall.',
    intro: ['Twenty-four chests, and the lorry has gone without them.', 'It is downhill all the way. Use the brakes too much and they will stop listening to you.'],
    done: 'Dry and unbroken. Somebody in London will drink this.', fail: { cargo: 'Tea all over the road! The goats are happy, I am not.', time: 'The lorry left. So did my bonus.' },
    ride: { dir: -1, start: P[12] - 40, goal: P[4] + 60, cargo: 'tea', brakes: true, pace: 10.6 } },
  { id: 'night', who: 'chechi', vehicle: 'bullet', title: 'Medicine at midnight', task: 'Bring the medicine to the summit in time.',
    intro: ['There is a baby with a fever at the summit, and the medicine is here in the village.', 'The fog is thick tonight. Be quick, but arrive.'],
    done: 'The fever is going down. Her mother wants to know your name.', fail: { time: 'We had to send for the ambulance. She is safe, but it was close.' },
    ride: { start: START, goal: TOP, night: true, pace: 10.4, slack: 1.4 } },
  { id: 'brakes', who: 'ammavan', vehicle: 'ksrtc', title: 'One last time down', task: 'Bring the old bus down without cooking the brakes.',
    intro: ['Thirty-one years I drove this bus. Today she goes to the workshop, and my knees will not let me.', 'Brake early, then let go and let them breathe. If they glow, it is over.'],
    done: 'You drove her the way I would have. Almost.', fail: { brakes: 'Smell that? That is thirty-one years of brakes, gone in one morning.', time: 'The workshop has closed for the day.' },
    ride: { dir: -1, start: P[21] + 40, goal: P[8] + 50, brakes: true, keepCool: true, pace: 11 } },
  { id: 'flowers', who: 'amma', vehicle: 'kaadan', title: 'Jasmine for the wedding', task: 'Get the garlands to Golden Peak through the wedding traffic.',
    intro: ['The whole valley is driving up to the wedding, and the garlands are still with me!', 'A hundred and twenty strings of jasmine. If one falls, the bride\'s aunt will notice.'],
    done: 'She looked like a queen. The aunt found nothing to say, for once.', fail: { cargo: 'Petals, only petals. What will I tell them?', time: 'They married without flowers. I will hear of this for years.' },
    ride: { start: P[9] + 50, goal: P[18] + 60, cargo: 'flowers', pace: 9.6, slack: 1.6, crowd: { ahead: 430, behind: 220, same: 0.55 } } },
  { id: 'race', who: 'student', vehicle: 'bullet', title: 'The fastest on the hill', task: 'Beat Arun to the summit.',
    intro: ['So you are the one everybody talks about. Milk, elephants, medicine. Nice.', 'But can you ride? From the forest to the summit. I will be the pale one in front.'],
    done: 'Okay. Okay! You win. Teach me that line through the last hairpin?', fail: { rival: 'Told you. The tea is on you today.' },
    ride: { start: P[7] + 60, goal: TOP, pace: 10.8, rival: true } },
];
export const chapter = (id) => CHAPTERS.find((c) => c.id === id);
/** The ride of a chapter, in the shape rules.js wants */
export const chapterRide = (c) => ({ id: 'story', option: c.id, vehicle: c.vehicle, ...c.ride });
