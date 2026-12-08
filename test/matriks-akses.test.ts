import { describe, expect, it } from 'vitest';
import { geserPrioritas, keadaanMapel, kosongkanMapel, petaGuruLapis, tulisMapel, ubahSelGuru, ubahSelMapel } from '../src/model/matriksAkses';
import type { AturanAkses } from '../src/model/tipe';

describe('Guru × Ruang', () => {
  it('sel dipadatkan per status dan kumpulan ruang; aturan lain tidak disentuh', () => {
    const khusus: AturanAkses = { id: 'x', subjek: { guruIds: ['g1'], rombelIds: ['r1'] }, ruangIds: ['u9'], status: 'tidak' };
    const mapel: AturanAkses = { id: 'm', subjek: { mapelIds: ['p1'] }, ruangIds: ['u1'], status: 'boleh' };
    let d = ubahSelGuru([khusus, mapel], [{ guruId: 'g1', ruangId: 'u1', status: 'boleh' }, { guruId: 'g2', ruangId: 'u1', status: 'boleh' }, { guruId: 'g2', ruangId: 'u2', status: 'tidak' }]);
    expect(d.slice(0, 2)).toEqual([khusus, mapel]);
    const peta = petaGuruLapis(d);
    expect(peta.get('g1')?.get('u1')).toBe('boleh');
    expect(peta.get('g2')?.get('u2')).toBe('tidak');
    expect(d.filter((a) => a.status === 'boleh')).toHaveLength(1 + 1); // mapel + satu aturan guru g1,g2
    const id = d.find((a) => a.subjek.guruIds?.includes('g1') && !a.subjek.rombelIds)!.id;
    d = ubahSelGuru(d, [{ guruId: 'g1', ruangId: 'u3', status: null }]);
    expect(d.find((a) => a.id === id)).toBeDefined(); // id dipakai ulang bila isi sama
    d = ubahSelGuru(d, [{ guruId: 'g2', ruangId: 'u1', status: null }, { guruId: 'g1', ruangId: 'u1', status: null }, { guruId: 'g2', ruangId: 'u2', status: null }]);
    expect(d).toEqual([khusus, mapel]);
  });
});

describe('Mapel × Ruang', () => {
  const l = { tingkat: 'X' };
  it('prioritas mengikuti urutan, Tidak menggeser, dan hapus membersihkan', () => {
    let d = ubahSelMapel([], l, [{ mapelId: 'p', ruangId: 'a', aksi: 'prioritas' }, { mapelId: 'p', ruangId: 'b', aksi: 'prioritas' }, { mapelId: 'p', ruangId: 'c', aksi: 'tidak' }]);
    expect(keadaanMapel(d, 'p', l)).toMatchObject({ prio: ['a', 'b'], tidak: ['c'], hanya: false });
    expect(d[0]!.subjek).toEqual({ mapelIds: ['p'], tingkat: ['X'] });
    d = geserPrioritas(d, 'p', l, 'b', -1);
    expect(keadaanMapel(d, 'p', l).prio).toEqual(['b', 'a']);
    d = ubahSelMapel(d, l, [{ mapelId: 'p', ruangId: 'c', aksi: 'prioritas' }]);
    expect(keadaanMapel(d, 'p', l)).toMatchObject({ prio: ['b', 'a', 'c'], tidak: [] });
    d = tulisMapel(d, 'p', l, { hanya: true });
    expect(d.find((a) => a.status === 'boleh')?.lainnya).toBe('tidak');
    expect(kosongkanMapel(d, 'p', l)).toEqual([]);
  });
  it('lingkup lain dan aturan per kelas tidak tersentuh', () => {
    const perKelas: AturanAkses = { id: 'k', subjek: { mapelIds: ['p'], rombelIds: ['r1'] }, ruangIds: ['z'], status: 'boleh', catatan: 'Ruang prioritas beban' };
    const xi: AturanAkses = { id: 'xi', subjek: { mapelIds: ['p'], tingkat: ['XI'] }, ruangIds: ['y'], status: 'boleh' };
    const d = ubahSelMapel([perKelas, xi], l, [{ mapelId: 'p', ruangId: 'a', aksi: 'prioritas' }]);
    expect(d).toContainEqual(perKelas);
    expect(d).toContainEqual(xi);
    expect(keadaanMapel(d, 'p', {}).ada).toBe(false);
  });
  it('lepas = aturan tanpa ruang prioritas', () => {
    const d = tulisMapel([], 'p', {}, { lepas: true });
    expect(keadaanMapel(d, 'p', {})).toMatchObject({ lepas: true, prio: [] });
  });
});
