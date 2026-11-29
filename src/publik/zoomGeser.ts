/**
 * Hitungan zoom dan geser gambar pada bingkai (murni, tanpa DOM). Tampilan = skala `s` (piksel layar per piksel gambar) dan
 * pergeseran `x`, `y` (posisi pojok kiri atas gambar di bingkai).
 */
export interface Tampilan {
  s: number;
  x: number;
  y: number;
}

export interface Ukuran {
  /** lebar dan tinggi bingkai */
  vw: number;
  vh: number;
  /** lebar dan tinggi asli gambar */
  iw: number;
  ih: number;
}

/** Perbesaran maksimum sebagai kelipatan dari skala "pas layar". */
export const KALI_MAKS = 8;

/** Skala agar seluruh gambar muat di bingkai. */
export function skalaPas(u: Ukuran): number {
  return Math.min(u.vw / u.iw, u.vh / u.ih);
}

/** Tampilan "pas layar": gambar utuh di tengah bingkai. */
export function tampilanPas(u: Ukuran): Tampilan {
  const s = skalaPas(u);
  return { s, x: (u.vw - u.iw * s) / 2, y: (u.vh - u.ih * s) / 2 };
}

/** Membatasi skala dan pergeseran: tidak lebih kecil dari pas layar, tidak terlalu besar, dan gambar tidak keluar dari bingkai. */
export function batasi(t: Tampilan, u: Ukuran): Tampilan {
  const pas = skalaPas(u);
  const s = Math.min(Math.max(t.s, pas), Math.max(pas * KALI_MAKS, 1));
  const lebar = u.iw * s;
  const tinggi = u.ih * s;
  const x = lebar <= u.vw ? (u.vw - lebar) / 2 : Math.min(0, Math.max(u.vw - lebar, t.x));
  const y = tinggi <= u.vh ? (u.vh - tinggi) / 2 : Math.min(0, Math.max(u.vh - tinggi, t.y));
  return { s, x, y };
}

/** Memperbesar atau memperkecil dengan faktor tertentu; titik (cx, cy) di bingkai tetap berada di atas titik gambar yang sama. */
export function zoomDi(t: Tampilan, faktor: number, cx: number, cy: number, u: Ukuran): Tampilan {
  const s = t.s * faktor;
  const rasio = s / t.s;
  return batasi({ s, x: cx - (cx - t.x) * rasio, y: cy - (cy - t.y) * rasio }, u);
}

/** Menggeser sejauh (dx, dy) piksel layar. */
export function geserSebesar(t: Tampilan, dx: number, dy: number, u: Ukuran): Tampilan {
  return batasi({ ...t, x: t.x + dx, y: t.y + dy }, u);
}

/** Persentase perbesaran terhadap "pas layar" (100 = pas layar). */
export function persenZoom(t: Tampilan, u: Ukuran): number {
  return Math.round((t.s / skalaPas(u)) * 100);
}
