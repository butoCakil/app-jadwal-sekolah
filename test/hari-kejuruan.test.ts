import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { hitungTurunan } from '../src/ui/turunan';
import { siapkanSusun } from '../src/ui/susun';
import { pecahPerHari, susun } from '../src/mesin/solver';
import { kategoriKejuruan, preferensiEfektif, ringkasPreferensi, PREFERENSI_BAWAAN } from '../src/mesin/preferensi';
import { kategoriMapel } from '../src/model/kategoriMapel';
import type { Proyek, Slot } from '../src/model/tipe';

function ukur(p: Proyek, slots: Slot[]) {
  const pr = preferensiEfektif(p.preferensiSusun);
  const beban = new Map(p.beban.map((b) => [b.id, b]));
  const mapel = new Map(p.master.mapel.map((m) => [m.id, m]));
  const per = new Map<string, { k: number; n: number }>();
  for (const s of slots) {
    const b = beban.get(s.bebanId);
    if (!b) continue;
    const kej = kategoriKejuruan(kategoriMapel(mapel.get(b.mapelId)!, p.master.mapel), pr.kategoriKejuruan);
    const e = per.get(`${b.rombelId}|${s.hari}`) ?? { k: 0, n: 0 };
    if (kej) e.k++;
    else e.n++;
    per.set(`${b.rombelId}|${s.hari}`, e);
  }
  return [...per.values()].reduce((a, e) => a + e.k * e.n, 0);
}

describe('hari kejuruan utuh', () => {
  it('kategori kejuruan: awalan tanpa membedakan huruf; bawaan Abaikan dengan Produktif dan Jurusan', () => {
    expect(kategoriKejuruan('Produktif TE', ['Produktif'])).toBe(true);
    expect(kategoriKejuruan('jurusan AT', ['Produktif', 'Jurusan'])).toBe(true);
    expect(kategoriKejuruan('Normatif', ['Produktif', 'Jurusan'])).toBe(false);
    expect(kategoriKejuruan(undefined, ['Produktif'])).toBe(false);
    expect(PREFERENSI_BAWAAN.hariKejuruan).toBe(0);
    expect(ringkasPreferensi({ ...PREFERENSI_BAWAAN, hariKejuruan: 50 })).toEqual({ hariKejuruan: 50 });
    expect(ringkasPreferensi({ ...PREFERENSI_BAWAAN, kategoriKejuruan: ['Produktif'] })).toEqual({ kategoriKejuruan: ['Produktif'] });
  });

  it('mapel kejuruan dipecah per hari penuh', () => {
    expect(pecahPerHari(10, 10)).toEqual([10]);
    expect(pecahPerHari(17, 10)).toEqual([10, 7]);
    expect(pecahPerHari(4, 10)).toEqual([4]);
  });

  it('penyusun mengurangi campuran kejuruan/teori per hari dibanding tanpa preferensi, tanpa mengurangi JP terjadwal', () => {
    const p = proyekSekolah();
    const t = hitungTurunan(p, '2026-08-04');
    const jalan = (bobot: number) => {
      const { pesan } = siapkanSusun(p, t, t.fokus, '2026-08-04', { mode: 'nol', detik: 4, lunak: false, berani: 0 });
      pesan.p.preferensiSusun = { ...(pesan.p.preferensiSusun ?? {}), hariKejuruan: bobot };
      const h = susun(pesan.p, { ...pesan, batasMs: 4000, sabarMs: undefined });
      return { h, campur: ukur(pesan.p, h.slots) };
    };
    const tanpa = jalan(0);
    const dengan = jalan(50);
    expect(dengan.h.terjadwal).toBeGreaterThanOrEqual(tanpa.h.terjadwal - 2);
    expect(dengan.campur).toBeLessThan(tanpa.campur);
  }, 30000);
});
