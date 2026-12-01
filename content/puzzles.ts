// Original HEXAVERSE challenge bank: Connection Island, Paradox District, Final Vault locks and practice.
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
    ['1st digit: players in a cricket team, minus 2', '2nd digit: sides of a triangle', '3rd digit: bits in a byte', '4th digit: worlds in HEXAVERSE'], ['9385']),
  link(['Stack', 'Queue', 'Tree', 'Graph'], ['data structures', 'data structure', 'dsa']),
  group('Split these into two groups of four.', ['MySQL', 'MongoDB', 'PostgreSQL', 'Redis'], ['Kotlin', 'Go', 'Rust', 'TypeScript']),
  odd(['MySQL', 'MongoDB', 'Oracle', 'React'], 3),
  miss('FIRE', 'PAPER', 'wall'),
  link(['Ctrl', 'Alt', 'Shift', 'Tab'], ['keyboard', 'keys', 'keyboard keys', 'keyboard buttons']),
  four(['☕', '📊', '💼', '🗓️'], ['office', 'work', 'job', 'corporate', 'workplace', 'business', 'office life', 'meeting', 'meetings']),
  link(['Super Kings', 'Royals', 'Titans', 'Capitals'], ['ipl', 'ipl teams', 'indian premier league', 'ipl franchises']),
  split('Name the film. Every phone has a different clue.',
    ['A hero hangs out of a moving train door', 'A mustard field in Punjab', 'Released in 1995', 'It ran for over 25 years at Maratha Mandir'], ['ddlj', 'dilwale dulhania le jayenge', 'dilwale dulhaniya le jayenge']),
  odd(['AWS', 'Azure', 'Google Cloud', 'Android'], 3),
  miss('SOFT', 'HOUSE', 'ware'),
  link(['Commit', 'Push', 'Pull', 'Merge'], ['git', 'git commands', 'github', 'version control', 'git operations']),
  group('Split these into two groups of four.', ['Chess', 'Ludo', 'Carrom', 'Monopoly'], ['Rummy', 'Poker', 'Bridge', 'Solitaire']),
  link(['Onboarding', 'Appraisal', 'Payroll', 'Exit interview'], ['hr', 'human resources', 'hr processes', 'employee lifecycle', 'hr department']),
  odd(['Sholay', 'Lagaan', 'Dangal', 'Chak De! India'], 0),
  miss('DATA', 'LINE', 'base'),
  link(['Bluetooth', 'Wi-Fi', 'NFC', '5G'], ['wireless', 'wireless technology', 'wireless tech', 'wireless communication', 'connectivity', 'wireless connections', 'wireless networks']),
  split('Spell the word. Each phone has one letter.',
    ['Letter 1 sounds like a hot drink', 'Letter 2: first letter of the planet we live on', 'Letter 3: first letter of the alphabet', 'Letter 4: the 13th letter of the alphabet'], ['team']),
  link(['Bat', 'Ball', 'Stumps', 'Bails'], ['cricket', 'cricket equipment', 'cricket gear', 'cricket kit']),
  odd(['Chrome', 'Firefox', 'Safari', 'Google'], 3),
  miss('PASS', 'PLAY', 'word'),
  link(['Mouse', 'Bug', 'Virus', 'Cookie'], ['computer', 'computers', 'computer terms', 'computing', 'technology', 'tech', 'it', 'software', 'tech terms', 'internet']),
  split('Each phone holds one clue. What am I?',
    ['I have a head and a tail', 'But I have no body', 'I get flipped before a match', 'You carry me in your wallet'], ['coin', 'a coin', 'coins']),
  link(['Bengaluru', 'Hyderabad', 'Pune', 'Chennai'], ['it hubs', 'it cities', 'tech cities', 'tech hubs', 'indian cities', 'cities', 'metro cities', 'it hubs of india', 'cities in india']),
  link(['GET', 'POST', 'PUT', 'DELETE'], ['http methods', 'http', 'rest', 'api methods', 'rest api', 'http verbs', 'rest methods', 'api', 'http requests', 'api requests']),
  odd(['Sachin Tendulkar', 'Virat Kohli', 'MS Dhoni', 'Sunil Chhetri'], 3),
  odd(['Linux', 'Windows', 'macOS', 'Oracle'], 3),
  miss('BLACK', 'ROOM', 'board'),
  miss('BACK', 'LOAD', 'up'),
  link(['Thor', 'Hulk', 'Iron Man', 'Black Widow'], ['avengers', 'the avengers', 'marvel', 'marvel heroes', 'superheroes', 'marvel superheroes']),
  group('Split these into two groups of four.', ['Gmail', 'Outlook', 'Yahoo Mail', 'Proton Mail'], ['Chrome', 'Edge', 'Firefox', 'Safari']),
  split('Every phone has one clue. Which developer tool am I?',
    ['I have branches but no leaves', 'I remember every version of your work', 'You push to me and pull from me', 'My famous online home has a cat-octopus mascot'], ['git', 'github']),
  link(['Wankhede', 'Eden Gardens', 'Chepauk', 'Chinnaswamy'], ['cricket stadiums', 'stadiums', 'cricket grounds', 'indian cricket stadiums', 'cricket stadium', 'grounds', 'stadium']),
  miss('NET', 'SHOP', 'work'),
  odd(['Bit', 'Byte', 'Pixel', 'Kilobyte'], 2),
  four(['🔒', '🔑', '🛡️', '👁️'], ['security', 'cybersecurity', 'cyber security', 'privacy', 'protection', 'safety']),
  link(['Tiger', 'Peacock', 'Lotus', 'Mango'], ['national symbols of india', 'national symbols', 'india', 'indian national symbols', 'symbols of india', 'india national symbols']),
];

