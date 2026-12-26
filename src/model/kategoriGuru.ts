// Kategori guru dan mapel (Normatif, Adaptif, Produktif, ...) untuk mengurutkan daftar di halaman publik dan admin.
// Kategori guru ditentukan HANYA dari "Mapel yang diampu" di Master Data.

import type { Guru, Mapel, Proyek } from './tipe';
import { BELUM_DIKATEGORIKAN, kategoriMapel, urutKategori } from './kategoriMapel';

/** Urutan kelompok: Normatif, Adaptif, Produktif (semua jurusan), Produktif per jurusan (urutan jurusan kelas), lainnya, Belum dikategorikan. */
export function urutanGrup(p: Proyek, nama: string[]): string[] {
  const jurusan = [...new Set(p.master.rombel.map((r) => r.jurusan))];
  return [...new Set(nama)].sort((a, b) => urutKategori(a, jurusan) - urutKategori(b, jurusan) || a.localeCompare(b, 'id'));
}

/**
 * Kelompok dari daftar mapel: bisa lebih dari satu. Kategori "Produktif" tanpa jurusan (mis. KIK, untuk semua jurusan) hanya dipakai bila
 * tidak ada kategori lain (ERN: IPA + KIK = Adaptif). Tanpa mapel = Belum dikategorikan.
 */
export function grupDariMapel(p: Proyek, mapel: Mapel[]): string[] {
  const kat = [...new Set(mapel.map((m) => kategoriMapel(m, p.master.mapel)))];
  const khusus = kat.filter((k) => k !== 'Produktif');
  const hasil = khusus.length ? khusus : kat;
  return hasil.length ? urutanGrup(p, hasil) : [BELUM_DIKATEGORIKAN];
}

export const mapelDiampu = (p: Proyek, g: Pick<Guru, 'mapelIds'>): Mapel[] => (g.mapelIds ?? []).map((id) => p.master.mapel.find((m) => m.id === id)).filter((m): m is Mapel => !!m);

/** Kelompok utama (dipakai daftar yang barisnya hanya boleh muncul sekali). */
export const grupUtamaGuru = (p: Proyek, g: Guru): string => grupDariMapel(p, mapelDiampu(p, g))[0] as string;

/** Urutan mapel seperti di Master Data: tiap elemen tepat di bawah induknya (urutan data tidak berubah). */
export function urutInduk(mapel: Mapel[]): Mapel[] {
  const ada = new Set(mapel.map((m) => m.id));
  return mapel.filter((x) => !x.induk || !ada.has(x.induk)).flatMap((m) => [m, ...mapel.filter((e) => e.induk === m.id)]);
}

/** Elemen ikut kelompok mapel induknya supaya tetap berada di bawahnya. */
export function grupUtamaMapel(p: Proyek, m: Mapel): string {
  const induk = m.induk ? p.master.mapel.find((x) => x.id === m.induk) : undefined;
  return kategoriMapel(induk ?? m, p.master.mapel);
}

/** Membagi daftar menurut kelompok; urutan di dalam kelompok tidak diubah. */
export function perGrup<T>(p: Proyek, daftar: T[], grup: (x: T) => string): { nama: string; isi: T[] }[] {
  const peta = new Map<string, T[]>();
  for (const x of daftar) {
    const g = grup(x);
    peta.set(g, [...(peta.get(g) ?? []), x]);
  }
  return urutanGrup(p, [...peta.keys()]).map((nama) => ({ nama, isi: peta.get(nama) as T[] }));
}

/** `<option>` guru atau mapel dalam `<optgroup>` per kategori. */
export const optgroupGrup = <T>(p: Proyek, daftar: T[], grup: (x: T) => string, opsi: (isi: T[]) => string, aman: (s: string) => string): string =>
  perGrup(p, daftar, grup).map((g) => `<optgroup label="${aman(g.nama)}">${opsi(g.isi)}</optgroup>`).join('');
