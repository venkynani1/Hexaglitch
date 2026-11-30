// Collectible cards drawn on a canvas so PNG/PDF downloads are pixel-identical on every phone.
import QRCode from 'qrcode';
import { loadImage } from './img';
import { BADGES, WORLDS, fmtRec, ordinal } from './game';

const W = 1080;
const F = '"Chakra Petch", system-ui, sans-serif';
const B = '"Manrope Variable", system-ui, sans-serif';
type G = CanvasRenderingContext2D;

async function fonts() { try { await Promise.all([document.fonts.load(`700 40px ${F}`), document.fonts.load(`600 40px ${F}`), document.fonts.load(`500 30px ${B}`)]); } catch {} }
function rr(g: G, x: number, y: number, w: number, h: number, r: number) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function hex(g: G, cx: number, cy: number, r: number) { g.beginPath(); for (let i = 0; i < 6; i++) { const a = (Math.PI / 3) * i - Math.PI / 2; g.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); } g.closePath(); }
function holo(g: G, x0: number, y0: number, x1: number, y1: number) { const gr = g.createLinearGradient(x0, y0, x1, y1); ['#22D3EE', '#A855F7', '#FBBF24', '#34D399', '#22D3EE'].forEach((c, i) => gr.addColorStop(i / 4, c)); return gr; }
function fit(g: G, text: string, maxW: number, size: number, weight = 700, font = F) { let s = size; do { g.font = `${weight} ${s}px ${font}`; s -= 2; } while (g.measureText(text).width > maxW && s > 18); }

function base(h: number, accent = '#22D3EE') {
  const c = document.createElement('canvas'); c.width = W; c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0A0D18'; g.fillRect(0, 0, W, h);
  let gr = g.createRadialGradient(W / 2, 0, 0, W / 2, 0, 900); gr.addColorStop(0, accent + '55'); gr.addColorStop(1, 'transparent'); g.fillStyle = gr; g.fillRect(0, 0, W, h);
  gr = g.createRadialGradient(W / 2, h, 0, W / 2, h, 800); gr.addColorStop(0, '#A855F744'); gr.addColorStop(1, 'transparent'); g.fillStyle = gr; g.fillRect(0, 0, W, h);
  g.strokeStyle = '#ffffff0d'; g.lineWidth = 2;
  for (let y = 0; y < h + 100; y += 104) for (let x = 0; x < W + 100; x += 120) { hex(g, x + ((y / 104) % 2) * 60, y, 58); g.stroke(); }
  g.lineWidth = 10; g.strokeStyle = holo(g, 0, 0, W, h); rr(g, 22, 22, W - 44, h - 44, 54); g.stroke();
  g.lineWidth = 2; g.strokeStyle = '#ffffff33'; rr(g, 40, 40, W - 80, h - 80, 40); g.stroke();
  return { c, g };
}
function wordmark(g: G, y: number, size = 92) {
  g.font = `700 ${size}px ${F}`; g.textBaseline = 'alphabetic';
  const parts: [string, string][] = [['HE', '#fff'], ['X', '#22D3EE'], ['A', '#fff'], ['GLITCH', '#A855F7']];
  const total = parts.reduce((a, [t]) => a + g.measureText(t).width, 0);
  let x = (W - total) / 2;
  for (const [t, col] of parts) {
    if (t === 'X') { g.fillStyle = '#A855F7'; g.fillText(t, x + 5, y); g.fillStyle = '#F43F7A'; g.fillText(t, x - 4, y); }
    if (t === 'GLITCH') { const gr = g.createLinearGradient(x, 0, x + g.measureText(t).width, 0); gr.addColorStop(0, '#22D3EE'); gr.addColorStop(1, '#A855F7'); g.fillStyle = gr; } else g.fillStyle = col;
    g.fillText(t, x, y); x += g.measureText(t).width;
  }
  g.textAlign = 'center'; g.fillStyle = '#22D3EE'; g.font = `600 26px ${F}`; g.fillText('U N L O C K .   D E C O D E .   D O M I N A T E .', W / 2, y + 48);
}
async function photoBox(g: G, photo: string | null, emblem: number, x: number, y: number, w: number, h: number, label: string) {
  g.save(); rr(g, x, y, w, h, 34); g.clip();
  let drawn = false;
  if (photo) { try { const img = await loadImage(photo); const s = Math.max(w / img.width, h / img.height); g.drawImage(img, x + (w - img.width * s) / 2, y + (h - img.height * s) / 2, img.width * s, img.height * s); drawn = true; } catch {} }
  if (!drawn) {
    const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, '#16213f'); gr.addColorStop(1, '#2a1450'); g.fillStyle = gr; g.fillRect(x, y, w, h);
    const cols = ['#22D3EE', '#A855F7', '#FBBF24', '#34D399', '#F43F7A', '#60A5FA', '#FB923C', '#E879F9'];
    g.lineWidth = 12; g.strokeStyle = cols[emblem % 8]; hex(g, x + w / 2, y + h / 2, h * 0.34); g.stroke();
    g.fillStyle = cols[emblem % 8] + '33'; hex(g, x + w / 2, y + h / 2, h * 0.27); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; fit(g, label, w * 0.4, h * 0.2); g.fillText(label, x + w / 2, y + h / 2 + h * 0.07);
  }
  g.restore();
  g.lineWidth = 5; g.strokeStyle = holo(g, x, y, x + w, y + h); rr(g, x, y, w, h, 34); g.stroke();
}
function field(g: G, label: string, value: string, x: number, y: number, maxW: number, size = 40) {
  g.textAlign = 'left'; g.fillStyle = '#8B95B5'; g.font = `600 22px ${F}`; g.fillText(label.toUpperCase().split('').join(' '), x, y);
  g.fillStyle = '#fff'; fit(g, value || '—', maxW, size, 700); g.fillText(value || '—', x, y + size + 6);
}

