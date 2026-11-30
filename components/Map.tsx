'use client';
import { useEffect, useRef, useState } from 'react';
import { BADGES, ROLES, WORLDS, fmtRec, ordinal, stars, type State } from '@/lib/game';
import { Backdrop, SquadPhoto, Stars, WorldArt } from './Art';

// Node centres on a 100 x 1000 canvas, world 1 at the bottom, the vault at the summit.
const POS: Record<number, [number, number]> = { 1: [30, 880], 2: [70, 690], 3: [30, 500], 4: [70, 310], 5: [50, 110] };
const PATH = 'M30 880 C 30 780, 70 790, 70 690 S 30 600, 30 500 S 70 410, 70 310 S 50 200, 50 110';

export function WorldMap({ state, token, current, unlocking = false, travel = false }: { state: State; token: string; current: number | null; unlocking?: boolean; travel?: boolean }) {
  const sq = state.squad!; const scroller = useRef<HTMLDivElement>(null);
  const done = state.ev.phase === 'RESULTS' || state.ev.phase === 'WINNER_REVEAL' || state.ev.phase === 'COMPLETED';
  const cur = done ? 5 : current && current > 0 ? current : 1;
  const [at, setAt] = useState(travel && cur > 1 ? cur - 1 : cur);
  useEffect(() => { const t = setTimeout(() => setAt(cur), 500); return () => clearTimeout(t); }, [cur]);
  useEffect(() => { const el = scroller.current; if (el) el.scrollTo({ top: (POS[cur][1] / 1000) * el.scrollHeight - el.clientHeight / 2, behavior: 'smooth' }); }, [cur]);
  const score = (w: number) => state.scores?.find((s) => s.w === w);
  return (
    <div ref={scroller} className="flex-1 min-h-0 overflow-y-auto relative">
      <div className="relative mx-auto" style={{ height: 1000, maxWidth: 520 }}>
        <svg viewBox="0 0 100 1000" preserveAspectRatio="none" className="absolute inset-0 w-full h-full" aria-hidden>
          <path d={PATH} fill="none" stroke="#232B45" strokeWidth="5" strokeLinecap="round" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 14 }} />
          <path d={PATH} fill="none" stroke="#22D3EE" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="a-dash" style={{ strokeWidth: 4 }} />
        </svg>
        {[1, 2, 3, 4, 5].map((w) => {
          const [x, y] = POS[w]; const th = WORLDS[w]; const sc = score(w);
          const st = done || w < cur ? 'completed' : w === cur ? (unlocking ? 'unlocking' : 'active') : 'locked';
          return (
            <div key={w} className="absolute -translate-x-1/2 -translate-y-1/2 text-center" style={{ left: `${x}%`, top: y, width: 190 }} aria-label={`World ${w}: ${st === 'locked' ? 'locked' : th.name + ', ' + st}`}>
              <div className={st === 'locked' ? '' : 'a-float'} style={{ animationDelay: `${w * 0.4}s` }}>
                <div className={`mx-auto w-fit ${st === 'unlocking' ? 'a-pop' : ''}`}><WorldArt w={w} size={150} locked={st === 'locked'} /></div>
              </div>
              <div className={`-mt-3 mx-auto w-11 h-11 rounded-full grid place-items-center font-display font-bold text-lg border-2 relative ${st === 'locked' ? 'bg-panel border-line text-dim' : 'text-night'} ${st === 'active' || st === 'unlocking' ? 'a-pulse' : ''}`}
                style={st === 'locked' ? {} : { background: th.c, borderColor: '#fff', boxShadow: `0 0 22px ${th.c}` }}>{st === 'locked' ? '🔒' : st === 'completed' ? '✓' : w}</div>
              <p className="font-display font-bold text-sm mt-1" style={{ color: st === 'locked' ? '#5b6690' : th.c }}>{st === 'locked' ? `WORLD 0${w} · ? ? ?` : th.name}</p>
              {st === 'completed' && <div><Stars n={stars(w, sc?.solved ?? 0)} /><p className="font-display font-bold text-gold text-sm">{sc?.score ?? 0} pts</p></div>}
              {st === 'unlocking' && <p className="text-xs font-display tracking-widest text-white a-pulse">UNLOCKING…</p>}
              {st === 'active' && <p className="text-xs font-display tracking-widest text-white">▶ IN PLAY</p>}
            </div>);
        })}
        <div className="absolute z-10 -translate-x-1/2 -translate-y-1/2 pointer-events-none" style={{ left: `${POS[at][0] + (POS[at][0] < 50 ? 24 : -24)}%`, top: POS[at][1] - 86, transition: 'left 2.2s cubic-bezier(.5,0,.3,1), top 2.2s cubic-bezier(.5,0,.3,1)' }}>
          <div className="rounded-full p-1 bg-white shadow-[0_0_24px_#fff]"><SquadPhoto auth={token} squad={sq.id} pv={sq.pv} emblem={sq.emblem} size={52} round /></div>
          <div className="w-0 h-0 mx-auto border-x-8 border-x-transparent border-t-[10px] border-t-white" />
        </div>
      </div>
    </div>
  );
}

