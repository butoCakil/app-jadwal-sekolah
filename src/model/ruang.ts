import type { Ruang } from './tipe';

/** Kategori bawaan untuk pemilihan ruang massal; kategori lain boleh diketik sendiri di Master Data. */
export const KATEGORI_BAWAAN = ['Ruang teori', 'Lab TE', 'Lab DKV', 'Lab AT', 'Lab umum', 'Lapangan', 'Non-kelas'] as const;

/** Ruang untuk pembelajaran. Jenis "nonbelajar" (ruang guru/instruktur, studio, gudang, server) tidak muncul di pilihan ruang mana pun dan tidak dipakai jadwal. */
export const ruangBelajar = (r: Pick<Ruang, 'jenis'>): boolean => r.jenis !== 'nonbelajar';

/** Ruang yang ikut dijadwalkan otomatis: ruang belajar yang tidak dimatikan lewat "ikut dijadwalkan". */
export const ruangDijadwalkan = (r: Pick<Ruang, 'jenis' | 'dijadwalkan'>): boolean => r.jenis !== 'nonbelajar' && r.dijadwalkan !== false;

/** Urutan kategori menurut abjad (angka diurutkan sebagai angka). */
export const urutKategoriRuang = (a: string, b: string): number => a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' });

/** Kategori ruang; bila belum diisi diturunkan dari jenis (teori = Ruang teori, lapangan = Lapangan, nonbelajar = Bukan ruang belajar, lainnya = Tanpa kategori). */
export function kategoriRuang(r: Pick<Ruang, 'kategori' | 'jenis'>): string {
  if (r.kategori) return r.kategori;
  return r.jenis === 'teori' ? 'Ruang teori' : r.jenis === 'lapangan' ? 'Lapangan' : r.jenis === 'nonbelajar' ? 'Bukan ruang belajar' : 'Tanpa kategori';
}

/** Ruang dikelompokkan per kategori, kategori diurutkan menurut abjad. */
export function kelompokRuang(ruang: Ruang[]): { kategori: string; ruang: Ruang[] }[] {
  const peta = new Map<string, Ruang[]>();
  for (const r of ruang) {
    const k = kategoriRuang(r);
    const l = peta.get(k);
    if (l) l.push(r);
    else peta.set(k, [r]);
  }
  return [...peta].map(([kategori, daftar]) => ({ kategori, ruang: daftar })).sort((a, b) => urutKategoriRuang(a.kategori, b.kategori));
}
