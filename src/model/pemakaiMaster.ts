import { rombelAturan } from './aturanKegiatan';
import type { Proyek } from './tipe';

export type TabelMaster = 'guru' | 'mapel' | 'rombel' | 'ruang';

/**
 * Apa saja yang masih memakai satu data master (guru, mapel, rombel, ruang). Data yang masih dipakai tidak boleh dihapus,
 * baik dari layar Master Data maupun lewat Asisten; keduanya memakai fungsi ini supaya aturannya sama.
 */
export function pemakaiMaster(p: Proyek, t: TabelMaster, id: string): string[] {
  const ket: string[] = [];
  const hitung = (n: number, label: string) => n > 0 && ket.push(`${n} ${label}`);
  if (t === 'guru') {
    hitung(p.beban.filter((b) => b.guruId === id || b.timGuruIds.includes(id)).length, 'beban');
    hitung(p.aturan.filter((a) => (a.jenis === 'guruTidakTersedia' || a.jenis === 'guruRuang') && a.guruId === id).length, 'aturan');
    hitung(p.master.rombel.filter((r) => r.waliKelasId === id || r.guruWaliIds?.includes(id)).length, 'peran wali kelas / guru wali');
  } else if (t === 'mapel') {
    hitung(p.beban.filter((b) => b.mapelId === id).length, 'beban');
    hitung(p.master.mapel.filter((m) => m.induk === id).length, 'elemen turunan');
  } else if (t === 'rombel') {
    hitung(p.beban.filter((b) => b.rombelId === id).length, 'beban');
    hitung(p.kalender.filter((x) => x.rombelTidakAktif.includes(id)).length, 'kegiatan kalender');
    hitung(p.aturan.filter((a) => a.jenis === 'ruangTerlarang' && rombelAturan(a).includes(id)).length, 'aturan');
  } else {
    hitung(p.versi.reduce((n, v) => n + v.slots.filter((s) => s.ruangId === id).length, 0), 'slot jadwal');
    hitung(p.beban.filter((b) => b.ruangPrioritas.includes(id) || b.ruangTerlarang.includes(id)).length, 'beban');
    hitung(p.aturan.filter((a) => (a.jenis === 'ruangTerlarang' || a.jenis === 'guruRuang') && a.ruangIds.includes(id)).length, 'aturan');
    hitung(p.master.mapel.filter((m) => m.ruangIds?.includes(id)).length, 'mapel');
    hitung(p.master.rombel.filter((r) => r.ruangIds?.includes(id)).length, 'rombel');
  }
  return ket;
}

/** Menghapus satu data master yang sudah dipastikan tidak dipakai, termasuk rujukan centang yang tidak memblokir penghapusan. */
export function hapusMaster(p: Proyek, t: TabelMaster, id: string): void {
  (p.master[t] as { id: string }[]) = (p.master[t] as { id: string }[]).filter((x) => x.id !== id);
  if (t === 'mapel') for (const g of p.master.guru) if (g.mapelIds) g.mapelIds = g.mapelIds.filter((i) => i !== id);
}
