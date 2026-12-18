// Menambah, menghapus, dan menyalin beban semester (periode induk). Dipakai layar Periode & Jadwal dan asisten AI,
// supaya keduanya mengubah data dengan cara yang sama.

import type { Proyek, Semester } from './tipe';
import { bebanInduk, daftarSemester, versiSemester } from './simpul';

/** Id semester baru yang belum dipakai (semester maupun versi `v-<id>`). */
function idSemesterBaru(p: Proyek): string {
  const dasar = `sem${Date.now().toString(36)}`;
  let id = dasar;
  for (let n = 2; daftarSemester(p).some((s) => s.id === id) || p.versi.some((v) => v.id === `v-${id}`); n++) id = `${dasar}${n}`;
  return id;
}

/**
 * Menambah semester dengan jadwal reguler sendiri yang mula-mula kosong. Semester lama tanpa versiId dipasangi versi reguler
 * pertamanya, dan beban tanpa versiId ditandai milik semester pertama, agar bebannya terpisah dari semester baru.
 */
export function tambahSemester(p: Proyek, isi: { nama?: string; mulai?: string; selesai?: string } = {}): Semester {
  const id = idSemesterBaru(p);
  const ada = daftarSemester(p);
  for (const s of ada) if (!s.versiId) s.versiId = versiSemester(p, s)?.id;
  for (const b of p.beban) if (!b.versiId && ada[0]?.versiId) b.versiId = ada[0].versiId;
  const vid = `v-${id}`;
  p.versi.push({ id: vid, nama: 'Jadwal reguler semester baru', jenis: 'reguler', slots: [] });
  const baru: Semester = { id, nama: isi.nama ?? 'Semester baru', mulai: isi.mulai ?? '', selesai: isi.selesai ?? '', rombelTidakAktif: [], versiId: vid };
  p.semesters = [...ada, baru];
  return baru;
}

/** Menghapus semester beserta jadwal reguler dan bebannya; kegiatan yang menunjuknya kembali ikut semester menurut tanggal. Semester terakhir tidak dihapus. */
export function hapusSemester(p: Proyek, id: string): boolean {
  const s = daftarSemester(p).find((x) => x.id === id);
  if (!s || daftarSemester(p).length < 2) return false;
  p.semesters = daftarSemester(p).filter((y) => y.id !== s.id);
  if (s.versiId) {
    p.versi = p.versi.filter((v) => v.id !== s.versiId);
    p.beban = p.beban.filter((b) => b.versiId !== s.versiId);
  }
  for (const g of p.kalender) if (g.semesterId === s.id) delete g.semesterId;
  return true;
}

/** Menyalin beban induk semester `dariId` ke semester `keId` (id beban `<id>~<semester tujuan>`). Mengembalikan jumlah beban yang disalin. */
export function salinBebanSemester(p: Proyek, dariId: string, keId: string): number {
  const t = daftarSemester(p).find((y) => y.id === keId);
  const sumber = daftarSemester(p).find((y) => y.id === dariId);
  const vid = versiSemester(p, t)?.id;
  if (!t || !sumber || !vid) return 0;
  const salin = bebanInduk(p, sumber);
  for (const b of salin) p.beban.push({ ...structuredClone(b), id: `${b.id}~${t.id}`, versiId: vid });
  return salin.length;
}
