'use client';
import { useEffect, useRef, useState } from 'react';
import { fetchPhoto } from '@/lib/api';
import { BADGES, ROLES, WORLDS, fmtRec, ordinal, stars, useServerNow, type Entry, type State } from '@/lib/game';
import { downloadPdf, downloadPng, renderAchievement, renderPoster } from '@/lib/cards';
import { sfx } from '@/lib/sfx';
import { linkedinPost } from '@/lib/linkedin';
import { Backdrop, Logo, Portal, SquadPhoto, Stars } from './Art';
import { StatsPanel, WorldMap } from './Map';

// ───────────── 9. Opening countdown ─────────────
export function Countdown({ state, offset }: { state: State; offset: number }) {
  const now = useServerNow(offset, 100); const left = Math.max(0, (state.ev.ends ?? now) - now); const n = Math.ceil(left / 1000);
  const last = useRef(0);
  useEffect(() => { if (n !== last.current) { last.current = n; if (n > 0) sfx.tick(); else sfx.go(); } }, [n]);
  return (
    <div className="screen items-center justify-center text-center"><Backdrop tint="#A855F7" />
      <div className="relative grid place-items-center"><Portal size={320} />
        <div key={n} className="absolute font-display font-bold text-white a-pop" style={{ fontSize: n > 3 ? 110 : 150, textShadow: '0 0 40px #22D3EE' }}>{n > 0 ? n : ''}</div></div>
      <h1 className="text-3xl font-bold mt-4 px-6 a-glitch">{n <= 3 ? 'ENTER THE HEXAVERSE.' : 'PORTAL OPENING'}</h1>
      <p className="text-dim mt-2">Stay close to your squad. Five worlds. One champion.</p>
    </div>
  );
}

// ───────────── 10 + 16. Adventure map with world unlock / completion ─────────────
export function WorldIntro({ state, token, offset, w }: { state: State; token: string; offset: number; w: number }) {
  const now = useServerNow(offset, 200); const th = WORLDS[w]; const left = Math.ceil(((state.ev.play ?? now) - now) / 1000);
  const prev = w > 1 ? state.scores?.find((s) => s.w === w - 1) : null;
  useEffect(() => { sfx.big(); }, [w]);
  return (
    <div className="screen" style={{ ['--w' as any]: th.c }}><Backdrop tint={th.c} />
      <div className="p-4 text-center border-b border-line bg-night/70">
        {prev && (<div className="card p-3 mb-3 flex items-center justify-between a-rise" style={{ borderColor: WORLDS[w - 1].c }}>
          <div className="text-left"><p className="label">World 0{w - 1} complete</p><p className="font-display font-bold" style={{ color: WORLDS[w - 1].c }}>{WORLDS[w - 1].name}</p><p className="text-xs text-dim">{prev.solved} {WORLDS[w - 1].unit}{state.rank ? ` · rank ${ordinal(state.rank)}` : ''}</p></div>
          <div className="text-right"><Stars n={stars(w - 1, prev.solved)} /><p className="font-display font-bold text-2xl text-gold">+{prev.score}</p></div></div>)}
        <p className="label">World 0{w} unlocked</p>
        <h1 className="text-3xl font-bold text-w a-pop">{th.name}</h1>
        <p className="text-dim text-sm">{th.tag}</p>
        <p className="font-display font-bold text-xl mt-1">STARTS IN <span className="text-w tabular-nums">{Math.max(left, 0)}</span></p>
      </div>
      <WorldMap state={state} token={token} current={w} unlocking travel />
    </div>
  );
}

