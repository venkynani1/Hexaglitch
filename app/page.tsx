'use client';
import { useEffect, useRef, useState } from 'react';
import { useGame, useServerNow, useSettings, useViewport, worldOf, type Settings } from '@/lib/game';
import { sfx } from '@/lib/sfx';
import { Backdrop, Logo, Portal } from '@/components/Art';
import { Arena, Lobby, PassScreen, Photoshoot, Register, Splash, SquadGate, errText } from '@/components/Onboarding';
import { GameScreen } from '@/components/Game';
import { MapOverlay } from '@/components/Map';
import { AchievementScreen, Countdown, LinkedInScreen, Reveal, Suspense, WorldIntro } from '@/components/Finale';

function SettingsSheet({ s, set, onClose }: { s: Settings; set: (p: Partial<Settings>) => void; onClose: () => void }) {
  const Row = ({ k, title, sub }: { k: keyof Settings; title: string; sub: string }) => (
    <label className="card p-3 flex items-center gap-3 cursor-pointer"><div className="flex-1"><p className="font-semibold">{title}</p><p className="text-xs text-dim">{sub}</p></div>
      <input type="checkbox" className="w-6 h-6 accent-cyan" checked={s[k]} onChange={(e) => set({ [k]: e.target.checked })} /></label>);
  return (
    <div className="fixed inset-0 z-[60] bg-black/70 flex items-end justify-center" onClick={onClose}>
      <div className="w-full max-w-[520px] bg-night border-t border-line rounded-t-3xl p-5 space-y-3 a-rise" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Settings">
        <h2 className="text-xl font-bold">SETTINGS</h2>
        <Row k="sound" title="Sound effects" sub="Short tones for correct answers and countdowns" />
        <Row k="rm" title="Reduce motion" sub="Turns off animations and screen shake" />
        <Row k="slow" title="Longer memory flashes" sub="Doubles the time for timed visual challenges" />
        <Row k="lb" title="Low-bandwidth mode" sub="Skips photos and effects, syncs less often" />
        <button className="btn-primary w-full" onClick={onClose}>Done</button>
      </div>
    </div>
  );
}

