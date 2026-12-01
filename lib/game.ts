'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { rpc, store } from './api';

export type Ev = { phase: string; paused: boolean; started: number; play: number | null; ends: number | null; paused_at: number | null; lb: boolean; active?: boolean;
  ann: string | null; ann_at: number | null; reveal_at: number | null; name: string; date: string; venue: string; size: number; emp: boolean;
  durations: Record<string, number>; points: Record<string, number>; intro: number; players: number; squads: number; now: number; v: number };
export type Member = { id: string; name: string; role: string | null; avatar: string; on: boolean };
export type Entry = { place: number; rank: number; squad: number; num: number; name: string; total: number; rec: number; emblem: number; pv: number; members: string[]; badges: string[] };
export type Challenge = { seq: number; kind: string; lock?: string | null; max: number; att: number; title?: string; stem?: string; items?: string[]; options?: any[]; big?: boolean;
  mode?: string; tokens?: string[]; visual?: any; rules?: any[]; mine?: number[]; full?: number; partial?: number; groups?: number; split?: boolean; clues?: { mine: { i: number; t: string }[]; total: number } | null;
  guesses?: { w: string; r: number }[]; n?: number; hint?: { cat?: string; first?: string; len?: number }; last?: { w: string; r: number } | null; st?: string };
export type World = { w: number; score: number; solved: number; skipped: number; failed: number; streak: number; seq: number; bank: number; exhausted?: boolean;
  sug: { n: string; t: string }[]; ch?: Challenge; locks?: Challenge[]; vault?: number; vaults?: number };
export type State = { error?: string; ev: Ev; me: { id: string; name: string; avatar: string; role: string | null; pin: string; assists: number; emp: string | null };
  squad?: { id: number; num: number; name: string; code: string; emblem: number; consent: boolean; pv: number; photo_done: boolean; members: Member[] };
  scores?: { w: number; score: number; solved: number; skipped: number; failed: number; rec: number; best: number }[]; badges?: string[];
  world?: World; rank?: number; feed: { id: number; kind: string; msg: string; squad: number | null; pv: number; emblem: number; sname: string; num: number }[];
  final?: { podium: Entry[]; board: Entry[] | null; count: number }; mine?: Entry };

