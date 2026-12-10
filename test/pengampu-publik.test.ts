import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { bacaTerbit } from '../src/terbit/format';
import { GRUP_KODE, grupGuru, grupMapel, pengampuPekan } from '../src/publik/pengampu';
import { tabelSemua, type Keadaan } from '../src/publik/halaman';

const t = bacaTerbit(readFileSync('data/terbit/jadwal.json', 'utf8'));
if (!t.ok) throw new Error(t.galat);
const proyek = t.terbit.proyek;
const k = (x: Partial<Keadaan> = {}): Keadaan => ({ tab: 'semua', baris: 'rombel', id: '', tanggal: '2026-12-07', tata: 'pekan', zoom: 'sedang', hariSemua: -1, ...x }) as Keadaan;

describe('pengampu di halaman publik', () => {
  it('menjumlahkan JP per mapel, guru, kelas dan mengelompokkan Normatif/Adaptif/Kejuruan', () => {
    const pg = pengampuPekan(proyek, '2026-12-07');
    expect(pg.mapel.size).toBeGreaterThan(10);
    const bi = pg.mapel.get('BI');
    expect(bi && bi.size).toBeGreaterThan(1);
    // JP dua sisi sama: total mapel == total guru
    const total = (m: typeof pg.mapel) => [...m.values()].reduce((a, g) => a + [...g.values()].reduce((x, kelas) => x + [...kelas.values()].reduce((s, v) => s + v, 0), 0), 0);
    expect(total(pg.mapel)).toBe(total(pg.guru));
    expect(grupMapel(proyek, 'BI')).toBe('Normatif');
    expect(grupMapel(proyek, 'MTK')).toBe('Adaptif');
    expect(GRUP_KODE).toContain(grupGuru(proyek, pg, [...pg.guru.keys()][0] as string));
  });

  it('keterangan Mapel dan Guru tersembunyi bawaan, terbuka lewat toggle, detail per nama', () => {
    const tutup = tabelSemua(proyek, k(), '2026-12-07', 390);
    expect(tutup).toContain('data-aksi="ketToggle" data-v="m"');
    expect(tutup).not.toContain('data-aksi="ketDetail"');
    const buka = tabelSemua(proyek, k({ ketMapel: true, ketGuru: true, ketDetail: ['m:BI'] }), '2026-12-07', 390);
    expect(buka).toMatch(/Normatif <span/);
    expect(buka).toContain('data-v="m:BI"');
    expect(buka).toMatch(/JP\/kelas/);
    expect(buka).toContain('denahBuka');
  });
});
