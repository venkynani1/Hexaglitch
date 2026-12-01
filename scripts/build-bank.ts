// Builds data/bank.json from content/*.ts and validates every challenge.
//   npm run bank:build      -> validate + write data/bank.json
//   npm run bank:validate   -> validate only (non-zero exit on any problem)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { checkAll, checkRule, type Rule } from '../lib/pw';
import { passwords, vaultPasswords } from '../content/passwords';
import { connections, glitch, practice, vaultLogic, vaultVisual, vaultConnection, type Item } from '../content/puzzles';

const root = path.resolve(__dirname, '..');
const secrets: { sem: number; word: string; cat: string }[] = JSON.parse(fs.readFileSync(path.join(root, 'data/semantic-secrets.json'), 'utf8'));
const errors: string[] = [];
const err = (m: string) => errors.push(m);

const sem = (s: { sem: number; word: string; cat: string }, lock?: string): Item =>
  ({ kind: 'semantic', lock, pub: { title: lock ? 'SEMANTIC LOCK' : 'SECRET WORD' }, sec: { sem: s.sem, word: s.word, cat: s.cat } });
const pw = (p: { rules: Rule[]; solution: string }, lock?: string): Item =>
  ({ kind: 'password', lock, pub: { title: lock ? 'PASSWORD LOCK' : 'CRACK THE PASSWORD', rules: p.rules }, sec: { solution: p.solution } });

const worlds: Record<number, Item[]> = {
  0: [...practice, sem(secrets.find((s) => s.sem === 200)!), pw({ rules: passwords[0].rules.slice(0, 3), solution: 'PracticeJava' })],
  1: secrets.filter((s) => s.sem < 100).map((s) => sem(s)),
  2: passwords.map((p) => pw(p)),
  3: connections,
  4: glitch,
  5: [0, 1, 2, 3, 4, 5, 6, 7].flatMap((v) => [
    sem(secrets.find((s) => s.sem === 100 + v)!, 'semantic'),
    pw(vaultPasswords[v], 'password'),
    { ...vaultLogic[v], lock: 'logic' },
    { ...vaultVisual[v], lock: 'visual' },
    { ...vaultConnection[v], lock: 'connection' },
  ]),
};

const MIN: Record<number, number> = { 1: 40, 2: 28, 3: 60, 4: 80, 5: 40 };
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const semDir = path.join(root, 'data/semantic');

for (const [w, items] of Object.entries(worlds)) {
  const world = Number(w);
  if (MIN[world] && items.length < MIN[world]) err(`world ${world}: ${items.length} challenges, need ${MIN[world]}`);
  const seen = new Set<string>();
  items.forEach((it, seq) => {
    const id = `w${world}#${seq} (${it.kind})`;
    const key = JSON.stringify(it.pub);
    if (it.kind !== 'semantic' && seen.has(key)) err(`${id}: duplicate challenge`);
    seen.add(key);
    if (it.kind === 'semantic') {
      const f = path.join(semDir, String(it.sec.sem).padStart(3, '0') + '.txt.gz');
      if (!fs.existsSync(f)) return err(`${id}: missing rank file for ${it.sec.word}`);
      const words = zlib.gunzipSync(fs.readFileSync(f)).toString('utf8').split('\n');
      if (words[0] !== it.sec.word) err(`${id}: rank 1 is "${words[0]}", expected "${it.sec.word}"`);
      if (words.length < 10000) err(`${id}: only ${words.length} ranked words`);
      if (new Set(words).size !== words.length) err(`${id}: duplicate words in ranking`);
    } else if (it.kind === 'password') {
      const rules = it.pub.rules as Rule[];
      const sol = it.sec.solution as string;
      if (rules.length < 3 || rules.length > 9) err(`${id}: ${rules.length} rules`);
      rules.forEach((r, i) => { if (!checkRule(r, sol)) err(`${id}: solution "${sol}" breaks rule ${i + 1} (${r.text})`); });
      if (!checkAll(rules, sol)) err(`${id}: solution rejected`);
      if (checkAll(rules, 'password')) err(`${id}: trivially satisfied`);
    } else if (it.kind === 'text') {
      const acc = it.sec.accept as string[];
      if (!acc?.length || acc.some((a) => !norm(a))) err(`${id}: empty accept list`);
      if (it.sec.clues && (it.sec.clues as string[]).length !== 4) err(`${id}: split puzzles need 4 clues`);
      if (!it.pub.stem && !it.pub.items) err(`${id}: no question`);
    } else if (it.kind === 'choice') {
      const n = it.pub.mode === 'cell' ? ((it.pub.visual as { cells: string[] }).cells.length)
        : it.pub.mode === 'stem' ? (it.pub.tokens as string[]).length : (it.pub.options as unknown[]).length;
      const a = it.sec.answer as number;
      if (!(Number.isInteger(a) && a >= 0 && a < n)) err(`${id}: answer index ${a} out of range ${n}`);
      if (it.pub.mode === 'cell') {
        const cells = (it.pub.visual as { cells: string[] }).cells;
        if (cells.filter((c) => c === cells[a]).length !== 1) err(`${id}: odd cell is not unique`);
      }
      if (!it.max) err(`${id}: choice needs an attempt limit`);
    } else if (it.kind === 'group') {
      const g = it.sec.groups as number[][];
      const flat = g.flat().sort((x, y) => x - y);
      const n = (it.pub.items as string[]).length;
      if (flat.length !== n || flat.some((v, i) => v !== i)) err(`${id}: groups do not partition the items`);
    } else err(`${id}: unknown kind`);
  });
}
for (let v = 0; v < 8; v++) {
  const locks = worlds[5].slice(v * 5, v * 5 + 5).map((l) => l.lock);
  if (new Set(locks).size !== 5) err(`vault ${v + 1}: locks must be five different types`);
}

const bank = Object.entries(worlds).flatMap(([w, items]) => items.map((it, seq) => ({ world: Number(w), seq, kind: it.kind, lock: it.lock ?? null, max: it.max ?? 0, pub: it.pub, sec: it.sec })));
console.log('Challenge bank:', Object.entries(worlds).map(([w, i]) => `W${w}=${i.length}`).join('  '), `total=${bank.length}`);
if (errors.length) { console.error(errors.map((e) => '  ✗ ' + e).join('\n')); process.exit(1); }
console.log('✓ all challenges valid (answers in range, password solutions proven, semantic rank files present)');
if (!process.argv.includes('--check')) {
  fs.writeFileSync(path.join(root, 'data/bank.json'), JSON.stringify(bank));
  console.log('wrote data/bank.json');
}
