// Menyiapkan dan mengunggah gambar denah: JPG, PNG, atau PDF (halaman pertama) diubah menjadi JPEG di peramban, lalu disimpan
// ke repo dengan nama bersidik isi. Yang masuk data proyek hanya rujukannya (`identitas.denah`).

import type { DenahUnggahan } from '../model/identitas';
import { shaBlobBita, unggahKeRepo } from '../terbit/github';
import { brankasSesi, muatBrankas } from './brankasSesi';

export const BATAS_BERKAS_DENAH = 15 * 1024 * 1024;
const SISI_MAKS = 2200;
const MUTU = 0.85;

export type HasilDenah = { ok: true; denah: DenahUnggahan; info: string } | { ok: false; pesan: string };

/** Ukuran keluaran: sisi terpanjang paling besar SISI_MAKS, tanpa memperbesar gambar kecil. */
export function ukuranDenah(lebar: number, tinggi: number, maks = SISI_MAKS): { lebar: number; tinggi: number } {
  const skala = Math.min(1, maks / Math.max(lebar, tinggi));
  return { lebar: Math.max(1, Math.round(lebar * skala)), tinggi: Math.max(1, Math.round(tinggi * skala)) };
}

function kanvasPutih(lebar: number, tinggi: number): { kanvas: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const kanvas = document.createElement('canvas');
  kanvas.width = lebar;
  kanvas.height = tinggi;
  const g = kanvas.getContext('2d');
  if (!g) throw new Error('kanvas tidak tersedia');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, lebar, tinggi);
  return { kanvas, g };
}

async function dariPdf(f: File): Promise<HTMLCanvasElement> {
  const [pdfjs, pekerja] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = pekerja.default;
  const tugas = pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()), standardFontDataUrl: new URL('./pdfjs-fonts/', document.baseURI).href });
  try {
    const hal = await (await tugas.promise).getPage(1);
    const asli = hal.getViewport({ scale: 1 });
    const pandang = hal.getViewport({ scale: SISI_MAKS / Math.max(asli.width, asli.height) });
    const { kanvas } = kanvasPutih(Math.round(pandang.width), Math.round(pandang.height));
    await hal.render({ canvas: kanvas, viewport: pandang }).promise;
    return kanvas;
  } finally {
    void tugas.destroy();
  }
}

async function dariGambar(f: File): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(f);
  try {
    const u = ukuranDenah(bmp.width, bmp.height);
    const { kanvas, g } = kanvasPutih(u.lebar, u.tinggi);
    g.drawImage(bmp, 0, 0, u.lebar, u.tinggi);
    return kanvas;
  } finally {
    bmp.close();
  }
}

/** Mengubah berkas pilihan admin menjadi JPEG lalu mengunggahnya. */
export async function unggahDenah(f: File): Promise<HasilDenah> {
  const nama = f.name.toLowerCase();
  const pdf = f.type === 'application/pdf' || nama.endsWith('.pdf');
  if (!pdf && !/^image\/(png|jpe?g)$/.test(f.type) && !/\.(png|jpe?g)$/.test(nama)) return { ok: false, pesan: 'Format denah tidak didukung. Pakai JPG, PNG, atau PDF.' };
  if (f.size > BATAS_BERKAS_DENAH) return { ok: false, pesan: 'Berkas denah terlalu besar (maksimal 15 MB).' };
  await muatBrankas();
  if (!brankasSesi.terbuka || !brankasSesi.token) return { ok: false, pesan: 'Mengunggah denah perlu token GitHub. Buka brankas (atau isi token) di tab Terapkan, lalu unggah lagi.' };
  let kanvas: HTMLCanvasElement;
  try {
    kanvas = await (pdf ? dariPdf(f) : dariGambar(f));
  } catch {
    return { ok: false, pesan: 'Berkas denah tidak bisa dibaca. Coba ekspor ulang.' };
  }
  const blob = await new Promise<Blob | null>((r) => kanvas.toBlob(r, 'image/jpeg', MUTU));
  if (!blob) return { ok: false, pesan: 'Gambar denah gagal diproses.' };
  const isi = new Uint8Array(await blob.arrayBuffer());
  const berkas = `berkas/denah-${(await shaBlobBita(isi)).slice(0, 12)}.jpg`;
  const h = await unggahKeRepo({ token: brankasSesi.token, berkas: `data/terbit/${berkas}`, isi, pesan: 'Unggah denah sekolah' });
  if (!h.ok) return { ok: false, pesan: h.galat };
  return { ok: true, denah: { berkas, lebar: kanvas.width, tinggi: kanvas.height }, info: `JPG ${kanvas.width}×${kanvas.height}, ${Math.round(isi.length / 1024)} KB` };
}
