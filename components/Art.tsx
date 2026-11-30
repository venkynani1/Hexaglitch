'use client';
// Original HEXAGLITCH artwork, drawn as lightweight layered SVG (no 3D, no bitmap downloads).
import { useEffect, useState } from 'react';
import { fetchPhoto } from '@/lib/api';
import { WORLDS } from '@/lib/game';

export function Logo({ size = 44, tagline = false }: { size?: number; tagline?: boolean }) {
  return (
    <div className="text-center select-none">
      <div className="font-display font-bold leading-none tracking-[.06em] whitespace-nowrap" style={{ fontSize: size }}>
        <span className="text-white">HE</span>
        <span className="a-glitch" style={{ color: '#22D3EE', textShadow: '3px 0 #A855F7, -2px 0 #F43F7A' }}>X</span>
        <span className="text-white">A</span>
        <span style={{ background: 'linear-gradient(90deg,#22D3EE,#A855F7)', WebkitBackgroundClip: 'text', color: 'transparent' }}>GLITCH</span>
      </div>
      {tagline && <div className="font-display mt-2 text-[13px] tracking-[.42em] text-cyan">UNLOCK. DECODE. DOMINATE.</div>}
    </div>
  );
}

export function Backdrop({ tint = '#22D3EE', tint2 = '#A855F7' }: { tint?: string; tint2?: string }) {
  return (
    <div className="absolute inset-0 -z-10 overflow-hidden" aria-hidden>
      <div className="absolute inset-0" style={{ background: `radial-gradient(90% 55% at 50% 0%, ${tint}26, transparent 70%), radial-gradient(80% 50% at 50% 100%, ${tint2}22, transparent 70%), #0A0D18` }} />
      <div className="stars" /><div className="stars s2" />
    </div>
  );
}

export function Portal({ size = 260, c1 = '#22D3EE', c2 = '#A855F7' }: { size?: number; c1?: string; c2?: string }) {
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} aria-hidden>
      <defs>
        <radialGradient id="pg" cx="50%" cy="50%"><stop offset="0" stopColor="#fff" stopOpacity=".9" /><stop offset=".25" stopColor={c1} stopOpacity=".8" /><stop offset=".6" stopColor={c2} stopOpacity=".45" /><stop offset="1" stopColor={c2} stopOpacity="0" /></radialGradient>
      </defs>
      <circle cx="100" cy="100" r="96" fill="url(#pg)" className="a-pulse" />
      <g className="a-spin"><polygon points="100,14 174,57 174,143 100,186 26,143 26,57" fill="none" stroke={c1} strokeWidth="2.5" strokeDasharray="34 10" /></g>
      <g className="a-spinr"><polygon points="100,34 157,67 157,133 100,166 43,133 43,67" fill="none" stroke={c2} strokeWidth="3" strokeDasharray="8 8" /></g>
      <g className="a-spin"><circle cx="100" cy="100" r="46" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="1.5" strokeDasharray="2 9" /></g>
      <ellipse cx="100" cy="100" rx="26" ry="38" fill="#0A0D18" opacity=".55" />
      <ellipse cx="100" cy="100" rx="16" ry="28" fill={c1} opacity=".35" className="a-pulse" />
    </svg>
  );
}

const rock = (c: string) => (<>
  <path d="M30 96 Q100 84 170 96 L150 128 Q128 150 112 140 Q100 162 86 142 Q66 150 52 126 Z" fill="#171d36" stroke={c} strokeOpacity=".5" strokeWidth="1.5" />
  <path d="M30 96 Q100 84 170 96 Q100 110 30 96 Z" fill={c} opacity=".28" />
</>);