export default function Page() {
  const [settings, setSettings] = useSettings();
  useViewport();
  const game = useGame(settings.lb);
  const { state, token, act, offset } = game;
  const [stage, setStage] = useState<'splash' | 'register'>('splash');
  const [view, setView] = useState<'lobby' | 'photo' | 'pass' | 'arena' | null>(null);
  const [mapOpen, setMapOpen] = useState(false); const [card, setCard] = useState(false); const [share, setShare] = useState(false); const [showSettings, setShowSettings] = useState(false);
  const [toast, setToast] = useState<{ k: number; text: string; gold?: boolean } | null>(null);
  const now = useServerNow(offset, 300);
  const seen = useRef({ feed: -1, ann: 0 });

  useEffect(() => { if (state?.squad && view === null) setView(state.me.role ? 'arena' : 'lobby'); if (state && !state.squad && view !== null) setView(null); }, [state, view]);
  useEffect(() => {
    if (!state) return;
    const f = state.feed?.[0]; const s = seen.current;
    if (f && f.id !== s.feed) { if (s.feed !== -1 && state.ev.phase !== 'LOBBY') setToast({ k: f.id, text: f.msg, gold: true }); s.feed = f.id; } else if (!f && s.feed === -1) s.feed = 0;
    if (state.ev.ann && state.ev.ann_at && state.ev.ann_at !== s.ann) { if (s.ann !== 0 || Date.now() + offset - state.ev.ann_at < 15000) setToast({ k: state.ev.ann_at, text: `📣 ${state.ev.ann}` }); s.ann = state.ev.ann_at; }
  }, [state, offset]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 4000); return () => clearTimeout(t); }, [toast]);
  const phase = state?.ev.phase; const w = phase ? worldOf(phase) : null;
  useEffect(() => { setMapOpen(false); }, [phase]);

  let body: React.ReactNode; let inGame = false;
  if (!game.ready) body = null;
  else if (!token) {
    body = stage === 'splash' ? <Splash ev={game.pub} onEnter={() => setStage('register')} onRejoined={game.setToken} />
      : <Register ev={game.pub} onBack={() => setStage('splash')} onDone={(t) => { setStage('splash'); game.setToken(t); }} />;
  } else if (!state) {
    body = (<div className="screen items-center justify-center text-center gap-4 p-6"><Backdrop /><Portal size={180} /><h1 className="text-2xl font-bold">RESTORING YOUR SESSION</h1>
      <p className="text-dim">{game.online ? 'Syncing with the arena…' : 'No connection. Retrying automatically — your squad’s points are safe on the server.'}</p></div>);
  } else if (!state.squad) body = <SquadGate state={state} act={act} onJoined={() => setView('lobby')} />;
  else if (!state.me.role) body = <Lobby state={state} act={act} token={token} onNext={() => {}} />;
  else if (phase === 'LOBBY') {
    const cap = state.me.role === 'captain';
    body = view === 'lobby' ? <Lobby state={state} act={act} token={token} onNext={() => setView(cap && !state.squad!.photo_done ? 'photo' : 'pass')} />
      : view === 'photo' ? <Photoshoot state={state} act={act} token={token} onDone={() => setView('pass')} />
      : view === 'pass' ? <PassScreen state={state} token={token} onDone={() => setView('arena')} />
      : <Arena state={state} token={token} go={setView} />;
  } else if (phase === 'COUNTDOWN') body = <Countdown state={state} offset={offset} />;
  else if (w !== null) {
    const playing = state.ev.play != null && now >= state.ev.play;
    if (!playing && w > 0) body = <WorldIntro state={state} token={token} offset={offset} w={w} />;
    else if (!playing || !state.world || state.world.w !== w) body = (<div className="screen items-center justify-center text-center gap-3"><Backdrop /><Portal size={200} /><h1 className="text-2xl font-bold">{w === 0 ? 'PRACTICE ROUND STARTING' : 'ENTERING WORLD…'}</h1></div>);
    else { body = <GameScreen state={state} act={act} offset={offset} slow={settings.slow} onMap={() => setMapOpen(true)} />; inGame = true; }
  } else if (phase === 'RESULTS') body = <Suspense state={state} offset={offset} />;
  else body = share && state.mine ? <LinkedInScreen state={state} onBack={() => setShare(false)} /> : card && state.mine ? <AchievementScreen state={state} token={token} onBack={() => setCard(false)} /> : state.final ? <Reveal state={state} token={token} onCard={() => setCard(true)} onShare={() => setShare(true)} /> : null;

  const capMember = state?.squad?.members.find((m) => m.role === 'captain');
  const canTake = !!state && inGame && state.me.role !== 'captain' && (!capMember || !capMember.on);
  const paused = !!state?.ev.paused && (phase === 'COUNTDOWN' || w !== null);
  return (
    <main>
      {body}
      {mapOpen && state?.squad && token && <MapOverlay state={state} token={token} current={w} onClose={() => setMapOpen(false)} />}
      {paused && (<div className="fixed inset-0 z-50 bg-black/85 grid place-items-center text-center p-8" role="alertdialog" aria-label="Paused">
        <div><div className="text-6xl mb-4 a-pulse">⏸</div><h1 className="text-4xl font-bold">PAUSED BY HOST</h1><p className="text-dim mt-3">The clock is frozen for every squad. No time is lost. Hold tight.</p></div></div>)}
      {canTake && (<div className="fixed bottom-28 inset-x-3 z-30 mx-auto max-w-[500px] rounded-2xl border-2 border-gold bg-night p-3 flex items-center gap-3 a-rise">
        <p className="flex-1 text-sm"><b className="text-gold">Captain disconnected.</b> Any teammate can take over so the squad keeps scoring.</p>
        <button className="btn-gold !min-h-[44px] text-xs" onClick={async () => { const r = await act('hx_set_captain', { p_target: state!.me.id }); if (r?.error) setToast({ k: Date.now(), text: errText(r.error) }); else sfx.ok(); }}>Take over</button></div>)}
      {toast && (<div key={toast.k} className={`fixed inset-x-3 z-[55] mx-auto max-w-[500px] pointer-events-none ${inGame ? 'bottom-[118px] text-sm' : 'top-3'}`}><div role="status" className={`rounded-2xl px-4 py-3 font-semibold shadow-2xl a-rise border ${toast.gold ? 'bg-[#2a2007] border-gold text-gold' : 'bg-panel border-cyan text-white'}`}>{toast.text}</div></div>)}
      {token && state && !game.online && (<div className="fixed bottom-3 inset-x-3 z-[58] mx-auto max-w-[500px] rounded-2xl bg-danger text-white px-4 py-3 font-semibold flex items-center gap-3" role="alert">
        <span className="a-pulse">●</span><span className="flex-1 text-sm">Reconnecting… your squad’s points are safe.</span><button className="underline text-sm" onClick={() => game.refresh()}>Retry</button></div>)}
      {(!inGame || mapOpen) && game.ready && <button aria-label="Settings" onClick={() => setShowSettings(true)} className={`fixed z-[45] w-10 h-10 rounded-full bg-panel/90 border border-line grid place-items-center text-lg ${mapOpen ? 'bottom-4 right-4' : 'top-3 right-3'}`}>⚙</button>}
      {showSettings && <SettingsSheet s={settings} set={setSettings} onClose={() => setShowSettings(false)} />}
    </main>
  );
}
