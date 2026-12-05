import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { hitungTurunan } from '../src/ui/turunan';
import { siapkanSusun } from '../src/ui/susun';
import { susun } from '../src/mesin/solver';
import { PREFERENSI_BAWAAN, preferensiEfektif, ringkasPreferensi } from '../src/mesin/preferensi';

describe('preferensi ganti ruang kelas', () => {
  it('bawaan 6, bobot disimpan hanya bila beda dari bawaan', () => {
    expect(PREFERENSI_BAWAAN.gantiRuang).toBe(6);
    expect(preferensiEfektif({ gantiRuang: 0 }).gantiRuang).toBe(0);
    expect(ringkasPreferensi(preferensiEfektif({ gantiRuang: 12 }))).toEqual({ gantiRuang: 12 });
    expect(ringkasPreferensi(preferensiEfektif())).toBeUndefined();
  });

  it('bobot > 0 jauh mengurangi perpindahan ruang antar jam berurutan tanpa mengurangi JP yang tertempatkan', () => {
    const hitung = (bobot: number) => {
      const q = structuredClone(proyekSekolah('tahun'));
      q.preferensiSusun = { gantiRuang: bobot, ruangTetap: 0 };
      const tgl = '2026-09-14';
      const t = hitungTurunan(q, tgl, 'auto');
      const { pesan, beban } = siapkanSusun(q, t, 'auto', tgl, { mode: 'nol', detik: 8, lunak: true });
      const h = susun(pesan.p, { skemaPerHari: pesan.skemaPerHari, tetap: pesan.tetap, awal: pesan.awal, aturan: pesan.aturan, kedalaman: pesan.kedalaman, prioritasLunak: pesan.prioritasLunak, batasMs: pesan.batasMs });
      const rombel = new Map(beban.map((b) => [b.id, b.rombelId]));
      const per = new Map<string, typeof h.slots>();
      for (const s of h.slots) per.set(`${rombel.get(s.bebanId)}|${s.hari}`, [...(per.get(`${rombel.get(s.bebanId)}|${s.hari}`) ?? []), s]);
      let n = 0;
      for (const l of per.values()) {
        l.sort((a, b) => a.jam - b.jam);
        for (let i = 0; i + 1 < l.length; i++) if ((l[i + 1] as { jam: number }).jam === (l[i] as { jam: number }).jam + 1 && l[i]!.ruangId !== l[i + 1]!.ruangId) n++;
      }
      return { n, tempat: h.terjadwal, total: h.total };
    };
    const tanpa = hitung(0);
    const dengan = hitung(6);
    expect(dengan.n).toBeLessThan(tanpa.n * 0.6);
    expect(dengan.tempat).toBeGreaterThanOrEqual(tanpa.tempat - 2);
  }, 120_000);
});
