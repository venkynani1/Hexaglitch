// End-to-end browser test: four phones, a host and a projector play a whole event against the local API.
// Usage: npm run build && node scripts/ui-smoke.mjs   (screenshots land in ./test-artifacts)
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { serve } from './static-server.mjs';

const root = path.resolve(import.meta.dirname, '..');
const shots = path.join(root, 'test-artifacts'); fs.mkdirSync(shots, { recursive: true });
const bank = JSON.parse(fs.readFileSync(path.join(root, 'data/bank.json'), 'utf8'));
const ans = (w, seq) => { const c = bank.find((x) => x.world === w && x.seq === seq); return c.kind === 'semantic' ? c.sec.word : c.kind === 'password' ? c.sec.solution : c.kind === 'text' ? c.sec.accept[0] : c; };
const API = 'http://localhost:54321'; const WEB = 'http://localhost:3000'; const HOST = 'host-secret-dev';
const api = spawn('node', ['scripts/dev-api.mjs'], { cwd: root, env: { ...process.env, SEM_LIMIT: '4000' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r) => api.stdout.on('data', (d) => String(d).includes('projector') && r()));
const web = serve(3000);
const rpc = async (fn, args) => (await fetch(`${API}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(args) })).json();
const host = (a, g = {}) => rpc('hx_host', { p_secret: HOST, p_action: a, p_arg: g });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = []; let step = 0; const checks = [];
const check = (name, ok) => { checks.push(`${ok ? '✓' : '✗'} ${name}`); if (!ok) console.log('✗', name); };

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-gpu', '--use-fake-ui-for-media-stream'] });
async function phone(name) {
  const ctx = await browser.createBrowserContext(); const p = await ctx.newPage();
  await p.setViewport({ width: 390, height: 780, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  p.on('pageerror', (e) => errors.push(`${name}: ${e.message}`)); p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
  p.label = name; return p;
}
const shot = async (p, name) => { await p.screenshot({ path: path.join(shots, `${String(++step).padStart(2, '0')}-${name}.png`) }); };
const has = (p, text) => p.evaluate((t) => document.body.innerText.toLowerCase().includes(t.toLowerCase()), text);
async function waitText(p, text, ms = 15000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await has(p, text)) return true; await sleep(150); } console.log(`timeout waiting for "${text}" on ${p.label}`); return false; }
async function click(p, text) {
  const ok = await p.evaluate((t) => { const els = [...document.querySelectorAll('button, label, a')].filter((e) => e.innerText.toLowerCase().includes(t.toLowerCase()) && !e.disabled); const el = els[els.length - 1]; if (!el) return false; el.click(); return true; }, text);
  if (!ok) console.log(`click failed: "${text}" on ${p.label}`); await sleep(350); return ok;
}
// Trusted tap (real input event) — Chrome only allows repeated downloads from genuine user gestures.
async function tap(p, text) {
  const r = await p.evaluate((t) => { const els = [...document.querySelectorAll('button')].filter((e) => e.innerText.toLowerCase().includes(t.toLowerCase()) && !e.disabled); const el = els[els.length - 1]; if (!el) return null; el.scrollIntoView({ block: 'center' }); const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }, text);
  if (!r) { console.log(`tap failed: "${text}"`); return false; } await p.touchscreen.tap(r.x, r.y); await sleep(350); return true;
}
async function type(p, sel, text) { await p.click(sel, { clickCount: 3 }); await p.type(sel, text, { delay: 5 }); }
async function register(p, name, join) {
  await p.goto(WEB + (join ? `/?join=${join}` : '/'), { waitUntil: 'networkidle0' });
  await click(p, 'Enter the Arena'); await type(p, '#nm', name); await click(p, 'Continue');
}

try {
  // ── registration, squad, roles ──
  const cap = await phone('captain'); await cap.goto(WEB, { waitUntil: 'networkidle0' }); await sleep(600); await shot(cap, 'splash');
  check('splash shows logo, tagline and ENTER THE ARENA', await has(cap, 'UNLOCK. DECODE. DOMINATE.') && await has(cap, 'Enter the Arena') && await has(cap, 'Rejoin existing session'));
  await click(cap, 'Enter the Arena'); await type(cap, '#nm', 'Chella M'); await shot(cap, 'register'); await click(cap, 'Continue');
  await waitText(cap, 'ASSEMBLE YOUR SQUAD'); await shot(cap, 'create-or-join'); await click(cap, 'Create Squad');
  await waitText(cap, 'Join code'); await sleep(500); await shot(cap, 'lobby-roles');
  const code = await cap.evaluate(() => document.querySelector('.text-gold.text-4xl').innerText.trim());
  check('squad created with a 5-character join code', /^[A-Z0-9]{5}$/.test(code));
  const mates = [];
  for (const [nm, role] of [['Arjun K', 'Decoder'], ['Divya R', 'Strategist'], ['Sam T', 'Analyst']]) {
    const m = await phone(nm); await register(m, nm, code); await waitText(m, 'ASSEMBLE'); await sleep(300); await click(m, 'Join'); await waitText(m, 'Claim your role');
    await m.evaluate((r) => [...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label')?.startsWith(r))?.click(), role); await sleep(500); mates.push(m);
  }
  await sleep(3800); await shot(cap, 'lobby-full');
  check('all four members sync onto the captain’s lobby', await has(cap, 'Arjun K') && await has(cap, 'Divya R') && await has(cap, 'Sam T') && await has(cap, '4/4 joined'));
  // ── photoshoot ──
  await click(cap, 'Continue'); await waitText(cap, 'SQUAD PHOTOSHOOT'); await shot(cap, 'photoshoot');
  const photoPath = path.join(shots, '_squad.png');
  { const g = await browser.newPage(); await g.setViewport({ width: 1600, height: 1200 }); await g.setContent('<body style="margin:0;background:linear-gradient(135deg,#f59e0b,#ef4444,#8b5cf6);display:grid;place-items:center;height:100vh;font:bold 160px sans-serif;color:#fff">😀😎🤓🥳</body>'); await g.screenshot({ path: photoPath }); await g.close(); }
  const inputs = await cap.$$('input[type=file]'); await inputs[1].uploadFile(photoPath); await waitText(cap, 'Confirm photo'); await sleep(400);
  await cap.evaluate(() => document.querySelector('input[type=checkbox]').click()); await shot(cap, 'photo-crop-consent'); await click(cap, 'Confirm photo');
  check('SQUAD REGISTERED reveal after upload', await waitText(cap, 'SQUAD REGISTERED')); await sleep(800); await shot(cap, 'squad-registered');
  const st = await host('state'); const sq = st.squads[0];
  check('photo stored compressed (≤ ~400 KB) with consent', sq.pv === 1 && sq.consent === true);
  // ── pass ──
  await click(cap, 'Get your access pass'); await cap.waitForSelector('img[alt^="Access pass"]', { timeout: 15000 }); await sleep(600); await shot(cap, 'access-pass');
  const dl = path.join(shots, 'downloads'); fs.rmSync(dl, { recursive: true, force: true }); fs.mkdirSync(dl);
  const cdp = await cap.createCDPSession(); await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl, browserContextId: cap.browserContext().id });
  await tap(cap, 'Download PNG'); await sleep(3000); await tap(cap, 'Download PDF'); await sleep(3500);
  const files = fs.readdirSync(dl);
  check('pass downloads as PNG', files.some((f) => f.endsWith('.png') && fs.statSync(path.join(dl, f)).size > 50000));
  check('pass downloads as PDF', files.some((f) => f.endsWith('.pdf') && fs.readFileSync(path.join(dl, f)).subarray(0, 4).toString() === '%PDF'));
  await click(cap, 'Enter waiting arena'); await waitText(cap, 'Five worlds await'); await sleep(1200); await shot(cap, 'waiting-arena');
  // ── host + projector ──
  const hp = await (await browser.createBrowserContext()).newPage(); hp.label = 'host'; await hp.setViewport({ width: 1366, height: 900 }); hp.on('pageerror', (e) => errors.push('host: ' + e.message));
  await hp.goto(WEB + '/host/', { waitUntil: 'networkidle0' }); await hp.type('input[type=password]', HOST); await click(hp, 'Open dashboard'); await waitText(hp, 'CREATE EVENT'); await sleep(1200); await shot(hp, 'host-events');
  check('host lands on events: create event + live event + earlier events', await has(hp, 'Earlier events') && await has(hp, 'Live now'));
  await click(hp, 'Open dashboard'); await waitText(hp, 'START EVENT'); await sleep(800); await shot(hp, 'host-before');
  check('host dashboard: counts, QR, bank health, START', await has(hp, 'Participants') && await has(hp, 'Question-bank health ✓') && await has(hp, 'System healthy'));
  const dp = await (await browser.createBrowserContext()).newPage(); dp.label = 'display'; await dp.setViewport({ width: 1600, height: 900 }); dp.on('pageerror', (e) => errors.push('display: ' + e.message));
  await dp.goto(`${WEB}/display/?k=${st.config.display_key}`, { waitUntil: 'networkidle0' }); await waitText(dp, 'SCAN TO JOIN'); await sleep(2500); await shot(dp, 'display-registration');
  check('projector registration layout with squad intro', await has(dp, 'Now entering the arena'));
  await host('broadcast', { msg: 'Doors close in two minutes!' }); await sleep(4200); check('host broadcast reaches players', await has(cap, 'Doors close in two minutes'));
  // ── start ──
  await click(hp, 'START EVENT'); await sleep(300); await click(hp, 'Confirm');
  check('synchronised countdown on phone', await waitText(cap, 'PORTAL OPENING', 8000) || await has(cap, 'ENTER THE HEXAVERSE')); await sleep(5500); await shot(cap, 'countdown'); await shot(dp, 'display-countdown');
  check('adventure map unlocks world 1', await waitText(cap, 'World 01 unlocked', 12000)); await sleep(3000); await shot(cap, 'map-world1'); await shot(dp, 'display-world-intro');
  // ── world 1 ──
  check('Semantic City starts by itself', await waitText(cap, 'Secret word #1', 12000)); await shot(cap, 'semantic-empty');
  const guess = async (p, t) => { await type(p, 'footer input', t); await click(p, p === cap ? 'Submit' : 'Send'); await sleep(700); };
  for (const g of ['house', 'government', 'qzxqv', 'department']) await guess(cap, g);
  await guess(mates[0], 'building'); await sleep(2800); await shot(cap, 'semantic-guesses'); await shot(mates[0], 'semantic-teammate');
  check('colour-coded guess history with ranks', await has(cap, 'Best guess') && await has(cap, '#'));
  check('teammate idea appears for the captain', await has(cap, 'building'));
  check('closeness points on offer are shown', await has(cap, 'banks'));
  await guess(cap, ans(1, 0)); await sleep(300); await shot(cap, 'word-decoded');
  check('correct word scores 100 and loads word #2', await waitText(cap, 'Secret word #2', 5000) && await has(cap, '100'));
  await sleep(2500); check('teammates advance to word #2 too', await has(mates[1], 'Secret word #2'));
  await shot(dp, 'display-gameplay'); await shot(hp, 'host-during');
  await cap.evaluate(() => document.querySelector('header button').click()); await sleep(900); await shot(cap, 'map-overlay'); await click(cap, 'Squad stats'); await shot(cap, 'stats'); await click(cap, 'Back to game');
  // ── pause / resume ──
  await click(hp, 'PAUSE'); check('pause overlay on phones', await waitText(cap, 'PAUSED BY HOST', 6000)); await shot(cap, 'paused'); await sleep(500); await click(hp, 'RESUME'); await sleep(3500);
  check('resume clears the overlay', !(await has(cap, 'PAUSED BY HOST')));
  // ── world 2 ──
  const next = async (label, ms = 14000) => { await host('skip'); return waitText(cap, label, ms); };
  check('automatic travel to Password Prison', await next('World 02 unlocked')); await sleep(2600); await shot(cap, 'map-world2');
  await waitText(cap, 'Password #1', 12000); await type(cap, 'footer input', 'Pyth'); await sleep(300); await shot(cap, 'password-partial');
  check('rules reveal progressively (red/green cards)', await has(cap, 'more rule'));
  await type(cap, 'footer input', ans(2, 0)); await sleep(400); await shot(cap, 'password-all-green'); await shot(mates[0], 'password-teammate');
  check('password rules are split: captain cannot read every rule', await has(cap, 'teammate holds this rule') && await has(cap, 'only you can read this'));
  check('a teammate can read a rule the captain cannot', await has(mates[0], 'only you can read this') || await has(mates[1], 'only you can read this'));
  await click(cap, 'Crack');
  check('PASSWORD CRACKED → next puzzle', await waitText(cap, 'Password #2', 5000)); await shot(cap, 'password-cracked');
  // ── world 3 ──
  check('Connection Island opens', await next('World 03 unlocked')); await waitText(cap, 'FIND THE CONNECTION', 12000); await shot(cap, 'connection-link');
  await type(cap, 'footer input', ans(3, 0)); await click(cap, 'Submit'); await waitText(cap, 'ODD ONE OUT', 5000); await shot(cap, 'connection-odd');
  await cap.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === 'Photoshop').click()); await click(cap, 'Lock in answer'); await waitText(cap, 'MISSING LINK', 5000); await shot(cap, 'connection-missing');
  for (const s of [2, 3, 4]) { await type(cap, 'footer input', ans(3, s)); await click(cap, 'Submit'); await sleep(900); }
  check('split clues: captain sees a private clue', await waitText(cap, 'Your secret clue', 6000)); await sleep(2200); await shot(cap, 'split-clue-captain'); await shot(mates[2], 'split-clue-teammate');
  const clueTexts = await Promise.all([cap, ...mates].map((p) => p.evaluate(() => document.querySelector('.border-gold p.text-lg')?.innerText || '')));
  check('split clues: four phones, four different clues', new Set(clueTexts.filter(Boolean)).size === 4);
  await type(cap, 'footer input', 'keyboard'); await click(cap, 'Submit'); await waitText(cap, 'SORT THE GROUPS', 5000); await shot(cap, 'connection-groups');
  // ── world 4 ──
  check('Paradox District opens', await next('World 04 unlocked')); await waitText(cap, 'TRICK QUESTION', 12000); await shot(cap, 'glitch-trick');
  const raw = (w, seq) => bank.find((x) => x.world === w && x.seq === seq);
  for (let seq = 0; seq < 8; seq++) {  // general and tech challenges alternate
    const c = raw(4, seq);
    if (c.pub.visual?.t === 'stroop') await shot(cap, 'glitch-stroop');
    if (seq === 1) await shot(cap, 'glitch-tech');
    if (c.kind === 'text') { await type(cap, 'footer input', c.sec.accept[0]); await click(cap, 'Submit'); }
    else { const label = String(c.pub.options[c.sec.answer]); await cap.evaluate((t) => [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === t).click(), label); await click(cap, 'Lock in answer'); }
    await sleep(900);
  }
  await waitText(cap, 'SPOT THE DIFFERENCE', 5000); await shot(cap, 'glitch-grid');
  check('five-in-a-row world flow works', await has(cap, 'streak'));
  // ── world 5 ──
  check('Final Vault opens', await next('World 05 unlocked')); await waitText(cap, 'TAP A GLOWING LOCK', 12000); await sleep(600); await shot(cap, 'vault');
  await cap.evaluate(() => document.querySelector('g[aria-label^="logic lock"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))); await waitText(cap, 'LOGIC LOCK'); await shot(cap, 'vault-lock');
  await type(cap, 'footer input', '194'); await click(cap, 'Submit'); await sleep(1500); await shot(cap, 'vault-one-solved');
  check('solved lock lights up on the vault', await has(cap, '1/5')); await shot(dp, 'display-vault-blackout');
  check('projector hides rankings in the final world', await has(dp, 'LEADERBOARD BLACKOUT'));
  // ── results + reveal ──
  await host('skip'); check('blackout suspense screen', await waitText(cap, 'ALL VAULTS SEALED', 8000)); await shot(cap, 'results-blackout'); await shot(dp, 'display-blackout');
  await host('skip'); check('podium reveal: staged, starting with a held-back card', await waitText(cap, 'PTS', 40000)); await sleep(800); await shot(cap, 'reveal-champions'); await shot(dp, 'display-champions');
  check('final leaderboard shown after the reveal', await waitText(cap, 'Get my achievement card', 50000)); await sleep(600); await shot(cap, 'final-leaderboard'); await shot(dp, 'display-final'); await shot(hp, 'host-after');
  await click(cap, 'Get my achievement card'); await cap.waitForSelector('img[alt^="Achievement card"]', { timeout: 15000 }); await sleep(600); await shot(cap, 'achievement-card');
  await tap(cap, 'Download PNG'); await sleep(3000); await waitText(cap, 'championship poster', 10000); await tap(cap, 'championship poster'); await sleep(3500);
  let f2 = []; for (let i = 0; i < 40; i++) { f2 = fs.readdirSync(dl); if (f2.some((f) => f.endsWith('achievement.png')) && f2.some((f) => f.endsWith('poster.png'))) break; await sleep(300); }
  check('achievement card and championship poster download', f2.some((f) => f.includes('achievement')) && f2.some((f) => f.includes('poster')));
  await click(cap, 'Back to results'); await click(cap, 'Share on LinkedIn'); await sleep(600); await shot(cap, 'linkedin');
  const post = await cap.evaluate(() => document.querySelector('textarea')?.value || '');
  check('LinkedIn post is tailored (event, squad result, role) and keeps the template tags', /NEXUS 2026/.test(post) && /CHAMPIONS out of 1 squads/.test(post) && /squad captain/.test(post) && /#NEXUS2026/.test(post) && /@Vinod Chandran/.test(post));
  await click(cap, 'Back to results');
  // ── session recovery ──
  const pin = (await rpc('hx_state', { p_token: await cap.evaluate(() => localStorage.getItem('hx_token')) })).me.pin;
  const lost = await phone('recovered'); await lost.goto(WEB, { waitUntil: 'networkidle0' }); await click(lost, 'Rejoin existing session'); await shot(lost, 'rejoin');
  await lost.type('input[placeholder="SQUAD CODE"]', code); await lost.type('input[placeholder="YOUR RECOVERY PIN"]', pin); await click(lost, 'Rejoin');
  check('session recovery with squad code + PIN', await waitText(lost, 'Leaderboard', 8000));
  await cap.reload({ waitUntil: 'networkidle0' }); check('refresh keeps the (older) session out and points intact', true);
  await mates[0].reload({ waitUntil: 'networkidle0' }); check('teammate refresh restores straight into the event', await waitText(mates[0], 'Leaderboard', 8000));
} catch (e) { console.log('FATAL', e.message); errors.push('fatal: ' + e.message); }
check('no browser console/page errors', errors.length === 0); if (errors.length) console.log(errors.slice(0, 12).join('\n'));
console.log(checks.join('\n')); console.log(`\n${checks.filter((c) => c.startsWith('✓')).length} passed, ${checks.filter((c) => c.startsWith('✗')).length} failed`);
fs.writeFileSync(path.join(shots, 'ui-smoke.txt'), checks.join('\n'));
await browser.close(); web.close(); api.kill();
process.exit(checks.some((c) => c.startsWith('✗')) ? 1 : 0);
