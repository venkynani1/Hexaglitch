// Original HEXAGLITCH challenge bank: Connection Island, Glitch District, Final Vault locks and practice.
// Answers live in `sec` and never leave the database. scripts/build-bank.ts validates every entry.

export type Item = { kind: string; max?: number; lock?: string; pub: Record<string, unknown>; sec: Record<string, unknown> };

function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
let gseed = 7;

const T = (title: string, stem: string, accept: string[], extra: Record<string, unknown> = {}): Item =>
  ({ kind: 'text', pub: { title, stem, ...extra }, sec: { accept } });
const C = (title: string, stem: string, options: unknown[], answer: number, extra: Record<string, unknown> = {}): Item =>
  ({ kind: 'choice', max: 2, pub: { title, stem, options, ...extra }, sec: { answer } });
const link = (items: string[], accept: string[]): Item => T('FIND THE CONNECTION', 'What connects all four?', accept, { items });
const four = (emoji: string[], accept: string[]): Item => T('FOUR-IMAGE LINK', 'One idea links these four pictures. Name it.', accept, { items: emoji, big: true });
const miss = (a: string, b: string, word: string): Item =>
  T('MISSING LINK', 'One word completes both.', [word], { items: [`${a} ____`, `____ ${b}`] });
const odd = (options: string[], answer: number): Item => C('ODD ONE OUT', 'Three belong together. Tap the one that does not.', options, answer);
const split = (stem: string, clues: string[], accept: string[]): Item =>
  ({ kind: 'text', pub: { title: 'SPLIT CLUES', stem, split: true }, sec: { accept, clues } });
function group(stem: string, a: string[], b: string[]): Item {
  const r = rng(gseed++);
  const all = [...a.map((x) => ({ x, g: 0 })), ...b.map((x) => ({ x, g: 1 }))];
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  const groups = [0, 1].map((g) => all.map((v, i) => (v.g === g ? i : -1)).filter((i) => i >= 0));
  return { kind: 'group', max: 3, pub: { title: 'SORT THE GROUPS', stem, items: all.map((v) => v.x), groups: 2 }, sec: { groups } };
}
function grid(stem: string, base: string, oddCell: string, n: number, cols: number, pos: number): Item {
  const cells = Array.from({ length: n }, (_, i) => (i === pos ? oddCell : base));
  return { kind: 'choice', max: 2, pub: { title: 'SPOT THE DIFFERENCE', stem, mode: 'cell', visual: { t: 'grid', cols, cells } }, sec: { answer: pos } };
}
const INK = ['Red', 'Blue', 'Green', 'Yellow'];
const stroop = (word: string, ink: string, askWord = false): Item =>
  C('COLOUR CLASH', askWord ? 'What does the WORD say? Ignore the ink.' : 'What COLOUR is the ink? Ignore the word.', INK,
    INK.indexOf(askWord ? word[0] + word.slice(1).toLowerCase() : ink), { visual: { t: 'stroop', word, ink: ink.toLowerCase() } });
const flashC = (stem: string, items: string[], options: string[], answer: number, after?: string[]): Item =>
  C('MEMORY FLASH', stem, options, answer, { visual: { t: 'flash', items, ms: 3500, ...(after ? { after } : {}) } });
const flashT = (stem: string, items: string[], accept: string[]): Item =>
  T('MEMORY FLASH', stem, accept, { visual: { t: 'flash', items, ms: 3500 } });
const svgT = (title: string, stem: string, name: string, accept: string[]): Item => T(title, stem, accept, { visual: { t: 'svg', name } });

