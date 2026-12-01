// Thin client for the hx_* Postgres functions (PostgREST RPC). No Supabase SDK needed.
const URL_ = (process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://localhost:54321').replace(/\/$/, '');
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'dev';

export async function rpc<T = any>(fn: string, args: Record<string, unknown> = {}, opts: { timeout?: number; retries?: number } = {}): Promise<T> {
  const { timeout = 9000, retries = 0 } = opts;
  let last: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeout);
    try {
      const res = await fetch(`${URL_}/rest/v1/rpc/${fn}`, {
        method: 'POST', signal: ctl.signal,
        headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: `Bearer ${KEY}` },
        body: JSON.stringify(args),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as T;
    } catch (e) {
      last = e;
      if (attempt < retries) await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    } finally {
      clearTimeout(timer);
    }
  }
  throw last;
}

const mem: Record<string, string> = {};
export const store = {
  get(k: string): string | null { try { return localStorage.getItem(k); } catch { return mem[k] ?? null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { mem[k] = v; } },
  del(k: string) { try { localStorage.removeItem(k); } catch { delete mem[k]; } },
};

// Squad photos: fetched once per version through an authorised RPC, cached in memory.
const photoCache = new Map<string, Promise<string | null>>();
export function fetchPhoto(auth: string, squad: number, pv: number, full = false): Promise<string | null> {
  if (!pv) return Promise.resolve(null);
  const k = `${squad}:${pv}:${full ? 'f' : 't'}`;
  if (!photoCache.has(k)) {
    photoCache.set(k, rpc<string | null>('hx_photo', { p_auth: auth, p_squad: squad, p_full: full }, { retries: 1 }).catch(() => { photoCache.delete(k); return null; }));
  }
  return photoCache.get(k)!;
}

// Public address used in every QR code and share link. Set NEXT_PUBLIC_SITE_URL at build time so codes
// always point at the public domain, even when the host opens the dashboard on a protected deployment URL.
export function siteUrl(): string {
  const fixed = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '');
  return fixed || (typeof window !== 'undefined' ? window.location.origin : '');
}
