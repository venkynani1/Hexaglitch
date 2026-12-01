'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { WORLDS, fmtClock, ordinal, timeLeft, useServerNow, type Challenge, type State } from '@/lib/game';
import { checkAll, checkRule, visibleCount, type Rule } from '@/lib/pw';
import { sfx } from '@/lib/sfx';
import { Figure, VaultArt } from './Art';

type Act = (fn: string, args?: Record<string, unknown>) => Promise<any>;
type Fb = { k: number; type: 'ok' | 'bad' | 'info'; text: string; sub?: string };
type Submit = (seq: number, answer: Record<string, unknown>) => Promise<any>;

const INKS: Record<string, [string, string]> = { red: ['#F43F5E', '▲'], blue: ['#3B82F6', '●'], green: ['#22C55E', '■'], yellow: ['#FACC15', '◆'] };
const OK_TEXT: Record<string, string> = { semantic: 'WORD DECODED', password: 'PASSWORD CRACKED', text: 'CORRECT', choice: 'CORRECT', group: 'CORRECT' };

// ───────────── shell: TOP world/timer/score · CENTRE puzzle · BOTTOM controls ─────────────
export function GameScreen({ state, act, offset, slow, onMap }: { state: State; act: Act; offset: number; slow: boolean; onMap: () => void }) {
  const world = state.world!; const w = world.w; const th = WORLDS[w]; const ev = state.ev;
  const captain = state.me.role === 'captain';
  const now = useServerNow(offset); const left = timeLeft(ev, now); const final60 = w === 5 && left <= 60000 && left > 0;
  const [fb, setFb] = useState<Fb | null>(null); const [shake, setShake] = useState(0); const [busy, setBusy] = useState(false);
  const flash = (type: Fb['type'], text: string, sub?: string) => setFb({ k: Date.now(), type, text, sub });
  const prev = useRef({ w, solved: world.solved, skipped: world.skipped, failed: world.failed, vaults: world.vaults ?? 0, kind: world.ch?.kind ?? 'text' });

  // Everyone on the squad sees the same celebration, driven by the authoritative state.
  useEffect(() => {
    const p = prev.current;
    if (p.w === w) {
      if ((world.vaults ?? 0) > p.vaults) { flash('ok', 'VAULT OPENED', 'Next vault incoming'); sfx.big(); }
      else if (world.solved > p.solved) { flash('ok', w === 5 ? 'LOCK CRACKED' : OK_TEXT[p.kind] || 'CORRECT', `+${ev.points[String(w)] ?? 0}${world.streak >= 3 ? ` · ${world.streak} streak 🔥` : ''}`); sfx.ok(); }
      else if (world.failed > p.failed) { flash('bad', 'OUT OF ATTEMPTS', 'Next challenge'); sfx.bad(); }
      else if (world.skipped > p.skipped) flash('info', 'SKIPPED', '0 points');
    }
    prev.current = { w, solved: world.solved, skipped: world.skipped, failed: world.failed, vaults: world.vaults ?? 0, kind: world.ch?.kind ?? p.kind };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, world.solved, world.skipped, world.failed, world.vaults, world.ch?.seq]);

  const submit: Submit = async (seq, answer) => {
    if (busy) return; setBusy(true);
    try {
      let r = await act('hx_submit', { p_world: w, p_seq: seq, p_answer: answer });
      if (r.status === 'slow') { await new Promise((x) => setTimeout(x, 320)); r = await act('hx_submit', { p_world: w, p_seq: seq, p_answer: answer }); }
      if (r.status === 'wrong') { setShake(Date.now()); sfx.bad(); if (r.rank == null) flash('bad', 'NOT QUITE', 'Try again'); }
      else if (r.status === 'unknown') flash('info', 'NOT IN THE VOCABULARY', `“${r.word}” — try another word`);
      else if (r.status === 'closed') flash('info', 'ROUND CLOSED');
      else if (r.status === 'paused') flash('info', 'PAUSED BY HOST');
      else if (r.status === 'not_captain') flash('info', 'ONLY THE CAPTAIN SUBMITS');
      return r;
    } catch { flash('bad', 'CONNECTION LOST', 'Your answer was not sent — try again'); }
    finally { setBusy(false); }
  };
  const skip = async (seq: number) => { if (busy) return; setBusy(true); try { await act('hx_skip', { p_world: w, p_seq: seq }); } catch { flash('bad', 'CONNECTION LOST'); } setBusy(false); };
  const suggest = async (t: string) => { try { await act('hx_suggest', { p_text: t }); flash('info', 'SENT TO CAPTAIN'); } catch {} };

  const common = { captain, submit, skip, suggest, busy, sug: world.sug, slow };
  return (
    <div className={`screen ${final60 ? 'a-heart' : ''}`} style={{ ['--w' as any]: th.c, ['--w2' as any]: th.c2 }}>
      <div className="absolute inset-0 -z-10" style={{ background: `radial-gradient(100% 45% at 50% 0%, ${th.c}2e, transparent 70%), #0A0D18` }} />
      <header className="px-3 pt-3 pb-2 flex items-center gap-2 border-b border-line bg-night/80">
        <button onClick={onMap} className="text-left min-w-0 flex-1" aria-label="Open world map and stats">
          <p className="label !text-[10px]">{w === 0 ? 'WARM-UP' : `WORLD 0${w}`} · MAP ▸</p>
          <p className="font-display font-bold text-w text-sm leading-tight">{th.name}</p>
        </button>
        <div role="timer" aria-label="Time remaining" className={`font-display font-bold text-4xl tabular-nums px-2 ${left <= 30000 ? 'text-danger' : 'text-white'} ${final60 ? 'a-pulse' : ''}`}>{fmtClock(left)}</div>
        <div className="text-right flex-1"><p className="label !text-[10px]">SCORE</p><p key={world.score} className="font-display font-bold text-2xl text-gold leading-tight a-pop">{world.score}</p></div>
      </header>
      <div className="px-3 py-1.5 flex items-center gap-2 text-xs text-dim border-b border-line/60">
        <span className="chip">{world.solved} {th.unit}</span>
        {world.streak >= 2 && <span className="chip !border-gold text-gold">🔥 {world.streak} streak</span>}
        {state.rank ? <span className="chip">Rank {ordinal(state.rank)}</span> : null}
        <span className="ml-auto chip">{captain ? '👑 You submit' : 'Captain submits'}</span>
      </div>
      {fb && <div key={fb.k} aria-live="polite" className="absolute top-[104px] inset-x-0 z-30 flex justify-center pointer-events-none">
        <div className={`a-banner rounded-2xl px-6 py-3 text-center font-display font-bold shadow-2xl ${fb.type === 'ok' ? 'bg-win text-night' : fb.type === 'bad' ? 'bg-danger text-white' : 'bg-panel text-white border border-line'}`}>
          <div className="text-2xl leading-tight">{fb.text}</div>{fb.sub && <div className="text-sm opacity-90">{fb.sub}</div>}</div></div>}
      <div key={shake} className={`flex-1 min-h-0 flex flex-col ${shake ? 'a-shake' : ''}`}>
        {world.exhausted ? (
          <div className="flex-1 grid place-items-center text-center p-8"><div><div className="text-6xl mb-3">🏆</div><h2 className="text-2xl font-bold text-w">WORLD CLEARED</h2><p className="text-dim mt-2">You solved every challenge here. Catch your breath — the next world opens when the timer ends.</p></div></div>
        ) : w === 5 ? <Vault world={world} final60={final60} {...common} />
          : world.ch ? <Puzzle key={world.ch.seq} ch={world.ch} n={world.seq + 1} {...common} /> : null}
      </div>
    </div>
  );
}

