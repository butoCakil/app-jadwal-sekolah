import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { gambarHalaman, type Keadaan } from '../src/publik/halaman';
import type { Terbit } from '../src/terbit/format';

const p = proyekSekolah('tahun');
const [wali, guru] = p.master.rombel;
const proyek = { ...p, master: { ...p.master, rombel: [{ ...wali!, waliKelasId: p.master.guru[0]!.id }, guru!, ...p.master.rombel.slice(2)] } };
const t = { proyek } as unknown as Terbit;
const dasar: Keadaan = { tab: 'semua', baris: 'rombel', id: '*', tanggal: '2026-07-20', tata: 'pekan', zoom: 'sedang', semuaHari: true, hariSemua: -1 };
const gambar = (ubah: Partial<Keadaan>) => gambarHalaman(t, { ...dasar, ...ubah }, '2026-07-20');

describe('tab Semua', () => {
  it('selalu menampilkan kelas walau jenis baris masih sisa tab Guru', () => {
    expect(gambar({ baris: 'guru' })).toBe(gambar({ baris: 'rombel' }));
  });
});

describe('wali kelas & guru wali', () => {
  const judul = 'Wali kelas &amp; guru wali';
  it.each([
    ['Semua', { tab: 'semua' as const }],
    ['Semua kelas', { tab: 'rombel' as const }],
    ['Semua guru', { tab: 'guru' as const }],
    ['Semua guru, pekan kosong', { tab: 'guru' as const, tanggal: '2040-03-05' }],
  ])('tampil di %s', (_, ubah) => {
    expect(gambar(ubah)).toContain(judul);
  });

  it('tidak tampil di tab Kalender', () => {
    expect(gambar({ tab: 'kalender' })).not.toContain(judul);
  });

  it('unduh kaldik ada di jendela dari tombol bagikan, bukan di bawah kalender', () => {
    expect(gambar({ tab: 'kalender' })).toContain('data-aksi="kaldikBuka"');
    expect(gambar({ tab: 'kalender' })).not.toContain('data-aksi="kaldikLihat"');
    expect(gambar({ tab: 'kalender', kaldikBuka: true })).toContain('data-aksi="kaldikLihat"');
    expect(gambar({ tab: 'semua' })).not.toContain('data-aksi="kaldikBuka"');
  });

  it('tidak tampil di tab Ruang', () => {
    expect(gambar({ tab: 'ruang' })).not.toContain(judul);
    expect(gambar({ tab: 'ruang', tanggal: '2040-03-05' })).not.toContain(judul);
  });
});

describe('Kalender dan panah buka-tutup', () => {
  it('tab Kalender punya bintang tanpa pemilih tanggal', () => {
    const html = gambar({ tab: 'kalender' });
    expect(html).toContain('data-aksi="bintang"');
    expect(html).not.toContain('id="tgl"');
  });

  it('panah bagian wali ada di kanan judul', () => {
    expect(gambar({})).toMatch(/Wali kelas &amp; guru wali<span[^>]*>tampilkan<\/span><span aria-hidden="true"/);
  });
});