// ───────────── WORLD 03 — CONNECTION ISLAND (25 pts) ─────────────
export const connections: Item[] = [
  link(['Java', 'Python', 'Ruby', 'Swift'], ['programming languages', 'programming language', 'coding languages', 'languages', 'programming', 'coding']),
  odd(['Excel', 'Word', 'PowerPoint', 'Photoshop'], 3),
  miss('SUN', 'HOUSE', 'light'),
  four(['🍿', '🎬', '🎟️', '📽️'], ['movies', 'movie', 'cinema', 'film', 'films', 'theatre', 'theater']),
  link(['Bishop', 'Knight', 'Rook', 'Pawn'], ['chess', 'chess pieces', 'chessmen']),
  split('Each teammate holds one clue. Put them together and name the object.',
    ['I have keys but open no locks', 'I have space but no rooms', 'You can enter, but you can never leave', 'I sit on almost every office desk'], ['keyboard', 'computer keyboard']),
  group('Split these into two groups of four.', ['Mango', 'Banana', 'Grape', 'Papaya'], ['Oracle', 'Cisco', 'Intel', 'Adobe']),
  link(['Cover', 'Point', 'Slip', 'Gully'], ['fielding positions', 'cricket fielding positions', 'cricket positions', 'fielding', 'cricket', 'field positions', 'fielders']),
  odd(['Dolphin', 'Shark', 'Whale', 'Bat'], 1),
  miss('KEY', 'GAME', 'board'),
  link(['Sprint', 'Scrum', 'Backlog', 'Stand-up'], ['agile', 'scrum', 'agile methodology', 'agile terms', 'agile development']),
  four(['⌨️', '🖱️', '🖥️', '💾'], ['computer', 'computers', 'pc', 'desktop', 'computer parts', 'hardware', 'computer hardware']),
  link(['Titanic', 'Avatar', 'The Terminator', 'Aliens'], ['james cameron', 'cameron', 'james cameron movies', 'directed by james cameron', 'james cameron films']),
  split('Four clues, four phones. What on the cricket field is being described?',
    ['I am 22 yards long', 'I can be green, dusty or flat', 'A curator looks after me', 'Spinners love me on day five'], ['pitch', 'cricket pitch', 'the pitch', 'wicket']),
  odd(['Python', 'Cobra', 'Java', 'Viper'], 2),
  miss('FOOT', 'ROOM', 'ball'),
  group('Split these into two groups of four.', ['Googly', 'Yorker', 'Maiden', 'Bouncer'], ['Offside', 'Penalty', 'Dribble', 'Free kick']),
  link(['Inbox', 'Drafts', 'Spam', 'Sent'], ['email', 'mail', 'email folders', 'gmail', 'outlook', 'mailbox', 'e-mail', 'mail folders']),
  link(['Gabbar', 'Mogambo', 'Shakaal', 'Kancha Cheena'], ['bollywood villains', 'villains', 'villain', 'hindi movie villains', 'movie villains', 'hindi film villains', 'bollywood villain']),
  four(['🕷️', '🦇', '⚡', '🛡️'], ['superheroes', 'superhero', 'heroes', 'super heroes', 'comic heroes', 'comics']),
  odd(['Mid-on', 'Square leg', 'Third man', 'Goalkeeper'], 3),
  miss('NOTE', 'WORM', 'book'),
  link(['Windows', 'Linux', 'Android', 'iOS'], ['operating systems', 'operating system', 'os']),
  split('Build the 4-digit code. Each teammate has one digit.',
    ['1st digit: players in a cricket team, minus 2', '2nd digit: sides of a triangle', '3rd digit: bits in a byte', '4th digit: worlds in HEXAGLITCH'], ['9385']),
  link(['Head', 'Tail', 'Edge', 'Toss'], ['coin', 'coins', 'coin toss', 'a coin']),
  group('Split these into two groups of four.', ['Alpha', 'Beta', 'Gamma', 'Delta'], ['Mars', 'Venus', 'Saturn', 'Neptune']),
  odd(['Mercury', 'Mars', 'Moon', 'Jupiter'], 2),
  miss('FIRE', 'PAPER', 'wall'),
  link(['Ctrl', 'Alt', 'Shift', 'Tab'], ['keyboard', 'keys', 'keyboard keys', 'keyboard buttons']),
  four(['☕', '📊', '💼', '🗓️'], ['office', 'work', 'job', 'corporate', 'workplace', 'business', 'office life', 'meeting', 'meetings']),
  link(['Super Kings', 'Royals', 'Titans', 'Capitals'], ['ipl', 'ipl teams', 'indian premier league', 'ipl franchises']),
  split('Name the film. Every phone has a different clue.',
    ['A hero hangs out of a moving train door', 'A mustard field in Punjab', 'Released in 1995', 'It ran for over 25 years at Maratha Mandir'], ['ddlj', 'dilwale dulhania le jayenge', 'dilwale dulhaniya le jayenge']),
  odd(['Triangle', 'Square', 'Circle', 'Pentagon'], 2),
  miss('TIME', 'CLOTH', 'table'),
  link(['King', 'Queen', 'Jack', 'Ace'], ['cards', 'playing cards', 'card', 'deck of cards', 'card game']),
  group('Split these into two groups of four.', ['Chess', 'Ludo', 'Carrom', 'Monopoly'], ['Rummy', 'Poker', 'Bridge', 'Solitaire']),
  link(['Onboarding', 'Appraisal', 'Payroll', 'Exit interview'], ['hr', 'human resources', 'hr processes', 'employee lifecycle', 'hr department']),
  odd(['Sholay', 'Lagaan', 'Dangal', 'Chak De! India'], 0),
  miss('DATA', 'LINE', 'base'),
  four(['🌧️', '🌈', '☀️', '⛈️'], ['weather', 'climate', 'forecast', 'weather forecast']),
  split('Spell the word. Each phone has one letter.',
    ['Letter 1 sounds like a hot drink', 'Letter 2: first letter of the planet we live on', 'Letter 3: first letter of the alphabet', 'Letter 4: the 13th letter of the alphabet'], ['team']),
  link(['Bat', 'Ball', 'Stumps', 'Bails'], ['cricket', 'cricket equipment', 'cricket gear', 'cricket kit']),
  odd(['Chrome', 'Firefox', 'Safari', 'Google'], 3),
  miss('PASS', 'PLAY', 'word'),
  link(['Mouse', 'Bug', 'Virus', 'Cookie'], ['computer', 'computers', 'computer terms', 'computing', 'technology', 'tech', 'it', 'software', 'tech terms', 'internet']),
  split('Each phone holds one clue. What am I?',
    ['I have a head and a tail', 'But I have no body', 'I get flipped before a match', 'You carry me in your wallet'], ['coin', 'a coin', 'coins']),
];

