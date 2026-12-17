import { describe, expect, it } from 'vitest';
import { proyekContoh } from '../src/model/contoh';
import { salinKegiatan } from '../src/model/salinKegiatan';
import type { Kegiatan, Proyek } from '../src/model/tipe';

// 2026-12-10 = Kamis, 2026-12-11 = Jumat
function siapkan(): { p: Proyek; g: Kegiatan } {
  const p = proyekContoh();
  const beban = p.beban[0];
  if (!beban) throw new Error('contoh tanpa beban');
  p.beban.push({ ...structuredClone(beban), id: 'bk', versiId: 'vr' });
  p.versi.push({ id: 'vr', nama: 'Rapor', jenis: 'varian', slots: [{ id: 's1', bebanId: 'bk', hari: 3, jam: 1, ruangId: '' }, { id: 's2', bebanId: beban.id, hari: 3, jam: 2, ruangId: '' }], kantong: [{ id: 'kt1', bebanId: 'bk', jp: 2, ruangId: '' }] });
  const g: Kegiatan = {
    id: 'kr', nama: 'Rapor', jenis: 'rapor', mulai: '2026-12-10', selesai: '2026-12-10', rombelTidakAktif: [], versiId: 'vr', hariBerlaku: [3],
    rombelTerdampak: ['r1'], rombelDiSekolah: ['r2'], alasanKelas: { r3: { kode: 'PKL', nama: 'PKL' } } as Kegiatan['alasanKelas'],
    ruangKunci: [{ id: 'q1', ruangIds: ['u1'], hari: [3] }],
    aturan: [{ id: 'a1', jenis: 'guruTidakTersedia', guruId: 'g1', hari: 3, jam: [] }],
    akses: [{ id: 'ak1', subjek: { jenis: 'semua' } as never, ruangIds: ['u1'], status: 'boleh' as never }],
    pengawas: [{ id: 'pw1', guruId: 'g1', tanggal: '2026-12-10', mulai: '07:30', selesai: '09:00' }],
  };
  p.kalender.push(g);
  return { p, g };
}

describe('salinKegiatan', () => {
  it('Kamis → Jumat: isi ikut, hari bergeser, id baru, asli tidak berubah', () => {
    const { p, g } = siapkan();
    const asli = structuredClone(g);
    const { kegiatan: b, peringatan } = salinKegiatan(p, 'kr', { mulai: '2026-12-11' });
    expect(p.kalender.find((x) => x.id === 'kr')).toEqual(asli);
    expect(b.id).not.toBe('kr');
    expect([b.mulai, b.selesai, b.nama]).toEqual(['2026-12-11', '2026-12-11', 'Rapor']);
    expect(b.hariBerlaku).toEqual([4]);
    expect(b.rombelTerdampak).toEqual(['r1']);
    expect(b.rombelDiSekolah).toEqual(['r2']);
    expect(b.alasanKelas).toEqual(asli.alasanKelas);
    expect(b.ruangKunci?.[0]?.hari).toEqual([4]);
    expect(b.ruangKunci?.[0]?.id).not.toBe('q1');
    expect(b.aturan?.[0]).toMatchObject({ jenis: 'guruTidakTersedia', hari: 4 });
    expect(b.aturan?.[0]?.id).not.toBe('a1');
    expect(b.akses?.[0]?.id).not.toBe('ak1');
    expect(b.pengawas?.[0]?.tanggal).toBe('2026-12-11');
    const v = p.versi.find((x) => x.id === b.versiId);
    expect(v && v.id).not.toBe('vr');
    expect(v?.slots.map((s) => s.hari)).toEqual([4, 4]);
    // beban khusus kegiatan disalin, beban induk dipakai bersama
    const khusus = p.beban.filter((x) => x.versiId === b.versiId);
    expect(khusus).toHaveLength(1);
    expect(v?.slots[0]?.bebanId).toBe(khusus[0]?.id);
    expect(v?.slots[1]?.bebanId).toBe(p.beban[0]?.id);
    expect(v?.kantong?.[0]?.bebanId).toBe(khusus[0]?.id);
    expect(p.versi.find((x) => x.id === 'vr')?.slots.map((s) => s.hari)).toEqual([3, 3]);
    expect(peringatan.some((x) => x.includes('Kamis → Jumat'))).toBe(true);
  });

  it('nama baru, rentang dipertahankan panjangnya, dan hari di luar hari kerja dibuang', () => {
    const { p } = siapkan();
    // Kamis → Sabtu (+2): hari 3 → 5 (bukan hari kerja pada pola 5 hari)
    const n = p.polaReguler.length;
    const { kegiatan: b, peringatan } = salinKegiatan(p, 'kr', { mulai: '2026-12-12', nama: 'Rapor susulan' });
    expect(b.nama).toBe('Rapor susulan');
    expect(b.selesai).toBe('2026-12-12');
    if (n <= 5) {
      expect(p.versi.find((x) => x.id === b.versiId)?.slots).toHaveLength(0);
      expect(peringatan.some((x) => x.includes('di luar hari kerja'))).toBe(true);
    }
  });

  it('menolak salinan kembar dan tanggal terbalik', () => {
    const { p } = siapkan();
    expect(() => salinKegiatan(p, 'kr', { mulai: '2026-12-10' })).toThrow(/sudah ada/);
    expect(() => salinKegiatan(p, 'kr', { mulai: '2026-12-11', selesai: '2026-12-09' })).toThrow(/lebih awal/);
    expect(() => salinKegiatan(p, 'zz', { mulai: '2026-12-11' })).toThrow(/tidak ditemukan/);
  });

  it('pekan berikutnya (kelipatan 7) tidak menggeser hari', () => {
    const { p } = siapkan();
    const { kegiatan: b } = salinKegiatan(p, 'kr', { mulai: '2026-12-17' });
    expect(b.hariBerlaku).toEqual([3]);
    expect(p.versi.find((x) => x.id === b.versiId)?.slots.map((s) => s.hari)).toEqual([3, 3]);
  });
});
