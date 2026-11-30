// Loads the challenge bank and the precomputed semantic rank tables into DATABASE_URL. Safe to re-run.
import pg from 'pg';
import { seedWith } from './local-db.mjs';
try { process.loadEnvFile?.('.env'); } catch {}
const { DATABASE_URL } = process.env;
if (!DATABASE_URL) { console.error('Set DATABASE_URL in .env'); process.exit(1); }
const db = new pg.Client({ connectionString: DATABASE_URL, ssl: /localhost|127\.0\.0\.1/.test(DATABASE_URL) ? false : { rejectUnauthorized: false } });
await db.connect();
await seedWith((sql, params) => db.query(sql, params), { log: console.log });
const r = await db.query('select (select count(*) from hx_challenges) c, (select count(*) from hx_sem_ranks) s');
console.log(`seeded: ${r.rows[0].c} challenges, ${r.rows[0].s} semantic rank rows`);
await db.end();
