import { describe, expect, it } from 'vitest';
import { aturanSisa, geserPrioritas, hanyaGuruLapis, keadaanMapel, kosongkanMapel, mapelPadaKelas, pecahAturanKelompok, petaGuruLapis, tulisMapel, ubahSelGuru, ubahSelMapel } from '../src/model/matriksAkses';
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

describe('Hanya, lingkup, dan rapikan', () => {
  it('guru Hanya: ruang Boleh + ruang lain tertutup; tanpa ruang Boleh tanda dibuang', () => {
    let d = ubahSelGuru([], [{ guruId: 'g', ruangId: 'b3', status: 'boleh' }], {}, [{ guruId: 'g', hanya: true }]);
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ status: 'boleh', lainnya: 'tidak', ruangIds: ['b3'] });
    expect(hanyaGuruLapis(d).has('g')).toBe(true);
    expect(aturanSisa(d[0]!)).toBe(false);
    d = ubahSelGuru(d, [{ guruId: 'g', ruangId: 'b3', status: null }]);
    expect(d).toEqual([]);
  });
  it('lingkup kelas dan guru terpisah dari lingkup umum', () => {
    const umum = ubahSelGuru([], [{ guruId: 'g', ruangId: 'a', status: 'boleh' }]);
    const d = ubahSelGuru(umum, [{ guruId: 'g', ruangId: 'c', status: 'tidak' }], { rombelId: 'r1' });
    expect(d).toHaveLength(2);
    expect(petaGuruLapis(d).get('g')?.has('c')).toBeFalsy();
    expect(petaGuruLapis(d, { rombelId: 'r1' }).get('g')?.get('c')).toBe('tidak');
    const m = ubahSelMapel([], { rombelId: 'r1', guruId: 'g' }, [{ mapelId: 'p', ruangId: 'u', aksi: 'prioritas' }]);
    expect(m[0]!.subjek).toEqual({ mapelIds: ['p'], rombelIds: ['r1'], guruIds: ['g'] });
    expect(aturanSisa(m[0]!)).toBe(false);
  });
  it('aturan kelompok dipecah per kelas/mapel tanpa kehilangan isi', () => {
    const k: AturanAkses = { id: 'k', subjek: { mapelIds: ['p'], rombelIds: ['r1', 'r2'] }, ruangIds: ['z'], status: 'boleh', catatan: 'c' };
    expect(aturanSisa(k)).toBe(true);
    const h = pecahAturanKelompok([k]);
    expect(h).toMatchObject({ dipecah: 1, jadi: 2 });
    expect(h.daftar.map((a) => a.subjek.rombelIds)).toEqual([['r1'], ['r2']]);
    expect(h.daftar.every((a) => a.catatan === 'c' && !aturanSisa(a))).toBe(true);
  });
  it('mapelPadaKelas: aturan kelas menimpa aturan angkatan', () => {
    const p = { master: { rombel: [{ id: 'r1', kode: 'X TE 1', tingkat: 'X', jurusan: 'TE' }], ruang: [], guru: [], mapel: [] } } as never;
    const d = [
      { id: 'a', subjek: { mapelIds: ['p'], tingkat: ['X'] }, ruangIds: ['u1'], status: 'boleh' },
      { id: 'b', subjek: { mapelIds: ['p'], rombelIds: ['r1'] }, ruangIds: ['u2'], status: 'boleh' },
    ] as AturanAkses[];
    expect(mapelPadaKelas(p, [d], 'p', 'r1').prio).toEqual(['u2']);
  });
});
