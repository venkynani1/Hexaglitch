// Whole-event load simulation: 160 bot players in 40 squads + host + projector poll and play over HTTP
// through all five worlds with shortened rounds. Against the local API by default; point API/KEY/HOST_SECRET
// at a deployed Supabase project to load-test the real thing:
//   API=https://xyz.supabase.co KEY=<publishable key> HOST_SECRET=... WORLD_SECS=60 node scripts/sim.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const API = process.env.API || 'http://localhost:54321'; const KEY = process.env.KEY || 'dev'; const HOST = process.env.HOST_SECRET || 'host-secret-dev';
const SQUADS = Number(process.env.SQUADS || 40); const WORLD_SECS = Number(process.env.WORLD_SECS || 25);
let api;
if (!process.env.API) { api = spawn('node', ['scripts/dev-api.mjs'], { cwd: root, env: { ...process.env, SEM_LIMIT: '3000' }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise((r) => api.stdout.on('data', (d) => String(d).includes('projector') && r())); }
const bank = JSON.parse(fs.readFileSync(path.join(root, 'data/bank.json'), 'utf8'));
const lat = []; let errors = 0, calls = 0;
async function rpc(fn, args) {
  const t0 = performance.now(); calls++;
  try { const r = await fetch(`${API}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: `Bearer ${KEY}` }, body: JSON.stringify(args) });
    if (!r.ok) throw new Error(r.status); const j = await r.json(); lat.push(performance.now() - t0); return j; } catch (e) { errors++; return null; }
}
const host = (a, g = {}) => rpc('hx_host', { p_secret: HOST, p_action: a, p_arg: g });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const answer = (c) => (c.kind === 'semantic' ? { text: c.sec.word } : c.kind === 'password' ? { text: c.sec.solution } : c.kind === 'text' ? { text: c.sec.accept[0] } : c.kind === 'choice' ? { choice: c.sec.answer } : { groups: c.sec.groups });

const h0 = await host('state'); if (!h0 || h0.error) { console.log('host auth failed', h0); process.exit(1); }
await host('create_event', { event_name: 'Load test' });
await host('config', { durations: { 1: WORLD_SECS, 2: WORLD_SECS, 3: WORLD_SECS, 4: WORLD_SECS, 5: WORLD_SECS } });
console.log(`registering ${SQUADS * 4} players in ${SQUADS} squads…`);
const squads = await Promise.all(Array.from({ length: SQUADS }, async (_, s) => {
  const toks = (await Promise.all([0, 1, 2, 3].map((i) => rpc('hx_register', { p_name: `Bot ${s + 1}-${i + 1}` })))).map((r) => r.token);
  const st = await rpc('hx_create_squad', { p_token: toks[0] });
  await Promise.all(toks.slice(1).map((t, i) => rpc('hx_join_squad', { p_token: t, p_code: st.squad.code }).then(() => rpc('hx_claim_role', { p_token: t, p_role: ['decoder', 'strategist', 'analyst'][i] }))));
  return { toks, skill: 0.35 + Math.random() * 0.6 };
}));
const disp = (await host('state')).config.display_key;
await host('start'); console.log('event started — running automatically, no further host input');
let phase = 'COUNTDOWN'; const phases = ['COUNTDOWN']; let done = false;
const poller = async (tok, isCap, sq) => {
  await sleep(Math.random() * 1700);
  while (!done) {
    const s = await rpc('hx_state', { p_token: tok });
    if (s?.ev && isCap && s.world && s.ev.play && s.ev.now >= s.ev.play && !s.world.exhausted) {
      const w = s.world.w; const target = w === 5 ? s.world.locks?.find((l) => l.st === 'open') : s.world.ch;
      if (target) { const c = bank.find((x) => x.world === w && x.seq === target.seq); const roll = Math.random();
        if (roll < sq.skill) await rpc('hx_submit', { p_token: tok, p_world: w, p_seq: c.seq, p_answer: answer(c) });
        else if (roll < sq.skill + 0.1) await rpc('hx_skip', { p_token: tok, p_world: w, p_seq: c.seq });
        else await rpc('hx_submit', { p_token: tok, p_world: w, p_seq: c.seq, p_answer: c.kind === 'semantic' ? { text: ['house', 'time', 'game', 'water'][Math.floor(Math.random() * 4)] } : { text: 'wrong guess' } }); }
    }
    await sleep(isCap ? 1300 : 1700 + Math.random() * 300);
  }
};
squads.forEach((sq) => sq.toks.forEach((t, i) => poller(t, i === 0, sq)));
(async () => { while (!done) { await rpc('hx_display', { p_key: disp }); await sleep(1500); } })();
const t0 = Date.now(); let final;
while (true) {
  const h = await host('state'); if (h?.ev && h.ev.phase !== phase) { phase = h.ev.phase; phases.push(phase); console.log(`  +${Math.round((Date.now() - t0) / 1000)}s → ${phase}`); }
  if (phase === 'WINNER_REVEAL' || phase === 'COMPLETED') { final = await host('export'); break; }
  if (Date.now() - t0 > 900000) break; await sleep(1000);
}
done = true; await sleep(2500);
lat.sort((a, b) => a - b); const pct = (p) => Math.round(lat[Math.floor(lat.length * p)]);
const expect = ['COUNTDOWN', 'WORLD_1', 'WORLD_2', 'WORLD_3', 'WORLD_4', 'WORLD_5', 'RESULTS', 'WINNER_REVEAL'];
const rows = final?.rows ?? []; const sorted = rows.every((r, i) => i === 0 || rows[i - 1].total > r.total || (rows[i - 1].total === r.total && rows[i - 1].rec_ms <= r.rec_ms));
const pts = { 1: 100, 2: 100, 3: 25, 4: 25, 5: 50 }; const integrity = rows.every((r) => { const base = Object.entries(r.worlds).reduce((a, [w, v]) => a + v.solved * pts[w], 0); return r.total >= base && r.total === Object.values(r.worlds).reduce((a, v) => a + v.score, 0); });
const out = [`players ${SQUADS * 4}, squads ${SQUADS}, world length ${WORLD_SECS}s, duration ${Math.round((Date.now() - t0) / 1000)}s`,
  `requests ${calls} (${Math.round(calls / ((Date.now() - t0) / 1000))}/s), failed ${errors}`, `latency ms: p50 ${pct(0.5)}  p95 ${pct(0.95)}  p99 ${pct(0.99)}  max ${Math.round(lat[lat.length - 1])}`,
  `${JSON.stringify(phases) === JSON.stringify(expect) ? '✓' : '✗'} automatic phase sequence: ${phases.join(' → ')}`, `${rows.length === SQUADS ? '✓' : '✗'} all ${SQUADS} squads on the final board`,
  `${sorted ? '✓' : '✗'} board ordered by points, then recorded time`, `${integrity ? '✓' : '✗'} totals are consistent (world scores add up; never below solved × points)`, `${errors === 0 ? '✓' : '✗'} zero failed requests`,
  `top 3: ${rows.slice(0, 3).map((r) => `${r.squad} ${r.total}`).join(' | ')}`];
console.log(out.join('\n')); fs.mkdirSync(path.join(root, 'test-artifacts'), { recursive: true }); fs.writeFileSync(path.join(root, 'test-artifacts/sim.txt'), out.join('\n'));
api?.kill(); process.exit(out.some((l) => l.startsWith('✗')) ? 1 : 0);
