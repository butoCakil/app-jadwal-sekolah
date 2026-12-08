import { describe, expect, it } from 'vitest';
import type { AturanAkses, Proyek } from '../src/model/tipe';
import { aturanSel, petaLapis, ubahSel, ambilIsiRuang, pasangIsiRuang, simpanProfil } from '../src/model/petaAkses';
import { selesaikanAkses } from '../src/model/akses';

const ruang = ['A', 'B', 'C', 'D'].map((id) => ({ id, kode: id, nama: id, jenis: 'teori' as const }));
const rombel = [
  { id: 'x1', kode: 'X TE 1', tingkat: 'X', jurusan: 'TE', nomor: 1 },
  { id: 'x2', kode: 'X TE 2', tingkat: 'X', jurusan: 'TE', nomor: 2 },
];
const dasar = (akses?: AturanAkses[]) => ({ master: { guru: [], mapel: [], rombel, ruang }, akses }) as unknown as Proyek;

describe('peta kelas × ruang', () => {
  it('mengecat sel menjadi aturan per kelas yang padat dan menang atas aturan jurusan', () => {
    const jur: AturanAkses = { id: 'j', subjek: { jurusan: ['TE'] }, ruangIds: ['A', 'B'], status: 'tidak' };
    let d = ubahSel([jur], [{ rombelId: 'x1', ruangId: 'A', status: 'boleh' }, { rombelId: 'x2', ruangId: 'A', status: 'boleh' }, { rombelId: 'x1', ruangId: 'C', status: 'utama' }]);
    expect(d[0]).toBe(jur);
    expect(d.filter(aturanSel)).toHaveLength(2); // Boleh A (x1,x2) dan Utama C (x1)
    const e = selesaikanAkses(dasar(d)).sel;
    expect(e.get('x1')?.get('A')).toBe('boleh');
    expect(e.get('x1')?.get('B')).toBe('tidak');
    expect(e.get('x1')?.get('C')).toBe('utama');
    // Utama baru menggantikan yang lama di lapisan ini
    d = ubahSel(d, [{ rombelId: 'x1', ruangId: 'D', status: 'utama' }]);
    expect(petaLapis(d).get('x1')?.get('C')).toBeUndefined();
    expect(selesaikanAkses(dasar(d)).sel.get('x1')?.get('D')).toBe('utama');
    // hapus = ikut lapisan atas
    d = ubahSel(d, [{ rombelId: 'x1', ruangId: 'A', status: null }, { rombelId: 'x2', ruangId: 'A', status: null }, { rombelId: 'x1', ruangId: 'D', status: null }]);
    expect(d).toEqual([jur]);
  });

  it('aturan mapel, guru, dan "hanya ruang ini" tidak disentuh', () => {
    const mapel: AturanAkses = { id: 'm', subjek: { rombelIds: ['x1'], mapelIds: ['p'] }, ruangIds: ['A'], status: 'boleh' };
    const hanya: AturanAkses = { id: 'h', subjek: { rombelIds: ['x2'] }, ruangIds: ['A'], status: 'boleh', lainnya: 'tidak' };
    const d = ubahSel([mapel, hanya], [{ rombelId: 'x2', ruangId: 'B', status: 'boleh' }]);
    expect(d.slice(0, 2)).toEqual([mapel, hanya]);
    expect(selesaikanAkses(dasar(d)).sel.get('x2')?.get('B')).toBe('boleh');
    expect(selesaikanAkses(dasar(d)).sel.get('x2')?.get('C')).toBe('tidak');
  });

  it('id lama dipakai lagi bila isi aturan sama', () => {
    const a = ubahSel([], [{ rombelId: 'x1', ruangId: 'A', status: 'boleh' }]);
    const b = ubahSel(a, [{ rombelId: 'x2', ruangId: 'C', status: 'tidak' }]);
    expect(b.find((x) => x.status === 'boleh')?.id).toBe(a[0]?.id);
  });

  it('profil: simpan, pasang ke kegiatan lain, timpa dengan nama sama', () => {
    const p = dasar();
    const g1 = { id: 'g1', akses: [{ id: 'z', subjek: { rombelIds: ['x1'] }, ruangIds: ['A'], status: 'tidak' }], ruangKunci: [{ id: 'k', ruangIds: ['B'] }], abaikanPrioritas: true } as never;
    const pr = simpanProfil(p, 'Ujian', ambilIsiRuang(g1));
    expect(p.profilRuang).toHaveLength(1);
    simpanProfil(p, 'ujian ', { akses: [] });
    expect(p.profilRuang).toHaveLength(1);
    const g2: Record<string, unknown> = { id: 'g2', ruangBuka: ['C'] };
    pasangIsiRuang(g2 as never, pr);
    expect((g2.akses as AturanAkses[])[0]?.ruangIds).toEqual(['A']);
    expect((g2.akses as AturanAkses[])[0]?.id).not.toBe('z');
    expect(g2.ruangKunci).toHaveLength(1);
    expect(g2.ruangBuka).toBeUndefined();
    expect(g2.abaikanPrioritas).toBe(true);
  });
});