type PProps = { ch: Challenge; n?: number; captain: boolean; submit: Submit; skip: (seq: number) => void; suggest: (t: string) => void; busy: boolean; sug: { n: string; t: string }[]; slow: boolean; compact?: boolean };
function Puzzle(p: PProps) {
  if (p.ch.kind === 'semantic') return <Semantic {...p} />;
  if (p.ch.kind === 'password') return <Password {...p} />;
  return <Card {...p} />;
}

function SkipBtn({ onSkip, disabled }: { onSkip: () => void; disabled: boolean }) {
  const [arm, setArm] = useState(false);
  useEffect(() => { if (!arm) return; const t = setTimeout(() => setArm(false), 2500); return () => clearTimeout(t); }, [arm]);
  return <button className={`btn-ghost !px-3 text-xs shrink-0 ${arm ? '!border-danger !text-danger' : ''}`} disabled={disabled} onClick={() => (arm ? onSkip() : setArm(true))}>{arm ? 'Sure? 0 pts' : 'Skip'}</button>;
}
function Ideas({ sug, onUse }: { sug: { n: string; t: string }[]; onUse?: (t: string) => void }) {
  if (!sug?.length) return null;
  return (<div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1" aria-label="Teammate ideas">
    {sug.map((s, i) => <button key={i} onClick={() => onUse?.(s.t)} className="chip shrink-0 !border-cyan/60 !py-1.5"><span className="text-dim">{s.n.split(' ')[0]}:</span> <span className="text-cyan">{s.t}</span></button>)}</div>);
}
// Bottom bar shared by every text-entry puzzle: captain answers, teammates send ideas.
function Entry({ p, value, setValue, placeholder, canSubmit = true, onSubmit, mono = false }: { p: PProps; value: string; setValue: (v: string) => void; placeholder: string; canSubmit?: boolean; onSubmit: () => void; mono?: boolean }) {
  const send = () => { if (!value.trim()) return; if (p.captain) onSubmit(); else { p.suggest(value.trim()); setValue(''); } };
  return (
    <footer className="p-3 pt-2 border-t border-line bg-night/90 space-y-2">
      <Ideas sug={p.sug} onUse={p.captain ? setValue : undefined} />
      <div className="flex gap-2">
        <input className={`field flex-1 min-w-0 ${mono ? 'font-mono' : ''}`} value={value} onChange={(e) => setValue(e.target.value)} placeholder={p.captain ? placeholder : 'Send an idea to your captain'}
          onKeyDown={(e) => { if (e.key === 'Enter') send(); }} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} enterKeyHint="send" aria-label={p.captain ? 'Your answer' : 'Idea for your captain'} />
        <button className="btn-world shrink-0" disabled={p.busy || !value.trim() || (p.captain && !canSubmit)} onClick={send}>{p.captain ? 'Submit' : 'Send'}</button>
        {p.captain && <SkipBtn onSkip={() => p.skip(p.ch.seq)} disabled={p.busy} />}
      </div>
    </footer>);
}

