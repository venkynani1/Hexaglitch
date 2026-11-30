// Local stand-in for Supabase: real migrations on in-process Postgres, exposed PostgREST-style at
// http://localhost:54321/rest/v1/rpc/<fn>. For development, tests and rehearsal without the internet.
import http from 'node:http';
import { openDb, rpc } from './local-db.mjs';

const port = Number(process.env.PORT || 54321);
const secret = process.env.HOST_SECRET || 'host-secret-dev';
const db = await openDb({ hostSecret: secret, semLimit: Number(process.env.SEM_LIMIT || 0) });
const key = (await db.query('select display_key from hx_config')).rows[0].display_key;
let n = 0;
http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.end();
  const m = req.url.match(/^\/rest\/v1\/rpc\/(hx_[a-z_]+)$/);
  if (!m || req.method !== 'POST') { res.statusCode = 404; return res.end('{}'); }
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', async () => {
    try {
      const out = await rpc(db, m[1], body ? JSON.parse(body) : {});
      n++;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(out));
    } catch (e) {
      res.statusCode = 400;
      res.end(JSON.stringify({ message: String(e.message || e) }));
    }
  });
}).listen(port, () => {
  console.log(`HEXAGLITCH dev API on http://localhost:${port}`);
  console.log(`  host secret : ${secret}`);
  console.log(`  projector   : /display?k=${key}`);
});
process.on('SIGINT', () => { console.log(`\n${n} requests served`); process.exit(0); });
