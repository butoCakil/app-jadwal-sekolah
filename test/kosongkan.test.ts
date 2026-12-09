import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { kosongkanJadwal, rencanaKosongkan } from '../src/model/kosongkan';
import { daftarSemester, fokusSemester, modelWarisan, terdampak, versiSemester } from '../src/model/simpul';

describe('kosongkan jadwal sasaran', () => {
  it('semester induk: semua slot versi reguler dihapus, versi lain tidak berubah', () => {
    const p = proyekSekolah();
    const s = daftarSemester(p)[0]!;
    const v = versiSemester(p, s)!;
    expect(v.slots.length).toBeGreaterThan(0);
    const lain = p.versi.filter((x) => x.id !== v.id).map((x) => x.slots.length);
    const r = rencanaKosongkan(p, fokusSemester(s.id))!;
    expect(r.hapus).toBe(v.slots.length);
    expect(kosongkanJadwal(p, fokusSemester(s.id))).toBe(r.hapus);
    expect(versiSemester(p, s)!.slots).toHaveLength(0);
    expect(p.versi.filter((x) => x.id !== v.id).map((x) => x.slots.length)).toEqual(lain);
  });

  it('kegiatan: hanya kelas berjadwal khusus; fokus menurut tanggal ditolak', () => {
    const p = proyekSekolah();
    expect(rencanaKosongkan(p, 'auto')).toBeNull();
    const g = p.kalender.find((x) => x.versiId && modelWarisan(x) && p.versi.find((v) => v.id === x.versiId)?.slots.length);
    if (!g) return;
    kosongkanJadwal(p, g.id);
    const v = p.versi.find((x) => x.id === g.versiId)!;
    const rombel = new Map(p.beban.map((b) => [b.id, b.rombelId]));
    expect(v.slots.every((s) => !terdampak(g, rombel.get(s.bebanId) ?? ''))).toBe(true);
    expect(rencanaKosongkan(p, g.id)!.hapus).toBe(0);
  });
});
