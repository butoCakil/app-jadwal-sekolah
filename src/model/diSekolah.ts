import type { Kegiatan, Proyek, Semester } from './tipe';
import { selesaikanAkses } from './akses';

/** Ruang berstatus Utama di matriks per kelas berstatus Kegiatan (di sekolah tanpa pelajaran); kelas "tanpa ruang" dilewati. */
export function ruangKegiatan(p: Proyek, g: Kegiatan, sem?: Semester): Record<string, string> {
  if (g.ruangKegiatan) return g.ruangKegiatan;
  const ikut = new Set(g.rombelDiSekolah ?? []);
  if (!ikut.size) return {};
  const tanpa = new Set(g.rombelTanpaRuang ?? []);
  const hasil: Record<string, string> = {};
  for (const [rombelId, m] of selesaikanAkses(p, sem, g).sel) {
    if (tanpa.has(rombelId) || !ikut.has(rombelId)) continue;
    for (const [ruangId, status] of m) if (status === 'utama') hasil[rombelId] = ruangId;
  }
  return hasil;
}
