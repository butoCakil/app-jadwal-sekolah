import { describe, expect, it } from 'vitest';
import { proyekContoh } from '../src/model/contoh';
import { susun } from '../src/mesin/solver';
import { adalahPelanggaran, periksa } from '../src/mesin/validator';
import { hitungSkema, keMenit } from '../src/model/skema';
import { PREFERENSI_BAWAAN, PREFERENSI_LAMA, preferensiEfektif, ringkasPreferensi, tingkatDari, TINGKAT_BOBOT } from '../src/mesin/preferensi';
import { bangunTerbit } from '../src/terbit/format';
import type { Proyek } from '../src/model/tipe';

describe('preferensi penyusunan', () => {
  it('bawaan, penggabungan, dan nilai tidak sah', () => {
    expect(preferensiEfektif()).toEqual(PREFERENSI_BAWAAN);
    expect(preferensiEfektif({ lubangGuru: 3 }).lubangGuru).toBe(3);
    expect(preferensiEfektif({ lubangGuru: -1 }).lubangGuru).toBe(PREFERENSI_BAWAAN.lubangGuru);
    expect(preferensiEfektif({ batasPagi: '11.00' }).batasPagi).toBe('11:00');
    expect(preferensiEfektif({ kodeMapelPagi: [] }).kodeMapelPagi).toEqual([]);
    expect(preferensiEfektif({ mapelPagi: 5000 }).mapelPagi).toBe(1000);
  });

  it('ringkasan hanya menyimpan yang berbeda dari bawaan', () => {
    expect(ringkasPreferensi(preferensiEfektif())).toBeUndefined();
    expect(ringkasPreferensi({ ...PREFERENSI_BAWAAN, mapelPagi: 0, batasPagi: '10:00' })).toEqual({ mapelPagi: 0, batasPagi: '10:00' });
    expect(ringkasPreferensi({ ...PREFERENSI_BAWAAN, kodeMapelPagi: [] })).toEqual({ kodeMapelPagi: [] });
  });

  it('tingkat pilihan layar sesuai bobot', () => {
    for (const k of ['lubangGuru', 'lubangRombel', 'gantiRuang', 'mapelSamaSehari', 'mapelPagi'] as const) {
      TINGKAT_BOBOT[k].forEach((v, i) => expect(tingkatDari(k, v)).toBe(i));
      expect(TINGKAT_BOBOT[k]).toContain(PREFERENSI_BAWAAN[k]);
    }
    expect(tingkatDari('lubangGuru', 9)).toBe(2);
  });

  it('preferensi tersimpan di proyek tidak ikut data terbit', () => {
    const p = proyekContoh();
    p.preferensiSusun = { mapelPagi: 0 };
    const terbit = bangunTerbit(p);
    expect(JSON.stringify(terbit)).not.toContain('preferensiSusun');
  });

  it('mapel pagi: jam selesai lebih awal bila diminta, tanpa pelanggaran aturan wajib', () => {
    const buat = (): Proyek => {
      const p = proyekContoh();
      for (const v of p.versi) v.slots = [];
      return p;
    };
    const p0 = buat();
    const mapel = p0.master.mapel.find((m) => p0.beban.some((b) => b.mapelId === m.id && !b.nonTatapMuka))!;
    const hitungTelat = (pref: Partial<typeof PREFERENSI_LAMA>) => {
      const p = buat();
      p.preferensiSusun = pref;
      const h = susun(p, { skemaPerHari: p.polaReguler, batasMs: 1500, benih: 7 });
      expect(periksa(p, h.slots).filter(adalahPelanggaran)).toEqual([]);
      const selesai = p.polaReguler.map((id) => {
        const s = p.skema.find((x) => x.id === id);
        const r: number[] = [0];
        for (const x of s ? hitungSkema(s) : []) if (x.nomorKbm) r[x.nomorKbm] = keMenit(x.selesai);
        return r;
      });
      const beb = new Set(p.beban.filter((b) => b.mapelId === mapel.id).map((b) => b.id));
      return h.slots.filter((s) => beb.has(s.bebanId) && ((selesai[s.hari] ?? [])[s.jam] ?? 0) > keMenit('09:00')).length;
    };
    const tanpa = hitungTelat({ mapelPagi: 0, kodeMapelPagi: [mapel.kode], batasPagi: '09:00' });
    const dengan = hitungTelat({ mapelPagi: 200, kodeMapelPagi: [mapel.kode], batasPagi: '09:00' });
    expect(dengan).toBeLessThanOrEqual(tanpa);
  });

  it('bobot nol pada semua preferensi tetap menghasilkan jadwal sah', () => {
    const p = proyekContoh();
    for (const v of p.versi) v.slots = [];
    const h = susun(p, { skemaPerHari: p.polaReguler, batasMs: 800, preferensi: { lubangGuru: 0, lubangRombel: 0, mapelSamaSehari: 0, mapelPagi: 0 } });
    expect(periksa(p, h.slots).filter(adalahPelanggaran)).toEqual([]);
    expect(h.sisa).toEqual([]);
  });
});