// ───────────── Results suspense (leaderboard blackout) ─────────────
export function Suspense({ state, offset }: { state: State; offset: number }) {
  const now = useServerNow(offset, 200); const left = Math.ceil(((state.ev.ends ?? now) - now) / 1000);
  const total = (state.scores ?? []).reduce((a, s) => a + s.score, 0);
  return (
    <div className="screen items-center justify-center text-center p-6 gap-4"><div className="absolute inset-0 -z-10 bg-black" />
      <p className="label a-pulse">Leaderboard blackout</p>
      <h1 className="text-4xl font-bold">ALL VAULTS SEALED</h1>
      <p className="text-dim">Scores are locked. Nobody knows who won. Not even you.</p>
      <div className="holo rounded-2xl p-5 w-full"><p className="label">Your squad banked</p><p className="font-display font-bold text-6xl text-gold a-pop">{total}</p><p className="text-dim text-sm">points across five worlds</p></div>
      <p className="font-display font-bold text-2xl">WINNER REVEAL IN <span className="text-cyan tabular-nums">{Math.max(left, 0)}</span></p>
      <p className="text-dim text-sm">Eyes on the big screen.</p>
    </div>
  );
}

// ───────────── 18. Reveal + final leaderboard ─────────────
const PLACE: Record<number, { t: string; c: string }> = { 1: { t: 'CHAMPIONS', c: '#FBBF24' }, 2: { t: 'RUNNERS-UP', c: '#CBD5E1' }, 3: { t: 'THIRD PLACE', c: '#F59E0B' } };
export function PodiumCard({ e, auth, big = false }: { e: Entry; auth: string | null; big?: boolean }) {
  const p = PLACE[e.place] ?? PLACE[3];
  return (
    <div className="holo rounded-2xl p-3 text-center a-pop" style={{ boxShadow: `0 0 40px ${p.c}55` }}>
      <p className="font-display font-bold tracking-[.3em]" style={{ color: p.c, fontSize: big ? 28 : 16 }}>{e.place === 1 ? '🏆 ' : ''}{p.t}</p>
      <SquadPhoto auth={auth} squad={e.squad} pv={e.pv} emblem={e.emblem} size={big ? 520 : 260} full className="mx-auto my-2 !w-full !h-auto aspect-[4/3] max-w-full" />
      <p className="font-display font-bold" style={{ fontSize: big ? 44 : 24 }}>{e.name}</p>
      <p className="text-dim" style={{ fontSize: big ? 22 : 13 }}>{e.members.join(' · ')}</p>
      <p className="font-display font-bold mt-1" style={{ color: p.c, fontSize: big ? 36 : 20 }}>{e.total} PTS <span className="text-dim font-body font-medium" style={{ fontSize: big ? 22 : 13 }}>· {fmtRec(e.rec)}</span></p>
      {e.badges.length > 0 && <div className="flex flex-wrap justify-center gap-1.5 mt-1">{e.badges.filter((b) => BADGES[b]).map((b) => <span key={b} className="chip !border-gold text-gold">{BADGES[b].icon} {BADGES[b].name}</span>)}</div>}
    </div>
  );
}
export function Board({ rows, mine, big = false }: { rows: Entry[]; mine?: number; big?: boolean }) {
  return (
    <div className="space-y-1.5">{rows.map((r) => (
      <div key={r.squad} className={`card flex items-center gap-3 ${big ? 'p-3 text-2xl' : 'p-2.5'} ${r.squad === mine ? '!border-cyan shadow-[0_0_16px_#22D3EE55]' : ''}`}>
        <span className={`font-display font-bold text-center ${big ? 'w-16' : 'w-9'} ${r.rank <= 3 ? 'text-gold' : 'text-dim'}`}>{r.rank}</span>
        <div className="flex-1 min-w-0"><p className="font-semibold truncate">{r.name}</p>{!big && <p className="text-[11px] text-dim truncate">#{String(r.num).padStart(2, '0')} · {fmtRec(r.rec)}</p>}</div>
        {big && <span className="text-dim text-lg tabular-nums">{fmtRec(r.rec)}</span>}
        <span className="font-display font-bold text-gold tabular-nums">{r.total}</span>
      </div>))}</div>
  );
}
export function Reveal({ state, token, onCard, onShare }: { state: State; token: string; onCard: () => void; onShare: () => void }) {
  const f = state.final!; const [tab, setTab] = useState<'board' | 'stats'>('board'); const n = f.podium.length; const last = useRef(-1);
  useEffect(() => { if (n !== last.current) { if (last.current >= 0 && n > 0) sfx.big(); last.current = n; } }, [n]);
  const newest = [...f.podium].sort((a, b) => a.place - b.place)[0];
  if (!f.board) return (
    <div className="screen"><div className="absolute inset-0 -z-10" style={{ background: 'radial-gradient(80% 50% at 50% 30%, #FBBF2433, transparent 70%), #05060c' }} />
      <div className="flex-1 flex flex-col justify-center p-5 gap-4 text-center">
        <Logo size={26} /><p className="label a-pulse">Grand championship reveal</p>
        {newest ? <PodiumCard key={newest.squad} e={newest} auth={token} /> : <div className="py-10"><div className="font-display font-bold text-7xl a-pulse">?</div><p className="text-dim mt-4">Third place is about to be revealed…</p></div>}
        {newest && newest.place > 1 && <p className="text-dim a-pulse">{newest.place === 3 ? 'Second place coming up…' : 'And the HEXAVERSE champions are…'}</p>}
      </div></div>);
  const me = state.mine;
  return (
    <div className="screen"><Backdrop tint="#FBBF24" />
      <div className="p-4 pb-2 text-center"><Logo size={24} />
        {me && <div className="holo rounded-2xl p-3 mt-3 a-pop"><p className="label">{state.squad?.name}</p>
          <p className="font-display font-bold text-4xl text-gold">{ordinal(me.rank)} <span className="text-base text-dim font-body">of {f.count}</span></p><p className="text-sm text-dim">{me.total} points · {fmtRec(me.rec)}</p></div>}
        <div className="flex gap-2 mt-3">
          <button className={`btn-ghost flex-1 !min-h-[44px] text-xs ${tab === 'board' ? '!border-cyan !text-cyan' : ''}`} onClick={() => setTab('board')}>Leaderboard</button>
          <button className={`btn-ghost flex-1 !min-h-[44px] text-xs ${tab === 'stats' ? '!border-cyan !text-cyan' : ''}`} onClick={() => setTab('stats')}>Our stats</button>
        </div>
      </div>
      {tab === 'board' ? <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-2"><Board rows={f.board} mine={state.squad?.id} /></div> : <StatsPanel state={state} />}
      <div className="p-4 pt-2 flex gap-2"><button className="btn-gold flex-1 !px-2" onClick={onCard}>Get my achievement card</button>
        <button className="btn flex-1 !px-2 text-white" style={{ background: '#0A66C2', boxShadow: '0 4px 0 #064a8c' }} onClick={onShare}>Share on LinkedIn</button></div>
    </div>
  );
}

// ───────────── 19. Achievement card (+ championship poster for the podium) ─────────────
export function AchievementScreen({ state, token, onBack }: { state: State; token: string; onBack: () => void }) {
  const sq = state.squad!; const me = state.me; const mine = state.mine!; const [url, setUrl] = useState(''); const card = useRef<HTMLCanvasElement | null>(null); const poster = useRef<HTMLCanvasElement | null>(null);
  const [hasPoster, setHasPoster] = useState(false);
  const pod = state.final?.podium.find((p) => p.squad === sq.id);
  useEffect(() => {
    let live = true;
    (async () => {
      const photo = await fetchPhoto(token, sq.id, sq.pv, true);
      const c = await renderAchievement({ event: state.ev.name, date: state.ev.date, name: me.name, role: ROLES[me.role || '']?.name || 'Player', squad: sq.name, num: sq.num, photo, emblem: sq.emblem,
        rank: mine.rank, count: state.final?.count ?? 0, total: mine.total, rec: mine.rec, worlds: [1, 2, 3, 4, 5].map((w) => ({ w, score: state.scores?.find((s) => s.w === w)?.score ?? 0, solved: state.scores?.find((s) => s.w === w)?.solved ?? 0 })), badges: mine.badges });
      if (!live) return; card.current = c; setUrl(c.toDataURL('image/jpeg', 0.9));
      if (pod) { poster.current = await renderPoster({ event: state.ev.name, date: state.ev.date, venue: state.ev.venue, place: pod.place, squad: sq.name, num: sq.num, members: pod.members, total: pod.total, rec: pod.rec, badges: pod.badges, photo, emblem: sq.emblem }); if (live) setHasPoster(true); }
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, sq.id, sq.pv, mine.rank, mine.total]);
  const file = `HEXAVERSE-${me.name.replace(/\W+/g, '-')}`;
  return (
    <div className="screen"><Backdrop tint="#FBBF24" />
      <div className="flex-1 overflow-y-auto p-5 flex flex-col items-center gap-3">
        <p className="label">Your achievement card</p>
        {url ? <img src={url} alt={`Achievement card: ${me.name}, ${sq.name}, rank ${mine.rank}`} className="w-full max-w-[330px] rounded-[22px] a-pop shadow-[0_0_40px_#FBBF2444]" /> : <div className="w-full max-w-[330px] aspect-[1080/1680] card grid place-items-center text-dim">Forging your card…</div>}
      </div>
      <div className="p-5 pt-2 space-y-2">
        <div className="flex gap-2"><button className="btn-ghost flex-1" disabled={!url} onClick={() => card.current && downloadPng(card.current, `${file}-achievement.png`)}>Download PNG</button>
          <button className="btn-ghost flex-1" disabled={!url} onClick={() => card.current && downloadPdf(card.current, `${file}-achievement.pdf`)}>Download PDF</button></div>
        {hasPoster && <button className="btn-gold w-full" onClick={() => poster.current && downloadPng(poster.current, `HEXAVERSE-${sq.name.replace(/\W+/g, '-')}-poster.png`)}>🏆 Download championship poster</button>}
        <button className="btn-primary w-full" onClick={onBack}>Back to results</button>
      </div>
    </div>
  );
}

// ───────────── LinkedIn post, tailored per participant ─────────────
export function LinkedInScreen({ state, onBack }: { state: State; onBack: () => void }) {
  const [text, setText] = useState(() => linkedinPost(state)); const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(text); } catch { const t = document.querySelector('textarea'); t?.select(); document.execCommand('copy'); } setCopied(true); setTimeout(() => setCopied(false), 2500); };
  const open = async () => { await copy(); window.open(`https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(text)}`, '_blank', 'noopener'); };
  return (
    <div className="screen"><Backdrop tint="#0A66C2" />
      <div className="p-4 pb-2"><p className="label">Tell the world</p><h1 className="text-2xl font-bold">YOUR LINKEDIN POST</h1>
        <p className="text-dim text-sm">Written for you from today’s results. Edit anything you like.</p></div>
      <div className="flex-1 min-h-0 px-4"><textarea aria-label="LinkedIn post" value={text} onChange={(e) => setText(e.target.value)} className="w-full h-full rounded-2xl bg-[#0D1222] border border-line p-3 text-[15px] leading-relaxed outline-none focus:border-cyan resize-none" /></div>
      <div className="p-4 pt-2 space-y-2">
        <p className="text-xs text-gold">Tags do not survive copy-paste. In LinkedIn, delete each @name, type @ again and pick the person or page from the list. Add your achievement card as the photo.</p>
        <div className="flex gap-2"><button className="btn-ghost flex-1" onClick={copy}>{copied ? 'Copied ✓' : 'Copy text'}</button>
          <button className="btn flex-[1.4] text-white" style={{ background: '#0A66C2', boxShadow: '0 4px 0 #064a8c' }} onClick={open}>Open LinkedIn</button></div>
        <button className="btn-primary w-full" onClick={onBack}>Back to results</button>
      </div>
    </div>
  );
}
