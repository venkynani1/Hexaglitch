// Client-side photo handling: crop, resize and re-encode on a canvas.
// Re-encoding strips EXIF/GPS metadata; nothing is sent to any third party.
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}
export function fileToUrl(f: File): Promise<string> {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(f); });
}
export type Crop = { zoom: number; x: number; y: number };  // x,y in -1..1 of the available pan range

function draw(img: HTMLImageElement, crop: Crop, w: number, h: number, q: number) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  const base = Math.max(w / img.width, h / img.height) * crop.zoom;
  const dw = img.width * base, dh = img.height * base;
  // Pan range matches the on-screen preview: half of the extra size gained by zooming.
  const px = (w * (crop.zoom - 1)) / 2, py = (h * (crop.zoom - 1)) / 2;
  g.fillStyle = '#0A0D18'; g.fillRect(0, 0, w, h);
  g.drawImage(img, (w - dw) / 2 - crop.x * px, (h - dh) / 2 - crop.y * py, dw, dh);
  return c.toDataURL('image/jpeg', q);
}
// 4:3 squad photo targeting ~300 KB, plus a small thumbnail for lists and the projector.
export function compressSquadPhoto(img: HTMLImageElement, crop: Crop): { full: string; thumb: string } {
  let w = 1280, q = 0.82, full = draw(img, crop, w, (w * 3) / 4, q);
  for (let i = 0; i < 6 && full.length > 400000; i++) {
    if (q > 0.6) q -= 0.08; else w = Math.round(w * 0.85);
    full = draw(img, crop, w, Math.round((w * 3) / 4), q);
  }
  return { full, thumb: draw(img, crop, 240, 180, 0.72) };
}
export function avatarFromFile(img: HTMLImageElement) { return draw(img, { zoom: 1, x: 0, y: 0 }, 128, 128, 0.75); }