// ───────────── WORLD 04 — GLITCH DISTRICT (25 pts) ─────────────
export const glitch: Item[] = [
  T('TRICK QUESTION', 'Some months have 31 days and some have 30. How many have 28?', ['12', 'twelve', 'all', 'all 12', 'all of them']),
  T('BINARY', 'What is the binary number 1101 as an ordinary number?', ['13', 'thirteen']),
  stroop('RED', 'Blue'),
  T('TECH TRAP', 'How many different values can one byte hold?', ['256']),
  T('LATERAL', 'A man pushes his car up to a hotel and announces he is bankrupt. What game is he playing?', ['monopoly']),
  C('TECH TRAP', 'Which of these is NOT a programming language?', ['Python', 'Java', 'HTML', 'Kotlin'], 2),
  T('MATHS TRAP', '3 cats catch 3 mice in 3 minutes. How many cats are needed to catch 100 mice in 100 minutes?', ['3', 'three']),
  T('DECODE', 'Old phone keypad: what word do the keys 2-6-3-3 spell? (Hint: developers write it.)', ['code']),
  grid('One face is different. Tap it.', '😀', '😃', 48, 8, 29),
  T('EMOJI DECODE', 'Name the tech term.', ['firewall', 'fire wall'], { items: ['🔥', '🧱'], big: true }),
  T('MATHS TRAP', 'A patch of lilies doubles in size every day and covers the lake on day 48. On which day was the lake half covered?', ['47', 'forty seven', 'day 47']),
  T('CODE TRACE', 'x = 5.   x = x + x.   x = x * x.   x = x - 1.   What is x?', ['99', 'ninety nine']),
  flashT('Add up all the numbers you saw.', ['4', '7', '2', '9', '5'], ['27', 'twenty seven']),
  T('EMOJI DECODE', 'What is the developer doing?', ['debugging', 'debug', 'bug hunting', 'bug fixing', 'finding bugs', 'bug fix', 'finding a bug'], { items: ['🐛', '🔍'], big: true }),
  C('REVERSE LOGIC', 'Pick the WRONG answer.  2 + 2 = ?', ['4', 'Four', '4.0', '5'], 3),
  T('CODE TRACE', 'i starts at 1. A loop doubles i while i is less than 100. What is i when the loop stops?', ['128']),
  T('SEQUENCE', 'What comes next?  1, 4, 9, 16, 25, ?', ['36', 'thirty six']),
  grid('One pair of brackets is the wrong kind. Tap it.', '{}', '[]', 48, 8, 35),
  T('BROKEN INSTRUCTIONS', 'D0 N0T type the w0rd “vault”. Type how many zer0s are hiding in this instructi0n.', ['5', 'five']),
  T('SEQUENCE', 'What comes next?  255, 127, 63, 31, ?', ['15', 'fifteen']),
  svgT('ILLUSION', 'How many triangles can you count?', 'tri3', ['6', 'six']),
  C('TECH TRAP', 'What does the “S” in HTTPS stand for?', ['Secure', 'Server', 'Simple', 'Socket'], 0),
  T('SEQUENCE', 'What comes next?  2, 3, 5, 7, 11, 13, ?', ['17', 'seventeen']),
  T('TECH TRAP', 'An array holds 10 items. What is the index of the last one?', ['9', 'nine']),
  C('BUTTON TRAP', 'Press the BIGGEST number.', [{ label: '9', size: 3 }, { label: '80', size: 1 }, { label: '12', size: 4 }, { label: '700', size: 0 }], 3, { mode: 'sized' }),
  T('LOGIC GATE', 'true XOR true = ?   (type true or false)', ['false']),
  T('EMOJI DECODE', 'Name the movie.', ['interstellar'], { items: ['👨‍🚀', '🌽', '🕳️', '⏳'], big: true }),
  T('BINARY', 'How many bits do you need to store the number 255?', ['8', 'eight']),
  T('CRICKET', 'A batter scores exactly 100 using only fours and sixes, and hits 10 sixes. How many fours?', ['10', 'ten']),
  flashC('Which key was NOT shown?', ['Ctrl', 'Alt', 'Del', 'Esc', 'Tab'], ['Esc', 'Shift', 'Tab', 'Alt'], 1),
  stroop('GREEN', 'Yellow'),
  flashT('What was the LAST number of the IP address?', ['192', '168', '1', '42'], ['42']),
  T('SEQUENCE', 'O, T, T, F, F, S, S, E, ?   (one letter)', ['n', 'nine']),
  C('TECH TRAP', 'Which of these is NOT an operating system?', ['Ubuntu', 'Android', 'Oracle', 'iOS'], 2),
  flashC('Which word appeared twice?', ['RED', 'BLUE', 'GREEN', 'BLUE', 'GOLD', 'PINK'], ['RED', 'GREEN', 'BLUE', 'GOLD'], 2),
  T('HIDDEN MESSAGE', 'Read the first letters:  Always Pack Ice', ['api']),
  C('READ CAREFULLY', 'How many animals of each kind did Moses take on the ark?', ['Two', 'Seven', 'None — that was Noah', 'Forty'], 2),
  T('TECH RIDDLE', 'I have a mouse but no cat, and windows but no walls. What am I?', ['computer', 'a computer', 'pc', 'laptop', 'desktop']),
  T('CRICKET', 'In a T20 innings with no extras, what is the most legal balls one bowler can bowl?', ['24', 'twenty four']),
  T('EMOJI DECODE', 'Name the developer tool.', ['docker', 'docker container', 'container', 'containers'], { items: ['🐳', '📦'], big: true }),
  { kind: 'choice', max: 2, pub: { title: 'BUTTON TRAP', stem: '', mode: 'stem', tokens: ['Tap', 'the', 'word', 'that', 'rhymes', 'with', '“hat”.', 'It', 'is', 'hiding', 'in', 'this', 'sentence.'] }, sec: { answer: 3 } },
  C('TECH TRAP', 'Which is the largest?', ['1 GB', '1000 MB', '1 TB', '999 GB'], 2),
  T('WORD TRAP', 'Which word in the dictionary is always spelled incorrectly?', ['incorrectly']),
  T('TYPE IT BACKWARDS', 'Type “tac” backwards. (It is also a Linux command.)', ['cat']),
  grid('One of these is a zero, not a letter. Tap it.', 'O', '0', 48, 8, 37),
  C('ERROR CODE', 'Which HTTP status means “everything is OK”?', ['404', '500', '200', '302'], 2),
  T('SEQUENCE', 'Look and say:  1, 11, 21, 1211, 111221, ?', ['312211']),
  T('DECODE', 'A = 1, B = 2, C = 3 and so on. What is B + U + G?', ['30', 'thirty']),
  T('HIDDEN MESSAGE', 'Read the first letters:  Never Eat Xylophones Until Sunday', ['nexus']),
  T('BINARY', 'How many zeros are in the binary number 1010 0000?', ['6', 'six']),
  C('ILLUSION', 'Which horizontal line is longer?', ['The top one', 'The bottom one', 'They are the same'], 2, { visual: { t: 'svg', name: 'muller' } }),
  T('CODE TRACE', 'A list is [5, 3, 8, 1]. Sort it largest to smallest. What is the third item?', ['3', 'three']),
  T('EMOJI DECODE', 'Name the movie.', ['lord of the rings', 'the lord of the rings', 'lotr'], { items: ['🧙‍♂️', '💍', '🌋'], big: true }),
  T('DECODE', 'In hexadecimal, what is FF as an ordinary number?', ['255']),
  flashC('Which object vanished?', ['🔑', '💎', '📱', '🎧', '🕶️', '📷', '🧭'], ['📱', '💎', '📷', '🧭'], 2, ['🧭', '🎧', '🔑', '🕶️', '📱', '💎']),
  C('DATA STRUCTURE', 'First in, first out. Which data structure is that?', ['Stack', 'Queue', 'Tree', 'Hash map'], 1),
  T('RIDDLE', 'The more of them you take, the more you leave behind. What are they?', ['footsteps', 'steps', 'footprints', 'foot steps']),
  T('TECH RIDDLE', 'I am full of bugs but I am not a garden. Developers fix me every day. What am I?', ['code', 'software', 'program', 'a program', 'source code', 'app', 'application']),
  stroop('BLUE', 'Red'),
  T('SQL', 'A table has 10 rows. A query counts the rows WHERE 1 = 0. What number comes back?', ['0', 'zero']),
  T('MATHS TRAP', 'Divide 30 by half, then add 10.', ['70', 'seventy']),
  T('GIT', 'You make 3 commits, then undo the last one. How many commits remain?', ['2', 'two']),
  C('BUTTON TRAP', 'Do NOT press the red button. Press the button that SAYS red.', [{ label: 'BLUE', ink: 'red' }, { label: 'RED', ink: 'green' }, { label: 'GREEN', ink: 'blue' }], 1, { mode: 'colorbtn' }),
  T('BINARY', 'What is 1 + 1 + 1 in binary?', ['11']),
  T('CRICKET', 'A team is 96 for 9. The batter is caught on the boundary, but the fielder is standing on the rope. What is the team total now?', ['102', '102/9', '102 for 9']),
  T('DECODE', 'In ASCII, A is 65. Which letter is 68?', ['d']),
  svgT('ILLUSION', 'How many squares are there in total?', 'sq3', ['14', 'fourteen']),
  T('TECH TRAP', 'How many megabytes are in half a gigabyte? (1 GB = 1024 MB)', ['512']),
  T('EMOJI DECODE', 'Name the movie.', ['life of pi'], { items: ['🐯', '🚣', '🌊'], big: true }),
  C('SPOT THE BUG', 'Three of these add 1 to i. Which one does not?', ['i = i + 1', 'i += 1', 'i++', 'i =+ 1'], 3),
  T('COUNT IT', 'How many times does the letter E appear?   EVERY ENGINEER NEEDS EXCELLENT ENERGY', ['12', 'twelve']),
  T('LOGIC GATE', 'An AND gate gets the inputs 1 and 0. What is the output?', ['0', 'zero']),
  flashC('What was the THIRD item?', ['🍎', '🚗', '🎸', '🐘', '⌚', '🔑'], ['🚗', '🎸', '🐘', '⌚'], 1),
  T('TECH RIDDLE', 'In binary I am 1000. In hexadecimal I am a single digit. Which number am I?', ['8', 'eight']),
  T('LOGIC', 'Asha is taller than Bala. Bala is taller than Chitra. Divya is shorter than Chitra. Who is the second shortest?', ['chitra']),
  C('TECH TRAP', 'A PIN has 4 digits. How many different PINs are possible?', ['1,000', '9,999', '10,000', '40'], 2),
  grid('One clock shows a different time. Tap it.', '🕐', '🕑', 36, 6, 9),
  grid('A semicolon is hiding among the colons. Tap it.', ':', ';', 48, 8, 19),
  T('LOGIC', 'How many times do the hands of a clock overlap in 12 hours?', ['11', 'eleven']),
  T('EMOJI DECODE', 'Name the programming language.', ['javascript', 'java script', 'js'], { items: ['☕', '📜'], big: true }),
  stroop('YELLOW', 'Green', true),
  T('EMOJI DECODE', 'What does a website store in your browser?', ['cookies', 'cookie', 'browser cookies', 'web cookies'], { items: ['🍪', '🌐'], big: true }),
  T('RIDDLE', 'What gets wetter the more it dries?', ['towel', 'a towel']),
  C('READ CAREFULLY', 'Which answer is the third option?', ['The first option', 'The third option', 'The second option', 'The fourth option'], 2),
  T('LATERAL', 'A woman has 7 daughters, and each daughter has 1 brother. How many children does she have?', ['8', 'eight']),
  C('ILLUSION', 'Which centre circle is bigger?', ['Left', 'Right', 'They are the same'], 2, { visual: { t: 'svg', name: 'ebbinghaus' } }),
  T('BROKEN INSTRUCTIONS', 'Ignore the next sentence. Type YES. Now type the opposite of the opposite of NO.', ['no']),
  grid('Find the letter that does not belong. Tap it.', 'p', 'q', 48, 8, 27),
  T('TYPE IT BACKWARDS', 'What is 6 + 6? Type your answer backwards.', ['21', 'evlewt']),
  T('EMOJI DECODE', 'Name the movie.', ['titanic', 'the titanic'], { items: ['🚢', '🧊', '💔'], big: true }),
  T('MATHS TRAP', 'A snail climbs 3 metres up a 10-metre wall each day and slips back 2 each night. On which day does it reach the top?', ['8', 'eight', 'day 8', '8th']),
];