// Five floating worlds. `locked` renders a mystery silhouette.
export function WorldArt({ w, size = 150, locked = false }: { w: number; size?: number; locked?: boolean }) {
  const c = WORLDS[w]?.c ?? '#94A3B8';
  const body = (() => {
    switch (w) {
      case 1: return (<>
        {[[48, 52, 14], [66, 34, 16], [86, 20, 20], [110, 40, 16], [130, 28, 14], [146, 58, 12]].map(([x, y, bw], i) => (
          <g key={i}><rect x={x} y={y} width={bw} height={98 - y} rx="2" fill="#0d2a3a" stroke={c} strokeWidth="1.2" />
            {[0, 1, 2, 3].map((k) => <rect key={k} x={x + 3} y={y + 6 + k * 10} width={bw - 6} height="2.5" fill={c} opacity={0.35 + (i + k) % 3 * 0.25} />)}</g>))}
        <text x="96" y="16" textAnchor="middle" fontSize="11" fill={c} fontFamily="Chakra Petch" fontWeight="700">Aa</text>
        <circle cx="96" cy="12" r="11" fill="none" stroke={c} strokeOpacity=".6" strokeDasharray="3 4" className="a-spin" />
      </>);
      case 2: return (<>
        <rect x="52" y="44" width="96" height="54" rx="3" fill="#221040" stroke={c} strokeWidth="1.5" />
        {[52, 78, 104, 130].map((x) => <path key={x} d={`M${x} 44 v-12 h6 v6 h6 v-6 h6 v12`} fill="#221040" stroke={c} strokeWidth="1.2" />)}
        <rect x="60" y="20" width="16" height="78" fill="#2a1450" stroke={c} strokeWidth="1.2" /><rect x="124" y="20" width="16" height="78" fill="#2a1450" stroke={c} strokeWidth="1.2" />
        <rect x="88" y="62" width="24" height="22" rx="3" fill={c} /><path d="M93 62 v-7 a7 7 0 0 1 14 0 v7" fill="none" stroke={c} strokeWidth="3" />
        <circle cx="100" cy="71" r="3" fill="#221040" /><rect x="99" y="72" width="2" height="7" fill="#221040" />
        {[66, 130].map((x) => <rect key={x} x={x} y="30" width="4" height="8" fill={c} opacity=".8" className="a-pulse" />)}
      </>);
      case 3: return (<>
        <path d="M70 98 L84 50 L116 50 L130 98 Z" fill="#2a3010" stroke={c} strokeWidth="1.5" />
        <path d="M78 50 L100 30 L122 50 Z" fill="#3a4214" stroke={c} strokeWidth="1.5" />
        {[60, 72, 84].map((y) => <line key={y} x1={86 - (y - 50) * 0.28} x2={114 + (y - 50) * 0.28} y1={y} y2={y} stroke={c} strokeOpacity=".6" />)}
        <rect x="94" y="78" width="12" height="20" fill="#0A0D18" stroke={c} />
        <path d="M36 92 Q52 74 70 90" fill="none" stroke="#FBBF24" strokeWidth="2.5" /><path d="M130 90 Q148 74 164 92" fill="none" stroke="#FBBF24" strokeWidth="2.5" />
        <circle cx="42" cy="80" r="9" fill="#3f6212" /><rect x="40" y="84" width="3" height="12" fill="#713f12" /><circle cx="158" cy="78" r="10" fill="#3f6212" /><rect x="157" y="84" width="3" height="12" fill="#713f12" />
        <circle cx="100" cy="22" r="5" fill="#FBBF24" className="a-pulse" />
      </>);
      case 4: return (<>
        <g transform="rotate(-8 100 60)"><rect x="54" y="40" width="22" height="58" fill="#3b0d24" stroke={c} strokeWidth="1.3" /><rect x="58" y="48" width="14" height="3" fill={c} /><rect x="58" y="58" width="14" height="3" fill={c} opacity=".5" /></g>
        <g transform="rotate(180 100 54)"><rect x="88" y="18" width="24" height="52" fill="#2e0b3d" stroke="#D946EF" strokeWidth="1.3" /><path d="M88 18 L100 4 L112 18 Z" fill="#D946EF" opacity=".7" /></g>
        <g transform="rotate(10 140 70)"><rect x="126" y="46" width="20" height="52" fill="#3b0d24" stroke={c} strokeWidth="1.3" /><rect x="130" y="56" width="12" height="3" fill={c} /></g>
        <rect x="70" y="30" width="30" height="5" fill="#22D3EE" opacity=".8" className="a-pulse" /><rect x="108" y="74" width="34" height="4" fill="#D946EF" opacity=".8" />
        <rect x="44" y="66" width="18" height="3" fill={c} opacity=".9" /><path d="M150 26 l10 -6 l-2 10 z" fill={c} />
      </>);
      default: return (<>
        <path d="M46 98 V52 L100 22 L154 52 V98 Z" fill="#0b2e24" stroke={c} strokeWidth="1.6" />
        <path d="M46 52 L100 22 L154 52" fill="none" stroke="#FBBF24" strokeWidth="2.5" />
        <circle cx="100" cy="68" r="24" fill="#0A0D18" stroke="#FBBF24" strokeWidth="3" />
        <g className="a-spin"><circle cx="100" cy="68" r="17" fill="none" stroke={c} strokeWidth="2" strokeDasharray="5 5" /></g>
        {[0, 72, 144, 216, 288].map((a) => <line key={a} x1="100" y1="68" x2={100 + 13 * Math.cos((a * Math.PI) / 180)} y2={68 + 13 * Math.sin((a * Math.PI) / 180)} stroke="#FBBF24" strokeWidth="2.5" />)}
        <circle cx="100" cy="68" r="4" fill="#FBBF24" />
        <rect x="52" y="60" width="8" height="38" fill="#FBBF24" opacity=".5" /><rect x="140" y="60" width="8" height="38" fill="#FBBF24" opacity=".5" />
      </>);
    }
  })();
  return (
    <svg viewBox="0 0 200 165" width={size} height={size * 0.825} aria-hidden style={locked ? { filter: 'grayscale(1) brightness(.42) contrast(1.2) drop-shadow(0 0 8px #6d7bb0)', opacity: 0.9 } : { filter: `drop-shadow(0 0 14px ${c}66)` }}>
      <ellipse cx="100" cy="150" rx="46" ry="6" fill={c} opacity=".18" />
      {rock(c)}{body}
    </svg>
  );
}

