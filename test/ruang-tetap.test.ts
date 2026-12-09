import { createRequire } from 'module'; const require = createRequire(import.meta.url);
import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { hitungTurunan } from '../src/ui/turunan';
import { siapkanSusun } from '../src/ui/susun';
import { susun } from '../src/mesin/solver';
import { JENIS_RUANG_BAWAAN } from '../src/mesin/penempatan';
import { PREFERENSI_BAWAAN, preferensiEfektif, ringkasPreferensi } from '../src/mesin/preferensi';

describe('satu kelas satu ruang seharian', () => {
  it('bawaan Tinggi (120), bobot disimpan hanya bila beda dari bawaan', () => {
    expect(PREFERENSI_BAWAAN.ruangTetap).toBe(120);
    expect(preferensiEfektif().ruangTetap).toBe(120);
    expect(ringkasPreferensi(preferensiEfektif({ ruangTetap: 0 }))).toEqual({ ruangTetap: 0 });
    expect(ringkasPreferensi(preferensiEfektif())).toBeUndefined();
  });

  it('mengurangi ruang tambahan per kelas per hari (mapel terikat ruang dikecualikan) tanpa mengurangi JP tertempatkan', () => {
    const hitung = (bobot: number) => {
      const q = structuredClone(proyekSekolah('tahun'));
      // gantiRuang dimatikan di kedua sisi agar yang dibandingkan hanya pengaruh ruangTetap (tukar ruang antar kelas juga memakai gantiRuang)
      q.preferensiSusun = { ruangTetap: bobot, gantiRuang: 0 };
      const tgl = '2026-09-14';
      const t = hitungTurunan(q, tgl, 'auto');
      const { pesan, beban } = siapkanSusun(q, t, 'auto', tgl, { mode: 'nol', detik: 8, lunak: true });
      const h = susun(pesan.p, { skemaPerHari: pesan.skemaPerHari, tetap: pesan.tetap, awal: pesan.awal, aturan: pesan.aturan, kedalaman: pesan.kedalaman, prioritasLunak: pesan.prioritasLunak, batasMs: pesan.batasMs });
      const byId = new Map(beban.map((b) => [b.id, b]));
      const terikat = (id: string) => {
        const b = byId.get(id);
        if (!b) return false;
        if (b.ruangPrioritas.length > 0) return true;
        const m = q.master.mapel.find((x) => x.id === b.mapelId);
        return !(m?.jenisRuang?.length ? m.jenisRuang : JENIS_RUANG_BAWAAN).includes('teori');
      };
      const per = new Map<string, typeof h.slots>();
      for (const s of h.slots) {
        const k = `${byId.get(s.bebanId)?.rombelId}|${s.hari}`;
        per.set(k, [...(per.get(k) ?? []), s]);
      }
      let tambahan = 0;
      for (const l of per.values()) {
        const semua = new Set(l.map((s) => s.ruangId).filter(Boolean));
        const tk = new Set(l.filter((s) => terikat(s.bebanId)).map((s) => s.ruangId).filter(Boolean));
        tambahan += Math.max(0, semua.size - Math.max(1, tk.size));
      }
      return { tambahan, hari: per.size, tempat: h.terjadwal, total: h.total };
    };
    const tanpa = hitung(0);
    const dengan = hitung(120);
    require('fs').writeFileSync('/tmp/rt.txt', JSON.stringify({ tanpa, dengan }));
    expect(dengan.tambahan).toBeLessThan(tanpa.tambahan * 0.5);
    expect(dengan.tempat).toBeGreaterThanOrEqual(tanpa.tempat - 2);
  }, 120_000);
});
