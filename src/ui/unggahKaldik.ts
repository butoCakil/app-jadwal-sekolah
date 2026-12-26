// Mengunggah kaldik asli (PDF, JPG, atau PNG) ke repo apa adanya, dengan nama bersidik isi. Yang masuk data proyek hanya rujukannya.

import type { BerkasKaldik } from '../model/kaldik';
import { shaBlobBita, unggahKeRepo } from '../terbit/github';
import { brankasSesi, muatBrankas } from './brankasSesi';

export const BATAS_BERKAS_KALDIK = 8 * 1024 * 1024;

export type HasilKaldik = { ok: true; asli: BerkasKaldik; info: string } | { ok: false; pesan: string };

/** Jenis berkas menurut isinya (bukan nama atau tipe yang diaku peramban). */
export function jenisBerkasKaldik(b: Uint8Array): 'pdf' | 'jpg' | 'png' | null {
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return 'pdf';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  return null;
}

export async function unggahKaldik(f: File): Promise<HasilKaldik> {
  if (f.size > BATAS_BERKAS_KALDIK) return { ok: false, pesan: 'Berkas kaldik terlalu besar (maksimal 8 MB).' };
  const isi = new Uint8Array(await f.arrayBuffer());
  const jenis = jenisBerkasKaldik(isi);
  if (!jenis) return { ok: false, pesan: 'Format kaldik tidak didukung. Pakai PDF, JPG, atau PNG.' };
  await muatBrankas();
  if (!brankasSesi.terbuka || !brankasSesi.token) return { ok: false, pesan: 'Mengunggah kaldik perlu token GitHub. Buka brankas (atau isi token) di tab Terapkan, lalu unggah lagi.' };
  const berkas = `berkas/kaldik-${(await shaBlobBita(isi)).slice(0, 12)}.${jenis}`;
  const h = await unggahKeRepo({ token: brankasSesi.token, berkas: `data/terbit/${berkas}`, isi, pesan: 'Unggah kalender pendidikan' });
  if (!h.ok) return { ok: false, pesan: h.galat };
  return { ok: true, asli: { berkas, ukuran: isi.length }, info: `${jenis.toUpperCase()}, ${Math.round(isi.length / 1024)} KB` };
}