// ───────────── WORLD 01 — semantic guessing ─────────────
const rankColor = (r: number) => (r === 1 ? '#34D399' : r <= 10 ? '#34D399' : r <= 100 ? '#22D3EE' : r <= 1000 ? '#FBBF24' : '#F43F7A');
const rankLabel = (r: number) => (r <= 10 ? 'BURNING' : r <= 100 ? 'HOT' : r <= 1000 ? 'WARM' : 'COLD');
function GuessRow({ g, hi }: { g: { w: string; r: number }; hi?: boolean }) {
  const pct = Math.max(4, 100 * (1 - Math.log(g.r) / Math.log(20000)));
  return (<div className={`relative rounded-lg overflow-hidden border ${hi ? 'border-white' : 'border-line'} bg-[#0D1222]`}>
    <div className="absolute inset-y-0 left-0 opacity-30" style={{ width: `${pct}%`, background: rankColor(g.r) }} />
    <div className="relative flex items-center justify-between px-3 py-2"><span className="font-semibold">{g.w}</span>
      <span className="flex items-center gap-2"><span className="text-[10px] font-display tracking-widest" style={{ color: rankColor(g.r) }}>{rankLabel(g.r)}</span><span className="font-display font-bold tabular-nums" style={{ color: rankColor(g.r) }}>#{g.r}</span></span></div></div>);
}
function Semantic(p: PProps) {
  const { ch } = p; const [v, setV] = useState(''); const best = ch.guesses?.[0];
  const go = async () => { const r = await p.submit(ch.seq, { text: v }); if (r && r.status !== 'slow') setV(''); };
  return (<>
    <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
      <div className="card p-3 flex items-center justify-between glow-w">
        <div><p className="label">{ch.lock ? 'Semantic lock' : `Secret word #${p.n}`}</p><p className="font-display text-2xl font-bold tracking-[.3em] text-w">{ch.hint?.first ? `${ch.hint.first}${' _'.repeat((ch.hint.len ?? 4) - 1)}` : '? ? ? ? ?'}</p></div>
        <div className="text-right"><p className="label">Guesses</p><p className="font-display text-2xl font-bold">{ch.n ?? 0}</p></div>
      </div>
      <div className="flex flex-wrap gap-2 text-xs">
        {ch.hint?.cat ? <span className="chip !border-gold text-gold">Category: {ch.hint.cat}</span> : <span className="chip">Category hint after 12 guesses</span>}
        {!ch.hint?.first && <span className="chip">First letter after 25</span>}
        <span className={`chip ${ch.partial ? '!border-win text-win' : ''}`}>{ch.partial ? `Closest guess banks ${ch.partial} pts` : 'Get close to bank points'}{ch.partial && (ch.n ?? 0) < 10 ? ' at the bell' : ''}</span>
      </div>
      {best ? (<><div><p className="label mb-1">Best guess</p><GuessRow g={best} hi /></div>
        {ch.last && ch.last.w !== best.w && <div><p className="label mb-1">Latest</p><GuessRow g={ch.last} /></div>}
        <div><p className="label mb-1">History · closest first</p><div className="space-y-1.5">{ch.guesses!.slice(1).map((g) => <GuessRow key={g.w} g={g} />)}</div></div></>)
        : <div className="text-center text-dim py-6 px-4"><p className="text-4xl mb-2">🛰️</p>Guess any English word. You get its rank by meaning:<br /><b className="text-white">#1 is the secret word</b>, #2–10 is burning hot, #1000+ is cold.<br /><span className="text-win">Closeness pays: top 10 = 60%, top 100 = 30%, top 1000 = 10% of the points</span>, banked when time runs out or when you skip after 10 guesses.</div>}
    </div>
    <Entry p={p} value={v} setValue={setV} placeholder="Type a word" onSubmit={go} />
  </>);
}

// ───────────── WORLD 02 — password rules ─────────────
function Password(p: PProps) {
  const { ch } = p; const rules = (ch.rules ?? []) as Rule[]; const [pw, setPw] = useState(''); const [shown, setShown] = useState(1);
  const sees = (i: number) => i === 0 || !ch.mine || ch.mine.includes(i - 1);
  const vis = visibleCount(rules, pw, shown);
  useEffect(() => { if (vis > shown) { setShown(vis); sfx.tap(); } }, [vis, shown]);
  // Shown: rules unlocked so far, plus every rule this phone holds (so teammates can read theirs out at once).
  const holds = (i: number) => i > 0 && !!ch.mine && ch.mine.includes(i - 1);
  const status = rules.map((r, i) => ({ r, i, ok: checkRule(r, pw) })).filter(({ i }) => i < vis || holds(i));
  const all = checkAll(rules, pw); const okCount = status.filter((s) => s.ok).length;
  return (<>
    <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
      <div className="flex items-center justify-between"><p className="label">{ch.lock ? 'Password lock' : `Password #${p.n}`}</p><p className="label">Rules {okCount}/{rules.length}</p></div>
      <div className="h-2 rounded-full bg-line overflow-hidden" role="progressbar" aria-valuenow={okCount} aria-valuemax={rules.length}><div className="h-full bg-w transition-all" style={{ width: `${(100 * okCount) / rules.length}%` }} /></div>
      <div className="space-y-2">
        {[...status].sort((a, b) => Number(a.ok) - Number(b.ok) || b.i - a.i).map(({ r, i, ok }) => (
          <div key={i} className={`rounded-xl border-2 p-3 flex gap-3 items-start a-rise ${ok ? 'border-win/70 bg-win/10' : 'border-danger bg-danger/10'}`}>
            <span className={`font-display font-bold shrink-0 ${ok ? 'text-win' : 'text-danger'}`} aria-hidden>{ok ? '✓' : '✕'}</span>
            <div><p className="label !text-[10px]">Rule {i + 1}{i > 0 && sees(i) ? ' · only you can read this' : ''}<span className="sr-only">{ok ? ' satisfied' : ' not satisfied'}</span></p>
              {sees(i) ? <p className="font-semibold leading-snug">{r.text}</p> : <p className="leading-snug text-dim italic">🔒 A teammate holds this rule. Ask them to read it out.</p>}</div></div>))}
        {status.length < rules.length && <p className="text-center text-dim text-sm">🔒 {rules.length - status.length} more rule{rules.length - status.length > 1 ? 's' : ''} still locked — satisfy the ones above to reveal</p>}
      </div>
      <p className="text-xs text-gold text-center">Each phone can read different rules. Read yours aloud — nobody can crack this alone.</p>
      <p className="text-xs text-dim text-center">Invent a silly puzzle string. Never type a real work or personal password.{!p.captain && ' This is your private scratchpad — call out what works to your captain.'}</p>
    </div>
    <footer className="p-3 pt-2 border-t border-line bg-night/90 space-y-2">
      <div className="flex gap-2">
        <input className="field flex-1 min-w-0 font-mono" value={pw} onChange={(e) => setPw(e.target.value)} placeholder={p.captain ? 'Build the password' : 'Scratchpad'} maxLength={80}
          autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} aria-label="Puzzle password" onKeyDown={(e) => { if (e.key === 'Enter' && p.captain && all) p.submit(ch.seq, { text: pw }); }} />
        {p.captain && <button className="btn-world shrink-0" disabled={p.busy || !all} onClick={() => p.submit(ch.seq, { text: pw })}>Crack</button>}
        {p.captain && <SkipBtn onSkip={() => p.skip(ch.seq)} disabled={p.busy} />}
      </div>
      <p className="text-[11px] text-dim text-right">{Array.from(pw).length} characters</p>
    </footer>
  </>);
}

// ───────────── WORLDS 03 / 04 and vault locks — card puzzles ─────────────
function Flash({ v, slow, seq }: { v: any; slow: boolean; seq: number }) {
  const [show, setShow] = useState(true); const [replays, setReplays] = useState(1); const ms = v.ms * (slow ? 2 : 1);
  useEffect(() => { setShow(true); const t = setTimeout(() => setShow(false), ms); return () => clearTimeout(t); }, [seq, ms, replays]);
  return (<div className="card p-4 text-center">
    {show ? (<><div className="flex flex-wrap justify-center gap-3 text-4xl font-display font-bold a-pop" aria-live="polite">{v.items.map((x: string, i: number) => <span key={i} className="min-w-[44px]">{x}</span>)}</div>
      <div className="h-1.5 mt-4 rounded-full bg-line overflow-hidden"><div className="h-full bg-w" style={{ animation: `shrink ${ms}ms linear forwards` }} /></div><style>{`@keyframes shrink{from{width:100%}to{width:0}}`}</style></>)
      : (<>{v.after ? <div className="flex flex-wrap justify-center gap-3 text-4xl">{v.after.map((x: string, i: number) => <span key={i}>{x}</span>)}</div> : <p className="text-dim text-lg py-2">⚡ Gone. What did you see?</p>}
        {replays > 0 && <button className="chip mt-3 !py-2 !px-4" onClick={() => setReplays(0)}>Replay once</button>}</>)}
  </div>);
}
function Card(p: PProps) {
  const { ch } = p; const [v, setV] = useState(''); const [sel, setSel] = useState<number | null>(null); const [grp, setGrp] = useState<Record<number, number>>({});
  const vis = ch.visual; const isChoice = ch.kind === 'choice'; const isGroup = ch.kind === 'group';
  const opts = (ch.options ?? []) as any[];
  const half = (ch.items?.length ?? 0) / 2; const inA = Object.values(grp).filter((g) => g === 1).length;
  const lockIn = async () => {
    if (isGroup) { const a = ch.items!.map((_, i) => i).filter((i) => grp[i] === 1), b = ch.items!.map((_, i) => i).filter((i) => grp[i] !== 1); await p.submit(ch.seq, { groups: [a, b] }); }
    else if (sel != null) { await p.submit(ch.seq, { choice: sel }); setSel(null); }
  };
  const pick = (i: number) => { sfx.tap(); setSel(i); };
  const selLabel = sel == null ? '' : ch.mode === 'cell' ? `cell ${sel + 1}` : ch.mode === 'stem' ? ch.tokens![sel] : typeof opts[sel] === 'string' ? opts[sel] : opts[sel]?.label;
  return (<>
    <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
      <div className="flex items-center justify-between"><span className="chip !border-w text-w font-display tracking-widest">{ch.title}</span>
        {ch.max > 0 && <span className="chip">Attempt {Math.min(ch.att + 1, ch.max)} of {ch.max}</span>}</div>
      {ch.clues && (<div className="rounded-xl border-2 border-gold bg-gold/10 p-3 a-rise"><p className="label !text-gold">Your secret clue{ch.clues.mine.length > 1 ? 's' : ''} · {ch.clues.total} clues are split across your squad</p>
        {ch.clues.mine.length ? ch.clues.mine.map((c) => <p key={c.i} className="font-semibold text-lg mt-1"><span className="text-gold font-display">#{c.i}</span> {c.t}</p>) : <p className="text-dim mt-1">No clue on this phone — listen to your teammates.</p>}</div>)}
      {ch.mode === 'stem' ? (
        <div className="card p-4 flex flex-wrap gap-2 justify-center text-xl font-semibold">{ch.tokens!.map((t, i) => <button key={i} onClick={() => pick(i)} className={`px-1.5 py-1 rounded-lg ${sel === i ? 'bg-w text-night' : ''}`}>{t}</button>)}</div>
      ) : ch.stem ? <p className="text-xl font-semibold leading-snug text-center px-1">{ch.stem}</p> : null}
      {vis?.t === 'stroop' && (<div className="card p-5 text-center"><p className="font-display font-bold text-6xl tracking-wider" style={{ color: INKS[vis.ink][0] }}>{vis.word}</p>
        <p className="text-3xl mt-1" style={{ color: INKS[vis.ink][0] }} aria-label={`ink marker ${INKS[vis.ink][1]}`}>{INKS[vis.ink][1]}</p>
        <p className="text-xs text-dim mt-3">Ink key: {Object.entries(INKS).map(([n, [c, s]]) => <span key={n} className="mx-1.5 whitespace-nowrap"><span style={{ color: c }}>{s}</span> {n}</span>)}</p></div>)}
      {vis?.t === 'flash' && <Flash v={vis} slow={p.slow} seq={ch.seq} />}
      {vis?.t === 'svg' && <div className="card p-4 grid place-items-center"><Figure name={vis.name} /></div>}
      {vis?.t === 'grid' && (<div className="card p-3 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${vis.cols}, minmax(0, 1fr))` }}>
        {vis.cells.map((c: string, i: number) => <button key={i} aria-label={`Cell ${i + 1}: ${c}`} onClick={() => pick(i)} className={`aspect-square rounded-lg text-2xl font-bold grid place-items-center ${sel === i ? 'bg-w text-night' : 'bg-[#0D1222]'}`}>{c}</button>)}</div>)}
      {ch.items && !isGroup && (<div className={`grid gap-2 ${ch.items.length === 2 ? 'grid-cols-1' : ch.big && ch.items.length !== 4 ? 'grid-flow-col auto-cols-fr' : 'grid-cols-2'}`}>
        {ch.items.map((it, i) => <div key={i} className={`card grid place-items-center text-center font-display font-bold a-rise ${ch.big ? 'text-5xl py-5' : 'text-lg p-4 min-h-[68px]'}`} style={{ animationDelay: `${i * 60}ms` }}>{it}</div>)}</div>)}
      {isGroup && (<><p className="text-center text-dim text-sm">Tap to move a card into the <b className="text-cyan">blue</b> group. The rest stay <b className="text-gold">gold</b>. ({inA}/{half} blue)</p>
        <div className="grid grid-cols-2 gap-2">{ch.items!.map((it, i) => { const a = grp[i] === 1; return (
          <button key={i} aria-pressed={a} onClick={() => { sfx.tap(); setGrp((g) => ({ ...g, [i]: a ? 0 : 1 })); }} className={`rounded-2xl border-2 p-4 min-h-[64px] font-display font-bold text-lg ${a ? 'border-cyan bg-cyan/15 text-cyan' : 'border-gold/70 bg-gold/10 text-gold'}`}>{a ? '● ' : '◆ '}{it}</button>); })}</div></>)}
      {isChoice && !ch.mode && (<div className="grid gap-2">{opts.map((o, i) => <button key={i} aria-pressed={sel === i} onClick={() => pick(i)} className={`rounded-2xl border-2 p-4 min-h-[60px] text-lg font-semibold text-left ${sel === i ? 'border-w bg-w text-night' : 'border-line bg-panel'}`}>{o}</button>)}</div>)}
      {ch.mode === 'sized' && (<div className="flex flex-wrap items-center justify-center gap-3">{opts.map((o, i) => <button key={i} aria-pressed={sel === i} onClick={() => pick(i)} className={`rounded-2xl border-2 font-display font-bold grid place-items-center ${sel === i ? 'border-w bg-w text-night' : 'border-line bg-panel'}`}
        style={{ fontSize: [16, 26, 40, 60, 84][o.size], width: 70 + o.size * 22, height: 70 + o.size * 22 }}>{o.label}</button>)}</div>)}
      {ch.mode === 'colorbtn' && (<div className="grid gap-3">{opts.map((o, i) => <button key={i} aria-pressed={sel === i} aria-label={`Button coloured ${o.ink}, labelled ${o.label}`} onClick={() => pick(i)} className={`rounded-2xl p-5 text-2xl font-display font-bold text-white ${sel === i ? 'ring-4 ring-white' : ''}`} style={{ background: INKS[o.ink][0] }}>
        <span className="mr-2">{INKS[o.ink][1]}</span>{o.label}</button>)}<p className="text-xs text-dim text-center">Colour key: {Object.entries(INKS).slice(0, 3).map(([n, [c, s]]) => <span key={n} className="mx-1.5"><span style={{ color: c }}>{s}</span> {n}</span>)}</p></div>)}
    </div>
    {ch.kind === 'text' ? <Entry p={p} value={v} setValue={setV} placeholder="Type your answer" onSubmit={async () => { const r = await p.submit(ch.seq, { text: v }); if (r?.status === 'wrong') setV(''); }} />
      : (<footer className="p-3 pt-2 border-t border-line bg-night/90 space-y-2">
        <Ideas sug={p.sug} />
        <div className="flex gap-2">
          {p.captain ? <button className="btn-world flex-1" disabled={p.busy || (isGroup ? inA !== half : sel == null)} onClick={lockIn}>{isGroup ? (inA === half ? 'Lock in groups' : `Pick ${half} for blue`) : sel == null ? 'Tap your answer' : 'Lock in answer'}</button>
            : <button className="btn-world flex-1" disabled={isGroup || sel == null} onClick={() => { p.suggest(String(selLabel).slice(0, 40)); setSel(null); }}>{isGroup ? 'Talk it through with your captain' : sel == null ? 'Tap to suggest' : 'Send to captain'}</button>}
          {p.captain && <SkipBtn onSkip={() => p.skip(ch.seq)} disabled={p.busy} />}
        </div></footer>)}
  </>);
}

// ───────────── WORLD 05 — the vault ─────────────
function Vault(p: Omit<PProps, 'ch'> & { world: NonNullable<State['world']>; final60: boolean }) {
  const { world } = p; const locks = world.locks ?? []; const [active, setActive] = useState<number | null>(null);
  const cur = useMemo(() => locks.find((l) => l.seq === active && l.st === 'open') ?? null, [locks, active]);
  useEffect(() => { if (active != null && !cur) setActive(null); }, [active, cur]);
  const open = locks.filter((l) => l.st === 'open').length;
  if (cur) return (<>
    <div className="px-3 py-2 flex items-center gap-3 border-b border-line">
      <button className="btn-ghost !min-h-[40px] !px-3 text-xs" onClick={() => setActive(null)}>← Vault</button>
      <div className="flex gap-1.5 flex-1 justify-center">{locks.map((l) => <button key={l.seq} disabled={l.st !== 'open'} onClick={() => setActive(l.seq)} aria-label={`${l.lock} lock ${l.st}`}
        className={`w-9 h-9 rounded-full border-2 text-xs font-display font-bold ${l.seq === active ? 'border-white bg-gold text-night' : l.st === 'solved' ? 'border-win bg-win/20 text-win' : l.st === 'open' ? 'border-gold text-gold' : 'border-line text-dim'}`}>{l.st === 'solved' ? '✓' : l.st === 'open' ? (l.lock || '?')[0].toUpperCase() : '✕'}</button>)}</div>
      <span className="label">Vault {world.vault}</span>
    </div>
    <Puzzle key={cur.seq} {...p} ch={cur} />
  </>);
  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-3 text-center space-y-2">
      <div className="flex justify-center gap-2"><span className="chip !border-gold text-gold">VAULT #{world.vault}</span><span className="chip">{world.vaults ?? 0} vault{(world.vaults ?? 0) === 1 ? '' : 's'} opened</span></div>
      <VaultArt locks={locks} onPick={(s) => { sfx.tap(); setActive(s); }} active={active} intense={p.final60} />
      <p className="font-display font-bold text-lg">{p.final60 ? <span className="text-danger">FINAL COUNTDOWN — EVERY LOCK COUNTS</span> : open ? 'TAP A GLOWING LOCK' : 'VAULT RESOLVING…'}</p>
      <p className="text-dim text-sm px-4">Five locks, five kinds of puzzle, any order. {p.captain ? 'Each lock is worth points. Crack all five to open the vault and reveal the next one.' : 'Tap a lock to view its puzzle and help your captain.'}</p>
    </div>
  );
}
