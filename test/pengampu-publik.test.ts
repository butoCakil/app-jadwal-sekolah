import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { bacaTerbit } from '../src/terbit/format';
import { grupGuru, grupMapel, pengampuPekan, urutanGrup } from '../src/publik/pengampu';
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
    expect(grupGuru(proyek, pg, [...pg.guru.keys()][0] as string).length).toBeGreaterThan(0);
  });

  it('kejuruan dipisah per jurusan, Produktif = semua jurusan, guru mengikuti mapel diampu', () => {
    const m = (id: string, kode: string, kategori?: string) => ({ id, nama: kode, kode, ...(kategori ? { kategori } : {}) });
    const p = { master: { mapel: [m('1', 'AAA', 'Produktif TE'), m('2', 'BBB', 'Produktif'), m('3', 'CCC', 'Produktif AT'), m('4', 'ZZZ')], rombel: [{ jurusan: 'AT' }, { jurusan: 'TE' }], guru: [{ id: 'g1', nama: 'G1', kode: 'G1', mapelIds: ['1', '3'] }, { id: 'g2', nama: 'G2', kode: 'G2' }, { id: 'g3', nama: 'G3', kode: 'G3', mapelIds: ['2'] }] } } as never;
    const pg = { mapel: new Map(), guru: new Map() };
    expect(grupMapel(p, 'AAA')).toBe('Produktif TE');
    expect(grupGuru(p, pg, 'G1').sort()).toEqual(['Produktif AT', 'Produktif TE']);
    expect(grupGuru(p, pg, 'G2')).toEqual(['Belum dikategorikan']);
    expect(grupGuru(p, pg, 'G3')).toEqual(['Produktif']);
    expect(urutanGrup(p, ['Belum dikategorikan', 'Produktif TE', 'Produktif AT', 'Produktif', 'Adaptif', 'Normatif'])).toEqual(['Normatif', 'Adaptif', 'Produktif', 'Produktif AT', 'Produktif TE', 'Belum dikategorikan']);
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