const AV: [string, string, string][] = [['#22D3EE', '#0E7490', '◆'], ['#A855F7', '#6B21A8', '▲'], ['#FBBF24', '#B45309', '●'], ['#34D399', '#047857', '■'], ['#F43F7A', '#9D174D', '✦'], ['#60A5FA', '#1D4ED8', '⬟'], ['#FB923C', '#C2410C', '✚'], ['#E879F9', '#A21CAF', '☗']];
export function Avatar({ id, size = 44, photo }: { id: string; size?: number; photo?: string | null }) {
  const [c, c2, g] = AV[(parseInt(id.replace(/\D/g, '') || '1', 10) - 1) % 8];
  if (photo) return <img src={photo} alt="" width={size} height={size} className="rounded-full object-cover" style={{ width: size, height: size, border: `2px solid ${c}` }} />;
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden>
      <polygon points="24,2 43,13 43,35 24,46 5,35 5,13" fill={c2} stroke={c} strokeWidth="2" />
      <circle cx="24" cy="19" r="8" fill={c} /><path d="M10 38 Q24 24 38 38 L24 46 Z" fill={c} opacity=".85" />
      <rect x="17" y="16" width="14" height="4" rx="2" fill="#0A0D18" /><text x="24" y="40" textAnchor="middle" fontSize="8" fill="#0A0D18">{g}</text>
    </svg>
  );
}