// ───────────── WORLD 04 — GLITCH DISTRICT (25 pts) ─────────────
export const glitch: Item[] = [
  T('TRICK QUESTION', 'How many months have 28 days?', ['12', 'twelve', 'all', 'all 12', 'all of them', 'all twelve']),
  stroop('RED', 'Blue'),
  T('EMOJI DECODE', 'Name the movie.', ['lion king', 'the lion king'], { items: ['🦁', '👑'], big: true }),
  T('PATTERN', 'What comes next?  2, 4, 8, 16, ?', ['32', 'thirty two']),
  grid('One face is different. Tap it.', '😀', '😃', 30, 6, 16),
  T('TRICK QUESTION', 'You overtake the runner in 2nd place. What position are you in now?', ['2', '2nd', 'second', 'two']),
  flashC('Which of these was NOT shown?', ['🍎', '🚗', '🎸', '🐘', '⌚'], ['🎸', '🐘', '🚲', '⌚'], 2),
  C('REVERSE LOGIC', 'Pick the WRONG answer.  2 + 2 = ?', ['4', 'Four', '4.0', '5'], 3),
  T('CRICKET', 'Six sixes in one over, no extras. How many runs?', ['36', 'thirty six']),
  T('BROKEN INSTRUCTIONS', 'D0 N0T type the w0rd “glitch”. Type how many zer0s are hiding in this instructi0n.', ['5', 'five']),
  svgT('ILLUSION', 'How many triangles can you count?', 'tri3', ['6', 'six']),
  T('RIDDLE', 'I am tall when I am young and short when I am old. What am I?', ['candle', 'a candle', 'pencil', 'a pencil']),
  C('BUTTON GLITCH', 'Press the BIGGEST number.', [{ label: '9', size: 3 }, { label: '80', size: 1 }, { label: '12', size: 4 }, { label: '700', size: 0 }], 3, { mode: 'sized' }),
  T('EMOJI DECODE', 'Name the movie.', ['titanic', 'the titanic'], { items: ['🚢', '🧊', '💔'], big: true }),
  T('TRICK QUESTION', 'A farmer has 17 sheep. All but 9 run away. How many are left?', ['9', 'nine']),
  stroop('GREEN', 'Yellow'),
  T('PATTERN', 'What comes next?  1, 1, 2, 3, 5, 8, ?', ['13', 'thirteen']),
  flashT('What was the 4th digit?', ['7', '4', '9', '1', '3', '8'], ['1', 'one']),
  C('READ CAREFULLY', 'How many animals of each kind did Moses take on the ark?', ['Two', 'Seven', 'None — that was Noah', 'Forty'], 2),
  T('CRICKET', 'How many legal balls are bowled in 3.4 overs?', ['22', 'twenty two']),
  { kind: 'choice', max: 2, pub: { title: 'BUTTON GLITCH', stem: '', mode: 'stem', tokens: ['Tap', 'the', 'word', 'that', 'rhymes', 'with', '“hat”.', 'It', 'is', 'hiding', 'in', 'this', 'sentence.'] }, sec: { answer: 3 } },
  T('MOVIE RIDDLE', 'A father trains his daughters to wrestle and win gold for India. Name the film.', ['dangal']),
  grid('One of these is a zero, not a letter. Tap it.', 'O', '0', 36, 6, 22),
  T('TRICK QUESTION', 'What is half of 2 + 2?', ['3', 'three']),
  T('HIDDEN MESSAGE', 'Read the first letters:  Very Awesome Unlocking Life Trick', ['vault']),
  C('ILLUSION', 'Which horizontal line is longer?', ['The top one', 'The bottom one', 'They are the same'], 2, { visual: { t: 'svg', name: 'muller' } }),
  T('EMOJI DECODE', 'Name the movie.', ['3 idiots', 'three idiots', '3idiots'], { items: ['3️⃣', '🤪', '🎓'], big: true }),
  flashC('Which object vanished?', ['🔑', '💎', '📱', '🎧', '🕶️'], ['📱', '💎', '🎧', '🔑'], 1, ['🎧', '🔑', '🕶️', '📱']),
  T('PATTERN', 'O, T, T, F, F, S, S, ?   (one letter)', ['e', 'eight']),
  T('RIDDLE', 'What must be broken before you can use it?', ['egg', 'an egg', 'eggs']),
  stroop('BLUE', 'Red'),
  T('TRICK QUESTION', 'Divide 30 by half, then add 10.', ['70', 'seventy']),
  C('BUTTON GLITCH', 'Do NOT press the red button. Press the button that SAYS red.', [{ label: 'BLUE', ink: 'red' }, { label: 'RED', ink: 'green' }, { label: 'GREEN', ink: 'blue' }], 1, { mode: 'colorbtn' }),
  T('CRICKET', 'Your team needs 12 to win off the last over. The first five balls go 4, 0, 6, 0, 1. How many runs are needed off the final ball to win?', ['1', 'one', 'single', 'a single']),
  svgT('ILLUSION', 'How many squares are there in total?', 'sq2', ['5', 'five']),
  T('EMOJI DECODE', 'What is the saying?', ['time flies', 'time flies by'], { items: ['⏰', '✈️'], big: true }),
  T('COUNT IT', 'How many times does the letter E appear?   EVERY ENGINEER NEEDS EXCELLENT ENERGY', ['12', 'twelve']),
  flashC('Which word came right after VAULT?', ['HEX', 'VAULT', 'PORTAL', 'CYAN', 'GLITCH'], ['HEX', 'PORTAL', 'CYAN', 'GLITCH'], 1),
  C('TRICK QUESTION', 'Which is heavier: a kilo of cotton or a kilo of iron?', ['Cotton', 'Iron', 'Neither — same weight', 'Depends on the weather'], 2),
  T('PATTERN', 'J, F, M, A, M, J, ?   (one letter)', ['j', 'july']),
  T('MOVIE RIDDLE', '“Mogambo khush hua!” — which film?', ['mr india', 'mister india', 'mr. india', 'mrindia']),
  grid('One clock shows a different time. Tap it.', '🕐', '🕑', 30, 6, 9),
  T('TRICK QUESTION', 'How many times can you subtract 10 from 100?', ['1', 'once', 'one', 'one time']),
  stroop('YELLOW', 'Green', true),
  T('RIDDLE', 'I appear once in a minute, twice in a moment, and never in a thousand years. What am I?', ['m', 'letter m', 'the letter m']),
  C('READ CAREFULLY', 'Which answer is the third option?', ['The first option', 'The third option', 'The second option', 'The fourth option'], 2),
  T('CRICKET', 'How many stumps are standing on the field at the start of an innings?', ['6', 'six']),
  T('EMOJI DECODE', 'Name the movie.', ['ghostbusters', 'ghost busters'], { items: ['👻', '🚫', '🔫'], big: true }),
  flashT('How many stars did you see?', ['⭐', '⭐', '🌙', '⭐', '🌙', '⭐', '⭐'], ['5', 'five']),
  T('LOGIC', 'If HEX = 3 and GLITCH = 6, then VAULT = ?', ['5', 'five']),
  C('ILLUSION', 'Which centre circle is bigger?', ['Left', 'Right', 'They are the same'], 2, { visual: { t: 'svg', name: 'ebbinghaus' } }),
  T('BROKEN INSTRUCTIONS', 'Ignore the next sentence. Type YES. Now type the opposite of the opposite of NO.', ['no']),
  T('PATTERN', '31, 28, 31, 30, ?', ['31', 'thirty one']),
  grid('Find the letter that does not belong. Tap it.', 'p', 'q', 36, 6, 27),
  T('MOVIE RIDDLE', 'A boy wizard with a lightning-shaped scar. Name the film series.', ['harry potter', 'harrypotter']),
  T('TRICK QUESTION', 'A clock takes 5 seconds to strike 6. How many seconds does it take to strike 12?', ['11', 'eleven', '11 seconds']),
  flashC('Which food went missing?', ['🍕', '🍔', '🍟', '🌮', '🍩', '🥗'], ['🍩', '🍕', '🌮', '🥗'], 2, ['🥗', '🍟', '🍕', '🍩', '🍔']),
  T('EMOJI DECODE', 'What is the saying?', ['raining cats and dogs', 'its raining cats and dogs', 'cats and dogs', 'it is raining cats and dogs'], { items: ['🌧️', '🐱', '🐶'], big: true }),
  T('TRICK QUESTION', 'How many letters are in “the alphabet”?', ['11', 'eleven']),
  svgT('ILLUSION', 'How many squares are there in total?', 'sq3', ['14', 'fourteen']),
  T('PATTERN', 'What letter comes next?  H, E, X, A, G, L, I, T, C, ?', ['h']),
  C('TRICK QUESTION', 'A plane crashes exactly on the border of two countries. Where are the survivors buried?', ['Country A', 'Country B', 'Half in each', 'Nowhere — survivors are alive'], 3),
  T('TYPE IT BACKWARDS', 'What is 6 + 6? Type your answer backwards.', ['21', 'evlewt']),
  T('TRICK QUESTION', 'A doctor gives you 3 pills and says: take one every half hour. How many minutes until all are taken?', ['60', 'sixty', '1 hour', 'one hour']),
];

