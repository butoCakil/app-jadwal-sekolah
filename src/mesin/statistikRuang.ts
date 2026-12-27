import type { Beban, Proyek, Ruang, Slot } from '../model/tipe';
import type { LaporanRuang } from './laporanRuang';
import { satuJenis } from '../model/tandaRuang';

type Jenis = Ruang['jenis'];

/** Satu baris arus: JP yang pilihan pertamanya `jenis`, dipecah menurut jenis ruang yang benar-benar ditempati. */
export interface BarisArus {
  jenis: Jenis;
  butuh: number;
  tempat: Partial<Record<Jenis, number>>;
  /** JP yang belum masuk jadwal atau belum punya ruang */
  belum: number;
}

/** JP berruang menurut jenis ruang yang ditempati, untuk satu mapel atau jurusan. */
export interface Sebaran {
  nama: string;
  jp: number;
  tempat: Partial<Record<Jenis, number>>;
}

/** JP yang diutamakan di jenis `dari` tetapi berlangsung di jenis `ke`, dengan mapelnya. */
export interface Pinjaman {
  dari: Jenis;
  ke: Jenis;
  jp: number;
  mapel: { kode: string; jp: number }[];
}

export interface StatistikRuang {
  pinjaman: Pinjaman[];
  arus: BarisArus[];
  mapel: Sebaran[];
  jurusan: Sebaran[];
  /** pemakaian tiap ruang berbatas yang dijadwalkan */
  ruang: { kode: string; nama: string; jenis: Jenis; terisi: number; muat: number }[];
  /** [hari] per jenis: ruang-jam terisi dan tersedia */
  hari: Partial<Record<Jenis, { terisi: number; muat: number }>>[];
}

export function statistikRuang(p: Proyek, r: LaporanRuang, beban: Beban[], slots: Slot[], muatRuang: Map<string, number>): StatistikRuang {
  const ruangById = new Map(p.master.ruang.map((x) => [x.id, x]));
  const bebanById = new Map(beban.filter((b) => !b.nonTatapMuka).map((b) => [b.id, b]));
  const mapelById = new Map(p.master.mapel.map((m) => [m.id, m]));
  const rombelById = new Map(p.master.rombel.map((x) => [x.id, x]));
  const mapel = new Map<string, Sebaran>();
  const jurusan = new Map<string, Sebaran>();
  const perRuang = new Map<string, number>();
  const catat = (peta: Map<string, Sebaran>, nama: string, jenis: Jenis) => {
    const x = peta.get(nama) ?? { nama, jp: 0, tempat: {} };
    x.jp += 1;
    x.tempat[jenis] = (x.tempat[jenis] ?? 0) + 1;
    peta.set(nama, x);
  };
  const pinjam = new Map<string, { dari: Jenis; ke: Jenis; mapel: Map<string, number> }>();
  for (const s of slots) {
    const b = bebanById.get(s.bebanId);
    const ruang = ruangById.get(s.ruangId);
    if (!b || !ruang) continue;
    const ke = satuJenis(ruang.jenis);
    const kode = mapelById.get(b.mapelId)?.kode ?? '?';
    catat(mapel, kode, ke);
    catat(jurusan, rombelById.get(b.rombelId)?.jurusan || '?', ke);
    const dari = r.jenisBeban.get(b.id);
    if (dari && dari !== ke) {
      const x = pinjam.get(`${dari}|${ke}`) ?? { dari, ke, mapel: new Map<string, number>() };
      x.mapel.set(kode, (x.mapel.get(kode) ?? 0) + 1);
      pinjam.set(`${dari}|${ke}`, x);
    }
    perRuang.set(ruang.id, (perRuang.get(ruang.id) ?? 0) + 1);
  }
  const urut = (m: Map<string, Sebaran>) => [...m.values()].sort((a, b) => b.jp - a.jp || a.nama.localeCompare(b.nama));
  return {
    pinjaman: [...pinjam.values()]
      .map((x) => ({ dari: x.dari, ke: x.ke, jp: [...x.mapel.values()].reduce((a, n) => a + n, 0), mapel: [...x.mapel].map(([kode, jp]) => ({ kode, jp })).sort((a, b) => b.jp - a.jp || a.kode.localeCompare(b.kode)) }))
      .sort((a, b) => b.jp - a.jp),
    arus: r.jenis
      .filter((j) => j.kebutuhanJp > 0)
      .map((j) => ({ jenis: j.jenis, butuh: j.kebutuhanJp, tempat: j.nyata, belum: Math.max(0, j.kebutuhanJp - Object.values(j.nyata).reduce((a, n) => a + n, 0)) })),
    mapel: urut(mapel),
    jurusan: urut(jurusan),
    ruang: [...muatRuang]
      .map(([id, muat]) => {
        const x = ruangById.get(id) as Ruang;
        return { kode: x.kode, nama: x.nama, jenis: satuJenis(x.jenis), terisi: perRuang.get(id) ?? 0, muat };
      })
      .sort((a, b) => b.terisi - a.terisi || a.nama.localeCompare(b.nama, 'id', { numeric: true })),
    hari: r.jamPerHari.map((_, h) =>
      Object.fromEntries(r.jenis.map((j) => [j.jenis, { terisi: (j.peta[h] as number[]).reduce((a, n) => a + n, 0), muat: (j.tersedia[h] as number[]).reduce((a, n) => a + n, 0) }])),
    ),
  };
}
