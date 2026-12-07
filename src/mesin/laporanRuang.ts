import type { AturanPekan } from '../model/aturanKegiatan';
import { kapasitasKbm } from '../model/skema';
import type { Beban, Proyek, Ruang, Slot } from '../model/tipe';
import { JENIS_RUANG_BAWAAN } from './penempatan';
import { ruangDijadwalkan } from '../model/ruang';

/**
 * Laporan ruang: kebutuhan lawan ketersediaan per jenis ruang, dan titik sempit pada jadwal yang ada.
 * Kebutuhan adalah perkiraan: tiap beban dihitung ke jenis ruang pilihan pertamanya (ruang prioritas bila ada, selain itu jenis
 * pertama mapel yang punya ruang). Ruang "dipakai bersama" (mis. lapangan) tidak berbatas, jadi tidak dihitung kapasitasnya.
 */
export interface LaporanJenis {
  jenis: Ruang['jenis'];
  /** ruang yang ikut dijadwalkan */
  jumlahRuang: number;
  /** ruang yang tidak dibatasi pemakaian bersamaan (dipakai bersama) */
  jumlahBersama: number;
  /** JP per pekan yang diperkirakan membutuhkan jenis ini (beban tatap muka) */
  kebutuhanJp: number;
  /** JP per pekan yang tersedia: ruang terbatas x jam KBM pekan itu, dikurangi ruang terkunci */
  kapasitasJp: number;
  /** kebutuhan / kapasitas (0 bila tidak berbatas) */
  persen: number;
  /** JP pada jadwal sekarang yang memakai ruang jenis ini */
  terpakaiJp: number;
  /** pemakai terbesar: kode mapel dan JP */
  pemakai: { mapel: string; jp: number }[];
  /** [hari][jam-1]: ruang terbatas terpakai pada jadwal sekarang */
  peta: number[][];
  /** [hari][jam-1]: ruang terbatas yang tersedia (setelah kunci) */
  tersedia: number[][];
  /** sel yang penuh (terpakai >= tersedia dan tersedia > 0), atau tersedia 0 tetapi terpakai > 0 */
  sempit: { hari: number; jam: number; terpakai: number; tersedia: number }[];
}

export interface LaporanRuang {
  jenis: LaporanJenis[];
  /** JP pada jadwal sekarang tanpa ruang (kosong) */
  tanpaRuangJp: number;
  /** beban yang tidak punya ruang sama sekali untuk jenis yang dibutuhkannya */
  tanpaJenis: { mapel: string; jp: number }[];
  jamPerHari: number[];
}

export function laporanRuang(p: Proyek, beban: Beban[], slots: Slot[], skemaPerHari: (string | null)[], aturan?: AturanPekan): LaporanRuang {
  const hari = skemaPerHari.length;
  const jamPerHari = skemaPerHari.map((id) => {
    const s = id ? p.skema.find((x) => x.id === id) : undefined;
    return s ? kapasitasKbm(s) : 0;
  });
  const maksJam = Math.max(0, ...jamPerHari);
  const ruangAktif = p.master.ruang.filter(ruangDijadwalkan);
  const ruangById = new Map(p.master.ruang.map((r) => [r.id, r]));
  const mapelById = new Map(p.master.mapel.map((m) => [m.id, m]));
  const jenisAda = (['teori', 'praktik', 'lab', 'lapangan'] as const).filter((j) => ruangAktif.some((r) => r.jenis === j));

  const kosongPeta = () => Array.from({ length: hari }, () => Array<number>(maksJam).fill(0));
  const hasil = new Map<Ruang['jenis'], LaporanJenis>(
    jenisAda.map((j) => {
      const rs = ruangAktif.filter((r) => r.jenis === j);
      const terbatas = rs.filter((r) => !r.bersama);
      const tersedia = kosongPeta();
      for (let h = 0; h < hari; h++) {
        for (let jam = 1; jam <= (jamPerHari[h] as number); jam++) {
          const terkunci = terbatas.filter((r) => aturan?.kunci.some((k) => k.hari === h && k.ruangId === r.id && (!k.jam || k.jam.length === 0 || k.jam.includes(jam)))).length;
          (tersedia[h] as number[])[jam - 1] = terbatas.length - terkunci;
        }
      }
      const kapasitasJp = tersedia.reduce((a, b) => a + b.reduce((x, y) => x + y, 0), 0);
      return [j, { jenis: j, jumlahRuang: rs.length, jumlahBersama: rs.length - terbatas.length, kebutuhanJp: 0, kapasitasJp, persen: 0, terpakaiJp: 0, pemakai: [], peta: kosongPeta(), tersedia, sempit: [] }];
    }),
  );

  // kebutuhan per jenis, dari beban
  const pemakai = new Map<string, Map<string, number>>();
  const tanpaJenis = new Map<string, number>();
  for (const b of beban) {
    if (b.nonTatapMuka) continue;
    const m = mapelById.get(b.mapelId);
    const urut = m?.jenisRuang?.length ? m.jenisRuang : JENIS_RUANG_BAWAAN;
    const pilihan = b.ruangPrioritas.map((id) => ruangById.get(id)).find((r): r is Ruang => !!r && ruangDijadwalkan(r));
    const jenis = pilihan?.jenis ?? urut.find((j) => hasil.has(j));
    const kode = m?.kode ?? '?';
    if (!jenis) {
      tanpaJenis.set(kode, (tanpaJenis.get(kode) ?? 0) + b.jp);
      continue;
    }
    const j = hasil.get(jenis) as LaporanJenis;
    j.kebutuhanJp += b.jp;
    const per = pemakai.get(jenis) ?? new Map<string, number>();
    per.set(kode, (per.get(kode) ?? 0) + b.jp);
    pemakai.set(jenis, per);
  }
  const bebanById = new Map(beban.map((b) => [b.id, b]));
  let tanpaRuangJp = 0;
  // pemakaian pada jadwal sekarang
  for (const s of slots) {
    const b = bebanById.get(s.bebanId);
    if (!b || b.nonTatapMuka) continue;
    if (!s.ruangId) {
      tanpaRuangJp += 1;
      continue;
    }
    const r = ruangById.get(s.ruangId);
    const j = r ? hasil.get(r.jenis) : undefined;
    if (!r || !j) continue;
    j.terpakaiJp += 1;
    if (!r.bersama && s.hari < hari && s.jam >= 1 && s.jam <= maksJam) ((j.peta[s.hari] as number[])[s.jam - 1] as number) += 1;
  }
  for (const j of hasil.values()) {
    j.persen = j.kapasitasJp > 0 ? Math.round((j.kebutuhanJp / j.kapasitasJp) * 100) : 0;
    j.pemakai = [...(pemakai.get(j.jenis) ?? [])].map(([mapel, jp]) => ({ mapel, jp })).sort((a, b) => b.jp - a.jp || a.mapel.localeCompare(b.mapel)).slice(0, 6);
    for (let h = 0; h < hari; h++) {
      for (let jam = 1; jam <= (jamPerHari[h] as number); jam++) {
        const t = (j.tersedia[h] as number[])[jam - 1] as number;
        const u = (j.peta[h] as number[])[jam - 1] as number;
        if ((t > 0 && u >= t) || (t === 0 && u > 0)) j.sempit.push({ hari: h, jam, terpakai: u, tersedia: t });
      }
    }
  }
  return { jenis: [...hasil.values()], tanpaRuangJp, tanpaJenis: [...tanpaJenis].map(([mapel, jp]) => ({ mapel, jp })).sort((a, b) => b.jp - a.jp), jamPerHari };
}
