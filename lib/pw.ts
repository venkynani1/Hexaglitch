// Password Prison rule engine. Mirrors hxi_pw_rule() in supabase/migrations/0002_engine.sql:
// the browser uses this for instant feedback, the server re-checks before any points are awarded.
export type Rule = { t: string; text: string; n?: number; s?: string; list?: string[]; cls?: string; min?: number; max?: number };

const SPECIAL = /[!@#$%^&*?_+=.~-]/;
const cp = (s: string) => Array.from(s);

export function checkRule(r: Rule, pw: string): boolean {
  const chars = cp(pw);
  const len = chars.length;
  const lo = pw.toLowerCase();
  const n = r.n ?? 0;
  switch (r.t) {
    case 'minlen': return len >= n;
    case 'maxlen': return len <= n;
    case 'upper': return /[A-Z]/.test(pw);
    case 'lower': return /[a-z]/.test(pw);
    case 'digit': return /[0-9]/.test(pw);
    case 'special': return SPECIAL.test(pw);
    case 'nospace': return !pw.includes(' ');
    case 'lenmod': return len % n === 0;
    case 'noletter': return !lo.includes((r.s ?? '').toLowerCase());
    case 'include': return lo.includes((r.s ?? '').toLowerCase());
    case 'any': return (r.list ?? []).some((x) => lo.includes(x.toLowerCase()));
    case 'digitsum': return (pw.match(/[0-9]/g) ?? []).reduce((a, d) => a + Number(d), 0) === n;
    case 'count': {
      const re = r.cls === 'digit' ? /[0-9]/g : r.cls === 'upper' ? /[A-Z]/g : r.cls === 'vowel' ? /[aeiouAEIOU]/g : /[!@#$%^&*?_+=.~-]/g;
      const c = (pw.match(re) ?? []).length;
      return c >= (r.min ?? 0) && c <= (r.max ?? 9999);
    }
    case 'palin': {
      const l = cp(lo);
      for (let i = 0; i + n <= l.length; i++) {
        for (const w of [n, n + 1]) {
          if (i + w > l.length) continue;
          const s = l.slice(i, i + w);
          if (s.every((c) => /^[a-z]$/.test(c)) && s.join('') === [...s].reverse().join('')) return true;
        }
      }
      return false;
    }
    case 'math': {
      for (const m of pw.matchAll(/([0-9]{1,4})([+*-])([0-9]{1,4})=([0-9]{1,8})/g)) {
        const a = Number(m[1]), b = Number(m[3]), c = Number(m[4]);
        if ((m[2] === '+' && a + b === c) || (m[2] === '-' && a - b === c) || (m[2] === '*' && a * b === c)) return true;
      }
      return false;
    }
    case 'starts': return r.cls === 'upper' ? /^[A-Z]/.test(pw) : r.cls === 'digit' ? /^[0-9]/.test(pw) : /^[!@#$%^&*?_+=.~-]/.test(pw);
    case 'ends': return r.cls === 'upper' ? /[A-Z]$/.test(pw) : r.cls === 'digit' ? /[0-9]$/.test(pw) : /[!@#$%^&*?_+=.~-]$/.test(pw);
    default: return false;
  }
}

export const checkAll = (rules: Rule[], pw: string) => cp(pw).length > 0 && cp(pw).length <= 80 && rules.every((r) => checkRule(r, pw));

// Progressive reveal: rule k+1 appears once rules 1..k are all satisfied (and stays visible afterwards).
export function visibleCount(rules: Rule[], pw: string, already: number): number {
  let k = 1;
  while (k < rules.length && rules.slice(0, k).every((r) => checkRule(r, pw))) k++;
  return Math.max(k, already);
}
