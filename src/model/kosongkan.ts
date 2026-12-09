import type { Proyek } from './tipe';
import { fokusInduk, kegiatanFokus, modelWarisan, semesterFokus, terdampak, versiDari, versiSemester, type Fokus } from './simpul';

export interface RencanaKosongkan {
  /** nama sasaran untuk kalimat konfirmasi */
  nama: string;
  /** versi jadwal yang dikosongkan */
  versiId: string;
  /** jumlah slot yang akan dihapus */
  hapus: number;
}

/**
 * Rencana mengosongkan jadwal sasaran yang sedang dibuka (semester induk atau satu kegiatan) untuk mulai menyusun dari awal.
 * Yang dihapus hanya slot di versi jadwal sasaran itu: beban, aturan, kantong, dan periode lain tidak berubah.
 * Pada kegiatan, hanya kelas berjadwal khusus yang dikosongkan; kelas yang ikut induk tetap (sama seperti Susun dari nol).
 * Null bila tidak ada sasaran yang jelas (fokus menurut tanggal) atau sasaran belum punya versi jadwal.
 */
export function rencanaKosongkan(p: Proyek, fokus: Fokus): RencanaKosongkan | null {
  if (fokus === 'auto') return null;
  const g = kegiatanFokus(p, fokus);
  if (!g && !fokusInduk(fokus)) return null;
  const v = g ? (g.versiId ? versiDari(p, g.versiId) : undefined) : versiSemester(p, semesterFokus(p, fokus));
  if (!v) return null;
  const hapus = v.slots.filter((s) => kenaKosongkan(p, fokus, s.bebanId)).length;
  const nama = g ? `kegiatan ${g.nama}` : `${semesterFokus(p, fokus)?.nama ?? 'semester'} (jadwal reguler)`;
  return { nama, versiId: v.id, hapus };
}

function kenaKosongkan(p: Proyek, fokus: Fokus, bebanId: string): boolean {
  const g = kegiatanFokus(p, fokus);
  if (!g || !modelWarisan(g)) return true;
  const rombelId = p.beban.find((b) => b.id === bebanId)?.rombelId ?? '';
  return terdampak(g, rombelId);
}

/** Menjalankan rencana pada salinan proyek (dipanggil di dalam `k.ubah`, jadi bisa diurungkan). */
export function kosongkanJadwal(p: Proyek, fokus: Fokus): number {
  const r = rencanaKosongkan(p, fokus);
  const v = r ? p.versi.find((x) => x.id === r.versiId) : undefined;
  if (!v) return 0;
  const awal = v.slots.length;
  v.slots = v.slots.filter((s) => !kenaKosongkan(p, fokus, s.bebanId));
  return awal - v.slots.length;
}
