// Menyiapkan gambar unggahan untuk logo dan favicon: PNG/JPG dikecilkan di peramban, SVG disaring. Hasil berupa data URL yang kecil.

import { BATAS_DATA_URL, dataUrlGambarSah, dataUrlSvg, saringSvg } from '../model/identitas';

export type TujuanGambar = 'logo' | 'favicon';
export type HasilGambar = { ok: true; dataUrl: string; info: string } | { ok: false; pesan: string };

const BATAS_BERKAS = 5 * 1024 * 1024;
const SISI_LOGO = 256;
const SISI_FAVICON = 64;

const kb = (dataUrl: string) => Math.max(1, Math.round((dataUrl.length * 3) / 4 / 1024));

function jenisBerkas(f: File): 'png' | 'jpeg' | 'svg' | null {
  const t = f.type.toLowerCase();
  const n = f.name.toLowerCase();
  if (t === 'image/png' || n.endsWith('.png')) return 'png';
  if (t === 'image/jpeg' || t === 'image/jpg' || /\.jpe?g$/.test(n)) return 'jpeg';
  if (t === 'image/svg+xml' || n.endsWith('.svg')) return 'svg';
  return null;
}

async function bacaGambar(f: File): Promise<{ gambar: CanvasImageSource; lebar: number; tinggi: number; tutup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    const bmp = await createImageBitmap(f);
    return { gambar: bmp, lebar: bmp.width, tinggi: bmp.height, tutup: () => bmp.close() };
  }
  const url = URL.createObjectURL(f);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { gambar: img, lebar: img.naturalWidth, tinggi: img.naturalHeight, tutup: () => undefined };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Membaca berkas unggahan dan mengembalikan data URL siap simpan, atau pesan galat yang jelas. */
export async function siapkanGambar(f: File, tujuan: TujuanGambar): Promise<HasilGambar> {
  if (f.size > BATAS_BERKAS) return { ok: false, pesan: 'Berkas terlalu besar (maksimal 5 MB).' };
  const jenis = jenisBerkas(f);
  if (!jenis) return { ok: false, pesan: 'Format tidak didukung. Pakai PNG, JPG, atau SVG.' };

  if (jenis === 'svg') {
    const h = saringSvg(await f.text());
    if (!h.ok) return { ok: false, pesan: h.pesan };
    const dataUrl = dataUrlSvg(h.svg);
    if (!dataUrlGambarSah(dataUrl)) return { ok: false, pesan: `SVG terlalu besar setelah diproses (batas ${Math.round(BATAS_DATA_URL / 1000)} KB).` };
    return { ok: true, dataUrl, info: `SVG, ${kb(dataUrl)} KB` };
  }

  let sumber;
  try {
    sumber = await bacaGambar(f);
  } catch {
    return { ok: false, pesan: 'Gambar tidak bisa dibaca. Berkas mungkin rusak; coba ekspor ulang.' };
  }
  try {
    const { gambar, lebar, tinggi } = sumber;
    if (!lebar || !tinggi) return { ok: false, pesan: 'Gambar tidak punya ukuran yang sah.' };
    const kanvas = document.createElement('canvas');
    let mime = jenis === 'jpeg' ? 'image/jpeg' : 'image/png';
    if (tujuan === 'favicon') {
      kanvas.width = SISI_FAVICON;
      kanvas.height = SISI_FAVICON;
      const skala = Math.min(SISI_FAVICON / lebar, SISI_FAVICON / tinggi);
      const w = lebar * skala;
      const h = tinggi * skala;
      kanvas.getContext('2d')?.drawImage(gambar, (SISI_FAVICON - w) / 2, (SISI_FAVICON - h) / 2, w, h);
      mime = 'image/png';
    } else {
      const skala = Math.min(1, SISI_LOGO / Math.max(lebar, tinggi));
      kanvas.width = Math.max(1, Math.round(lebar * skala));
      kanvas.height = Math.max(1, Math.round(tinggi * skala));
      const ctx = kanvas.getContext('2d');
      if (mime === 'image/jpeg' && ctx) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, kanvas.width, kanvas.height);
      }
      ctx?.drawImage(gambar, 0, 0, kanvas.width, kanvas.height);
    }
    const dataUrl = kanvas.toDataURL(mime, 0.9);
    if (!dataUrlGambarSah(dataUrl)) return { ok: false, pesan: 'Gambar masih terlalu besar setelah dikecilkan. Pakai gambar yang lebih sederhana atau SVG.' };
    return { ok: true, dataUrl, info: `${mime === 'image/png' ? 'PNG' : 'JPG'} ${kanvas.width}×${kanvas.height}, ${kb(dataUrl)} KB (dari ${lebar}×${tinggi})` };
  } finally {
    sumber.tutup();
  }
}
