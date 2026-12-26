import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { bersihkanIdentitas } from '../src/model/identitas';
import { kelompokWarna, warnaUntukKelas } from '../src/model/warnaKelas';
import { bangunTerbit } from '../src/terbit/format';

describe('warna kolom kelas', () => {
  it('mati secara bawaan; dikelompokkan menurut jurusan dan ikut terbit', () => {
    const p = proyekSekolah('tahun');
    const r = p.master.rombel[0]!;
    expect(warnaUntukKelas(p, r.id)).toBeUndefined();
    p.identitas = { warnaKelas: { menurut: 'jurusan', gaya: 'palet', warna: { [r.jurusan]: '#123456' } } };
    expect(warnaUntukKelas(p, r.id)).toEqual({ gaya: 'palet', warna: '#123456' });
    expect(kelompokWarna(p, { menurut: 'tingkat' }).map(([k]) => k)).toEqual(['X', 'XI', 'XII']);
    expect(bangunTerbit(p).proyek.identitas?.warnaKelas?.warna?.[r.jurusan]).toBe('#123456');
  });
  it('isian tidak sah dibuang', () => {
    expect(bersihkanIdentitas({ warnaKelas: { menurut: 'x', gaya: 'penuh' } })).toBeUndefined();
    expect(bersihkanIdentitas({ warnaKelas: { menurut: 'tingkat', gaya: 'penuh', warna: { X: 'red;}' } } })).toEqual({ warnaKelas: { menurut: 'tingkat', gaya: 'penuh' } });
  });
});