const EMB = ['⚡', '🜂', '✦', '⬢', '☄', '♜', '⚔', '✪'];
export function Emblem({ n, size = 64 }: { n: number; size?: number }) {
  const [c, c2] = AV[n % 8];
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden>
      <polygon points="32,3 57,17 57,47 32,61 7,47 7,17" fill="#111629" stroke={c} strokeWidth="2.5" />
      <polygon points="32,11 50,21 50,43 32,53 14,43 14,21" fill={c2} opacity=".55" />
      <text x="32" y="41" textAnchor="middle" fontSize="24" fill={c} fontFamily="Chakra Petch" fontWeight="700">{EMB[n % 8]}</text>
    </svg>
  );
}

// Squad identity: the real group selfie when available and permitted, otherwise the illustrated emblem.
export function SquadPhoto({ auth, squad, pv, emblem, size = 64, full = false, round = false, className = '' }:
  { auth: string | null; squad: number; pv: number; emblem: number; size?: number; full?: boolean; round?: boolean; className?: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true; setSrc(null);
    if (auth && pv && !document.documentElement.classList.contains('lb')) fetchPhoto(auth, squad, pv, full).then((s) => live && setSrc(s));
    return () => { live = false; };
  }, [auth, squad, pv, full]);
  if (!src) return <div className={className} style={{ width: size, height: round ? size : size * 0.75, display: 'grid', placeItems: 'center' }}><Emblem n={emblem} size={round ? size : size * 0.75} /></div>;
  return <img src={src} alt="Squad" className={`object-cover ${round ? 'rounded-full' : 'rounded-xl'} ${className}`} style={{ width: size, height: round ? size : size * 0.75 }} />;
}

export function Stars({ n, size = 18 }: { n: number; size?: number }) {
  return <span aria-label={`${n} of 3 stars`}>{[0, 1, 2].map((i) => <span key={i} style={{ fontSize: size, color: i < n ? '#FBBF24' : '#2b3352', textShadow: i < n ? '0 0 10px #FBBF2499' : 'none' }}>★</span>)}</span>;
}

// Illusions and counting figures for Glitch District / visual locks.
export function Figure({ name }: { name: string }) {
  const s = { stroke: '#E8ECF8', strokeWidth: 2.5, fill: 'none' } as const;
  if (name === 'muller') return (
    <svg viewBox="0 0 260 120" className="w-full max-w-[300px]" role="img" aria-label="Two horizontal lines of equal length. The top line ends in outward arrow fins, the bottom in inward fins.">
      <g {...s}><line x1="60" y1="35" x2="200" y2="35" /><path d="M60 35 l-18 -14 M60 35 l-18 14 M200 35 l18 -14 M200 35 l18 14" />
        <line x1="60" y1="88" x2="200" y2="88" /><path d="M60 88 l18 -14 M60 88 l18 14 M200 88 l-18 -14 M200 88 l-18 14" /></g>
    </svg>);
  if (name === 'ebbinghaus') return (
    <svg viewBox="0 0 280 130" className="w-full max-w-[320px]" role="img" aria-label="Two equal orange circles. The left is surrounded by large grey circles, the right by small grey circles.">
      <circle cx="75" cy="65" r="15" fill="#FB923C" />{[0, 60, 120, 180, 240, 300].map((a) => <circle key={a} cx={75 + 46 * Math.cos((a * Math.PI) / 180)} cy={65 + 46 * Math.sin((a * Math.PI) / 180)} r="21" fill="#64748B" />)}
      <circle cx="215" cy="65" r="15" fill="#FB923C" />{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <circle key={a} cx={215 + 24 * Math.cos((a * Math.PI) / 180)} cy={65 + 24 * Math.sin((a * Math.PI) / 180)} r="5" fill="#64748B" />)}
    </svg>);
  if (name === 'tri3' || name === 'tri4') {
    const k = name === 'tri3' ? 3 : 4;
    return (
      <svg viewBox="0 0 240 170" className="w-full max-w-[260px]" role="img" aria-label={`A large triangle. ${k - 1} straight lines run from the top corner to the base, dividing it into ${k} side-by-side triangles.`}>
        <g {...s}><polygon points="120,15 20,155 220,155" />{Array.from({ length: k - 1 }, (_, i) => <line key={i} x1="120" y1="15" x2={20 + (200 * (i + 1)) / k} y2="155" />)}</g>
      </svg>);
  }
  const n = name === 'sq2' ? 2 : 3;
  return (
    <svg viewBox="0 0 170 170" className="w-full max-w-[190px]" role="img" aria-label={`A square grid, ${n} cells by ${n} cells.`}>
      <g {...s}><rect x="15" y="15" width="140" height="140" />{Array.from({ length: n - 1 }, (_, i) => (<g key={i}><line x1={15 + (140 * (i + 1)) / n} y1="15" x2={15 + (140 * (i + 1)) / n} y2="155" /><line x1="15" y1={15 + (140 * (i + 1)) / n} x2="155" y2={15 + (140 * (i + 1)) / n} /></g>))}</g>
    </svg>);
}

