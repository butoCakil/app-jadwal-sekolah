import { denahSah, type Identitas } from './identitas';
import type { Ruang } from './tipe';

/** Gambar site plan sekolah (relatif terhadap alamat halaman; berkas ada di `public/denah`). */
export const BERKAS_DENAH = 'denah/siteplan-2026.jpg';
/** Perbandingan lebar : tinggi gambar site plan (1414 x 1359 px; kotak keterangan bawaan sudah dihapus, penjelasan ruang diambil dari Master Data). */
export const RASIO_DENAH = 1414 / 1359;

export interface DenahEfektif {
  /** alamat gambar relatif terhadap halaman */
  berkas: string;
  /** lebar : tinggi */
  rasio: number;
  /** true = unggahan admin */
  khusus: boolean;
}

export const DENAH_BAWAAN: DenahEfektif = { berkas: BERKAS_DENAH, rasio: RASIO_DENAH, khusus: false };

/** Denah yang ditampilkan: unggahan admin bila sah, selain itu bawaan. */
export function denahEfektif(p: { identitas?: Identitas } | null | undefined): DenahEfektif {
  const d = p?.identitas?.denah;
  return denahSah(d) ? { berkas: d.berkas, rasio: d.lebar / d.tinggi, khusus: true } : DENAH_BAWAAN;
}

/**
 * Alamat cadangan denah unggahan langsung dari repo, dipakai selama situs belum selesai dibangun ulang sesudah unggah.
 * Denah bawaan tidak perlu cadangan.
 */
export function cadanganDenah(berkas: string): string | null {
  return berkas.startsWith('berkas/') ? `https://raw.githubusercontent.com/butoCakil/app-jadwal-sekolah/main/data/terbit/${berkas}` : null;
}

/** Huruf gedung dari kode ruang: "G1", "RK.J2", dan "Q" menjadi "G", "J", dan "Q". Kode tanpa pola huruf-angka (mis. LAP) menjadi "?" (lainnya). */
export function blokRuang(kode: string): string {
  const m = /^(?:RK\.)?([A-Za-z])(?:\d+)?$/.exec(kode.trim());
  return m ? (m[1] as string).toUpperCase() : '?';
}

export interface BlokRuang {
  blok: string;
  ruang: Ruang[];
}

/** Ruang dikelompokkan per gedung (A, B, ...), urut huruf; ruang dalam gedung urut kode alami. */
export function ruangPerBlok(ruang: Ruang[]): BlokRuang[] {
  const peta = new Map<string, Ruang[]>();
  for (const r of ruang) {
    const b = blokRuang(r.kode);
    peta.set(b, [...(peta.get(b) ?? []), r]);
  }
  return [...peta]
    .sort(([a], [b]) => (a === '?' ? 1 : b === '?' ? -1 : a.localeCompare(b)))
    .map(([blok, daftar]) => ({ blok, ruang: [...daftar].sort((x, y) => x.kode.localeCompare(y.kode, 'id', { numeric: true })) }));
}
