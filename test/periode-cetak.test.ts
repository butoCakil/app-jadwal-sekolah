import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bacaTerbit } from '../src/terbit/format';
import { periodeCetak, skemaKhususPekan, teksBerlaku } from '../src/publik/periodeCetak';

const hasil = bacaTerbit(readFileSync('data/terbit/jadwal.json', 'utf8'));
if (!hasil.ok) throw new Error(hasil.galat);
const p = hasil.terbit.proyek;

describe('judul dan masa berlaku cetak', () => {
  it('reguler memakai nama dan rentang semester berjalan atau berikutnya', () => {
    expect(periodeCetak(p, '2027-01-12', 'reguler')).toEqual({ judul: 'Genap 2026/2027', berlaku: 'Berlaku 4 Januari – 18 Juni 2027', skema: 'Skema reguler' });
    expect(periodeCetak(p, '2026-12-27', 'reguler').judul).toBe('Genap 2026/2027');
  });
  it('ikut pekan memakai nama kegiatan pekan itu', () => {
    const x = periodeCetak(p, '2026-12-02', 'pekan');
    expect(x.judul).toBe('ASAS Kelas X dan ASAJ Kelas XII');
    expect(x.skema).toBe(x.judul);
    expect(x.berlaku).toBe('Berlaku 30 November – 4 Desember 2026');
  });
  it('pekan tanpa kegiatan memakai semester', () => {
    expect(periodeCetak(p, '2027-01-12', 'pekan').skema).toBe('Skema reguler');
  });
  it('mengenali pekan berskema khusus', () => {
    expect(skemaKhususPekan(p, '2026-12-02')).toBe(true);
    expect(skemaKhususPekan(p, '2027-01-12')).toBe(false);
  });
  it('satu hari ditulis satu tanggal', () => {
    expect(teksBerlaku('2026-12-16', '2026-12-16')).toBe('Berlaku 16 Desember 2026');
  });
});