const LOCK_ICON: Record<string, string> = { semantic: 'Aa', password: '✱', logic: '∑', visual: '◉', connection: '⛓' };
export function VaultArt({ locks, onPick, active, intense }: { locks: { seq: number; lock?: string | null; st?: string }[]; onPick: (seq: number) => void; active: number | null; intense: boolean }) {
  const solved = locks.filter((l) => l.st === 'solved').length;
  return (
    <svg viewBox="0 0 300 300" className="w-full max-w-[330px] mx-auto" role="group" aria-label="Vault door with five locks">
      <defs><radialGradient id="vg"><stop offset="0" stopColor="#0f3d2f" /><stop offset="1" stopColor="#081a16" /></radialGradient></defs>
      <circle cx="150" cy="150" r="146" fill="#0A0D18" stroke="#FBBF24" strokeWidth="4" />
      <g className="a-spin" style={{ animationDuration: intense ? '5s' : '30s' }}><circle cx="150" cy="150" r="137" fill="none" stroke="#FBBF24" strokeOpacity=".5" strokeWidth="3" strokeDasharray="3 13" /></g>
      <circle cx="150" cy="150" r="126" fill="url(#vg)" stroke="#34D399" strokeWidth="2" />
      {locks.map((l, i) => {
        const a = ((-90 + i * 72) * Math.PI) / 180; const x = 150 + 82 * Math.cos(a), y = 150 + 82 * Math.sin(a);
        const col = l.st === 'solved' ? '#34D399' : l.st === 'open' ? '#FBBF24' : '#475569';
        return (
          <g key={l.seq} onClick={() => l.st === 'open' && onPick(l.seq)} style={{ cursor: l.st === 'open' ? 'pointer' : 'default' }} role="button" aria-label={`${l.lock} lock: ${l.st}`}>
            <line x1="150" y1="150" x2={x} y2={y} stroke={col} strokeWidth={l.st === 'solved' ? 5 : 2} strokeOpacity={l.st === 'solved' ? 1 : 0.4} />
            <circle cx={x} cy={y} r="31" fill={l.st === 'solved' ? '#065f46' : '#111629'} stroke={col} strokeWidth={active === l.seq ? 5 : 3} className={l.st === 'open' && active !== l.seq ? 'a-pulse' : ''} />
            <text x={x} y={y + 2} textAnchor="middle" fontSize="19" fontFamily="Chakra Petch" fontWeight="700" fill={col}>{l.st === 'solved' ? '✓' : l.st === 'open' ? LOCK_ICON[l.lock || ''] : '✕'}</text>
            <text x={x} y={y + 17} textAnchor="middle" fontSize="7.5" fontFamily="Chakra Petch" fontWeight="700" fill={col} letterSpacing="1">{(l.lock || '').toUpperCase()}</text>
          </g>);
      })}
      <circle cx="150" cy="150" r="30" fill="#0A0D18" stroke="#FBBF24" strokeWidth="3" />
      <text x="150" y="158" textAnchor="middle" fontSize="24" fontFamily="Chakra Petch" fontWeight="700" fill="#FBBF24">{solved}/5</text>
    </svg>
  );
}