export const WORLDS: Record<number, { name: string; short: string; c: string; c2: string; tag: string; unit: string; stars: number[] }> = {
  0: { name: 'PRACTICE ARENA', short: 'PRACTICE', c: '#94A3B8', c2: '#475569', tag: 'Warm up. Nothing counts.', unit: 'solved', stars: [1, 3, 5] },
  1: { name: 'SEMANTIC CITY', short: 'SEMANTIC', c: '#22D3EE', c2: '#0E7490', tag: 'Hunt the secret word by meaning.', unit: 'words decoded', stars: [1, 2, 4] },
  2: { name: 'PASSWORD PRISON', short: 'PASSWORD', c: '#A855F7', c2: '#6B21A8', tag: 'Every rule you satisfy unlocks another.', unit: 'passwords cracked', stars: [1, 3, 5] },
  3: { name: 'CONNECTION ISLAND', short: 'CONNECTION', c: '#C8D645', c2: '#6B7A12', tag: 'Find the hidden link.', unit: 'links found', stars: [4, 8, 14] },
  4: { name: 'PARADOX DISTRICT', short: 'PARADOX', c: '#F43F7A', c2: '#9D174D', tag: 'Nothing here is what it seems.', unit: 'paradoxes solved', stars: [5, 10, 18] },
  5: { name: 'THE FINAL VAULT', short: 'VAULT', c: '#34D399', c2: '#047857', tag: 'Five locks. Crack them all.', unit: 'locks cracked', stars: [3, 6, 10] },
};
export const ROLES: Record<string, { name: string; icon: string; blurb: string }> = {
  captain: { name: 'Captain', icon: '👑', blurb: 'Submits the final answers' },
  decoder: { name: 'Decoder', icon: '🧩', blurb: 'Cracks words and codes' },
  strategist: { name: 'Strategist', icon: '🧭', blurb: 'Calls skip or stay' },
  analyst: { name: 'Analyst', icon: '🔎', blurb: 'Spots patterns and traps' },
};
export const BADGES: Record<string, { name: string; icon: string }> = {
  FIRST_DECODE: { name: 'First Decode', icon: '⚡' }, PASSWORD_MASTERS: { name: 'Password Masters', icon: '🔐' },
  UNSTOPPABLE: { name: 'Unstoppable', icon: '🔥' }, COMEBACK: { name: 'The Comeback', icon: '🚀' }, VAULT_BREAKERS: { name: 'Vault Breakers', icon: '💎' },
};
export const worldOf = (phase: string) => (phase.startsWith('WORLD_') ? Number(phase.slice(6)) : phase === 'PRACTICE' ? 0 : null);
export const stars = (w: number, solved: number) => WORLDS[w].stars.filter((t) => solved >= t).length;
export const fmtClock = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const fmtRec = (ms: number) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`; };
export const ordinal = (n: number) => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');

export type Settings = { sound: boolean; rm: boolean; lb: boolean; slow: boolean };
export function useSettings(): [Settings, (p: Partial<Settings>) => void] {
  const [s, setS] = useState<Settings>({ sound: true, rm: false, lb: false, slow: false });
  useEffect(() => { try { const v = JSON.parse(store.get('hx_settings') || '{}'); setS((o) => ({ ...o, ...v })); } catch {} }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('rm', s.rm);
    document.documentElement.classList.toggle('lb', s.lb);
    (window as any).__hxSound = s.sound;
  }, [s]);
  return [s, (p) => setS((o) => { const n = { ...o, ...p }; store.set('hx_settings', JSON.stringify(n)); return n; })];
}

// Server-synchronised clock: `now()` returns the server's time, so every timer on every device agrees.
export function useServerNow(offset: number, tickMs = 250) {
  const [, force] = useState(0);
  useEffect(() => { const t = setInterval(() => force((x) => x + 1), tickMs); return () => clearInterval(t); }, [tickMs]);
  return Date.now() + offset;
}
export function timeLeft(ev: Ev, now: number) { return ev.ends == null ? 0 : (ev.paused && ev.paused_at ? ev.ends - ev.paused_at : ev.ends - now); }

// Keeps the layout above the on-screen keyboard.
export function useViewport() {
  useEffect(() => {
    const vv = window.visualViewport;
    const set = () => document.documentElement.style.setProperty('--vh', `${vv ? vv.height : window.innerHeight}px`);
    set();
    vv?.addEventListener('resize', set); window.addEventListener('resize', set);
    return () => { vv?.removeEventListener('resize', set); window.removeEventListener('resize', set); };
  }, []);
}

export function useGame(lowBand: boolean) {
  const [token, setTok] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<State | null>(null);
  const [pub, setPub] = useState<Ev | null>(null);
  const [offset, setOffset] = useState(0);
  const [online, setOnline] = useState(true);
  const seq = useRef(0); const applied = useRef(0); const fails = useRef(0);
  const stateRef = useRef<State | null>(null); stateRef.current = state;

  const apply = useCallback((s: State | undefined | null, n: number, t0: number) => {
    if (!s || !s.ev || n < applied.current) return;
    applied.current = n;
    setOffset(s.ev.now - (t0 + Date.now()) / 2);
    if (s.error === 'no_session') { store.del('hx_token'); setTok(null); setState(null); setPub(s.ev); return; }
    if (s.me) setState(s);
  }, []);
  const setToken = useCallback((t: string | null) => { if (t) store.set('hx_token', t); else store.del('hx_token'); applied.current = ++seq.current; setState(null); setTok(t); }, []);

  useEffect(() => { setTok(store.get('hx_token')); setReady(true); }, []);

  const refresh = useCallback(async () => {
    const n = ++seq.current; const t0 = Date.now();
    try {
      if (token) apply(await rpc<State>('hx_state', { p_token: token }), n, t0);
      else { const ev = await rpc<Ev>('hx_public'); setPub(ev); setOffset(ev.now - (t0 + Date.now()) / 2); }
      fails.current = 0; setOnline(true);
    } catch { fails.current++; if (fails.current >= 2) setOnline(false); }
  }, [token, apply]);

  useEffect(() => {
    if (!ready) return;
    let stop = false; let timer: ReturnType<typeof setTimeout>;
    const loop = async () => {
      if (stop) return;
      await refresh();
      const s = stateRef.current; const phase = s?.ev.phase ?? 'LOBBY';
      let d = !token ? 6000 : phase === 'LOBBY' ? 3500 : phase.startsWith('WORLD') || phase === 'PRACTICE' ? (s?.me.role === 'captain' ? 2600 : 1700) : 2000;
      if (lowBand) d *= 1.7;
      if (document.hidden) d = 9000;
      if (fails.current) d = Math.min(1200 * 2 ** fails.current, 8000);
      timer = setTimeout(loop, d * (0.9 + Math.random() * 0.2));
    };
    loop();
    const wake = () => { if (!document.hidden) { clearTimeout(timer); loop(); } };
    document.addEventListener('visibilitychange', wake); window.addEventListener('online', wake);
    return () => { stop = true; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); window.removeEventListener('online', wake); };
  }, [ready, token, refresh, lowBand]);

  // Run an action that returns fresh state (either directly or as {status, state}).
  const act = useCallback(async (fn: string, args: Record<string, unknown> = {}): Promise<any> => {
    const n = ++seq.current; const t0 = Date.now();
    const res = await rpc<any>(fn, { p_token: token, ...args }, { retries: 2 });
    apply(res?.state ?? (res?.ev ? res : null), n, t0);
    return res;
  }, [token, apply]);

  return { token, setToken, ready, state, pub, offset, online, act, refresh };
}
