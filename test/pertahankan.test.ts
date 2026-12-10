import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { hitungTurunan } from '../src/ui/turunan';
import { siapkanSusun } from '../src/ui/susun';
import { susun } from '../src/mesin/solver';
import { selisihJadwal, teksSelisih } from '../src/mesin/selisih';
import type { Slot } from '../src/model/tipe';

const s = (b: string, hari: number, jam: number, ruangId = 'r1'): Slot => ({ id: `${b}${hari}${jam}`, bebanId: b, hari, jam, ruangId });

describe('selisihJadwal', () => {
  it('menghitung tetap, bergeser, ganti ruang, dan baru', () => {
    const lama = [s('a', 0, 1), s('a', 0, 2), s('b', 1, 1), s('c', 2, 1)];
    const baru = [s('a', 0, 1), s('a', 0, 3), s('b', 1, 1, 'r2'), s('c', 2, 1)];
    const x = selisihJadwal(lama, baru);
    expect(x).toMatchObject({ tetap: 2, pindahJam: 1, baru: 1, gantiRuang: 1 });
    expect(x.perBeban.get('a')).toEqual({ pindahJam: 1, gantiRuang: 0 });
    expect(x.perBeban.get('b')).toEqual({ pindahJam: 0, gantiRuang: 1 });
  });
  it('terbatas pada beban yang diminta dan teksnya jujur', () => {
    const lama = [s('a', 0, 1), s('b', 0, 2)];
    const x = selisihJadwal(lama, [s('a', 0, 1)], new Set(['a']));
    expect(x).toMatchObject({ tetap: 1, pindahJam: 0, baru: 0 });
    expect(teksSelisih(x, true)).toContain('Tidak ada perubahan');
    expect(teksSelisih(selisihJadwal(lama, []), true)).toContain('2 JP bergeser');
    expect(teksSelisih(x, false)).toContain('Tidak ada jadwal sebelumnya');
  });
});

describe('susun mode "pertahankan"', () => {
  it('hanya menempatkan ulang yang hilang; mayoritas jadwal tetap (berbeda dengan "nol")', () => {
    const tgl = '2026-09-14';
    const q = structuredClone(proyekSekolah('tahun'));
    const t0 = hitungTurunan(q, tgl, 'auto');
    const v = q.versi.find((x) => x.id === t0.versi!.id)!;
    const b = t0.beban.find((x) => !x.nonTatapMuka && v.slots.filter((y) => y.bebanId === x.id).length >= 2)!;
    const hapus = new Set(v.slots.filter((y) => y.bebanId === b.id).slice(0, 2).map((y) => y.id));
    v.slots = v.slots.filter((y) => !hapus.has(y.id));
    const t = hitungTurunan(q, tgl, 'auto');
    const { pesan, beban, lama, mode } = siapkanSusun(q, t, 'auto', tgl, { mode: 'pertahankan', detik: 6, lunak: true });
    expect(mode).toBe('pertahankan');
    expect(pesan.awal?.length).toBe(lama.length);
    const h = susun(pesan.p, { skemaPerHari: pesan.skemaPerHari, tetap: pesan.tetap, awal: pesan.awal, aturan: pesan.aturan, kedalaman: pesan.kedalaman, prioritasLunak: pesan.prioritasLunak, batasMs: pesan.batasMs });
    const x = selisihJadwal(lama, h.slots, new Set(beban.map((y) => y.id)));
    expect(h.terjadwal).toBe(h.total);
    // waktu pertemuan dipertahankan; ruangnya boleh dirapikan (satu kelas satu ruang seharian) tanpa mengubah jam
    expect((x.tetap + x.gantiRuang) / lama.length).toBeGreaterThan(0.9);
    expect(x.tetap / lama.length).toBeGreaterThan(0.8);
    expect(x.baru).toBeGreaterThanOrEqual(2);
  }, 120_000);
});
