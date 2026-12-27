import { describe, expect, it } from 'vitest';
import { laporanRuang } from '../src/mesin/laporanRuang';
import { proyekSekolah } from '../src/model/sekolahData';
import { proyekContoh } from '../src/model/contoh';
import { hitungTurunan } from '../src/ui/turunan';
import type { Proyek } from '../src/model/tipe';

describe('laporan ruang', () => {
  const p = proyekSekolah('tahun');
  const t = hitungTurunan(p, '2026-09-14');
  const bebanAktif = t.beban.filter((b) => !t.rombelTidakAktif.has(b.rombelId));
  const r = laporanRuang(p, bebanAktif, t.slots, t.skemaPerHari, t.aturan);

  it('jenis ruang, jam per hari, dan kebutuhan sesuai beban tatap muka', () => {
    expect(r.jamPerHari.length).toBe(5);
    expect(r.jamPerHari.every((x) => x > 0)).toBe(true);
    const totalJp = bebanAktif.filter((b) => !b.nonTatapMuka).reduce((a, b) => a + b.jp, 0);
    const dihitung = r.jenis.reduce((a, j) => a + j.kebutuhanJp, 0) + r.tanpaJenis.reduce((a, x) => a + x.jp, 0);
    expect(dihitung).toBe(totalJp);
    for (const j of r.jenis) {
      expect(j.peta.length).toBe(5);
      expect(j.persen).toBe(j.kapasitasJp > 0 ? Math.round((j.kebutuhanJp / j.kapasitasJp) * 100) : 0);
    }
  });

  it('pemakaian jadwal sama dengan JP berruang pada slot; tidak ada titik penuh pada jadwal tanpa bentrok ruang', () => {
    const berRuang = t.slots.filter((s) => s.ruangId && bebanAktif.some((b) => b.id === s.bebanId && !b.nonTatapMuka)).length;
    expect(r.jenis.reduce((a, j) => a + j.terpakaiJp, 0)).toBe(berRuang);
    const tanpa = t.slots.filter((s) => !s.ruangId).length;
    expect(r.tanpaRuangJp).toBeLessThanOrEqual(tanpa);
    for (const j of r.jenis) for (const s of j.sempit) expect(s.terpakai).toBeGreaterThanOrEqual(s.tersedia);
  });

  it('ruang terkunci mengurangi ketersediaan pada hari dan jam itu', () => {
    const lab = r.jenis.find((j) => j.jenis === 'lab' && j.kapasitasJp > 0);
    expect(lab).toBeTruthy();
    const ruangLab = p.master.ruang.find((x) => x.jenis === 'lab' && !x.bersama && x.dijadwalkan !== false)!;
    const sebelum = (lab!.tersedia[0] as number[])[0] as number;
    const k = laporanRuang(p, bebanAktif, t.slots, t.skemaPerHari, { kunci: [{ hari: 0, ruangId: ruangLab.id, kegiatan: 'UJI', jam: [1] }], pengawas: [], tanpaRuang: [] });
    const labK = k.jenis.find((j) => j.jenis === 'lab')!;
    expect((labK.tersedia[0] as number[])[0]).toBe(sebelum - 1);
    expect((labK.tersedia[0] as number[])[1]).toBe((lab!.tersedia[0] as number[])[1]);
    expect(labK.kapasitasJp).toBe(lab!.kapasitasJp - 1);
  });

  it('beban tanpa jenis ruang yang ada dilaporkan; ruang bersama tak berbatas', () => {
    const q: Proyek = proyekContoh();
    q.master.ruang = q.master.ruang.filter((x) => x.jenis !== 'praktik' && x.jenis !== 'lab');
    for (const m of q.master.mapel) m.jenisRuang = ['lab'];
    const hasil = laporanRuang(q, q.beban, [], q.polaReguler);
    expect(hasil.tanpaJenis.length).toBeGreaterThan(0);
    q.master.ruang = q.master.ruang.map((x) => ({ ...x, bersama: true }));
    for (const m of q.master.mapel) delete m.jenisRuang;
    const bersama = laporanRuang(q, q.beban, [], q.polaReguler);
    for (const j of bersama.jenis) {
      expect(j.kapasitasJp).toBe(0);
      expect(j.persen).toBe(0);
      expect(j.sempit).toEqual([]);
    }
  });
});

describe('laporan ruang: daya tampung termasuk ruang cadangan', () => {
  const p = proyekSekolah('tahun');
  const t = hitungTurunan(p, '2026-09-14');
  const beban = t.beban.filter((b) => !t.rombelTidakAktif.has(b.rombelId));

  it('tempat nyata per pilihan pertama berjumlah sama dengan JP berruang', () => {
    const r = laporanRuang(p, beban, t.slots, t.skemaPerHari, t.aturan);
    const nyata = r.jenis.reduce((a, j) => a + Object.values(j.nyata).reduce((x, y) => x + y, 0), 0);
    expect(nyata).toBe(r.jenis.reduce((a, j) => a + j.terpakaiJp, 0));
  });

  it('sisa yang tidak muat dihitung bila semua ruang sudah penuh, nol bila ruang tak berbatas', () => {
    const satu: Proyek = structuredClone(p);
    const teori = satu.master.ruang.find((x) => x.jenis === 'teori' && x.dijadwalkan !== false)!;
    satu.master.ruang = [teori];
    const hasil = laporanRuang(satu, beban, [], t.skemaPerHari);
    const j = hasil.jenis[0]!;
    const takMuat = hasil.jenis.reduce((a, x) => a + x.takMuatJp, 0);
    expect(takMuat).toBeGreaterThan(0);
    expect(takMuat).toBeGreaterThanOrEqual(j.kebutuhanJp - j.kapasitasJp);
    satu.master.ruang = [{ ...teori, bersama: true }];
    expect(laporanRuang(satu, beban, [], t.skemaPerHari).jenis.reduce((a, x) => a + x.takMuatJp, 0)).toBe(0);
  });
});
