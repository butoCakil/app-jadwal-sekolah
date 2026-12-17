// Lapisan pengaturan ruang yang sedang dibuka (Master, semester, atau kegiatan) dan alat bersama untuk mengubahnya.
import type { AturanAkses, Kegiatan, Proyek, Ruang, Semester } from '../model/tipe';
import { kategoriRuang, ruangDijadwalkan, urutKategoriRuang } from '../model/ruang';
import { daftarSemester, kegiatanFokus, pastikanSemester, semesterFokus, semesterKegiatan } from '../model/simpul';
import type { Konteks } from './konteks';

export interface Lapisan {
  master: boolean;
  sem?: Semester;
  g?: Kegiatan;
  /** wadah tempat perubahan disimpan */
  wadah: { akses?: AturanAkses[] };
  nama: string;
}

export function lapisan(k: Konteks, master: boolean): Lapisan {
  const p = k.p;
  if (master) return { master, wadah: p, nama: 'Master' };
  const g = kegiatanFokus(p, k.ui.fokus);
  const sem = g ? semesterKegiatan(p, g) : semesterFokus(p, k.ui.fokus) ?? daftarSemester(p)[0];
  return { master, sem, g, wadah: (g ?? sem ?? p) as { akses?: AturanAkses[] }, nama: g ? `kegiatan ${g.nama}` : `semester ${sem?.nama ?? ''}` };
}

export const lapisResolusi = (l: Lapisan): [Semester | undefined, Kegiatan | undefined] => (l.master ? [undefined, undefined] : [l.sem, l.g]);
export const lapisInduk = (l: Lapisan): [Semester | undefined, Kegiatan | undefined] | null => (l.master ? null : l.g ? [l.sem, undefined] : [undefined, undefined]);

export function kelompokRuang(p: Proyek): { kategori: string; ruang: Ruang[] }[] {
  const peta = new Map<string, Ruang[]>();
  for (const r of p.master.ruang) if (ruangDijadwalkan(r)) peta.set(kategoriRuang(r), [...(peta.get(kategoriRuang(r)) ?? []), r]);
  return [...peta].map(([kategori, ruang]) => ({ kategori, ruang })).sort((a, b) => urutKategoriRuang(a.kategori, b.kategori));
}

export const tidakAktif = (k: Konteks, l: Lapisan): ReadonlySet<string> => (l.master ? new Set<string>() : new Set([...k.turunan.rombelTidakAktif].filter((r) => !k.turunan.rombelDiSekolah.has(r))));

/** Mengubah wadah lapisan pada salinan proyek (dengan Urungkan). */
export function ubahWadah(k: Konteks, master: boolean, fn: (w: { akses?: AturanAkses[] } & Record<string, unknown>, x: Proyek) => void): void {
  const l = lapisan(k, master);
  k.ubah((x) => {
    if (master) return fn(x as unknown as { akses?: AturanAkses[] } & Record<string, unknown>, x);
    const g = l.g ? x.kalender.find((y) => y.id === l.g!.id) : undefined;
    const sem = g ? undefined : pastikanSemester(x, l.sem?.id);
    const w = g ?? sem;
    if (w) fn(w as unknown as { akses?: AturanAkses[] } & Record<string, unknown>, x);
  });
}