export type PassData = { event: string; date: string; venue: string; name: string; role: string; squad: string; num: number; pid: string; photo: string | null; emblem: number; verifyUrl: string };
export async function renderPass(d: PassData): Promise<HTMLCanvasElement> {
  await fonts();
  const H = 1680; const { c, g } = base(H);
  wordmark(g, 170);
  g.fillStyle = '#FBBF24'; rr(g, 250, 250, W - 500, 54, 27); g.fill();
  g.fillStyle = '#0A0D18'; g.font = `700 26px ${F}`; g.textAlign = 'center'; g.fillText('OFFICIAL EVENT ACCESS PASS', W / 2, 287);
  await photoBox(g, d.photo, d.emblem, 110, 340, 860, 645, `#${String(d.num).padStart(2, '0')}`);
  g.textAlign = 'center'; g.fillStyle = '#fff'; fit(g, d.name.toUpperCase(), 860, 84); g.fillText(d.name.toUpperCase(), W / 2, 1090);
  const role = d.role.toUpperCase(); g.font = `700 32px ${F}`; const rw = g.measureText(role).width + 70;
  g.fillStyle = '#22D3EE'; rr(g, (W - rw) / 2, 1118, rw, 58, 29); g.fill(); g.fillStyle = '#0A0D18'; g.fillText(role, W / 2, 1159);
  field(g, 'Squad', d.squad, 110, 1260, 560, 48);
  field(g, 'Squad No.', `#${String(d.num).padStart(2, '0')}`, 110, 1370, 250);
  field(g, 'Player ID', d.pid, 370, 1370, 320, 36);
  field(g, 'Date', d.date, 110, 1480, 250, 34);
  field(g, 'Venue', d.venue, 370, 1480, 320, 34);
  const qr = await QRCode.toCanvas(d.verifyUrl, { margin: 1, width: 250, color: { dark: '#0A0D18', light: '#ffffff' } });
  g.fillStyle = '#fff'; rr(g, 716, 1236, 270, 270, 24); g.fill(); g.drawImage(qr, 726, 1246, 250, 250);
  g.textAlign = 'center'; g.fillStyle = '#8B95B5'; g.font = `600 20px ${F}`; g.fillText('S C A N   T O   V E R I F Y', 851, 1540);
  g.fillStyle = '#34D399'; g.font = `700 26px ${F}`; g.fillText('●  ACCESS GRANTED  ●', W / 2, 1618);
  return c;
}

export type AchData = { event: string; date: string; name: string; role: string; squad: string; num: number; photo: string | null; emblem: number;
  rank: number; count: number; total: number; rec: number; worlds: { w: number; score: number; solved: number }[]; badges: string[] };
