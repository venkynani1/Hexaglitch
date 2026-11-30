'use client';
// Projector display: 16:9, readable from the back of the room. Shows only public information —
// never answers, clues, password strings or upcoming puzzles (the server does not send them here).
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { rpc } from '@/lib/api';
import { WORLDS, fmtClock, timeLeft, useServerNow, worldOf, type Entry } from '@/lib/game';
import { Backdrop, Logo, Portal, SquadPhoto, WorldArt } from '@/components/Art';
import { Board, PodiumCard } from '@/components/Finale';

export default function Display() {
  const [d, setD] = useState<any>(null); const [key, setKey] = useState<string | null>(null); const [offset, setOffset] = useState(0); const [bad, setBad] = useState(false); const [down, setDown] = useState(false);
  const [qr, setQr] = useState(''); const [spot, setSpot] = useState(0);
  const now = useServerNow(offset, 200); const fails = useRef(0);
  useEffect(() => { setKey(new URLSearchParams(window.location.search).get('k') || ''); QRCode.toDataURL(window.location.origin + '/', { margin: 1, width: 900 }).then(setQr).catch(() => {}); document.documentElement.style.setProperty('--vh', '100vh'); }, []);
  useEffect(() => {
    if (key === null) return; let stop = false;
    const tick = async () => {
      const t0 = Date.now();
      try { const r = await rpc<any>('hx_display', { p_key: key }); if (r.error) setBad(true); else { setD(r); setOffset(r.ev.now - (t0 + Date.now()) / 2); setBad(false); } fails.current = 0; setDown(false); }
      catch { if (++fails.current > 2) setDown(true); }
      if (!stop) setTimeout(tick, 1500);
    };
    tick(); return () => { stop = true; };
  }, [key]);
  useEffect(() => { const t = setInterval(() => setSpot((x) => x + 1), 5000); return () => clearInterval(t); }, []);

  if (bad) return <div className="h-screen grid place-items-center text-center"><div><Logo size={60} /><p className="text-dim mt-6 text-2xl">This projector link is not valid. Open the display from the host dashboard.</p></div></div>;
  if (!d) return <div className="h-screen grid place-items-center"><Logo size={80} tagline /></div>;
  const ev = d.ev; const phase: string = ev.phase; const w = worldOf(phase); const left = timeLeft(ev, now); const th = w ? WORLDS[w] : null;
  const intro = w !== null && w > 0 && ev.play && now < ev.play; const auth = d.photos ? key : null;
  const origin = typeof window !== 'undefined' ? window.location.host : '';
  const feed = (d.feed ?? []).filter((f: any) => f.kind !== 'HOST');

  let body: React.ReactNode;
  if (phase === 'LOBBY' || phase === 'PRACTICE') {
    const intros = d.intros ?? []; const s = intros.length ? intros[spot % intros.length] : null;
    body = (<div className="h-full grid grid-cols-[1fr_1.15fr_1fr] gap-[2vw] items-center p-[3vw]">
      <div className="text-center">{qr && <img src={qr} alt="Scan to join" className="w-full rounded-[1.5vw] bg-white p-[.6vw] shadow-[0_0_4vw_#22D3EE66]" />}
        <p className="font-display font-bold text-[2.6vw] mt-[1vw] text-cyan">SCAN TO JOIN</p><p className="text-[1.6vw] text-dim">{origin}</p></div>
      <div className="text-center"><div className="grid place-items-center"><Portal size={300} /></div><div className="-mt-[2vw]"><Logo size={68} tagline /></div>
        {phase === 'PRACTICE' ? <p className="font-display font-bold text-[3vw] text-gold mt-[1.5vw]">PRACTICE ROUND · {fmtClock(left)}</p> : <p className="font-display text-[1.8vw] text-dim mt-[1.5vw] tracking-[.3em]">THE ULTIMATE BRAIN RACE</p>}
        <div className="flex justify-center gap-[2vw] mt-[2vw]">
          <div className="card px-[2vw] py-[1vw]"><p className="font-display font-bold text-[5vw] leading-none text-cyan">{ev.players}</p><p className="label !text-[1.1vw]">Players</p></div>
          <div className="card px-[2vw] py-[1vw]"><p className="font-display font-bold text-[5vw] leading-none text-glitch">{ev.squads}</p><p className="label !text-[1.1vw]">Squads</p></div></div></div>
      <div className="text-center">{s ? (<div key={s.squad} className="holo rounded-[1.5vw] p-[1vw] a-pop"><p className="label !text-[1.1vw]">Now entering the arena</p>
        <SquadPhoto auth={auth} squad={s.squad} pv={s.pv} emblem={s.emblem} size={400} full className="mx-auto my-[.8vw] !w-full !h-auto aspect-[4/3]" />
        <p className="font-display font-bold text-[2.6vw] leading-tight">{s.name}</p><p className="text-gold font-display text-[1.6vw]">SQUAD #{String(s.num).padStart(2, '0')}</p><p className="text-dim text-[1.3vw]">{s.members.join(' · ')}</p></div>)
        : <p className="text-dim text-[2vw]">Squads will appear here as they register.</p>}</div>
    </div>);
  } else if (phase === 'COUNTDOWN') {
    const n = Math.ceil(left / 1000);
    body = (<div className="h-full grid place-items-center text-center"><div><div className="relative grid place-items-center"><Portal size={520} /><div key={n} className="absolute font-display font-bold text-[22vw] leading-none a-pop" style={{ textShadow: '0 0 6vw #22D3EE' }}>{n > 0 ? n : ''}</div></div>
      <h1 className="font-display font-bold text-[6vw] a-glitch">THE GLITCH HAS BEGUN.</h1></div></div>);
  } else if (w && th && intro) {
    body = (<div className="h-full grid grid-cols-2 items-center p-[4vw]" style={{ ['--w' as any]: th.c }}>
      <div className="grid place-items-center a-float"><WorldArt w={w} size={680} /></div>
      <div><p className="font-display text-[2.4vw] tracking-[.4em] text-dim">WORLD 0{w} UNLOCKED</p><h1 className="font-display font-bold text-[7.5vw] leading-none a-pop" style={{ color: th.c, textShadow: `0 0 4vw ${th.c}88` }}>{th.name}</h1>
        <p className="text-[2.4vw] mt-[1vw]">{th.tag}</p><p className="font-display font-bold text-[5vw] mt-[2vw]">STARTS IN <span style={{ color: th.c }}>{Math.max(0, Math.ceil((ev.play - now) / 1000))}</span></p></div></div>);
  } else if (w && th) {
    const final60 = w === 5 && left <= 60000; const board: Entry[] | null = d.board ?? null; const blackout = !ev.lb;
    body = (<div className={`h-full grid grid-cols-[1fr_1.3fr_1fr] gap-[2vw] p-[2.5vw] ${final60 ? 'a-heart' : ''}`} style={{ ['--w' as any]: th.c }}>
      <div className="flex flex-col min-h-0"><p className="label !text-[1.2vw] mb-[.8vw]">Live milestones</p>
        <div className="space-y-[.8vw] overflow-hidden">{feed.length ? feed.slice(0, 6).map((f: any, i: number) => (
          <div key={f.id} className={`card p-[.8vw] flex items-center gap-[.8vw] ${i === 0 ? 'a-pop !border-gold' : ''}`}>{f.squad && <SquadPhoto auth={auth} squad={f.squad} pv={f.pv} emblem={f.emblem ?? 0} size={72} round />}
            <p className="text-[1.25vw] font-semibold leading-snug">{f.msg}</p></div>)) : <p className="text-dim text-[1.4vw]">First breakthroughs will appear here…</p>}</div></div>
      <div className="text-center flex flex-col items-center justify-center">
        <p className="font-display text-[1.8vw] tracking-[.4em] text-dim">{final60 ? 'CHAMPIONSHIP COUNTDOWN' : `WORLD 0${w} OF 05`}</p>
        <h1 className="font-display font-bold text-[4.6vw] leading-tight" style={{ color: th.c }}>{th.name}</h1>
        <div role="timer" className={`font-display font-bold text-[17vw] leading-none tabular-nums ${left <= 30000 ? 'text-danger a-pulse' : ''}`} style={{ textShadow: `0 0 5vw ${left <= 30000 ? '#F43F5E' : th.c}88` }}>{fmtClock(left)}</div>
        <div className="flex gap-[1.5vw] mt-[1vw]"><div className="card px-[1.6vw] py-[.8vw]"><p className="font-display font-bold text-[3.4vw] leading-none text-gold">{d.world?.solved ?? 0}</p><p className="label !text-[1vw]">{th.unit} by all squads</p></div>
          <div className="card px-[1.6vw] py-[.8vw]"><p className="font-display font-bold text-[3.4vw] leading-none text-cyan">{d.world?.active ?? 0}/{ev.squads}</p><p className="label !text-[1vw]">Squads in action</p></div>
          {w === 5 && <div className="card px-[1.6vw] py-[.8vw]"><p className="font-display font-bold text-[3.4vw] leading-none text-win">{d.world?.vaults ?? 0}</p><p className="label !text-[1vw]">Vaults opened</p></div>}</div></div>
      <div className="flex flex-col min-h-0">{board && !blackout ? (<><p className="label !text-[1.2vw] mb-[.8vw]">Top rankings</p><div className="space-y-[.5vw]">{board.slice(0, 8).map((r) => (
        <div key={r.squad} className="card p-[.6vw] flex items-center gap-[.8vw] text-[1.4vw]"><span className={`font-display font-bold w-[2.4vw] text-center ${r.rank <= 3 ? 'text-gold' : 'text-dim'}`}>{r.rank}</span>
          <SquadPhoto auth={auth} squad={r.squad} pv={r.pv} emblem={r.emblem} size={52} round /><span className="flex-1 truncate font-semibold">{r.name}</span><span className="font-display font-bold text-gold">{r.total}</span></div>))}</div></>)
        : (<div className="h-full grid place-items-center text-center"><div><div className="text-[7vw] a-pulse">🕶️</div><p className="font-display font-bold text-[2.4vw]">LEADERBOARD BLACKOUT</p><p className="text-dim text-[1.4vw]">{w === 5 ? 'Rankings are hidden until the champions are revealed.' : 'Rankings are hidden by the host.'}</p></div></div>)}</div>
    </div>);
  } else if (phase === 'RESULTS') {
    body = (<div className="h-full grid place-items-center text-center bg-black"><div><p className="font-display text-[2.4vw] tracking-[.5em] text-dim a-pulse">LEADERBOARD BLACKOUT</p><h1 className="font-display font-bold text-[8vw] leading-none">ALL VAULTS SEALED</h1>
      <p className="font-display font-bold text-[5vw] mt-[2vw]">WINNER REVEAL IN <span className="text-gold">{Math.max(0, Math.ceil(left / 1000))}</span></p></div></div>);
  } else {
    const f = d.final ?? { podium: [], board: null }; const pod: Entry[] = [...f.podium].sort((a: Entry, b: Entry) => a.place - b.place); const newest = pod[0];
    body = f.board ? (<div className="h-full grid grid-cols-[1.6fr_1fr] gap-[2vw] p-[2.5vw]">
      <div className="grid grid-cols-3 gap-[1.2vw] items-end">{[2, 1, 3].map((pl) => { const e = pod.find((x) => x.place === pl); return e ? <div key={pl} className={pl === 1 ? 'pb-[3vw]' : ''}><PodiumCard e={e} auth={auth} /></div> : <div key={pl} />; })}</div>
      <div className="min-h-0 overflow-hidden"><p className="label !text-[1.2vw] mb-[.6vw]">Final leaderboard</p><div className="hx-scroll"><Board rows={f.board} /></div></div>
      <style>{`.hx-scroll{animation:hxs ${Math.max(20, f.board.length * 1.6)}s linear infinite alternate}@keyframes hxs{0%,12%{transform:translateY(0)}88%,100%{transform:translateY(min(0px, calc(-100% + 78vh)))}}`}</style></div>)
      : (<div className="h-full grid place-items-center text-center" style={{ background: 'radial-gradient(60% 50% at 50% 40%, #FBBF2433, transparent 70%), #05060c' }}>
        {newest ? <div key={newest.squad} className="w-[46vw]"><PodiumCard e={newest} auth={auth} big /></div> : <div><p className="font-display text-[2.4vw] tracking-[.5em] text-dim">GRAND CHAMPIONSHIP REVEAL</p><div className="font-display font-bold text-[18vw] leading-none a-pulse">?</div><p className="text-[2.4vw] text-dim">In third place…</p></div>}</div>);
  }
  return (
    <div className="h-screen w-screen overflow-hidden relative"><Backdrop tint={th?.c ?? '#22D3EE'} />
      {body}
      {ev.ann && now - (ev.ann_at ?? 0) < 20000 && <div className="absolute bottom-[2vw] inset-x-[10vw] rounded-[1vw] border-2 border-gold bg-[#2a2007] text-gold text-center font-display font-bold text-[2.4vw] p-[1vw] a-rise">📣 {ev.ann}</div>}
      {ev.paused && <div className="absolute inset-0 bg-black/85 grid place-items-center text-center"><div><div className="text-[10vw] a-pulse">⏸</div><h1 className="font-display font-bold text-[7vw]">PAUSED</h1><p className="text-[2vw] text-dim">The clock is frozen for every squad.</p></div></div>}
      {down && <div className="absolute top-[1vw] right-[1vw] chip !border-danger text-danger">● reconnecting</div>}
    </div>
  );
}
