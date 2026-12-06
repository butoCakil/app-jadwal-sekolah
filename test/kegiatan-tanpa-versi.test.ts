import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { hitungTurunan } from '../src/ui/turunan';
import { alihkanPerubahan, pastikanKegiatanNyata } from '../src/model/simpul';

describe('kegiatan tanpa versi jadwal sendiri', () => {
  it('perubahan jadwal tidak lagi ditolak karena "hari itu di luar kegiatan"; tanggal tidak berpengaruh', () => {
    const p = structuredClone(proyekSekolah('tahun'));
    // kegiatan masa depan, tanpa versi (keadaan agenda yang disimpan sebelum perbaikan 11.5ae)
    p.kalender.push({ id: 'kx', nama: 'Remedial', jenis: 'lain', mulai: '2026-12-07', selesai: '2026-12-11', rombelTidakAktif: [], untuk: 'X, XI' });
    const t0 = hitungTurunan(p, '2026-12-07', 'kx');
    const sl = structuredClone(t0.slots);
    expect(alihkanPerubahan(structuredClone(p), t0.pekan, sl.slice(1), 'kx').ok).toBe(false); // keadaan lama
    expect(pastikanKegiatanNyata(p, 'kx')).toBe(true);
    expect(pastikanKegiatanNyata(p, 'kx')).toBe(false); // sekali saja
    const g = p.kalender.find((x) => x.id === 'kx')!;
    expect(g.versiId).toBeTruthy();
    expect((g.rombelTerdampak ?? []).length).toBeGreaterThan(0);
    const t = hitungTurunan(p, '2026-12-07', 'kx');
    const kelasX = p.master.rombel.find((r) => r.tingkat === 'X')!.id;
    const b = t.beban.find((x) => x.rombelId === kelasX && !x.nonTatapMuka)!;
    const baru = [{ id: 'sbaru', bebanId: b.id, hari: 0, jam: 1, ruangId: '' }];
    const r = alihkanPerubahan(p, t.pekan, [...t.slots, ...baru] as never, 'kx');
    expect(r.ok).toBe(true);
  });
});
