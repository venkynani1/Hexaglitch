'use client';
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { rpc, store, fetchPhoto, siteUrl } from '@/lib/api';
import { ROLES, WORLDS, type Ev, type State } from '@/lib/game';
import { avatarFromFile, compressSquadPhoto, fileToUrl, loadImage, type Crop } from '@/lib/img';
import { downloadPdf, downloadPng, renderPass } from '@/lib/cards';
import { sfx } from '@/lib/sfx';
import { Avatar, Backdrop, Logo, Portal, SquadPhoto, WorldArt } from './Art';

type Act = (fn: string, args?: Record<string, unknown>) => Promise<any>;
const ERR: Record<string, string> = {
  bad_name: 'Enter a name between 2 and 24 characters.', emp_required: 'Your employee ID is required for this event.', event_full: 'Registration is full. Please see the host.',
  no_event: 'There is no live event yet. Ask the host to create one.', bad_code: 'No squad found with that code.', squad_full: 'That squad is already full.', role_taken: 'A teammate just claimed that role. Pick another.',
  bad_pin: 'That PIN does not match anyone in this squad.', locked_out: 'Too many attempts. Wait a minute and try again.', squads_full: 'No more squads can be created. Join an existing one.',
  locked: 'Squads are locked once the event starts.', not_captain: 'Only the captain can do that.', captain_locked: 'The captain role is locked during the event.',
  bad_image: 'That file is not a supported photo.', too_large: 'That photo is too large. Try another.', captain_online: 'Your captain is still connected.',
};
export const errText = (e?: string) => (e ? ERR[e] || 'Something went wrong. Please try again.' : '');
const Err = ({ msg }: { msg: string }) => (msg ? <p role="alert" className="text-danger text-sm font-semibold text-center a-rise">{msg}</p> : null);

// ───────────── 1. Cinematic splash ─────────────
export function Splash({ ev, onEnter, onRejoined }: { ev: Ev | null; onEnter: () => void; onRejoined: (token: string) => void }) {
  const [rejoin, setRejoin] = useState(false);
  const [code, setCode] = useState(''); const [pin, setPin] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true); setErr('');
    try { const r = await rpc('hx_rejoin', { p_code: code, p_pin: pin }, { retries: 1 }); if (r.token) onRejoined(r.token); else setErr(errText(r.error)); }
    catch { setErr('Cannot reach the arena. Check your connection.'); }
    setBusy(false);
  };
  const spots = [[2, 9, 1], [72, 6, 2], [-8, 58, 3], [80, 60, 4], [37, 1, 5]];
  return (
    <div className="screen">
      <Backdrop />
      <div className="absolute inset-0 fx" aria-hidden>
        {spots.map(([l, t, w], i) => (
          <div key={w} className="absolute a-float" style={{ left: `${l}%`, top: `${t}%`, animationDelay: `${i * 0.7}s`, opacity: 0.85 }}><WorldArt w={w} size={96} locked /></div>))}
      </div>
      <div className="flex-1 flex flex-col items-center justify-center gap-2 px-6 relative">
        <Portal size={250} />
        <div className="-mt-6"><Logo size={46} tagline /></div>
        <p className="font-display text-dim tracking-[.3em] text-xs mt-3">THE ULTIMATE BRAIN RACE</p>
      </div>
      <div className="p-6 pb-8 space-y-3 relative">
        {ev && ev.active === false ? (<div className="card p-4 text-center space-y-3 a-rise">
          <p className="font-display font-bold text-lg">NO LIVE EVENT RIGHT NOW</p><p className="text-dim text-sm">The arena opens as soon as the host creates an event. This page refreshes by itself.</p>
          <a className="btn-gold w-full" href="/host/">Host: create an event</a></div>)
        : !rejoin ? (<>
          <button className="btn-primary w-full text-lg" onClick={() => { sfx.go(); onEnter(); }}>Enter the Arena</button>
          <button className="w-full text-dim text-sm underline underline-offset-4 py-2" onClick={() => setRejoin(true)}>Rejoin existing session</button>
          <p className="text-center text-xs text-dim">{[ev?.name !== 'HEXAVERSE' ? ev?.name : '', ev?.date, ev?.venue].filter(Boolean).join(' · ')} <a href="/host/" className="underline ml-1">Host</a></p>
        </>) : (
          <div className="card p-4 space-y-3 a-rise">
            <p className="label">Rejoin your squad</p>
            <input className="field uppercase tracking-[.3em] text-center font-display" placeholder="SQUAD CODE" maxLength={5} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoCapitalize="characters" />
            <input className="field tracking-[.3em] text-center font-display" placeholder="YOUR RECOVERY PIN" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
            <Err msg={err} />
            <div className="flex gap-2"><button className="btn-ghost flex-1" onClick={() => setRejoin(false)}>Back</button>
              <button className="btn-primary flex-1" disabled={busy || code.length < 5 || pin.length < 6} onClick={go}>Rejoin</button></div>
            <p className="text-xs text-dim text-center">Your PIN is shown in your squad lobby. A teammate can read out the squad code.</p>
          </div>)}
      </div>
    </div>
  );
}

