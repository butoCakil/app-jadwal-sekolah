// Menguraikan SEMUA pembatas ruang sebuah beban pada satu periode, supaya tidak ada aturan tersembunyi.
// Hanya membaca data; satu baris per sumber pembatas beserta cara mengubahnya.

import type { Aturan, Beban, Kegiatan, Proyek, Semester } from './tipe';
import { aturanEfektif, aturanPerKelas, rombelAturan } from './aturanKegiatan';
import { abaikanPrioritasEfektif, ruangKelasEfektif } from './ruangKelas';
import { JENIS_RUANG_BAWAAN } from '../mesin/penempatan';

export interface Pembatas {
  /** jenis sumber */
  sumber: 'prioritas' | 'bebanLarang' | 'aturanJurusan' | 'aturanKelas' | 'daftarPutih' | 'jenisMapel' | 'ruangTetap';
  /** penjelasan singkat */
  teks: string;
  /** kode ruang yang terkait (boleh/terlarang menurut jenis sumber) */
  ruang: string[];
  /** id aturan (bila bisa dihapus/diubah dari tab Aturan) */
  aturanId?: string;
  /** dari mana aturan itu: Master Data, kegiatan, penyesuaian tab Ruang */
  asal?: string;
}

export function uraiPembatas(p: Proyek, g: Kegiatan | undefined, sem: Semester | undefined, b: Beban): Pembatas[] {
  const kode = (ids: string[]) => ids.map((id) => p.master.ruang.find((r) => r.id === id)?.kode ?? '?');
  const hasil: Pembatas[] = [];
  const rombel = p.master.rombel.find((r) => r.id === b.rombelId);
  const mapel = p.master.mapel.find((m) => m.id === b.mapelId);
  const rk = ruangKelasEfektif(sem, g, p);
  const rumah = rk.peta[b.rombelId];
  if (rumah) hasil.push({ sumber: 'ruangTetap', teks: rk.mutlak ? 'Ruang tetap kelas (mengalahkan ruang prioritas)' : 'Ruang tetap kelas (kecuali mapel terikat ruang)', ruang: kode([rumah]) });
  if (b.ruangPrioritas.length) {
    const lepas = abaikanPrioritasEfektif(sem, g);
    hasil.push({ sumber: 'prioritas', teks: lepas ? 'Ruang prioritas beban (DIABAIKAN: sakelar periode aktif)' : 'Ruang prioritas beban: hanya ruang ini yang dipilih (berurutan)', ruang: kode(b.ruangPrioritas) });
  }
  if (b.ruangTerlarang.length) hasil.push({ sumber: 'bebanLarang', teks: 'Ruang terlarang khusus beban ini', ruang: kode(b.ruangTerlarang) });
  const efektif: Aturan[] = aturanEfektif(p, g, sem);
  const khusus = new Set((g?.aturan ?? []).map((a) => a.id));
  const global = new Set(p.aturan.map((a) => a.id));
  for (const a of efektif) {
    if (a.jenis !== 'ruangTerlarang' || !a.ruangIds.length) continue;
    const kena = rombelAturan(a).includes(b.rombelId) || (a.jurusan && rombel && a.jurusan === rombel.jurusan);
    if (!kena) continue;
    const asal = khusus.has(a.id) ? `kegiatan ${g?.nama ?? ''}`.trim() : global.has(a.id) ? 'Master Data > Aturan' : 'penyesuaian tab Ruang';
    hasil.push({ sumber: aturanPerKelas(a) ? 'aturanKelas' : 'aturanJurusan', teks: `Ruang terlarang ${aturanPerKelas(a) ? 'untuk kelas ini' : `untuk jurusan ${a.jurusan}`}`, ruang: kode(a.ruangIds), aturanId: global.has(a.id) || khusus.has(a.id) ? a.id : undefined, asal });
  }
  if (rombel?.ruangIds?.length) hasil.push({ sumber: 'daftarPutih', teks: 'Daftar putih ruang kelas (Master Data > Kelas): hanya ruang ini', ruang: kode(rombel.ruangIds) });
  if (mapel?.ruangIds?.length) hasil.push({ sumber: 'daftarPutih', teks: 'Daftar putih ruang mapel (Master Data > Mapel): hanya ruang ini', ruang: kode(mapel.ruangIds) });
  for (const a of efektif) {
    if (a.jenis === 'guruRuang' && a.ruangIds.length && [b.guruId, ...b.timGuruIds].includes(a.guruId)) {
      hasil.push({ sumber: 'daftarPutih', teks: 'Aturan guru–ruang: guru ini hanya boleh di ruang ini', ruang: kode(a.ruangIds), aturanId: a.id, asal: khusus.has(a.id) ? `kegiatan ${g?.nama ?? ''}`.trim() : 'Master Data > Aturan' });
    }
  }
  const urut = mapel?.jenisRuang?.length ? mapel.jenisRuang : JENIS_RUANG_BAWAAN;
  hasil.push({ sumber: 'jenisMapel', teks: `Jenis ruang mapel (berurutan): ${urut.join(' › ')}`, ruang: [] });
  return hasil;
}
