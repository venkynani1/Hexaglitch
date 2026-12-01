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
const LANG = R.any(['java', 'python', 'ruby', 'swift', 'rust', 'kotlin'], 'Include a programming language: JAVA, PYTHON, RUBY, SWIFT, RUST or KOTLIN');
const EXT = R.any(['.js', '.py', '.css', '.html', '.json'], 'Include a file extension: .js  .py  .css  .html  or  .json');
const CLOUD = R.any(['aws', 'azure', 'gcp'], 'Include a cloud provider: AWS, AZURE or GCP');
const HTTP = R.any(['200', '301', '404', '500'], 'Include an HTTP status code: 200, 301, 404 or 500');
const BIN = R.inc('1010', 'Include the number ten written in binary');

// Each puzzle carries one worked solution; scripts/build-bank.ts proves it satisfies every rule.
export const passwords: { rules: Rule[]; solution: string }[] = [
  { rules: [R.min(8), R.upper(), LANG, R.special()], solution: 'Python#go' },
  { rules: [R.min(8), R.upper(), R.special(), R.month(), R.sum(10)], solution: 'March@64' },
  { rules: [R.min(10), R.digit(), R.emoji('🔥'), R.inc('bug'), R.upper()], solution: 'Bug🔥Fix2026' },
  { rules: [R.min(8), R.lower(), R.math(), R.special(), R.sum(12)], solution: 'ab3+3=6!' },
  { rules: [R.min(10), R.upper(), R.inc('git'), R.digit(), R.sum(15), R.ends('special')], solution: 'GitCommit96!' },
  { rules: [R.min(8), BLOCK(['jaws', 'avatar', 'titanic', 'sholay', 'matrix', 'joker']), R.digits(2), R.special(), R.upper()], solution: 'Joker#77' },
  { rules: [R.min(6), R.upper(), LANG, R.emoji('🚀'), R.sum(7), R.max(9)], solution: 'Java🚀25' },
  { rules: [R.min(9), EXT, R.digit(), R.starts('upper'), R.sum(9), R.nospace()], solution: 'Main.py45' },
  { rules: [R.min(10), R.inc('glitch'), R.upper(), R.math(), R.sum(14), R.ends('digit')], solution: 'Glitch7*2=14' },
  { rules: [R.min(8), R.emoji('🔑'), R.lower(), R.uppers(3), R.digit()], solution: 'KEY🔑lock1' },
  { rules: [R.min(12), R.upper(), R.special(), CLOUD, R.digit(), R.sum(21), R.palin(3)], solution: 'AzureLevel@993' },
  { rules: [R.min(8), R.any(CRIC, 'Include a cricket word: SIX, FOUR, WICKET, OVER or SPIN'), R.upper(), R.sum(6), R.special(), R.nospace()], solution: 'Wicket#6!' },
  { rules: [R.starts('digit'), R.min(9), R.upper(), R.emoji('⚡'), BIN, R.sum(7)], solution: '1010⚡Byte5' },
  { rules: [R.min(10), R.lower(), R.upper(), R.inc('api'), R.digit(), R.special(), R.sum(18)], solution: 'RestApi@99x' },
  { rules: [R.min(8), R.palin(5), R.digit(), R.sum(5), R.upper(), R.ends('special')], solution: 'Radar23!' },
  { rules: [R.min(12), R.upper(), R.digit(), R.special(), R.month(), R.emoji('🏏'), R.sum(11), R.max(16)], solution: 'April🏏Six#92' },
  { rules: [R.min(9), R.inc('sql'), R.math(), R.upper(), R.sum(16), R.nospace()], solution: 'Sql3+5=8xy' },
  { rules: [R.min(10), R.starts('upper'), BLOCK(['bahubali', 'dangal', 'inception', 'gravity', 'frozen', 'rocky']), R.digit(), R.digits(3), R.sum(12), R.ends('special')], solution: 'Dangal444!' },
  { rules: [R.min(11), R.emoji('🔥'), R.palin(4), R.upper(), R.math(), R.sum(10), R.special()], solution: 'Abba🔥1+4=5x' },
  { rules: [R.min(14), R.upper(), R.month(), R.inc('hexaglitch'), R.digit(), R.sum(25), R.palin(3), R.ends('digit')], solution: 'HexaglitchMayEve997' },
  { rules: [R.min(9), R.upper(), R.lower(), HTTP, R.sum(8), R.special()], solution: 'Error#404' },
  { rules: [R.min(8), R.inc('code'), R.starts('digit'), R.math(), R.sum(18), R.upper()], solution: '9-3=6Code' },
];

export const vaultPasswords: { rules: Rule[]; solution: string }[] = [
  { rules: [R.min(6), LANG, R.digit(), R.sum(9)], solution: 'Ruby45' },
  { rules: [R.min(8), R.inc('gold'), R.special(), R.math()], solution: 'gold1+1=2' },
  { rules: [R.min(8), R.palin(3), R.month(), R.digit()], solution: 'JulyWow7' },
  { rules: [R.min(7), R.emoji('🔑'), R.upper(), R.sum(13)], solution: 'Open🔑67x' },
  { rules: [R.min(9), R.starts('upper'), R.inc('git'), R.digits(2), R.ends('special')], solution: 'Gitlock42!' },
  { rules: [R.min(10), R.inc('sql'), R.math(), R.upper(), R.sum(15)], solution: 'Sql3*3=9xyz' },
];