// ───────────── 2. Registration ─────────────
export function Register({ ev, onDone, onBack }: { ev: Ev | null; onDone: (token: string) => void; onBack: () => void }) {
  const [name, setName] = useState(''); const [emp, setEmp] = useState(''); const [avatar, setAvatar] = useState('a1');
  const [selfie, setSelfie] = useState<string | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const pick = async (f?: File) => { if (!f) return; try { const s = avatarFromFile(await loadImage(await fileToUrl(f))); setSelfie(s); store.set('hx_selfie', s); } catch { setErr('Could not read that photo.'); } };
  const go = async () => {
    setBusy(true); setErr('');
    try { const r = await rpc('hx_register', { p_name: name, p_emp: emp || null, p_avatar: avatar }, { retries: 1 }); if (r.token) { if (!selfie) store.del('hx_selfie'); onDone(r.token); } else setErr(errText(r.error)); }
    catch { setErr('Cannot reach the arena. Check your connection.'); }
    setBusy(false);
  };
  return (
    <div className="screen"><Backdrop />
      <div className="flex-1 overflow-y-auto p-6 space-y-5">
        <button className="text-dim text-sm" onClick={onBack}>← Back</button>
        <div><p className="label">Step 1 of 3</p><h1 className="text-3xl font-bold">WHO&apos;S PLAYING?</h1></div>
        <div className="space-y-2"><label className="label" htmlFor="nm">Your name</label>
          <input id="nm" className="field" placeholder="e.g. Priya S" maxLength={24} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></div>
        {ev?.emp && <div className="space-y-2"><label className="label" htmlFor="emp">Employee ID</label>
          <input id="emp" className="field" maxLength={20} value={emp} onChange={(e) => setEmp(e.target.value)} /></div>}
        <div className="space-y-2"><p className="label">Choose your avatar</p>
          <div className="grid grid-cols-4 gap-3">
            {Array.from({ length: 8 }, (_, i) => `a${i + 1}`).map((a) => (
              <button key={a} aria-label={`Avatar ${a}`} aria-pressed={avatar === a && !selfie} onClick={() => { setAvatar(a); setSelfie(null); sfx.tap(); }}
                className={`card p-2 grid place-items-center ${avatar === a && !selfie ? 'border-cyan shadow-[0_0_18px_#22D3EE66]' : ''}`}><Avatar id={a} size={52} /></button>))}
          </div>
          <label className="btn-ghost w-full text-sm cursor-pointer">{selfie ? <><Avatar id={avatar} size={32} photo={selfie} /> Photo selected — change</> : '📷 Use my own photo instead (optional)'}
            <input type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} /></label>
          <p className="text-xs text-dim">Your own photo stays on this phone and appears on your pass only.</p>
        </div>
        <Err msg={err} />
      </div>
      <div className="p-6 pt-2"><button className="btn-primary w-full text-lg" disabled={busy || name.trim().length < 2 || (!!ev?.emp && emp.trim().length < 2)} onClick={go}>Continue</button></div>
    </div>
  );
}

