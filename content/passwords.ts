import type { Rule } from '../lib/pw';

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
export const R = {
  min: (n: number): Rule => ({ t: 'minlen', n, text: `At least ${n} characters` }),
  max: (n: number): Rule => ({ t: 'maxlen', n, text: `No more than ${n} characters` }),
  upper: (): Rule => ({ t: 'upper', text: 'Include an uppercase letter' }),
  lower: (): Rule => ({ t: 'lower', text: 'Include a lowercase letter' }),
  digit: (): Rule => ({ t: 'digit', text: 'Include a number' }),
  special: (): Rule => ({ t: 'special', text: 'Include a special character  ! @ # $ % ^ & * ? _ + = . ~ -' }),
  nospace: (): Rule => ({ t: 'nospace', text: 'No spaces allowed' }),
  inc: (s: string, text?: string): Rule => ({ t: 'include', s, text: text ?? `Include the word “${s.toUpperCase()}”` }),
  emoji: (s: string): Rule => ({ t: 'include', s, text: `Include this emoji: ${s}` }),
  month: (): Rule => ({ t: 'any', list: MONTHS, text: 'Include a month of the year' }),
  any: (list: string[], text: string): Rule => ({ t: 'any', list, text }),
  sum: (n: number): Rule => ({ t: 'digitsum', n, text: `All digits must add up to ${n}` }),
  palin: (n: number): Rule => ({ t: 'palin', n, text: `Include a palindrome of ${n}+ letters (reads the same backwards)` }),
  math: (): Rule => ({ t: 'math', text: 'Include a correct equation, like 2+3=5' }),
  digits: (n: number): Rule => ({ t: 'count', cls: 'digit', min: n, max: n, text: `Exactly ${n} digit${n > 1 ? 's' : ''}` }),
  uppers: (n: number): Rule => ({ t: 'count', cls: 'upper', min: n, max: n, text: `Exactly ${n} uppercase letters` }),
  vowels: (n: number): Rule => ({ t: 'count', cls: 'vowel', min: n, text: `At least ${n} vowels` }),
  starts: (cls: 'upper' | 'digit'): Rule => ({ t: 'starts', cls, text: cls === 'upper' ? 'Start with an uppercase letter' : 'Start with a number' }),
  ends: (cls: 'digit' | 'special'): Rule => ({ t: 'ends', cls, text: cls === 'digit' ? 'End with a number' : 'End with a special character' }),
};
const BLOCK = (l: string[]) => R.any(l, `Include a blockbuster: ${l.map((x) => x.toUpperCase()).join(', ')}`);
const CRIC = ['six', 'four', 'wicket', 'over', 'spin'];

// Each puzzle carries one worked solution; scripts/build-bank.ts proves it satisfies every rule.
export const passwords: { rules: Rule[]; solution: string }[] = [
  { rules: [R.min(8), R.upper(), R.digit(), R.special()], solution: 'Glitch#42x' },
  { rules: [R.min(8), R.upper(), R.special(), R.month(), R.sum(10)], solution: 'March@64' },
  { rules: [R.min(10), R.digit(), R.emoji('🔥'), R.palin(3), R.upper()], solution: 'Level🔥2026' },
  { rules: [R.min(8), R.lower(), R.math(), R.special(), R.sum(12)], solution: 'ab3+3=6!' },
  { rules: [R.min(10), R.upper(), R.inc('hex'), R.digit(), R.sum(15), R.ends('special')], solution: 'Hexaware96!' },
  { rules: [R.min(8), BLOCK(['jaws', 'avatar', 'titanic', 'sholay', 'matrix', 'joker']), R.digits(2), R.special(), R.upper()], solution: 'Joker#77' },
  { rules: [R.min(6), R.upper(), R.month(), R.emoji('🚀'), R.sum(7), R.max(9)], solution: 'June🚀25' },
  { rules: [R.min(9), R.palin(4), R.digit(), R.special(), R.starts('upper'), R.sum(9)], solution: 'Noon@4500' },
  { rules: [R.min(10), R.inc('glitch'), R.upper(), R.math(), R.sum(14), R.ends('digit')], solution: 'Glitch7*2=14' },
  { rules: [R.min(8), R.emoji('🔑'), R.lower(), R.uppers(3), R.digit()], solution: 'KEY🔑lock1' },
  { rules: [R.min(12), R.upper(), R.special(), R.month(), R.digit(), R.sum(21), R.palin(3)], solution: 'December@993' },
  { rules: [R.min(8), R.any(CRIC, 'Include a cricket word: SIX, FOUR, WICKET, OVER or SPIN'), R.upper(), R.sum(6), R.special(), R.nospace()], solution: 'Wicket#6!' },
  { rules: [R.starts('digit'), R.min(9), R.upper(), R.emoji('⚡'), R.math(), R.sum(9)], solution: '2+2=4⚡Zap1' },
  { rules: [R.min(10), R.lower(), R.upper(), R.vowels(4), R.digit(), R.special(), R.sum(18)], solution: 'Education@99' },
  { rules: [R.min(8), R.palin(5), R.digit(), R.sum(5), R.upper(), R.ends('special')], solution: 'Radar23!' },
  { rules: [R.min(12), R.upper(), R.digit(), R.special(), R.month(), R.emoji('🏏'), R.sum(11), R.max(16)], solution: 'April🏏Six#92' },
  { rules: [R.min(9), R.inc('vault'), R.math(), R.upper(), R.sum(16), R.nospace()], solution: 'Vault3+5=8' },
  { rules: [R.min(10), R.starts('upper'), BLOCK(['bahubali', 'dangal', 'inception', 'gravity', 'frozen', 'rocky']), R.digit(), R.digits(3), R.sum(12), R.ends('special')], solution: 'Dangal444!' },
  { rules: [R.min(11), R.emoji('🔥'), R.palin(4), R.upper(), R.math(), R.sum(10), R.special()], solution: 'Abba🔥1+4=5x' },
  { rules: [R.min(14), R.upper(), R.month(), R.inc('hexaglitch'), R.digit(), R.sum(25), R.palin(3), R.ends('digit')], solution: 'HexaglitchMayEve997' },
  { rules: [R.min(9), R.upper(), R.lower(), R.digits(4), R.sum(20), R.special()], solution: 'Portal#5555' },
  { rules: [R.min(8), R.inc('code'), R.starts('digit'), R.math(), R.sum(18), R.upper()], solution: '9-3=6Code' },
];

export const vaultPasswords: { rules: Rule[]; solution: string }[] = [
  { rules: [R.min(6), R.upper(), R.digit(), R.sum(9)], solution: 'Vault45' },
  { rules: [R.min(8), R.inc('gold'), R.special(), R.math()], solution: 'gold1+1=2' },
  { rules: [R.min(8), R.palin(3), R.month(), R.digit()], solution: 'JulyWow7' },
  { rules: [R.min(7), R.emoji('🔑'), R.upper(), R.sum(13)], solution: 'Open🔑67x' },
  { rules: [R.min(9), R.starts('upper'), R.inc('hex'), R.digits(2), R.ends('special')], solution: 'Hexlock42!' },
  { rules: [R.min(10), R.inc('emerald'), R.math(), R.upper(), R.sum(15)], solution: 'Emerald3*3=9' },
];