export function StatsPanel({ state }: { state: State }) {
  const total = (state.scores ?? []).reduce((a, s) => a + s.score, 0); const me = state.me;
  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="card p-3"><p className="font-display font-bold text-2xl text-gold">{total}</p><p className="label !text-[10px]">Squad points</p></div>
        <div className="card p-3"><p className="font-display font-bold text-2xl text-cyan">{state.mine ? ordinal(state.mine.rank) : state.rank ? ordinal(state.rank) : '—'}</p><p className="label !text-[10px]">{state.rank || state.mine ? 'Rank' : 'Rank hidden'}</p></div>
        <div className="card p-3"><p className="font-display font-bold text-2xl text-win">{(state.scores ?? []).reduce((a, s) => a + s.solved, 0)}</p><p className="label !text-[10px]">Solved</p></div>
      </div>
      {[1, 2, 3, 4, 5].map((w) => { const s = state.scores?.find((x) => x.w === w); const th = WORLDS[w]; return (
        <div key={w} className="card p-3 flex items-center gap-3" style={{ borderColor: s ? th.c + '88' : undefined, opacity: s ? 1 : 0.45 }}>
          <div className="w-2 self-stretch rounded-full" style={{ background: th.c }} />
          <div className="flex-1 min-w-0"><p className="font-display font-bold" style={{ color: th.c }}>{s ? th.name : `WORLD 0${w} · LOCKED`}</p>
            {s && <p className="text-xs text-dim">{s.solved} solved · {s.skipped} skipped{s.failed ? ` · ${s.failed} missed` : ''} · best streak {s.best}{s.score > 0 ? ` · last score at ${fmtRec(s.rec)}` : ''}</p>}</div>
          {s && <div className="text-right"><Stars n={stars(w, s.solved)} size={14} /><p className="font-display font-bold text-gold">{s.score}</p></div>}
        </div>); })}
      <div className="card p-3"><p className="label">You</p><p className="font-semibold">{me.name} · {ROLES[me.role || '']?.icon} {ROLES[me.role || '']?.name ?? 'Player'}</p>
        <p className="text-xs text-dim">{me.role === 'captain' ? 'You submit the squad’s answers.' : `${me.assists} idea${me.assists === 1 ? '' : 's'} sent to your captain.`}</p></div>
      {state.badges?.length ? <div className="card p-3"><p className="label mb-1">Squad achievements</p><div className="flex flex-wrap gap-2">{state.badges.filter((b) => BADGES[b]).map((b) => <span key={b} className="chip !border-gold text-gold">{BADGES[b].icon} {BADGES[b].name}</span>)}</div></div> : null}
    </div>
  );
}

export function MapOverlay({ state, token, current, onClose }: { state: State; token: string; current: number | null; onClose: () => void }) {
  const [tab, setTab] = useState<'map' | 'stats'>('map');
  return (
    <div className="fixed inset-0 z-40 bg-night"><div className="screen"><Backdrop />
      <div className="p-3 flex gap-2 items-center border-b border-line">
        <button className={`btn-ghost flex-1 !min-h-[44px] text-sm ${tab === 'map' ? '!border-cyan !text-cyan' : ''}`} onClick={() => setTab('map')}>World map</button>
        <button className={`btn-ghost flex-1 !min-h-[44px] text-sm ${tab === 'stats' ? '!border-cyan !text-cyan' : ''}`} onClick={() => setTab('stats')}>Squad stats</button>
        <button className="btn-primary !min-h-[44px] text-sm" onClick={onClose}>Back to game</button>
      </div>
      {tab === 'map' ? <WorldMap state={state} token={token} current={current} /> : <StatsPanel state={state} />}
    </div></div>
  );
}
