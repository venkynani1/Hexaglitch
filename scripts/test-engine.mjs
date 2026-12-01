// Engine acceptance tests: run the real migrations on in-process Postgres and exercise every rule
// that affects fairness. Run with:  npm run test:engine
import { openDb, rpc, loadBank } from './local-db.mjs';
import { checkRule, checkAll } from '../lib/pw.ts';

const HOST = 'host-secret-dev';
const db = await openDb({ semLimit: 3000 });
const bank = loadBank();
const ch = (w, seq) => bank.find((c) => c.world === w && c.seq === seq);
let pass = 0, fail = 0;
const results = [];
function ok(name, cond, detail = '') {
  if (cond) pass++; else fail++;
  results.push(`${cond ? '✓' : '✗'} ${name}${cond || !detail ? '' : ' — ' + detail}`);
  if (!cond) console.log(`✗ ${name} ${detail}`);
}
const call = (fn, args) => rpc(db, fn, args);
const host = (action = 'state', arg = {}) => call('hx_host', { p_secret: HOST, p_action: action, p_arg: arg });
const warp = (secs) => db.query(`update hx_event set phase_started = phase_started - $1::interval, play_start = play_start - $1::interval,
  phase_ends = phase_ends - $1::interval, paused_at = paused_at - $1::interval, reveal_at = reveal_at - $1::interval`, [`${secs} seconds`]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const q1 = async (sql, p = []) => (await db.query(sql, p)).rows[0];
function answerFor(c) {
  if (c.kind === 'semantic') return { text: c.sec.word };
  if (c.kind === 'password') return { text: c.sec.solution };
  if (c.kind === 'text') return { text: c.sec.accept[0] };
  if (c.kind === 'choice') return { choice: c.sec.answer };
  return { groups: c.sec.groups };
}
function wrongFor(c) {
  if (c.kind === 'choice') return { choice: (c.sec.answer + 1) % 3 === c.sec.answer ? 0 : (c.sec.answer + 1) % 2 === c.sec.answer ? 1 : (c.sec.answer === 0 ? 1 : 0) };
  if (c.kind === 'group') return { groups: [[0], [1]] };
  return { text: 'zzzzqqq' };
}
const submit = async (tok, w, seq, ans) => { await sleep(260); return call('hx_submit', { p_token: tok, p_world: w, p_seq: seq, p_answer: ans }); };

// ── 1. Concurrent registration, squads, roles ──
const players = await Promise.all(Array.from({ length: 160 }, (_, i) => call('hx_register', { p_name: `Player ${i + 1}`, p_avatar: 'a' + ((i % 8) + 1) })));
ok('160 players register concurrently', players.every((p) => p.token) && new Set(players.map((p) => p.token)).size === 160);
ok('name validation', (await call('hx_register', { p_name: ' ' })).error === 'bad_name');
const squads = [];
for (let s = 0; s < 40; s++) {
  const toks = players.slice(s * 4, s * 4 + 4).map((p) => p.token);
  const st = await call('hx_create_squad', { p_token: toks[0] });
  await Promise.all(toks.slice(1).map((t) => call('hx_join_squad', { p_token: t, p_code: st.squad.code })));
  squads.push({ id: st.squad.id, code: st.squad.code, toks, cap: toks[0] });
}
const hs0 = await host();
ok('40 squads formed, 160 players', hs0.squads.length === 40 && hs0.ev.players === 160);
ok('squad codes unique', new Set(squads.map((s) => s.code)).size === 40);
const extra = (await call('hx_register', { p_name: 'Late Larry' })).token;
ok('squad overbooking blocked (5th member)', (await call('hx_join_squad', { p_token: extra, p_code: squads[0].code })).error === 'squad_full');
ok('bad join code rejected', (await call('hx_join_squad', { p_token: extra, p_code: 'ZZZZZ' })).error === 'bad_code');
const claims = await Promise.all(squads[0].toks.slice(1).map((t) => call('hx_claim_role', { p_token: t, p_role: 'decoder' })));
ok('duplicate role claim: exactly one winner', claims.filter((c) => !c.error).length === 1 && claims.filter((c) => c.error === 'role_taken').length === 2);
ok('captain role cannot be double-claimed', (await call('hx_claim_role', { p_token: squads[0].toks[2], p_role: 'captain' })).error === 'role_taken');
for (const s of squads) for (const [i, r] of ['decoder', 'strategist', 'analyst'].entries()) await call('hx_claim_role', { p_token: s.toks[i + 1], p_role: r });
const st0 = await call('hx_state', { p_token: squads[0].cap });
ok('four distinct roles in a squad', new Set(st0.squad.members.map((m) => m.role)).size === 4);

// ── 2. Session recovery ──
const pin = st0.me.pin;
ok('rejoin: wrong PIN rejected', (await call('hx_rejoin', { p_code: squads[0].code, p_pin: '000000x' })).error === 'bad_pin');
const rj = await call('hx_rejoin', { p_code: squads[0].code, p_pin: pin });
ok('rejoin: PIN restores session with a new token', rj.token && rj.token !== squads[0].cap);
ok('rejoin: old token invalidated', (await call('hx_state', { p_token: squads[0].cap })).error === 'no_session');
squads[0].cap = squads[0].toks[0] = rj.token;
for (let i = 0; i < 6; i++) await call('hx_rejoin', { p_code: squads[1].code, p_pin: 'nope' });
ok('rejoin: lockout after repeated failures', (await call('hx_rejoin', { p_code: squads[1].code, p_pin: 'nope' })).error === 'locked_out');

// ── 3. Photos, consent, access control ──
const IMG = 'data:image/jpeg;base64,' + 'A'.repeat(2000);
ok('photo: non-captain cannot upload', (await call('hx_set_photo', { p_token: squads[0].toks[1], p_full: IMG, p_thumb: IMG, p_consent: true })).error === 'not_captain');
ok('photo: bad type rejected', (await call('hx_set_photo', { p_token: squads[0].cap, p_full: 'data:text/html;base64,AAAA', p_thumb: IMG, p_consent: true })).error === 'bad_image');
ok('photo: oversize rejected', (await call('hx_set_photo', { p_token: squads[0].cap, p_full: 'data:image/jpeg;base64,' + 'A'.repeat(800000), p_thumb: IMG, p_consent: true })).error === 'too_large');
await call('hx_set_photo', { p_token: squads[0].cap, p_full: IMG, p_thumb: IMG, p_consent: true });
await call('hx_set_photo', { p_token: squads[1].cap, p_full: IMG, p_thumb: IMG, p_consent: false });
await call('hx_set_photo', { p_token: squads[2].cap, p_full: null, p_thumb: null, p_consent: false });
const dkey = (await host()).config.display_key;
ok('photo: teammate sees own squad photo', (await call('hx_photo', { p_auth: squads[1].toks[2], p_squad: squads[1].id })) === IMG);
ok('photo: no consent → hidden from other squads', (await call('hx_photo', { p_auth: squads[0].cap, p_squad: squads[1].id })) === null);
ok('photo: no consent → hidden from projector', (await call('hx_photo', { p_auth: dkey, p_squad: squads[1].id })) === null);
ok('photo: consent → projector can show', (await call('hx_photo', { p_auth: dkey, p_squad: squads[0].id })) === IMG);
ok('photo: random key gets nothing', (await call('hx_photo', { p_auth: 'guess', p_squad: squads[0].id })) === null);
ok('photo: declined squad is still ready (emblem fallback)', (await host()).squads.find((s) => s.id === squads[2].id).ready === true);
await host('remove_photo', { squad: squads[0].id });
ok('photo: host moderation removes it', (await call('hx_photo', { p_auth: dkey, p_squad: squads[0].id })) === null);
const ver = await call('hx_verify', { p_id: st0.me.id });
ok('pass verification returns public fields only', ver.valid && ver.name === 'Player 1' && !('pin' in ver) && !('token' in ver));

// ── 4. Host auth ──
ok('host: wrong secret unauthorized', (await call('hx_host', { p_secret: 'wrong', p_action: 'state' })).error === 'unauthorized');
ok('host: display rejects bad key', (await call('hx_display', { p_key: 'x' })).error === 'bad_key');

// ── 5. Password rules: TypeScript and SQL validators agree; every puzzle solvable ──
const pws = bank.filter((c) => c.kind === 'password');
let agree = true, solvable = true;
const fuzz = ['', 'a', 'Password1!', 'March@64', 'Level🔥2026', 'ab3+3=6!', 'noon', 'Racecar 9+9=18', '12345678', 'AAAaaa!!!', '2+2=5', 'Glitch7*2=14', 'KEY🔑lock1', 'x'.repeat(81), 'June🚀25', '⚡⚡', 'Abba🔥1+4=5x', 'HexaglitchMayEve997', '9-3=6Code', 'emerald3*3=9E'];
for (const c of pws) {
  const sol = c.sec.solution;
  const r = await q1('select hxi_pw_ok($1::jsonb, $2) v', [JSON.stringify(c.pub.rules), sol]);
  if (!r.v || !checkAll(c.pub.rules, sol)) solvable = false;
  for (const s of [...fuzz, sol, sol.slice(1), sol + '1', sol.toLowerCase()]) {
    for (const rule of c.pub.rules) {
      const sv = (await q1('select hxi_pw_rule($1::jsonb, $2) v', [JSON.stringify(rule), s])).v;
      if (sv !== checkRule(rule, s)) { agree = false; console.log('mismatch', rule, JSON.stringify(s), sv); }
    }
  }
}
ok(`all ${pws.length} password puzzles solvable (server-verified)`, solvable);
ok('browser and server password validators agree on every rule', agree);

// ── 6. Answer evaluation across the whole bank ──
let textOk = true, textStrict = true;
for (const c of bank.filter((x) => x.kind === 'text')) {
  for (const a of c.sec.accept) if (!(await q1('select hxi_text_match($1, $2::jsonb) v', [a.toUpperCase() + ' ', JSON.stringify(c.sec.accept)])).v) { textOk = false; console.log('reject', a); }
  for (const g of ['zzzzqqq', '', '99999', 'banana split', 'x']) if ((await q1('select hxi_text_match($1, $2::jsonb) v', [g, JSON.stringify(c.sec.accept)])).v) { textStrict = false; console.log('false accept', g, c.sec.accept); }
}
ok('every accepted answer is recognised (case/spacing-insensitive)', textOk);
ok('garbage answers are never accepted', textStrict);
const tm = async (g, acc) => (await q1('select hxi_text_match($1, $2::jsonb) v', [g, JSON.stringify(acc)])).v;
ok('spelling tolerance: keybord → keyboard', await tm('keybord', ['keyboard']));
ok('spelling tolerance: programing langauges', await tm('programing langauges', ['programming languages']));
ok('numeric answers are exact: 13 ≠ 18', !(await tm('18', ['13'])) && !(await tm('1', ['11'])));
ok('short answers are exact: coin ≠ corn', !(await tm('corn', ['coin'])));

// ── 7. Start: countdown → world 1 automatically ──
ok('submit before start is closed', (await submit(squads[0].cap, 1, 0, { text: 'office' })).status === 'closed');
await host('config', { event_date: '12 Dec 2026', venue: 'Siruseri Campus', durations: { 1: 600 } });
let hs = await host('start');
ok('START → COUNTDOWN', hs.ev.phase === 'COUNTDOWN');
ok('late player auto-assigned to a squad at start', (await call('hx_state', { p_token: extra })).squad?.id > 0);
ok('start twice is rejected', (await host('start')).error === 'already_started');
await warp(11);
let s = await call('hx_state', { p_token: squads[0].cap });
ok('COUNTDOWN → WORLD_1 without host action', s.ev.phase === 'WORLD_1');
ok('intro window: play starts intro_secs after phase start', s.ev.play - s.ev.started === 8000 && s.ev.ends - s.ev.play === 600000);
ok('answers closed during the intro animation', (await submit(squads[0].cap, 1, 0, { text: ch(1, 0).sec.word })).status === 'closed');
await warp(9);

// ── 8. Semantic City ──
s = await call('hx_state', { p_token: squads[0].cap });
ok('first challenge served, answer key not exposed', s.world.ch.seq === 0 && !JSON.stringify(s).includes('"sec"') && !('word' in s.world.ch));
ok('teammate cannot submit', (await submit(squads[0].toks[1], 1, 0, { text: 'house' })).status === 'not_captain');
let r = await submit(squads[0].cap, 1, 0, { text: 'Xqzvkj' });
ok('unknown word → vocabulary message, no fake rank', r.status === 'unknown');
r = await submit(squads[0].cap, 1, 0, { text: '  HOUSE ' });
ok('guess normalised and ranked', r.status === 'wrong' && r.rank > 1 && r.word === 'house', JSON.stringify(r).slice(0, 80));
const expRank = (await q1("select rnk from hx_sem_ranks where sem = 0 and word = 'government'")).rnk;
r = await submit(squads[0].cap, 1, 0, { text: 'government' });
ok('rank matches the precomputed embedding rank', r.rank === expRank);
ok('guess history shared with teammates', (await call('hx_state', { p_token: squads[0].toks[2] })).world.ch.guesses.length === 2);
r = await submit(squads[0].cap, 1, 0, { text: 'Office' });
ok('rank 1 → correct, +100', r.status === 'correct' && r.state.world.score === 100 && r.state.world.seq === 1);
ok('next challenge loads automatically', r.state.world.ch.seq === 1 && r.state.world.ch.guesses.length === 0);
r = await submit(squads[0].cap, 1, 0, { text: 'office' });
ok('replayed submission cannot score twice', r.status === 'stale' && r.state.world.score === 100);
ok('FIRST DECODE achievement recorded once', (await q1("select count(*)::int n from hx_ach where key = 'FIRST_DECODE'")).n === 1);
r = await call('hx_skip', { p_token: squads[0].cap, p_world: 1, p_seq: 1 });
ok('skip → next challenge, zero points', r.status === 'skipped' && r.state.world.score === 100 && r.state.world.seq === 2 && r.state.world.skipped === 1);
ok('skipped challenge cannot be scored later', (await submit(squads[0].cap, 1, 1, { text: ch(1, 1).sec.word })).status === 'stale');
await call('hx_suggest', { p_token: squads[0].toks[1], p_text: 'try film' });
ok('teammate suggestion reaches the captain', (await call('hx_state', { p_token: squads[0].cap })).world.sug[0]?.t === 'try film');
const a1 = submit(squads[3].cap, 1, 0, { text: 'office' }), a2 = submit(squads[3].cap, 1, 0, { text: 'office' });
const [d1, d2] = await Promise.all([a1, a2]);
ok('double-tap submit scores once', [d1.status, d2.status].filter((x) => x === 'correct').length === 1 && (await q1('select score from hx_progress where squad_id = $1 and world = 1', [squads[3].id])).score === 100);

// ── 9. Captain recovery ──
ok('takeover blocked while captain is online', (await call('hx_set_captain', { p_token: squads[5].toks[1], p_target: (await call('hx_state', { p_token: squads[5].toks[1] })).me.id })).error === 'captain_online');
await db.query("update hx_players set last_seen = now() - interval '60 seconds' where token = $1", [squads[5].cap]);
const me5 = (await call('hx_state', { p_token: squads[5].toks[1] })).me.id;
r = await call('hx_set_captain', { p_token: squads[5].toks[1], p_target: me5 });
ok('teammate takes over when captain drops', r.me?.role === 'captain');
ok('new captain can submit', (await submit(squads[5].toks[1], 1, 0, { text: 'office' })).status === 'correct');

// ── 10. Pause / resume / extend ──
const before = (await call('hx_state', { p_token: squads[0].cap })).ev;
await host('pause');
ok('answers rejected while paused', (await submit(squads[0].cap, 1, 2, { text: ch(1, 2).sec.word })).status === 'paused');
await warp(120);  // two minutes pass while paused (warp moves every timestamp, incl. paused_at, 120s into the past)
hs = await host('resume');
ok('resume shifts the round end by the pause length', Math.abs(hs.ev.ends - (before.ends - 120000) - 120000) < 1500, `${hs.ev.ends - before.ends}`);
r = await submit(squads[0].cap, 1, 2, { text: ch(1, 2).sec.word });
const rec = (await q1('select rec_ms from hx_progress where squad_id = $1 and world = 1', [squads[0].id])).rec_ms;
ok('recorded time excludes the pause', r.status === 'correct' && rec < 30000, `rec=${rec}`);
hs = await host('extend', { secs: 60 });
ok('extend adds time for everyone', Math.abs(hs.ev.ends - before.ends - 60000) < 1500);

// ── 11. World 1 → 2 automatic; zero-score rule ──
await warp(700);
s = await call('hx_state', { p_token: squads[0].cap });
ok('WORLD_1 → WORLD_2 automatically at timer end', s.ev.phase === 'WORLD_2');
ok('late answer for the closed world is rejected', (await submit(squads[0].cap, 1, 3, { text: ch(1, 3).sec.word })).status === 'closed');
const log1 = (await q1('select duration_ms from hx_world_log where world = 1')).duration_ms;
ok('world log records actual duration incl. extension', log1 === 660000, String(log1));
let board = (await db.query('select * from hxi_board() order by rnk, squad_id')).rows;
const zero = board.find((b) => b.squad_id === squads[10].id);
ok('zero-point squad carries the whole world duration (plus the running world)', Number(zero.rec) === 660000 + 720000 && zero.total === 0, JSON.stringify(zero));
ok('no minimum score needed: zero-point squad enters world 2', (await call('hx_state', { p_token: squads[10].cap })).world.w === 2);
await warp(9);

// ── 12. Password Prison ──
s = await call('hx_state', { p_token: squads[0].cap });
ok('password rules delivered, solution withheld', s.world.ch.rules.length >= 4 && !JSON.stringify(s.world.ch).includes(ch(2, 0).sec.solution));
ok('wrong password rejected by server', (await submit(squads[0].cap, 2, 0, { text: 'password' })).status === 'wrong');
for (let i = 0; i < 5; i++) r = await submit(squads[0].cap, 2, i, { text: ch(2, i).sec.solution });
ok('five passwords → 500 pts', r.state.world.score === 500 && r.state.world.solved === 5);
ok('PASSWORD MASTERS + UNSTOPPABLE recognised', (await q1("select count(*)::int n from hx_ach where squad_id = $1 and key in ('PASSWORD_MASTERS','UNSTOPPABLE')", [squads[0].id])).n === 2);
ok('achievements add no points', (await q1('select coalesce(sum(points),0)::int p, (select sum(score)::int from hx_progress where squad_id = $1) s from hx_results where squad_id = $1', [squads[0].id])).p === 100 + 100 + 500);
ok('submitted password strings are not stored anywhere', (await q1("select count(*)::int n from hx_guesses where world = 2")).n === 0 && !JSON.stringify((await db.query('select * from hx_results')).rows).includes(ch(2, 0).sec.solution));

// tie-break: two squads solve the same count; the earlier last-accepted answer ranks higher
await submit(squads[20].cap, 2, 0, { text: ch(2, 0).sec.solution });
await warp(30);
await submit(squads[21].cap, 2, 0, { text: ch(2, 0).sec.solution });
board = (await db.query('select * from hxi_board() order by rnk, squad_id')).rows;
const b20 = board.find((b) => b.squad_id === squads[20].id), b21 = board.find((b) => b.squad_id === squads[21].id);
ok('tie on points → lower recorded time ranks higher', b20.total === b21.total && Number(b20.rec) < Number(b21.rec) && b20.rnk < b21.rnk);
const zs = board.filter((b) => b.total === 0);
ok('identical points and time → shared rank', zs.length > 5 && new Set(zs.map((b) => b.rnk)).size === 1);

// ── 13. Connection Island: attempts, groups, split clues ──
await warp(760); await call('hx_public'); await warp(9);
s = await call('hx_state', { p_token: squads[0].cap });
ok('WORLD_3 reached', s.ev.phase === 'WORLD_3' && s.world.w === 3);
ok('THE COMEBACK awarded at world end', (await q1("select count(*)::int n from hx_ach where key = 'COMEBACK'")).n >= 1);
let seq = 0;
for (; seq < bank.filter((c) => c.world === 3).length; seq++) {
  const c = ch(3, seq);
  if (c.kind === 'choice' && seq > 0) break;
  r = await submit(squads[0].cap, 3, seq, answerFor(c));
  if (r.status !== 'correct') { ok(`w3#${seq} accepted`, false, r.status); break; }
}
const cc = ch(3, seq);
r = await submit(squads[0].cap, 3, seq, wrongFor(cc));
ok('choice: first wrong answer allows another attempt', r.status === 'wrong' && r.state.world.ch.att === 1);
const scoreBefore = r.state.world.score;
r = await submit(squads[0].cap, 3, seq, wrongFor(cc));
ok('choice: attempts exhausted → challenge closed with zero points', r.status === 'failed' && r.state.world.seq === seq + 1 && r.state.world.score === scoreBefore);
const splitSeq = bank.find((c) => c.world === 3 && c.sec.clues).seq;
await call('hx_state', { p_token: squads[7].cap });
await db.query('update hx_progress set cur_seq = $2, attempts = 0 where squad_id = $1 and world = 3', [squads[7].id, splitSeq]);
const views = await Promise.all(squads[7].toks.map((t) => call('hx_state', { p_token: t })));
const dealt = views.map((v) => v.world.ch.clues.mine.map((m) => m.i));
ok('split clues: each of four phones gets a different clue', dealt.every((d) => d.length === 1) && new Set(dealt.flat()).size === 4, JSON.stringify(dealt));
ok('split clues never appear in the public payload of others', !JSON.stringify(views[0].world.ch).includes(ch(3, splitSeq).sec.clues[1]));
await db.query("update hx_players set last_seen = now() - interval '90 seconds' where token = any($1::uuid[])", [squads[7].toks.slice(2)]);
const v2 = await Promise.all(squads[7].toks.slice(0, 2).map((t) => call('hx_state', { p_token: t })));
ok('split clues: dropped teammates’ clues move to connected ones', v2.flatMap((v) => v.world.ch.clues.mine).length === 4);
const gSeq = bank.find((c) => c.world === 3 && c.kind === 'group').seq;
await call('hx_state', { p_token: squads[8].cap });
await db.query('update hx_progress set cur_seq = $2, attempts = 0 where squad_id = $1 and world = 3', [squads[8].id, gSeq]);
const gg = ch(3, gSeq).sec.groups;
ok('group puzzle: wrong split rejected', (await submit(squads[8].cap, 3, gSeq, { groups: [[...gg[0].slice(1), gg[1][0]], [gg[0][0], ...gg[1].slice(1)]] })).status === 'wrong');
ok('group puzzle: correct split accepted in any order', (await submit(squads[8].cap, 3, gSeq, { groups: [[...gg[1]].reverse(), gg[0]] })).status === 'correct');

// ── 14. Paradox District: whole bank answerable in sequence ──
await warp(500); await call('hx_public'); await warp(9);
let allOk = true;
const w4 = bank.filter((c) => c.world === 4);
for (const c of w4) {
  r = await call('hx_submit', { p_token: squads[0].cap, p_world: 4, p_seq: c.seq, p_answer: answerFor(c) });
  if (r.status === 'slow') { await sleep(260); r = await call('hx_submit', { p_token: squads[0].cap, p_world: 4, p_seq: c.seq, p_answer: answerFor(c) }); }
  if (r.status !== 'correct') { allOk = false; console.log('w4', c.seq, r.status); }
}
ok(`all ${w4.length} Paradox District challenges accept their verified answer`, allOk);
r = await call('hx_state', { p_token: squads[0].cap });
ok('bank exhaustion handled gracefully', r.world.exhausted === true && r.world.score === w4.length * 25);
ok('rate limit: instant resubmission is throttled', (await call('hx_submit', { p_token: squads[9].cap, p_world: 4, p_seq: 0, p_answer: { text: 'x' } }), (await call('hx_submit', { p_token: squads[9].cap, p_world: 4, p_seq: 0, p_answer: { text: 'y' } })).status === 'slow'));

// ── 15. Final Vault ──
await warp(620); await call('hx_public'); await warp(9);
s = await call('hx_state', { p_token: squads[0].cap });
ok('WORLD_5: five locks of five different types', s.world.locks.length === 5 && new Set(s.world.locks.map((l) => l.lock)).size === 5);
ok('leaderboard blackout during the final world', s.ev.lb === false && s.rank === undefined);
r = await submit(squads[0].cap, 5, 3, answerFor(ch(5, 3)));
ok('locks can be solved in any order, 50 pts each', r.status === 'correct' && r.state.world.score === 50 && r.state.world.locks[3].st === 'solved');
ok('a solved lock cannot be solved again', (await submit(squads[0].cap, 5, 3, answerFor(ch(5, 3)))).status === 'stale');
for (const i of [0, 1, 2, 4]) r = await submit(squads[0].cap, 5, i, answerFor(ch(5, i)));
ok('all five locks → vault opens, next vault appears', r.state.world.vaults === 1 && r.state.world.vault === 2 && r.state.world.locks.every((l) => l.st === 'open') && r.state.world.score === 250);
ok('VAULT BREAKERS recognised', (await q1("select count(*)::int n from hx_ach where key = 'VAULT_BREAKERS' and squad_id = $1", [squads[0].id])).n === 1);
await call('hx_skip', { p_token: squads[4].cap, p_world: 5, p_seq: 0 });
for (const i of [1, 2, 3, 4]) r = await submit(squads[4].cap, 5, i, answerFor(ch(5, i)));
ok('partial vault (one lock skipped): points kept, moves on, not counted as opened', r.state.world.score === 200 && r.state.world.vaults === 0 && r.state.world.vault === 2);
const d5 = await call('hx_display', { p_key: dkey });
ok('projector: no rankings during blackout, no secrets', !d5.board && d5.world.progress === null && !JSON.stringify(d5).includes('"sec"') && !JSON.stringify(d5).includes('accept'));

// ── 16. Results, reveal, replay ──
const reveal = (el) => db.query("update hx_event set reveal_at = now() - $1::interval, phase_ends = now() + interval '100 seconds'", [`${el} seconds`]);
await db.query("update hx_event set phase_ends = now() - interval '2 seconds'");
s = await call('hx_state', { p_token: squads[0].cap });
ok('WORLD_5 → RESULTS automatically, results finalised', s.ev.phase === 'RESULTS' && (await q1('select finalized from hx_event')).finalized);
ok('scoring closed after the final world', (await submit(squads[0].cap, 5, 5, answerFor(ch(5, 5)))).status === 'closed');
ok('leaderboard hidden before the reveal', !s.final && s.rank === undefined);
const totals0 = JSON.stringify((await db.query('select * from hxi_board() order by squad_id')).rows);
await db.query('update hx_event set phase_ends = now()');
s = await call('hx_state', { p_token: squads[0].cap });
ok('RESULTS → WINNER_REVEAL, podium initially empty', s.ev.phase === 'WINNER_REVEAL' && s.final.podium.length === 0 && s.final.board === null);
await reveal(7); s = await call('hx_state', { p_token: squads[0].cap });
ok('reveal: third place first', s.final.podium.length === 1 && s.final.podium[0].place === 3);
await reveal(15); s = await call('hx_state', { p_token: squads[0].cap });
ok('reveal: then second place', s.final.podium.length === 2);
await reveal(25); s = await call('hx_state', { p_token: squads[0].cap });
ok('reveal: champions last', s.final.podium.length === 3 && s.final.podium.find((p) => p.place === 1).squad === squads[0].id);
ok('podium entry has members, points, time, badges', (() => { const c = s.final.podium.find((p) => p.place === 1); return c.members.length === 4 && c.total > 0 && c.rec > 0 && c.badges.includes('VAULT_BREAKERS'); })());
await reveal(37); s = await call('hx_state', { p_token: squads[11].cap });
ok('full leaderboard after the reveal, with own entry', s.final.board.length === 41 && s.mine.squad === squads[11].id);
hs = await host('replay');
s = await call('hx_state', { p_token: squads[0].cap });
ok('replay restarts the reveal', s.final.podium.length === 0);
ok('replay does not alter any score', JSON.stringify((await db.query('select * from hxi_board() order by squad_id')).rows) === totals0);
const exp = await host('export');
ok('host CSV export data complete', exp.rows.length === 41 && exp.rows[0].rank === 1 && exp.rows[0].members.includes('captain'));
const sums = (await db.query(`select p.squad_id, sum(p.score)::int s, (select coalesce(sum(points),0)::int from hx_results r where r.squad_id = p.squad_id and r.world > 0) pts
  from hx_progress p where p.world > 0 group by p.squad_id`)).rows;
ok('score integrity: every squad total equals the sum of its accepted answers', sums.every((x) => x.s === x.pts));
ok('no challenge was ever resolved twice', (await q1('select count(*)::int n from (select squad_id, world, seq from hx_results group by 1,2,3 having count(*) > 1) q')).n === 0);
await warp(130); s = await call('hx_state', { p_token: squads[0].cap });
ok('event completes', s.ev.phase === 'COMPLETED');

// ── 17. Host recovery & reset ──
ok('reset requires confirmation', (await host('reset', {})).error === 'confirm_required');
hs = await host('reset', { confirm: 'RESET' });
ok('reset returns to lobby and keeps squads', hs.ev.phase === 'LOBBY' && hs.squads.length >= 40 && hs.squads.every((x) => x.total === 0));
hs = await host('practice');
ok('practice mode starts', hs.ev.phase === 'PRACTICE');
await warp(4);
r = await submit(squads[0].cap, 0, 0, { text: 'hexa' });
ok('practice answers work but score nothing', r.status === 'correct' && r.state.world.score === 0);
await warp(130);
hs = await host();
ok('practice ends back in the lobby with nothing carried over', hs.ev.phase === 'LOBBY' && (await q1('select count(*)::int n from hx_progress')).n === 0);

// ── 18. Closeness scoring in Semantic City ──
await host('start'); await warp(11); await call('hx_public'); await warp(9);
const sA = squads[12], sB = squads[13], sC = squads[14];
for (const q of [sA, sB, sC]) await call('hx_state', { p_token: q.cap });
const near = (await db.query('select word, rnk from hx_sem_ranks where sem = 0 and rnk in (5, 50, 500, 2500) order by rnk')).rows;
r = await submit(sA.cap, 1, 0, { text: near[1].word });
ok('state shows partial points on offer for the closest guess', r.state.world.ch.partial === 30 && r.state.world.ch.full === 100, JSON.stringify([r.state.world.ch.partial, r.state.world.ch.full]));
r = await call('hx_skip', { p_token: sA.cap, p_world: 1, p_seq: 0 });
ok('skip before 10 guesses banks nothing (no farming)', r.state.world.score === 0);
const filler = (await db.query('select word from hx_sem_ranks where sem = 1 and rnk between 1500 and 1509 order by rnk')).rows.map((x) => x.word);
for (const wd of filler) await submit(sA.cap, 1, 1, { text: wd });
const top10 = (await q1('select word from hx_sem_ranks where sem = 1 and rnk = 7')).word;
await submit(sA.cap, 1, 1, { text: top10 });
r = await call('hx_skip', { p_token: sA.cap, p_world: 1, p_seq: 1 });
ok('skip after 10+ guesses banks the tier for the closest guess (top 10 → 60)', r.state.world.score === 60 && r.state.world.seq === 2, String(r.state.world.score));
await submit(sB.cap, 1, 0, { text: near[2].word });
await submit(sC.cap, 1, 0, { text: near[3].word });
await db.query("update hx_event set phase_ends = now() - interval '1 second'"); await call('hx_public');
const sc = async (q) => (await q1('select score, rec_ms from hx_progress where squad_id = $1 and world = 1', [q.id]));
ok('word in play at the bell banks its tier (top 1000 → 10)', (await sc(sB)).score === 10 && (await sc(sB)).rec_ms > 0, JSON.stringify(await sc(sB)));
ok('a far guess (beyond 1000) banks nothing', (await sc(sC)).score === 0);
ok('partial credit keeps totals equal to recorded results', (await q1('select (select coalesce(sum(points),0)::int from hx_results where world = 1) a, (select sum(score)::int from hx_progress where world = 1) b')).a === (await q1('select sum(score)::int b from hx_progress where world = 1')).b);

// ── 19. Password Prison: rule wording is dealt across the squad ──
await warp(9);
await Promise.all(squads[15].toks.map((t) => call('hx_state', { p_token: t })));  // everyone checks in
const pv = await Promise.all(squads[15].toks.map((t) => call('hx_state', { p_token: t })));
const nRules = pv[0].world.ch.rules.length; const held = pv.map((v) => v.world.ch.mine);
ok('every hidden rule is held by exactly one of four phones', held.flat().sort((a, b) => a - b).join() === Array.from({ length: nRules - 1 }, (_, i) => i).join(), JSON.stringify(held));
ok('no phone holds every rule when four are connected', held.every((h) => h.length < nRules - 1));
await db.query("update hx_players set last_seen = now() - interval '90 seconds' where token = any($1::uuid[])", [squads[15].toks.slice(1)]);
ok('a lone connected player holds all rules', (await call('hx_state', { p_token: squads[15].cap })).world.ch.mine.length === nRules - 1);

// ── 20. Events: create, archive, delete ──
let evs = await host('events');
ok('events list shows the live event', evs.active === true && evs.current.players > 0);
evs = await host('end_event');
ok('ending an event archives it and clears the arena', evs.active === false && evs.archive.length === 1 && evs.archive[0].squads >= 40 && evs.current.players === 0);
ok('registration is closed with no live event', (await call('hx_register', { p_name: 'Too Early' })).error === 'no_event');
ok('create event needs a name', (await host('create_event', { event_name: ' ' })).error === 'bad_name');
evs = await host('create_event', { event_name: 'NEXUS 2026', event_date: '5 Dec 2026', venue: 'Siruseri' });
ok('create event opens a fresh lobby with its details', evs.active && evs.current.name === 'NEXUS 2026' && evs.current.phase === 'LOBBY' && evs.current.players === 0);
ok('registration works for the new event', !!(await call('hx_register', { p_name: 'New Player' })).token);
const arch = await host('event_results', { id: evs.archive[0].id });
ok('archived results can be reopened', arch.rows.length >= 40 && arch.name === 'HEXAVERSE');
evs = await host('create_event', { event_name: 'Second Event' });
ok('creating another event archives the running one', evs.archive.length === 2 && evs.current.name === 'Second Event');
evs = await host('delete_event', { id: evs.archive[0].id });
ok('an archived event can be deleted', evs.archive.length === 1);

console.log(results.join('\n'));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