// ───────────── 3. Create or join squad ─────────────
export function SquadGate({ state, act, onJoined }: { state: State; act: Act; onJoined: () => void }) {
  const [mode, setMode] = useState<'pick' | 'join'>('pick'); const [code, setCode] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const run = async (fn: string, args = {}) => { setBusy(true); setErr(''); try { const r = await act(fn, args); if (r.error) setErr(errText(r.error)); else { sfx.ok(); onJoined(); } } catch { setErr('Connection problem. Try again.'); } setBusy(false); };
  useEffect(() => {
    const j = new URLSearchParams(window.location.search).get('join');
    if (j) { setCode(j.toUpperCase().slice(0, 5)); setMode('join'); }
  }, []);
  return (
    <div className="screen"><Backdrop tint="#A855F7" />
      <div className="flex-1 flex flex-col justify-center p-6 gap-6">
        <div className="text-center"><p className="label">Step 2 of 3 · Welcome, {state.me.name}</p><h1 className="text-3xl font-bold mt-1">ASSEMBLE YOUR SQUAD</h1>
          <p className="text-dim mt-2">{state.ev.size} players. One captain. Five worlds.</p></div>
        {mode === 'pick' ? (<div className="space-y-4">
          <button className="btn-primary w-full text-xl min-h-[84px] flex-col !gap-0" disabled={busy} onClick={() => run('hx_create_squad')}>Create Squad<span className="text-xs font-body normal-case tracking-normal opacity-80">You become captain and get a join code</span></button>
          <button className="btn-gold w-full text-xl min-h-[84px] flex-col !gap-0" disabled={busy} onClick={() => setMode('join')}>Join Squad<span className="text-xs font-body normal-case tracking-normal opacity-80">Enter the code from your captain</span></button>
        </div>) : (<div className="card p-5 space-y-4 a-rise">
          <label className="label" htmlFor="jc">Squad join code</label>
          <input id="jc" className="field text-center text-3xl font-display tracking-[.4em] uppercase min-h-[68px]" maxLength={5} value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} autoCapitalize="characters" autoFocus />
          <div className="flex gap-2"><button className="btn-ghost flex-1" onClick={() => { setMode('pick'); setErr(''); }}>Back</button>
            <button className="btn-gold flex-1" disabled={busy || code.length < 5} onClick={() => run('hx_join_squad', { p_code: code })}>Join</button></div>
        </div>)}
        <Err msg={err} />
      </div>
    </div>
  );
}