export async function renderAchievement(d: AchData): Promise<HTMLCanvasElement> {
  await fonts();
  const H = 1680; const top3 = d.rank <= 3; const { c, g } = base(H, top3 ? '#FBBF24' : '#22D3EE');
  wordmark(g, 160, 80);
  g.textAlign = 'center'; g.fillStyle = top3 ? '#FBBF24' : '#34D399'; g.font = `700 34px ${F}`;
  g.fillText(d.rank === 1 ? '★  HEXAGLITCH CHAMPION  ★' : top3 ? '★  PODIUM FINISHER  ★' : 'GLITCH SURVIVOR — MISSION COMPLETE', W / 2, 262);
  await photoBox(g, d.photo, d.emblem, 190, 300, 700, 525, `#${String(d.num).padStart(2, '0')}`);
  g.textAlign = 'center'; g.fillStyle = '#fff'; fit(g, d.name.toUpperCase(), 860, 72); g.fillText(d.name.toUpperCase(), W / 2, 920);
  g.fillStyle = '#22D3EE'; fit(g, `${d.role.toUpperCase()}  ·  ${d.squad.toUpperCase()}`, 860, 34, 600); g.fillText(`${d.role.toUpperCase()}  ·  ${d.squad.toUpperCase()}`, W / 2, 972);
  const stat = (label: string, val: string, x: number) => { g.fillStyle = '#111629'; rr(g, x, 1010, 270, 150, 26); g.fill(); g.strokeStyle = '#232B45'; g.lineWidth = 2; g.stroke();
    g.textAlign = 'center'; g.fillStyle = '#8B95B5'; g.font = `600 22px ${F}`; g.fillText(label, x + 135, 1052); g.fillStyle = '#FBBF24'; fit(g, val, 240, 60); g.fillText(val, x + 135, 1126); };
  stat('FINAL RANK', `${ordinal(d.rank)} / ${d.count}`, 110); stat('TOTAL POINTS', String(d.total), 405); stat('RECORDED TIME', fmtRec(d.rec), 700);
  d.worlds.forEach((w, i) => {
    const y = 1200 + i * 62; const m = WORLDS[w.w];
    g.fillStyle = m.c; rr(g, 110, y, 12, 44, 6); g.fill();
    g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = `600 30px ${F}`; g.fillText(m.name, 140, y + 33);
    g.textAlign = 'right'; g.fillStyle = '#8B95B5'; g.font = `500 26px ${B}`; g.fillText(`${w.solved} solved`, 760, y + 33);
    g.fillStyle = m.c; g.font = `700 32px ${F}`; g.fillText(String(w.score), 970, y + 33);
  });
  const bs = d.badges.filter((b) => BADGES[b]);
  g.textAlign = 'center';
  if (bs.length) { g.fillStyle = '#FBBF24'; fit(g, bs.map((b) => BADGES[b].name.toUpperCase()).join('   ✦   '), 860, 28, 700); g.fillText(bs.map((b) => BADGES[b].name.toUpperCase()).join('   ✦   '), W / 2, 1556); }
  g.fillStyle = '#8B95B5'; g.font = `600 24px ${F}`; g.fillText(`${d.event}  ·  ${d.date}`.toUpperCase(), W / 2, 1616);
  return c;
}

export type PosterData = { event: string; date: string; venue: string; place: number; squad: string; num: number; members: string[]; total: number; rec: number; badges: string[]; photo: string | null; emblem: number };
export async function renderPoster(d: PosterData): Promise<HTMLCanvasElement> {
  await fonts();
  const H = 1500; const col = d.place === 1 ? '#FBBF24' : d.place === 2 ? '#CBD5E1' : '#F59E0B'; const { c, g } = base(H, col);
  wordmark(g, 150, 76);
  g.textAlign = 'center'; g.fillStyle = col; g.font = `700 64px ${F}`;
  g.fillText(d.place === 1 ? 'CHAMPIONS' : d.place === 2 ? 'RUNNERS-UP' : 'THIRD PLACE', W / 2, 300);
  await photoBox(g, d.photo, d.emblem, 110, 340, 860, 645, `#${String(d.num).padStart(2, '0')}`);
  g.textAlign = 'center'; g.fillStyle = '#fff'; fit(g, d.squad.toUpperCase(), 860, 80); g.fillText(d.squad.toUpperCase(), W / 2, 1090);
  g.fillStyle = '#E8ECF8'; fit(g, d.members.join('   ·   '), 880, 34, 600, B); g.fillText(d.members.join('   ·   '), W / 2, 1150);
  g.fillStyle = col; g.font = `700 54px ${F}`; g.fillText(`${d.total} PTS   ·   ${fmtRec(d.rec)}`, W / 2, 1250);
  const bs = d.badges.filter((b) => BADGES[b]).map((b) => BADGES[b].name.toUpperCase()).join('   ✦   ');
  if (bs) { g.fillStyle = '#34D399'; fit(g, bs, 860, 28, 700); g.fillText(bs, W / 2, 1320); }
  g.fillStyle = '#8B95B5'; g.font = `600 26px ${F}`; g.fillText([d.event, d.date, d.venue].filter(Boolean).join('  ·  ').toUpperCase(), W / 2, 1410);
  return c;
}

export function downloadPng(c: HTMLCanvasElement, name: string) {
  c.toBlob((b) => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/png');
}
export async function downloadPdf(c: HTMLCanvasElement, name: string) {
  const { jsPDF } = await import('jspdf');
  const w = 108, h = (c.height / c.width) * w;
  const pdf = new jsPDF({ unit: 'mm', format: [w, h], orientation: 'portrait', compress: true });
  pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, w, h);
  pdf.save(name);
}
