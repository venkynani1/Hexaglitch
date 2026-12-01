// Local Postgres (PGlite, in-process) with the real migrations applied. Used by the dev API, tests and simulator.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

const root = path.resolve(import.meta.dirname, '..');

export async function openDb({ seed = true, semLimit = 0, hostSecret = 'host-secret-dev' } = {}) {
  const db = new PGlite();
  const dir = path.join(root, 'supabase/migrations');
  for (const f of fs.readdirSync(dir).sort()) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  const hash = crypto.createHash('sha256').update(hostSecret).digest('hex');
  await db.query('update hx_config set host_hash = $1, active = true', [hash]);
  if (seed) await seedDb(db, { semLimit });
  return db;
}

export function loadBank() {
  return JSON.parse(fs.readFileSync(path.join(root, 'data/bank.json'), 'utf8'));
}

export function loadSemantic() {
  const dir = path.join(root, 'data/semantic');
  return fs.readdirSync(dir).filter((f) => f.endsWith('.txt.gz')).map((f) => ({
    sem: parseInt(f, 10),
    words: zlib.gunzipSync(fs.readFileSync(path.join(dir, f))).toString('utf8').split('\n').filter(Boolean),
  }));
}

// q(sql, params) abstraction so the same seeding code serves PGlite and node-postgres.
export async function seedWith(q, { semLimit = 0, log = () => {} } = {}) {
  const bank = loadBank();
  await q('delete from hx_challenges');
  for (const c of bank) {
    await q('insert into hx_challenges (world, seq, kind, lock, max_attempts, pub, sec) values ($1,$2,$3,$4,$5,$6,$7)',
      [c.world, c.seq, c.kind, c.lock ?? null, c.max ?? 0, JSON.stringify(c.pub ?? {}), JSON.stringify(c.sec ?? {})]);
  }
  log(`challenges: ${bank.length}`);
  await q('delete from hx_sem_ranks');
  for (const { sem, words } of loadSemantic()) {
    const list = semLimit ? words.slice(0, semLimit) : words;
    for (let i = 0; i < list.length; i += 5000) {
      const chunk = list.slice(i, i + 5000);
      await q('insert into hx_sem_ranks (sem, word, rnk) select $1::int, w, ($2::int + o)::int from unnest($3::text[]) with ordinality t(w, o)',
        [sem, i, chunk]);
    }
    log(`semantic #${sem}: ${list.length} words (secret rank 1)`);
  }
}

export async function seedDb(db, opts) {
  return seedWith((sql, params) => db.query(sql, params), opts);
}

// PostgREST-style RPC: named JSON args -> select fn(a => $1, ...)
export async function rpc(db, fn, args = {}) {
  if (!/^hx_[a-z_]+$/.test(fn)) throw new Error('bad fn');
  const keys = Object.keys(args);
  for (const k of keys) if (!/^p_[a-z_]+$/.test(k)) throw new Error('bad arg');
  const params = keys.map((k) => (args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k]));
  const sql = `select public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`;
  const res = await db.query(sql, params);
  return res.rows[0].r;
}
