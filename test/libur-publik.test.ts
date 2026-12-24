import { describe, expect, it } from 'vitest';
import terbit from '../data/terbit/jadwal.json';
import type { Proyek } from '../src/model/tipe';
import { infoLiburTingkat, kartuLiburKelas, kartuLiburSemua, liburSemua, liburTingkat } from '../src/publik/libur';

const p = {
  ...(terbit.proyek as unknown as Proyek),
  kalender: [
    { id: 'a', nama: 'Libur semester gasal (LS1)', jenis: 'libur', mulai: '2026-12-21', selesai: '2026-12-31', rombelTidakAktif: [], agenda: true, untuk: 'X, XI' },
    { id: 'b', nama: 'Cuti bersama Natal', jenis: 'libur', mulai: '2026-12-24', selesai: '2026-12-24', rombelTidakAktif: [], agenda: true, untuk: 'semua' },
    { id: 'c', nama: 'Natal', jenis: 'libur', mulai: '2026-12-25', selesai: '2026-12-25', rombelTidakAktif: [], agenda: true, untuk: 'semua' },
  ],
} as Proyek;
const kelas = (tingkat: string) => p.master.rombel.find((r) => r.tingkat === tingkat)!.id;

describe('kartu libur halaman publik', () => {
  it('libur umum bersambung digabung; hari biasa tanpa kartu', () => {
    expect(liburSemua(p, '2026-12-24')).toEqual({ nama: ['Cuti bersama Natal', 'Natal'], mulai: '2026-12-24', selesai: '2026-12-25' });
    expect(kartuLiburSemua(p, '2026-12-24')).toContain('Kamis, 24 Des sampai Jum&#39;at, 25 Des');
    expect(kartuLiburSemua(p, '2026-12-23')).toBe('');
  });
  it('libur semester hanya untuk kelas sasarannya', () => {
    expect(liburTingkat(p, '2026-12-21', '2026-12-27').map((k) => k.id)).toEqual(['a']);
    expect(kartuLiburKelas(p, kelas('X'), '2026-12-21', '2026-12-27', '2026-12-24')).toContain('sedang libur');
    expect(kartuLiburKelas(p, kelas('XII'), '2026-12-21', '2026-12-27', '2026-12-24')).toBe('');
    expect(kartuLiburKelas(p, kelas('X'), '2027-01-04', '2027-01-10', '2026-12-24')).toBe('');
  });
  it('baris kecil di tabel semua kelas', () => {
    expect(infoLiburTingkat(p, '2026-12-21', '2026-12-27', '2026-12-24')).toContain('Kelas X dan XI sedang libur');
    expect(infoLiburTingkat(p, '2026-12-21', '2026-12-27', '2026-12-18')).not.toContain('sedang');
  });
});
