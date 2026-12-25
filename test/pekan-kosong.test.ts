import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { hariBerjadwalTerdekat, kartuPekanKosong, pekanKosong } from '../src/publik/kosong';
import { berkasUntukDibagikan, htmlPratinjauPdf } from '../src/publik/pratinjauPdf';

const dasar = proyekSekolah('tahun');
const semua = { mode: 'rombel', id: '*' } as const;

describe('pekan tanpa jadwal', () => {
  // jauh di luar semua semester; kalender dikosongkan agar kedua ragam diuji terpisah
  const tanpa = { ...dasar, kalender: [] };
  const jauh = '2040-03-05';

  it('tanpa peristiwa libur: pesan netral, bukan kartu libur', () => {
    expect(pekanKosong(tanpa, jauh, semua)).toBe(true);
    const html = kartuPekanKosong(tanpa, jauh, semua);
    expect(html).not.toContain('>Libur<');
    expect(html).toContain('jadwal pekan ini');
  });

  it('dengan agenda libur: nama libur disebut', () => {
    const libur = { ...tanpa, kalender: [{ id: 'l', nama: 'Libur uji', jenis: 'libur' as const, mulai: jauh, selesai: jauh, rombelTidakAktif: [], agenda: true, untuk: 'semua' }] };
    const html = kartuPekanKosong(libur, jauh, semua);
    expect(html).toContain('Libur uji');
    expect(html).toContain('>Libur<');
  });

  it('pekan berpelajaran tidak dianggap kosong dan ditemukan sebagai pekan terdekat', () => {
    const tgl = hariBerjadwalTerdekat(tanpa, '2026-06-29', semua, 1);
    expect(tgl).toBeDefined();
    expect(pekanKosong(tanpa, tgl!, semua)).toBe(false);
  });
});

describe('pratinjau PDF', () => {
  const bahan = { blob: new Blob(['%PDF']), url: 'blob:x', berkas: 'jadwal.pdf' };

  it('tombol Bagikan hanya bila peramban bisa membagikan berkas', () => {
    expect(berkasUntukDibagikan(bahan, {})).toBeUndefined();
    expect(berkasUntukDibagikan(bahan, { share: async () => {}, canShare: () => false })).toBeUndefined();
    expect(berkasUntukDibagikan(bahan, { share: async () => {}, canShare: () => true })?.name).toBe('jadwal.pdf');
    expect(htmlPratinjauPdf('a.pdf', false)).not.toContain('data-pr="bagikan"');
    expect(htmlPratinjauPdf('a.pdf', true)).toContain('data-pr="bagikan"');
  });
});
