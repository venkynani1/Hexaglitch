// Applies supabase/migrations/*.sql to DATABASE_URL and sets the host passphrase. Safe to re-run.
import pg from 'pg'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
try { process.loadEnvFile?.('.env'); } catch {}
const { DATABASE_URL, HOST_SECRET } = process.env;
if (!DATABASE_URL || !HOST_SECRET || HOST_SECRET.length < 8) { console.error('Set DATABASE_URL and HOST_SECRET (8+ characters) in .env'); process.exit(1); }
const db = new pg.Client({ connectionString: DATABASE_URL, ssl: /localhost|127\.0\.0\.1/.test(DATABASE_URL) ? false : { rejectUnauthorized: false } });
await db.connect();
const dir = path.resolve(import.meta.dirname, '../supabase/migrations');
for (const f of fs.readdirSync(dir).sort()) { await db.query(fs.readFileSync(path.join(dir, f), 'utf8')); console.log('applied', f); }
await db.query('update hx_config set host_hash = $1 where id = 1', [crypto.createHash('sha256').update(HOST_SECRET).digest('hex')]);
await db.query("notify pgrst, 'reload schema'");
const k = (await db.query('select display_key from hx_config')).rows[0].display_key;
console.log(`host passphrase set. Projector path: /display/?k=${k}`);
await db.end();
