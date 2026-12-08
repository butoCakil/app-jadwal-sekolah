import type { Ruang } from './tipe';

/** Gambar site plan sekolah (relatif terhadap alamat halaman; berkas ada di `public/denah`). */
export const BERKAS_DENAH = 'denah/siteplan-2026.jpg';
/** Perbandingan lebar : tinggi gambar site plan (1414 x 1359 px; kotak keterangan bawaan sudah dihapus, penjelasan ruang diambil dari Master Data). */
export const RASIO_DENAH = 1414 / 1359;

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