// ───────────── 4–5. Role selection + squad lobby ─────────────
export function Lobby({ state, act, token, onNext }: { state: State; act: Act; token: string; onNext: () => void }) {
  const sq = state.squad!; const me = state.me; const cap = me.role === 'captain';
  const [err, setErr] = useState(''); const [qr, setQr] = useState(''); const [copied, setCopied] = useState(false); const [showPin, setShowPin] = useState(false);
  const [editing, setEditing] = useState(false); const [nm, setNm] = useState(sq.name);
  const link = typeof window !== 'undefined' ? `${siteUrl()}/?join=${sq.code}` : '';
  useEffect(() => { if (link) QRCode.toDataURL(link, { margin: 1, width: 220, color: { dark: '#0A0D18', light: '#ffffff' } }).then(setQr).catch(() => {}); }, [link]);
  const run = async (fn: string, args = {}) => { setErr(''); try { const r = await act(fn, args); if (r.error) { setErr(errText(r.error)); sfx.bad(); } else sfx.ok(); return r; } catch { setErr('Connection problem. Try again.'); } };
  const share = async () => {
    try { if (navigator.share) await navigator.share({ title: 'Join my HEXAVERSE squad', text: `Join ${sq.name} — code ${sq.code}`, url: link }); else { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800); } } catch {}
  };
  const lobbyOpen = state.ev.phase === 'LOBBY';
  return (
    <div className="screen"><Backdrop tint="#A855F7" tint2="#22D3EE" />
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        <div className="flex items-center gap-3">
          <SquadPhoto auth={token} squad={sq.id} pv={sq.pv} emblem={sq.emblem} size={72} />
          <div className="min-w-0 flex-1"><p className="label">Squad #{String(sq.num).padStart(2, '0')}</p>
            {editing ? (<div className="flex gap-2 mt-1"><input className="field !min-h-[44px] !text-base" maxLength={22} value={nm} onChange={(e) => setNm(e.target.value)} />
              <button className="btn-primary !min-h-[44px] !px-3 text-sm" onClick={async () => { const r = await run('hx_rename_squad', { p_name: nm }); if (r && !r.error) setEditing(false); }}>Save</button></div>)
              : (<h1 className="text-2xl font-bold truncate">{sq.name} {cap && lobbyOpen && <button className="text-cyan text-sm font-body font-semibold ml-1" onClick={() => setEditing(true)}>edit</button>}</h1>)}
          </div>
        </div>
        <div className="holo rounded-2xl p-4 flex items-center gap-4">
          {qr && <img src={qr} alt="Invite QR code" className="w-24 h-24 rounded-lg bg-white" />}
          <div className="flex-1 min-w-0"><p className="label">Join code</p>
            <p className="font-display font-bold text-4xl tracking-[.25em] text-gold">{sq.code}</p>
            <button className="btn-ghost !min-h-[40px] text-xs mt-2 w-full" onClick={share}>{copied ? 'Link copied ✓' : 'Share invite link'}</button></div>
        </div>
        <div><p className="label mb-2">Claim your role · {sq.members.length}/{state.ev.size} joined</p>
          <div className="grid grid-cols-2 gap-3">
            {Object.entries(ROLES).map(([key, r]) => {
              const who = sq.members.find((m) => m.role === key); const mine = me.role === key;
              const lockedCap = (key === 'captain' && !!who && !mine) || (cap && !lobbyOpen);
              return (
                <button key={key} disabled={(!!who && !mine) || mine || lockedCap} onClick={() => run('hx_claim_role', { p_role: key })} aria-label={`${r.name}: ${who ? who.name : 'available'}`}
                  className={`card p-3 text-left min-h-[108px] transition disabled:opacity-100 ${mine ? 'border-cyan shadow-[0_0_18px_#22D3EE55]' : who ? 'opacity-90' : 'border-dashed border-gold/70'}`}>
                  <div className="flex items-center justify-between"><span className="text-2xl">{r.icon}</span>{who && <span className={`w-2.5 h-2.5 rounded-full ${who.on ? 'bg-win' : 'bg-danger'}`} title={who.on ? 'Connected' : 'Offline'} />}</div>
                  <p className="font-display font-bold mt-1">{r.name.toUpperCase()}</p>
                  {who ? <p className="text-sm text-cyan truncate font-semibold">{who.name}{mine ? ' (you)' : ''}</p> : <p className="text-sm text-gold font-bold">TAP TO CLAIM</p>}
                  <p className="text-[11px] text-dim leading-tight mt-0.5">{r.blurb}</p>
                </button>);
            })}
          </div>
          {sq.members.filter((m) => !m.role).length > 0 && <p className="text-xs text-dim mt-2">Still choosing: {sq.members.filter((m) => !m.role).map((m) => m.name).join(', ')}</p>}
        </div>
        <Err msg={err} />
        <div className="card p-3 flex items-center justify-between gap-3">
          <div><p className="label">Your recovery PIN</p><p className="font-display text-xl tracking-[.3em]">{showPin ? me.pin : '••••••'}</p></div>
          <button className="btn-ghost !min-h-[40px] text-xs" onClick={() => setShowPin((v) => !v)}>{showPin ? 'Hide' : 'Show'}</button>
        </div>
        <p className="text-xs text-dim">Phone died or browser closed? Use “Rejoin existing session” with the squad code and this PIN.</p>
        {lobbyOpen && <button className="text-danger text-sm underline underline-offset-4" onClick={() => { if (confirm('Leave this squad?')) run('hx_leave_squad'); }}>Leave squad</button>}
      </div>
      <div className="p-5 pt-2"><button className="btn-primary w-full text-lg" disabled={!me.role} onClick={onNext}>{me.role ? 'Continue' : 'Claim a role to continue'}</button></div>
    </div>
  );
}

