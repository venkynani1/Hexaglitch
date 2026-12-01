'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { fetchPhoto, rpc, siteUrl } from '@/lib/api';
import { WORLDS, fmtClock, fmtRec, timeLeft, useServerNow, worldOf } from '@/lib/game';
import { downloadPng, renderPoster } from '@/lib/cards';
import { SquadPhoto } from '@/components/Art';

const MIN_BANK: Record<string, number> = { 1: 40, 2: 28, 3: 60, 4: 80, 5: 40 };
type Confirm = { title: string; body: string; word?: string; danger?: boolean; run: (typed: string) => void };

export default function Host() {
  const [secret, setSecret] = useState(''); const [authed, setAuthed] = useState(false); const [err, setErr] = useState('');
  const [s, setS] = useState<any>(null); const [offset, setOffset] = useState(0); const [lat, setLat] = useState(0); const [lastOk, setLastOk] = useState(0); const [down, setDown] = useState(false);
  const [more, setMore] = useState(false); const [confirm, setConfirm] = useState<Confirm | null>(null); const [typed, setTyped] = useState('');
  const [msg, setMsg] = useState(''); const [events, setEvents] = useState<any>(null); const [view, setView] = useState<'events' | 'dash'>('events'); const [nev, setNev] = useState({ event_name: '', event_date: '', venue: '' });
  const [qr, setQr] = useState(''); const [form, setForm] = useState<any>(null); const [note, setNote] = useState('');
  const sec = useRef('');
  const now = useServerNow(offset, 250);

  const call = useCallback(async (action = 'state', arg: any = {}) => {
    const t0 = Date.now();
    const r = await rpc<any>('hx_host', { p_secret: sec.current, p_action: action, p_arg: arg }, { retries: action === 'state' ? 0 : 2 });
    if (r.error) return r;
    if (r.ev) { setS(r); setOffset(r.ev.now - (t0 + Date.now()) / 2); setLat(Date.now() - t0); setLastOk(Date.now()); setDown(false); }
    return r;
  }, []);
  const loadEvents = async () => { try { const r = await rpc<any>('hx_host', { p_secret: sec.current, p_action: 'events', p_arg: {} }, { retries: 1 }); if (!r.error) setEvents(r); } catch {} };
  const evAct = async (action: string, arg: any = {}, ok = '') => {
    try { const r = await rpc<any>('hx_host', { p_secret: sec.current, p_action: action, p_arg: arg }, { retries: 1 }); if (r.error) setNote(`Failed: ${r.error}`); else { setEvents(r); setForm(null); setNote(ok); await call().catch(() => {}); if (action === 'create_event') setView('dash'); } }
    catch { setNote('Network error — check and retry.'); } setTimeout(() => setNote(''), 4000);
  };
  const login = async (v: string) => {
    sec.current = v; setErr('');
    try { const r = await call(); if (r.error) { setErr(r.error === 'locked_out' ? 'Too many attempts. Wait one minute.' : 'Wrong host passphrase.'); return; } sessionStorage.setItem('hx_host', v); setAuthed(true); loadEvents(); }
    catch { setErr('Cannot reach the server.'); }
  };
  useEffect(() => { const v = sessionStorage.getItem('hx_host'); if (v) login(v); /* eslint-disable-next-line */ }, []);
  useEffect(() => { if (!authed) return; const t = setInterval(() => { call().catch(() => setDown(true)); }, 2000); return () => clearInterval(t); }, [authed, call]);
  useEffect(() => { QRCode.toDataURL(siteUrl() + '/', { margin: 1, width: 520 }).then(setQr).catch(() => {}); }, []);
  useEffect(() => { if (s && !form) setForm({ event_name: s.config.event_name, event_date: s.config.event_date, venue: s.config.venue, durations: Object.fromEntries(Object.entries(s.config.durations).map(([k, v]: any) => [k, v / 60])), points: { ...s.config.points } }); }, [s, form]);
  const act = async (action: string, arg: any = {}, ok = '') => { try { const r = await call(action, arg); setNote(r.error ? `Failed: ${r.error}` : ok); } catch { setNote('Network error — action not confirmed. Check the status and retry.'); } setTimeout(() => setNote(''), 4000); };
  const ask = (c: Confirm) => { setTyped(''); setConfirm(c); };

  if (!authed) return (
    <div className="min-h-screen grid place-items-center p-6 bg-[#0b0e17]"><div className="w-full max-w-sm space-y-4">
      <h1 className="text-2xl font-bold">HEXAVERSE · Host</h1><p className="text-dim text-sm">Enter the host passphrase to create and run events.</p>
      <input className="field" type="password" placeholder="Host passphrase" value={secret} onChange={(e) => setSecret(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && login(secret)} autoFocus />
      {err && <p className="text-danger text-sm" role="alert">{err}</p>}
      <button className="btn-primary w-full" onClick={() => login(secret)}>Open dashboard</button></div></div>);
  if (!s || !form) return <div className="min-h-screen grid place-items-center text-dim">Loading…</div>;

  const csvOf = (r: any, name: string) => {
    const head = ['Rank', 'Squad #', 'Squad', 'Total', 'Recorded time (s)', ...[1, 2, 3, 4, 5].flatMap((x) => [`W${x} score`, `W${x} solved`]), 'Achievements', 'Members'];
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = (r.rows ?? []).map((x: any) => [x.rank, x.num, x.squad, x.total, Math.round(x.rec_ms / 1000), ...[1, 2, 3, 4, 5].flatMap((k) => [x.worlds?.[k]?.score ?? 0, x.worlds?.[k]?.solved ?? 0]), x.badges, x.members].map(esc).join(','));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + [head.map(esc).join(','), ...lines].join('\r\n')], { type: 'text/csv' })); a.download = `${name.replace(/\W+/g, '-')}-results.csv`; a.click();
  };
  if (view === 'events' || !s.active) {
    const cur = events?.current; const live = !!events?.active;
    return (
      <div className="min-h-screen bg-[#0b0e17] text-white"><div className="max-w-3xl mx-auto p-5 space-y-5">
        <header className="flex items-center gap-3"><h1 className="text-2xl font-bold flex-1">HEXAVERSE <span className="text-dim font-body text-base font-medium">· Events</span></h1>
          {live && <button className="btn-ghost !min-h-[40px] text-xs" onClick={() => setView('dash')}>Open live dashboard →</button>}</header>
        {note && <div role="status" className="rounded-xl border border-cyan bg-cyan/10 px-4 py-2 text-cyan font-semibold">{note}</div>}
        <section className="holo rounded-2xl p-5 space-y-3">
          <h2 className="text-xl font-bold">CREATE EVENT</h2>
          <div className="grid sm:grid-cols-3 gap-3">
            <label className="text-sm text-dim">Event name<input className="field mt-1" placeholder="e.g. NEXUS 2026" maxLength={40} value={nev.event_name} onChange={(e) => setNev({ ...nev, event_name: e.target.value })} /></label>
            <label className="text-sm text-dim">Date<input className="field mt-1" placeholder="e.g. 5 Dec 2026" maxLength={40} value={nev.event_date} onChange={(e) => setNev({ ...nev, event_date: e.target.value })} /></label>
            <label className="text-sm text-dim">Venue<input className="field mt-1" placeholder="e.g. Siruseri Campus" maxLength={60} value={nev.venue} onChange={(e) => setNev({ ...nev, venue: e.target.value })} /></label>
          </div>
          <button className="btn-primary w-full text-lg" disabled={nev.event_name.trim().length < 3} onClick={() => (live && cur?.players > 0
            ? ask({ title: 'Replace the live event?', danger: true, body: `“${cur.name}” has ${cur.players} players. It will be saved under Earlier events and a new empty event opens.`, run: () => evAct('create_event', nev, 'Event created') })
            : evAct('create_event', nev, 'Event created'))}>Create event</button>
          <p className="text-xs text-dim">One event is live at a time. Creating a new one saves the current one below and opens a fresh registration lobby.</p>
        </section>
        {live && cur && (<section className="card p-4 flex flex-wrap items-center gap-3" style={{ borderColor: '#34D399' }}>
          <div className="flex-1 min-w-[200px]"><p className="label !text-win">● Live now</p><p className="font-display font-bold text-xl">{cur.name}</p>
            <p className="text-sm text-dim">{[cur.event_date, cur.venue].filter(Boolean).join(' · ') || 'No date or venue set'} · {cur.players} players · {cur.squads} squads · {String(cur.phase).replace('_', ' ')}</p></div>
          <button className="btn-primary !min-h-[44px] text-sm" onClick={() => setView('dash')}>Open dashboard</button>
          <button className="btn-ghost !min-h-[44px] text-sm !text-danger" onClick={() => ask({ title: 'End and archive this event?', danger: true, body: 'Results are saved under Earlier events. Players, squads and photos are cleared and registration closes.', run: () => evAct('end_event', {}, 'Event archived') })}>End & archive</button>
        </section>)}
        <section className="space-y-2"><p className="label">Earlier events</p>
          {events?.archive?.length ? events.archive.map((a: any) => (
            <div key={a.id} className="card p-4 flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[200px]"><p className="font-display font-bold text-lg">{a.name}</p>
                <p className="text-sm text-dim">{[a.event_date, a.venue].filter(Boolean).join(' · ') || new Date(a.ended_at).toLocaleDateString()} · {a.players} players · {a.squads} squads{a.winner ? ` · Winner: ${a.winner} (${a.top} pts)` : ''}</p>
                <p className="text-xs text-dim">Ended {new Date(a.ended_at).toLocaleString()}</p></div>
              <button className="btn-ghost !min-h-[40px] text-xs" onClick={async () => { const r = await rpc<any>('hx_host', { p_secret: sec.current, p_action: 'event_results', p_arg: { id: a.id } }); if (!r.error) csvOf(r, a.name); }}>Results CSV</button>
              <button className="btn-ghost !min-h-[40px] text-xs !text-danger" onClick={() => ask({ title: `Delete “${a.name}”?`, danger: true, body: 'Its saved results are removed permanently.', run: () => evAct('delete_event', { id: a.id }, 'Event deleted') })}>Delete</button>
            </div>)) : <p className="text-dim text-sm card p-4">No earlier events yet. Finished events appear here with their results.</p>}
        </section>
      </div>
        {confirm && (<div className="fixed inset-0 z-50 bg-black/75 grid place-items-center p-6" role="alertdialog" aria-label={confirm.title}><div className="card p-6 max-w-md w-full space-y-4">
          <h2 className="text-2xl font-bold">{confirm.title}</h2><p className="text-dim">{confirm.body}</p>
          <div className="flex gap-3"><button className="btn-ghost flex-1" onClick={() => setConfirm(null)}>Cancel</button><button className="btn bg-danger text-white flex-1" onClick={() => { confirm.run(''); setConfirm(null); }}>Confirm</button></div></div></div>)}
      </div>);
  }
  const ev = s.ev; const phase: string = ev.phase; const w = worldOf(phase); const pre = phase === 'LOBBY' || phase === 'PRACTICE'; const over = phase === 'WINNER_REVEAL' || phase === 'COMPLETED';
  const left = timeLeft(ev, now); const ready = s.squads.filter((q: any) => q.ready).length; const onSquads = s.squads.filter((q: any) => q.on > 0).length;
  const bankOk = Object.entries(MIN_BANK).every(([k, n]) => (s.bank[k] ?? 0) >= n) && s.sem_words >= 40;
  const healthy = !down && Date.now() - lastOk < 6000;
  const displayUrl = `${siteUrl()}/display/?k=${s.config.display_key}`;
  const saveCfg = () => act('config', { event_name: form.event_name, event_date: form.event_date, venue: form.venue, durations: Object.fromEntries(Object.entries(form.durations).map(([k, v]: any) => [k, Math.max(30, Math.round(Number(v) * 60))])), points: Object.fromEntries(Object.entries(form.points).map(([k, v]: any) => [k, Math.max(0, Math.round(Number(v)))])) }, 'Settings saved');
  const exportCsv = async () => {
    const r = await call('export'); if (!r.rows) return;
    const head = ['Rank', 'Squad #', 'Squad', 'Total', 'Recorded time (s)', ...[1, 2, 3, 4, 5].flatMap((x) => [`W${x} score`, `W${x} solved`]), 'Achievements', 'Members'];
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = r.rows.map((x: any) => [x.rank, x.num, x.squad, x.total, Math.round(x.rec_ms / 1000), ...[1, 2, 3, 4, 5].flatMap((k) => [x.worlds[k]?.score ?? 0, x.worlds[k]?.solved ?? 0]), x.badges, x.members].map(esc).join(','));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + [head.map(esc).join(','), ...lines].join('\r\n')], { type: 'text/csv' })); a.download = 'hexaverse-results.csv'; a.click();
  };
  const posters = async () => {
    const r = await call('export'); const pod = r.final?.podium ?? [];
    for (const e of pod) { const photo = await fetchPhoto(sec.current, e.squad, s.squads.find((q: any) => q.id === e.squad)?.pv ?? 0, true);
      downloadPng(await renderPoster({ event: ev.name, date: ev.date, venue: ev.venue, place: e.place, squad: e.name, num: e.num, members: e.members, total: e.total, rec: e.rec, badges: e.badges, photo, emblem: e.emblem }), `HEXAVERSE-place-${e.place}-${e.name.replace(/\W+/g, '-')}.png`); }
  };
  const Tile = ({ n, l, c = 'text-white' }: { n: any; l: string; c?: string }) => <div className="card p-4"><p className={`font-display font-bold text-4xl ${c}`}>{n}</p><p className="label mt-1">{l}</p></div>;
  const Big = ({ children, onClick, cls = 'btn-ghost', disabled = false }: any) => <button disabled={disabled} onClick={onClick} className={`${cls} min-h-[72px] text-base w-full`}>{children}</button>;

  return (
    <div className="min-h-screen bg-[#0b0e17] text-white"><div className="max-w-6xl mx-auto p-5 space-y-5">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold flex-1">{ev.name} <span className="text-dim font-body text-base font-medium">· Host</span></h1>
        <span className={`chip ${healthy ? '!border-win text-win' : '!border-danger text-danger'}`}>● {healthy ? `System healthy · ${lat} ms` : 'Connection problem — retrying'}</span>
        <span className="chip">{phase.replace('_', ' ')}{ev.paused ? ' · PAUSED' : ''}</span>
        <button className="btn-ghost !min-h-[40px] text-xs" onClick={() => { loadEvents(); setView('events'); }}>← Events</button>
        <a className="btn-ghost !min-h-[40px] text-xs" href={displayUrl} target="_blank" rel="noreferrer">Open projector display ↗</a>
      </header>
      {note && <div role="status" className="rounded-xl border border-cyan bg-cyan/10 px-4 py-2 text-cyan font-semibold">{note}</div>}

      {pre ? (<>
        <section className="grid md:grid-cols-[300px_1fr] gap-5">
          <div className="card p-4 text-center">{qr && <img src={qr} alt="Registration QR code" className="w-full rounded-xl bg-white" />}<p className="label mt-3">Players scan to register</p><p className="text-cyan text-sm break-all">{siteUrl()}</p></div>
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3"><Tile n={ev.players} l="Participants" c="text-cyan" /><Tile n={ev.squads} l="Squads" c="text-glitch" /><Tile n={s.connected} l="Connected devices" c="text-win" /><Tile n={`${ready}/${ev.squads}`} l="Ready squads" c="text-gold" /></div>
            {s.unassigned > 0 && <p className="text-gold text-sm">{s.unassigned} registered player(s) have no squad yet. They are placed automatically when you start.</p>}
            {phase === 'PRACTICE' ? (<div className="card p-5 flex items-center gap-4"><div className="flex-1"><p className="label">Practice round running</p><p className="font-display font-bold text-5xl tabular-nums">{fmtClock(left)}</p></div><button className="btn-ghost" onClick={() => act('skip', {}, 'Practice ended')}>End practice now</button></div>) : (
              <div className="grid sm:grid-cols-[1fr_auto] gap-3">
                <button className="btn-primary min-h-[96px] text-3xl" onClick={() => ask({ title: 'Start the event?', body: `${ev.players} players in ${ev.squads} squads. A 10-second countdown begins on every screen, then all five worlds run automatically. You will not need to press anything else.`, run: () => act('start', {}, 'Event started') })}>▶ START EVENT</button>
                <button className="btn-ghost min-h-[96px]" onClick={() => ask({ title: 'Run a practice round?', body: 'A short warm-up with sample puzzles. Nothing counts and everything is wiped afterwards.', run: () => act('practice', {}, 'Practice started') })}>Practice mode</button>
              </div>)}
            <div className="grid sm:grid-cols-2 gap-3">
              <div className={`card p-4 ${bankOk ? '' : 'border-danger'}`}><p className="label mb-2">Question-bank health {bankOk ? '✓' : '— NOT READY'}</p>
                {[1, 2, 3, 4, 5].map((k) => <p key={k} className="text-sm flex justify-between"><span style={{ color: WORLDS[k].c }}>{WORLDS[k].name}</span><span className={(s.bank[k] ?? 0) >= MIN_BANK[k] ? 'text-win' : 'text-danger'}>{s.bank[k] ?? 0} / min {MIN_BANK[k]}</span></p>)}
                <p className="text-sm flex justify-between"><span className="text-dim">Semantic rank tables</span><span className={s.sem_words >= 40 ? 'text-win' : 'text-danger'}>{s.sem_words} words</span></p></div>
              <div className="card p-4"><p className="label mb-2">System health</p>
                <p className="text-sm flex justify-between"><span className="text-dim">Database round trip</span><span className={lat < 800 ? 'text-win' : 'text-gold'}>{lat} ms</span></p>
                <p className="text-sm flex justify-between"><span className="text-dim">Clock offset to server</span><span>{Math.round(offset)} ms</span></p>
                <p className="text-sm flex justify-between"><span className="text-dim">Timeline</span><span className="text-win">server-driven</span></p>
                <p className="text-sm flex justify-between"><span className="text-dim">Projector photos</span><span>{s.config.display_photos ? 'on' : 'off'}</span></p></div>
            </div>
          </div>
        </section>
        <section className="card p-4 space-y-3"><p className="label">Event settings</p>
          <div className="grid sm:grid-cols-3 gap-3">{[['event_name', 'Event name'], ['event_date', 'Date'], ['venue', 'Venue']].map(([k, l]) => <label key={k} className="text-sm text-dim">{l}<input className="field mt-1" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></label>)}</div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">{[1, 2, 3, 4, 5, 0].map((k) => <label key={k} className="text-xs text-dim">{k ? WORLDS[k].short : 'PRACTICE'} min<input type="number" min={0.5} step={0.5} className="field mt-1 !px-2" value={form.durations[k]} onChange={(e) => setForm({ ...form, durations: { ...form.durations, [k]: e.target.value } })} /></label>)}</div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">{[1, 2, 3, 4, 5].map((k) => <label key={k} className="text-xs text-dim">{WORLDS[k].short} pts<input type="number" min={0} className="field mt-1 !px-2" value={form.points[k]} onChange={(e) => setForm({ ...form, points: { ...form.points, [k]: e.target.value } })} /></label>)}</div>
          <div className="flex flex-wrap gap-3 items-center">
            <button className="btn-primary !min-h-[44px] text-sm" onClick={saveCfg}>Save settings</button>
            <label className="chip !py-2 cursor-pointer"><input type="checkbox" className="accent-cyan mr-1" checked={s.config.squad_size === 3} onChange={(e) => act('config', { squad_size: e.target.checked ? 3 : 4 })} /> 3-player squads</label>
            <label className="chip !py-2 cursor-pointer"><input type="checkbox" className="accent-cyan mr-1" checked={s.config.require_emp_id} onChange={(e) => act('config', { require_emp_id: e.target.checked })} /> Ask for employee ID</label>
            <label className="chip !py-2 cursor-pointer"><input type="checkbox" className="accent-cyan mr-1" checked={s.config.display_photos} onChange={(e) => act('config', { display_photos: e.target.checked })} /> Show squad photos on projector</label>
            <span className="text-xs text-dim">Total play time: {[1, 2, 3, 4, 5].reduce((a, k) => a + Number(form.durations[k] || 0), 0)} min</span>
          </div>
        </section>
      </>) : (<>
        <section className="card p-6 grid md:grid-cols-[1fr_auto] gap-6 items-center" style={w ? { borderColor: WORLDS[w].c } : {}}>
          <div><p className="label">{over ? 'Event finished' : w ? `World 0${w} of 05` : phase === 'RESULTS' ? 'Suspense before the reveal' : 'Starting'}</p>
            <p className="font-display font-bold text-4xl" style={{ color: w ? WORLDS[w].c : '#fff' }}>{w ? WORLDS[w].name : phase.replace('_', ' ')}</p>
            <p className="text-dim text-sm mt-1">{ev.paused ? 'Paused — the clock is frozen for every squad.' : over ? 'Scores are final.' : 'Running automatically. The next phase starts by itself, even if this tab is closed.'}</p></div>
          <div className={`font-display font-bold text-8xl tabular-nums ${ev.paused ? 'text-gold' : left < 30000 ? 'text-danger' : ''}`}>{ev.ends ? fmtClock(left) : '—'}</div>
        </section>
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3"><Tile n={`${onSquads}/${ev.squads}`} l="Connected squads" c="text-win" /><Tile n={s.connected} l="Connected devices" c="text-cyan" /><Tile n={s.submitted} l="Answers submitted this world" c="text-gold" /><Tile n={s.resolved} l="Challenges resolved" c="text-glitch" /></section>
        {!over ? (<section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {ev.paused ? <Big cls="btn-primary" onClick={() => act('resume', {}, 'Resumed')}>▶ RESUME</Big> : <Big cls="btn-gold" onClick={() => act('pause', {}, 'Paused')}>⏸ PAUSE</Big>}
          <Big disabled={w === null} onClick={() => act('extend', { secs: 60 }, 'Round extended by 60 seconds')}>＋ EXTEND ROUND 60s</Big>
          <Big onClick={() => act('lb', { on: !s.lb_setting }, s.lb_setting ? 'Leaderboard hidden' : 'Leaderboard shown')}>{s.lb_setting ? '🙈 HIDE' : '👁 SHOW'} LEADERBOARD</Big>
          <Big onClick={() => ask({ title: 'Emergency skip?', danger: true, body: `This ends ${w ? WORLDS[w].name : 'the current phase'} immediately for every squad. Points already earned are kept. Use only if something has gone wrong.`, run: () => act('skip', {}, 'Phase skipped') })}>⏭ EMERGENCY SKIP ROUND</Big>
          <div className="col-span-2 lg:col-span-1 flex gap-2"><input className="field flex-1 min-w-0 !text-sm" placeholder="Message to all players" maxLength={140} value={msg} onChange={(e) => setMsg(e.target.value)} /><button className="btn-primary !px-3 text-xs" disabled={!msg.trim()} onClick={() => { act('broadcast', { msg }, 'Message broadcast'); setMsg(''); }}>BROADCAST</button></div>
        </section>) : (<section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Big cls="btn-gold" onClick={() => act('replay', {}, 'Reveal replaying on all screens')}>↻ REPLAY WINNER REVEAL</Big><Big onClick={exportCsv}>⬇ EXPORT CSV</Big><Big onClick={posters}>🏆 DOWNLOAD PODIUM POSTERS</Big>
          <Big onClick={() => act('lb', { on: !s.lb_setting })}>{s.lb_setting ? 'HIDE' : 'SHOW'} LEADERBOARD</Big></section>)}
        {phase !== 'RESULTS' && <p className="text-xs text-dim">The projector hides rankings automatically during the Final Vault and until the reveal.</p>}
      </>)}

      <section className="card">
        <button className="w-full p-4 flex justify-between font-display font-bold" onClick={() => setMore(!more)} aria-expanded={more}><span>Squads, photos and advanced controls</span><span>{more ? '▲' : '▼'}</span></button>
        {more && (<div className="p-4 pt-0 space-y-4">
          <div className="flex flex-wrap gap-2">
            <button className="btn-ghost !min-h-[40px] text-xs" onClick={exportCsv}>Export CSV</button>
            {pre && <button className="btn-ghost !min-h-[40px] text-xs" onClick={() => { act('broadcast', { msg }, 'Message broadcast'); }} disabled={!msg.trim()}>Broadcast ↓</button>}
            {pre && <input className="field !min-h-[40px] !text-sm max-w-xs" placeholder="Lobby announcement" maxLength={140} value={msg} onChange={(e) => setMsg(e.target.value)} />}
            <button className="btn-ghost !min-h-[40px] text-xs" onClick={() => navigator.clipboard?.writeText(displayUrl).then(() => setNote('Projector link copied'))}>Copy projector link</button>
            <button className="btn-ghost !min-h-[40px] text-xs" onClick={() => ask({ title: 'New projector key?', body: 'The current projector link stops working. Reopen the display from this dashboard.', run: () => act('new_display_key', {}, 'New projector key issued') })}>New projector key</button>
            <button className="btn-ghost !min-h-[40px] text-xs !text-danger" onClick={() => ask({ title: 'Delete every squad photo?', danger: true, word: 'DELETE', body: 'Removes all uploaded photos from the database. Squads fall back to emblems. Do this after the event for data retention.', run: () => act('purge_photos', {}, 'All photos deleted') })}>Delete all photos</button>
            <button className="btn-ghost !min-h-[40px] text-xs !text-danger" onClick={() => ask({ title: 'Reset the event?', danger: true, word: 'RESET', body: 'Clears every score and returns to the lobby. Squads and players are kept. Use this to recover from a false start.', run: () => act('reset', { confirm: 'RESET' }, 'Event reset to lobby') })}>Reset event</button>
            <button className="btn-ghost !min-h-[40px] text-xs !text-danger" onClick={() => ask({ title: 'Wipe everything?', danger: true, word: 'WIPE', body: 'Deletes all players, squads, photos and scores. Only for cleaning up after a rehearsal or after the event.', run: () => act('wipe', { confirm: 'WIPE' }, 'All data wiped') })}>Wipe all data</button>
          </div>
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-dim"><th className="p-2">#</th><th>Squad</th><th>Code</th><th>Members</th><th>Online</th><th>Photo</th><th>Rank</th><th>Points</th><th>Time</th></tr></thead>
            <tbody>{s.squads.map((q: any) => (<tr key={q.id} className="border-t border-line align-middle">
              <td className="p-2 font-display font-bold">{String(q.num).padStart(2, '0')}</td><td className="font-semibold">{q.name}{q.ready ? <span className="text-win"> ✓</span> : ''}</td><td className="font-mono text-gold">{q.code}</td>
              <td className="text-dim text-xs max-w-[260px]">{q.members.join(', ')}</td><td className={q.on === q.n ? 'text-win' : q.on ? 'text-gold' : 'text-danger'}>{q.on}/{q.n}</td>
              <td>{q.pv ? (<span className="flex items-center gap-2"><SquadPhoto auth={sec.current} squad={q.id} pv={q.pv} emblem={q.emblem} size={56} /><span className="text-xs">{q.consent ? <span className="text-win">consent ✓</span> : <span className="text-gold">squad-only</span>}<br /><button className="text-danger underline" onClick={() => ask({ title: `Remove ${q.name}'s photo?`, danger: true, body: 'The squad falls back to its emblem everywhere.', run: () => act('remove_photo', { squad: q.id }, 'Photo removed') })}>remove</button></span></span>) : <span className="text-dim">{q.photo_done ? 'emblem' : 'pending'}</span>}</td>
              <td>{q.rank ?? '—'}</td><td className="font-display font-bold text-gold">{q.total ?? 0}</td><td className="text-dim">{q.rec ? fmtRec(q.rec) : '—'}</td></tr>))}</tbody></table></div>
        </div>)}
      </section>
    </div>
      {confirm && (<div className="fixed inset-0 z-50 bg-black/75 grid place-items-center p-6" role="alertdialog" aria-label={confirm.title}><div className="card p-6 max-w-md w-full space-y-4">
        <h2 className="text-2xl font-bold">{confirm.title}</h2><p className="text-dim">{confirm.body}</p>
        {confirm.word && <input className="field" placeholder={`Type ${confirm.word} to confirm`} value={typed} onChange={(e) => setTyped(e.target.value.toUpperCase())} autoFocus />}
        <div className="flex gap-3"><button className="btn-ghost flex-1" onClick={() => setConfirm(null)}>Cancel</button>
          <button className={`${confirm.danger ? 'btn bg-danger text-white' : 'btn-primary'} flex-1`} disabled={!!confirm.word && typed !== confirm.word} onClick={() => { confirm.run(typed); setConfirm(null); }}>Confirm</button></div></div></div>)}
    </div>
  );
}
