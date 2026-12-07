import { describe, expect, it } from 'vitest';
import { kelompokRuang, kategoriRuang, ruangBelajar, ruangDijadwalkan } from '../src/model/ruang';
import type { Ruang } from '../src/model/tipe';

const r = (kode: string, jenis: Ruang['jenis'], kategori?: string, dijadwalkan?: boolean): Ruang => ({ id: kode, kode, nama: kode, jenis, ...(kategori ? { kategori } : {}), ...(dijadwalkan === undefined ? {} : { dijadwalkan }) });

describe('jenis ruang bukan ruang belajar', () => {
  it('tidak dihitung ruang belajar maupun ruang yang dijadwalkan', () => {
    expect(ruangBelajar(r('B1', 'nonbelajar'))).toBe(false);
    expect(ruangDijadwalkan(r('B1', 'nonbelajar'))).toBe(false);
    expect(ruangDijadwalkan(r('C2', 'praktik', 'Lab TE', false))).toBe(false);
    expect(ruangBelajar(r('C2', 'praktik', 'Lab TE', false))).toBe(true); // masih bisa dipilih sendiri
    expect(ruangDijadwalkan(r('D1', 'praktik'))).toBe(true);
    expect(kategoriRuang(r('B1', 'nonbelajar'))).toBe('Bukan ruang belajar');
  });
  it('kategori diurutkan menurut abjad', () => {
    const k = kelompokRuang([r('a', 'teori'), r('b', 'lab', 'Lab TE'), r('c', 'lab', 'Lab AT'), r('d', 'lab', 'Lab DKV'), r('e', 'lapangan')]).map((x) => x.kategori);
    expect(k).toEqual(['Lab AT', 'Lab DKV', 'Lab TE', 'Lapangan', 'Ruang teori']);
  });
});