// ───────────── 6. Squad photoshoot ─────────────
export function Photoshoot({ state, act, token, onDone }: { state: State; act: Act; token: string; onDone: () => void }) {
  const sq = state.squad!; const cap = state.me.role === 'captain';
  const [img, setImg] = useState<HTMLImageElement | null>(null); const [src, setSrc] = useState('');
  const [crop, setCrop] = useState<Crop>({ zoom: 1, x: 0, y: 0 }); const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [reveal, setReveal] = useState(false);
  const drag = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);
  const pick = async (f?: File) => { if (!f) return; setErr(''); try { const u = await fileToUrl(f); setImg(await loadImage(u)); setSrc(u); setCrop({ zoom: 1, x: 0, y: 0 }); } catch { setErr('Could not read that photo. Try another.'); } };
  const confirmPhoto = async () => {
    if (!img) return; setBusy(true); setErr('');
    try { const { full, thumb } = compressSquadPhoto(img, crop); const r = await act('hx_set_photo', { p_full: full, p_thumb: thumb, p_consent: consent }); if (r.error) setErr(errText(r.error)); else { sfx.big(); setReveal(true); } }
    catch { setErr('Upload failed — you can retry, or continue with the squad emblem. The event will start either way.'); }
    setBusy(false);
  };
  const skip = async () => { setBusy(true); try { await act('hx_set_photo', { p_full: null, p_thumb: null, p_consent: false }); } catch {} setBusy(false); setReveal(true); };
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  if (reveal) return (
    <div className="screen items-center justify-center text-center p-6 gap-5"><Backdrop tint="#34D399" />
      <p className="label a-rise">Squad #{String(sq.num).padStart(2, '0')}</p>
      <div className="a-pop holo rounded-2xl p-2"><SquadPhoto auth={token} squad={sq.id} pv={sq.pv} emblem={sq.emblem} size={300} full /></div>
      <h1 className="text-4xl font-bold text-win a-pop">SQUAD REGISTERED</h1>
      <p className="text-2xl font-display font-bold">{sq.name}</p>
      <p className="text-dim">{sq.members.map((m) => m.name).join(' · ')}</p>
      <button className="btn-primary w-full text-lg mt-4" onClick={onDone}>Get your access pass</button>
    </div>);
  if (!cap) return (
    <div className="screen items-center justify-center text-center p-6 gap-4"><Backdrop />
      <SquadPhoto auth={token} squad={sq.id} pv={sq.pv} emblem={sq.emblem} size={260} full />
      <h1 className="text-2xl font-bold">{sq.photo_done ? 'SQUAD PHOTO LOCKED IN' : 'SQUAD PHOTOSHOOT'}</h1>
      <p className="text-dim">{sq.photo_done ? 'Looking sharp.' : 'Get together! Your captain is taking the squad photo on their phone.'}</p>
      <button className="btn-primary w-full" onClick={onDone}>Continue</button>
    </div>);
  return (
    <div className="screen"><Backdrop tint="#F43F7A" />
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        <div className="text-center"><p className="label">Step 3 of 3 · Squad #{String(sq.num).padStart(2, '0')}</p><h1 className="text-2xl font-bold">SQUAD PHOTOSHOOT</h1><p className="text-dim text-sm">{sq.name} · {sq.members.map((m) => m.name).join(', ')}</p></div>
        <div className="relative mx-auto w-full max-w-[420px] aspect-[4/3] rounded-2xl overflow-hidden bg-[#0D1222] border-2 border-line touch-none"
          onPointerDown={(e) => { if (img) { drag.current = { x: e.clientX, y: e.clientY, cx: crop.x, cy: crop.y }; (e.target as HTMLElement).setPointerCapture(e.pointerId); } }}
          onPointerMove={(e) => { const d = drag.current; if (d) setCrop((c) => ({ ...c, x: clamp(d.cx - (e.clientX - d.x) / 90), y: clamp(d.cy - (e.clientY - d.y) / 90) })); }}
          onPointerUp={() => { drag.current = null; }}>
          {src ? <img src={src} alt="Squad photo preview" draggable={false} className="absolute inset-0 w-full h-full object-cover pointer-events-none" style={{ transform: `scale(${crop.zoom}) translate(${(-crop.x * (crop.zoom - 1) * 50) / crop.zoom}%, ${(-crop.y * (crop.zoom - 1) * 50) / crop.zoom}%)` }} />
            : <div className="absolute inset-0 grid place-items-center text-dim text-center px-8"><div><div className="text-5xl mb-2">📸</div>Squeeze in, squad.<br />This photo is your identity for the whole event.</div></div>}
          {['top-2 left-2 border-t-4 border-l-4', 'top-2 right-2 border-t-4 border-r-4', 'bottom-2 left-2 border-b-4 border-l-4', 'bottom-2 right-2 border-b-4 border-r-4'].map((c) => <span key={c} className={`absolute w-7 h-7 border-cyan rounded-sm pointer-events-none ${c}`} />)}
          <span className="absolute top-3 left-1/2 -translate-x-1/2 chip !bg-night/70 pointer-events-none"><span className="w-2 h-2 rounded-full bg-danger a-pulse" /> REC · {sq.name}</span>
        </div>
        {img ? (<>
          <div><label className="label" htmlFor="zm">Zoom · drag the photo to reposition</label>
            <input id="zm" type="range" min={1} max={2.5} step={0.01} value={crop.zoom} onChange={(e) => setCrop((c) => ({ ...c, zoom: Number(e.target.value) }))} className="w-full accent-cyan h-10" /></div>
          <label className="card p-3 flex gap-3 items-start cursor-pointer"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 w-6 h-6 accent-cyan shrink-0" />
            <span className="text-sm">Everyone in this photo agrees to it being shown on the projector and used in shared event materials. <span className="text-dim">Leave unticked to keep it visible to your squad only.</span></span></label>
        </>) : null}
        <Err msg={err} />
      </div>
      <div className="p-5 pt-2 space-y-2">
        {img ? (<div className="flex gap-2"><label className="btn-ghost flex-1 cursor-pointer">Retake<input type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => pick(e.target.files?.[0])} /></label>
          <button className="btn-primary flex-[2]" disabled={busy} onClick={confirmPhoto}>{busy ? 'Uploading…' : 'Confirm photo'}</button></div>)
          : (<><label className="btn-primary w-full text-lg cursor-pointer">Take squad selfie<input type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => pick(e.target.files?.[0])} /></label>
            <label className="btn-ghost w-full cursor-pointer">Upload photo<input type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} /></label></>)}
        <button className="w-full text-dim text-sm underline underline-offset-4 py-1" disabled={busy} onClick={skip}>No photo — use our squad emblem</button>
      </div>
    </div>
  );
}

