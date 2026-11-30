'use client';
import { useEffect, useState } from 'react';
import { rpc } from '@/lib/api';
import { Backdrop, Logo } from '@/components/Art';

// Public pass verification. The QR holds only an opaque player ID; this page shows public details, never tokens or PINs.
export default function Verify() {
  const [r, setR] = useState<any>(null);
  useEffect(() => { const id = new URLSearchParams(window.location.search).get('id') || ''; rpc('hx_verify', { p_id: id }, { retries: 1 }).then(setR).catch(() => setR({ valid: false, offline: true })); }, []);
  return (
    <div className="screen items-center justify-center p-6 gap-5 text-center"><Backdrop tint={r?.valid ? '#34D399' : '#F43F5E'} />
      <Logo size={34} />
      {!r ? <p className="text-dim">Verifying pass…</p> : r.valid ? (
        <div className="holo rounded-2xl p-6 w-full a-pop"><div className="text-6xl">✅</div><h1 className="text-2xl font-bold text-win mt-2">ACCESS VERIFIED</h1>
          <p className="text-3xl font-display font-bold mt-3">{r.name}</p><p className="text-cyan font-semibold capitalize">{r.role || 'Player'}</p>
          <p className="mt-2">{r.squad ? `${r.squad} · #${String(r.num).padStart(2, '0')}` : 'No squad yet'}</p><p className="text-dim text-sm mt-2">{[r.event, r.date, r.venue].filter(Boolean).join(' · ')}</p></div>
      ) : (<div className="card p-6 w-full border-danger"><div className="text-6xl">⛔</div><h1 className="text-2xl font-bold text-danger mt-2">{r.offline ? 'CANNOT VERIFY RIGHT NOW' : 'PASS NOT RECOGNISED'}</h1></div>)}
    </div>
  );
}