// ───────────── WORLD 05 — FINAL VAULT locks (50 pts) ─────────────
// Per vault: semantic, password, logic, visual, connection. Semantic and password locks are added by build-bank.ts.
export const vaultLogic: Item[] = [
  T('LOGIC LOCK', 'I am a 3-digit number. My tens digit is 5 more than my ones digit. My hundreds digit is 8 less than my tens digit. What am I?', ['194']),
  T('LOGIC LOCK', '5 machines make 5 widgets in 5 minutes. How many minutes do 100 machines need to make 100 widgets?', ['5', 'five', '5 minutes']),
  T('LOGIC LOCK', 'A bat and a ball cost ₹110 together. The bat costs ₹100 more than the ball. How many rupees is the ball?', ['5', 'five', '5 rupees', 'rs 5']),
  T('LOGIC LOCK', 'The code is the number of days in a leap year, written backwards.', ['663']),
  T('LOGIC LOCK', 'One box hides the key. Box A says “The key is here.” Box B says “The key is not here.” Box C says “The key is not in A.” Only ONE label is true. Which box has the key? (A, B or C)', ['b', 'box b']),
  T('LOGIC LOCK', 'What is the smallest number of people in a room that guarantees two of them share a birth month?', ['13', 'thirteen']),
];
export const vaultVisual: Item[] = [
  grid('One lock is already open. Tap it.', '🔒', '🔓', 36, 6, 20),
  svgT('VISUAL LOCK', 'How many squares are in this grid in total?', 'sq3', ['14', 'fourteen']),
  flashC('Which symbol was in the middle?', ['🔺', '💠', '⭐', '🌀', '🔶'], ['🔺', '🌀', '⭐', '💠'], 2),
  grid('One letter is an F, not an E. Tap it.', 'E', 'F', 36, 6, 13),
  svgT('VISUAL LOCK', 'How many triangles can you count?', 'tri4', ['10', 'ten']),
  flashC('Which gem was stolen?', ['💎', '👑', '💍', '🏆', '🪙'], ['👑', '🏆', '💍', '🪙'], 2, ['🪙', '👑', '💎', '🏆']),
];
export const vaultConnection: Item[] = [
  link(['Diamonds', 'Clubs', 'Hearts', 'Spades'], ['suits', 'card suits', 'cards', 'playing cards', 'suit']),
  link(['Bronze', 'Silver', 'Gold', 'Platinum'], ['metals', 'metal', 'medals', 'tiers', 'ranks', 'levels', 'precious metals']),
  miss('PASS', 'HOLE', 'key'),
  odd(['Ruby', 'Emerald', 'Sapphire', 'Granite'], 3),
  link(['404', '500', '200', '301'], ['http', 'http status codes', 'status codes', 'http codes', 'error codes', 'response codes', 'http status', 'http errors', 'http response codes']),
  split('The last lock. Every phone has one clue.',
    ['There are five of me in this game', 'The last one of me holds the vault', 'Each of me has its own colour', 'Unscramble: D L R O W'], ['world', 'worlds']),
];

// ───────────── PRACTICE (0 pts) ─────────────
export const practice: Item[] = [
  T('PRACTICE', 'Captain: type GLITCH and press submit. Teammates: you see the same puzzle and can send suggestions.', ['glitch']),
  C('PRACTICE', 'Who submits the final answer for your squad?', ['The captain', 'Whoever types fastest', 'The host'], 0),
  group('Practice sorting: make two groups of two.', ['Red', 'Blue'], ['Dog', 'Cat']),
  T('PRACTICE', 'What comes next?  1, 2, 3, ?', ['4', 'four']),
];