// ───────────── 7. Digital access pass ─────────────
export function PassScreen({ state, token, onDone }: { state: State; token: string; onDone: () => void }) {
  const sq = state.squad!; const me = state.me; const [url, setUrl] = useState(''); const canvas = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      const photo = await fetchPhoto(token, sq.id, sq.pv, true);
      const c = await renderPass({ event: state.ev.name, date: state.ev.date, venue: state.ev.venue, name: me.name, role: ROLES[me.role || '']?.name || 'Player', squad: sq.name, num: sq.num,
        pid: me.id, photo, emblem: sq.emblem, verifyUrl: `${siteUrl()}/v/?id=${me.id}` });
      if (live) { canvas.current = c; setUrl(c.toDataURL('image/jpeg', 0.9)); }
    })();
    return () => { live = false; };
  }, [token, sq.id, sq.pv, sq.name, sq.num, sq.emblem, me.name, me.role, me.id, state.ev.name, state.ev.date, state.ev.venue]);
  const file = `HEXAVERSE-pass-${me.name.replace(/\W+/g, '-')}`;
  return (
    <div className="screen"><Backdrop tint="#FBBF24" />
      <div className="flex-1 overflow-y-auto p-5 flex flex-col items-center gap-3">
        <p className="label">Your event access pass</p>
        {url ? <img src={url} alt={`Access pass for ${me.name}, ${sq.name}`} className="w-full max-w-[330px] rounded-[22px] a-pop shadow-[0_0_40px_#22D3EE44]" /> : <div className="w-full max-w-[330px] aspect-[1080/1680] card grid place-items-center text-dim">Printing your pass…</div>}
      </div>
      <div className="p-5 pt-2 space-y-2">
        <div className="flex gap-2"><button className="btn-ghost flex-1" disabled={!url} onClick={() => canvas.current && downloadPng(canvas.current, `${file}.png`)}>Download PNG</button>
          <button className="btn-ghost flex-1" disabled={!url} onClick={() => canvas.current && downloadPdf(canvas.current, `${file}.pdf`)}>Download PDF</button></div>
        <button className="btn-primary w-full text-lg" onClick={onDone}>Enter waiting arena</button>
      </div>
    </div>
  );
}

