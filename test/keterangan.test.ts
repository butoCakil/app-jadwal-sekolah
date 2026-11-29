import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { bangunTerbit } from '../src/terbit/format';
import { jadwalHariP } from '../src/publik/tampil';
import { dariIsian, isiKet, keIsian } from '../src/ui/keterangan';

describe('editor alasan per tingkat', () => {
  const saran = { kode: 'UKK', nama: 'Uji Kompetensi Keahlian' };
  it('baris kosong dibuang, yang setengah terisi dilengkapi saran, semua kosong = objek kosong', () => {
    let i = keIsian(undefined);
    expect(dariIsian(i, saran)).toEqual({});
    i = isiKet(i, 'XII', 'kode', ' ujk ');
    expect(dariIsian(i, saran)).toEqual({ XII: { kode: 'ujk', nama: saran.nama } });
    i = isiKet(i, 'XII', 'nama', 'Ujian Kompetensi');
    i = isiKet(i, 'X', 'nama', 'ASAS di sekolah');
    expect(dariIsian(i, saran)).toEqual({ XII: { kode: 'ujk', nama: 'Ujian Kompetensi' }, X: { kode: 'UKK', nama: 'ASAS di sekolah' } });
    expect(isiKet(i, 'XIII', 'kode', 'x')).toBe(i); // tingkat atau bidang asing diabaikan
    expect(keIsian({ XI: { kode: 'PKL', nama: 'PKL' } })).toEqual({ XI: { kode: 'PKL', nama: 'PKL' } });
  });
});

describe('keterangan publik kegiatan', () => {
  it('ikut terbit (tidak seperti catatan admin) dan tampil pada data hari kegiatan', () => {
    const p = proyekSekolah('tahun');
    const g = p.kalender.find((x) => !x.agenda && x.jenis === 'ASAS');
    expect(g).toBeTruthy();
    const k = g as NonNullable<typeof g>;
    k.keteranganPublik = 'Siswa kelas XI mengikuti ASAS di sekolah.';
    k.catatan = 'catatan rahasia admin';
    const t = bangunTerbit(p, new Date('2026-11-28T00:00:00Z'));
    const tk = t.proyek.kalender.find((x) => x.id === k.id);
    expect(tk?.keteranganPublik).toBe('Siswa kelas XI mengikuti ASAS di sekolah.');
    expect(tk?.catatan).toBeUndefined();
    expect(JSON.stringify(t)).not.toContain('catatan rahasia admin');
    const kelas = t.proyek.master.rombel.find((r) => r.kode === 'XI TE 1')?.id as string;
    const hari = jadwalHariP(t.proyek, k.mulai, 'rombel', kelas);
    expect(hari.kegiatan?.keteranganPublik).toBe('Siswa kelas XI mengikuti ASAS di sekolah.');
  });
});