// ───────────── WORLD 05 — FINAL VAULT locks (50 pts) ─────────────
// Per vault: semantic, password, logic, visual, connection. Semantic and password locks are added by build-bank.ts.
export const vaultLogic: Item[] = [
  T('LOGIC LOCK', 'I am a 3-digit number. My tens digit is 5 more than my ones digit. My hundreds digit is 8 less than my tens digit. What am I?', ['194']),
  T('LOGIC LOCK', 'Binary lock: write the answer to 1 + 1 in binary.', ['10']),
  T('LOGIC LOCK', 'A bat and a ball cost ₹110 together. The bat costs ₹100 more than the ball. How many rupees is the ball?', ['5', 'five', '5 rupees', 'rs 5']),
  T('LOGIC LOCK', 'The code is 2 multiplied by itself 10 times (2 to the power of 10).', ['1024']),
  T('LOGIC LOCK', 'One box hides the key. Box A says “The key is here.” Box B says “The key is not here.” Box C says “The key is not in A.” Only ONE label is true. Which box has the key? (A, B or C)', ['b', 'box b']),
  T('LOGIC LOCK', 'What is the smallest number of people in a room that guarantees two of them share a birth month?', ['13', 'thirteen']),
  T('LOGIC LOCK', 'A lift starts on floor 5, goes up 7, down 9, up 4, down 6. Which floor is it on?', ['1', 'one', 'first', '1st']),
  T('LOGIC LOCK', 'In binary, 111 + 1 = ?   (answer in binary)', ['1000']),
];
export const vaultVisual: Item[] = [
  grid('One lock is already open. Tap it.', '🔒', '🔓', 36, 6, 20),
  svgT('VISUAL LOCK', 'How many squares are in this grid in total?', 'sq3', ['14', 'fourteen']),
  flashC('Which symbol was in the middle?', ['🔺', '💠', '⭐', '🌀', '🔶'], ['🔺', '🌀', '⭐', '💠'], 2),
  grid('One letter is an F, not an E. Tap it.', 'E', 'F', 36, 6, 13),
  svgT('VISUAL LOCK', 'How many triangles can you count?', 'tri4', ['10', 'ten']),
  flashC('Which gem was stolen?', ['💎', '👑', '💍', '🏆', '🪙'], ['👑', '🏆', '💍', '🪙'], 2, ['🪙', '👑', '💎', '🏆']),
  grid('One of these is a 6, not a 9. Tap it.', '9', '6', 36, 6, 23),
  flashC('Which code was shown?', ['7', '3', '9', '1', '4'], ['73914', '79314', '73941', '37914'], 0),
];
export const vaultConnection: Item[] = [
  link(['Diamonds', 'Clubs', 'Hearts', 'Spades'], ['suits', 'card suits', 'cards', 'playing cards', 'suit']),
  link(['Bug', 'Patch', 'Release', 'Rollback'], ['software', 'software development', 'software release', 'deployment', 'development', 'devops', 'programming', 'coding', 'software updates']),
  miss('PASS', 'HOLE', 'key'),
  odd(['Ruby', 'Emerald', 'Sapphire', 'Granite'], 3),
  link(['404', '500', '200', '301'], ['http', 'http status codes', 'status codes', 'http codes', 'error codes', 'response codes', 'http status', 'http errors', 'http response codes']),
  split('The last lock. Every phone has one clue.',
    ['There are five of me in this game', 'The last one of me holds the vault', 'Each of me has its own colour', 'Unscramble: D L R O W'], ['world', 'worlds']),
  link(['Encrypt', 'Hash', 'Salt', 'Token'], ['security', 'cryptography', 'cybersecurity', 'encryption', 'authentication', 'password security', 'cyber security', 'data security']),
  odd(['Vault', 'Locker', 'Safe', 'Window'], 3),
];

// ───────────── PRACTICE (0 pts) ─────────────
export const practice: Item[] = [
  T('PRACTICE', 'Captain: type HEXA and press submit. Teammates: you see the same puzzle and can send suggestions.', ['hexa']),
  C('PRACTICE', 'Who submits the final answer for your squad?', ['The captain', 'Whoever types fastest', 'The host'], 0),
  group('Practice sorting: make two groups of two.', ['Red', 'Blue'], ['Dog', 'Cat']),
  T('PRACTICE', 'What comes next?  1, 2, 3, ?', ['4', 'four']),
];