// ───────────── 8. Waiting arena ─────────────
export function Arena({ state, token, go }: { state: State; token: string; go: (v: 'lobby' | 'photo' | 'pass') => void }) {
  const sq = state.squad!; const ev = state.ev; const cap = state.me.role === 'captain';
  const ready = sq.members.every((m) => m.role) && sq.members.length >= 3;
  return (
    <div className="screen"><Backdrop />
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        <div className="flex items-center justify-between pr-12"><Logo size={22} /><span className="chip"><span className="w-2 h-2 rounded-full bg-win a-pulse" /> LIVE LOBBY</span></div>
        {ev.ann && <div role="status" className="rounded-xl border border-gold bg-gold/10 p-3 text-gold font-semibold a-rise">📣 {ev.ann}</div>}
        <div className="holo rounded-2xl p-3 text-center">
          <SquadPhoto auth={token} squad={sq.id} pv={sq.pv} emblem={sq.emblem} size={320} full className="mx-auto !w-full !h-auto aspect-[4/3]" />
          <p className="label mt-3">Squad #{String(sq.num).padStart(2, '0')}</p><h1 className="text-2xl font-bold">{sq.name}</h1>
          <span className={`chip mt-1 ${ready ? '!border-win text-win' : '!border-gold text-gold'}`}>{ready ? '✓ SQUAD READY' : `WAITING FOR TEAMMATES · code ${sq.code}`}</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {sq.members.map((m) => (
            <div key={m.id} className="card p-2.5 flex items-center gap-2 min-w-0"><Avatar id={m.avatar} size={36} photo={m.id === state.me.id ? store.get('hx_selfie') : null} />
              <div className="min-w-0"><p className="font-semibold truncate text-sm">{m.name}</p><p className="text-[11px] text-dim flex items-center gap-1"><span className={`w-2 h-2 rounded-full ${m.on ? 'bg-win' : 'bg-danger'}`} />{m.role ? ROLES[m.role].name : 'No role yet'}</p></div></div>))}
        </div>
        <div className="grid grid-cols-2 gap-2 text-center">
          <div className="card p-3"><p className="font-display text-3xl font-bold text-cyan">{ev.players}</p><p className="label">Players in</p></div>
          <div className="card p-3"><p className="font-display text-3xl font-bold text-glitch">{ev.squads}</p><p className="label">Squads formed</p></div>
        </div>
        <div className="flex gap-2">
          <button className="btn-ghost flex-1 text-xs" onClick={() => go('pass')}>🎫 My pass</button>
          <button className="btn-ghost flex-1 text-xs" onClick={() => go('lobby')}>👥 Squad</button>
          {cap && <button className="btn-ghost flex-1 text-xs" onClick={() => go('photo')}>📸 {sq.photo_done ? 'Retake' : 'Photo'}</button>}
        </div>
        <div><p className="label mb-2">Five worlds await</p>
          <div className="flex justify-between">{[1, 2, 3, 4, 5].map((w) => (<div key={w} className="text-center a-float" style={{ animationDelay: `${w * 0.5}s` }}><WorldArt w={w} size={62} locked /><p className="font-display text-xs text-dim">? ? ?</p></div>))}</div>
        </div>
        <p className="text-center text-dim text-sm pb-2">Stay on this screen. The portal opens when the host starts the event.</p>
      </div>
    </div>
  );
}
export { WORLDS };
