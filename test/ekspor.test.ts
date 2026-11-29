import { describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { writeFileSync } from 'node:fs';
import { bacaLembar, daftarLembar } from '../src/io/xlsx';
import { hurufKolom, namaSheetAman, tulisXlsx } from '../src/io/tulisXlsx';
import { lembarEkspor, warnaHex } from '../src/io/ekspor';
import { proyekSekolah } from '../src/model/sekolahData';

describe('penulis xlsx', () => {
  it('huruf kolom dan nama sheet aman', () => {
    expect([0, 25, 26, 27, 51, 52, 701, 702].map(hurufKolom)).toEqual(['A', 'Z', 'AA', 'AB', 'AZ', 'BA', 'ZZ', 'AAA']);
    expect(namaSheetAman('Jadwal: Kelas/Guru?')).toBe('Jadwal  Kelas Guru');
    expect(namaSheetAman('x'.repeat(50)).length).toBe(31);
    expect(namaSheetAman('///')).toBe('Sheet');
  });

  it('dibaca kembali oleh pembaca xlsx proyek: teks, angka, karakter khusus, baris baru', () => {
    const b = tulisXlsx([
      { nama: 'A', baris: [['Judul & <tes> "kutip"', 12.5], [{ v: 'satu\ndua', s: 4 }, null, { v: 'x\u0001y', warna: 'FFAA00' }]], lebarKolom: [20], gabung: [[0, 0, 0, 1]], beku: { baris: 1, kolom: 1 } },
      { nama: 'a', baris: [['kembar nama']] },
    ]);
    const nama = daftarLembar(b);
    expect(nama).toEqual(['A', 'a 2']);
    const l = bacaLembar(b, 'A');
    expect(l.baris[0]?.[0]).toBe('Judul & <tes> "kutip"');
    expect(l.baris[0]?.[1]).toBe(12.5);
    expect(l.baris[1]?.[0]).toBe('satu\ndua');
    expect(l.baris[1]?.[2]).toBe('xy');
    const berkas = unzipSync(b);
    expect(Object.keys(berkas)).toContain('xl/styles.xml');
    expect(strFromU8(berkas['xl/styles.xml'] as Uint8Array)).toContain('FFFFAA00');
    expect(strFromU8(berkas['xl/worksheets/sheet1.xml'] as Uint8Array)).toContain('<mergeCell ref="A1:B1"/>');
    expect(() => tulisXlsx([])).toThrow();
  });

  it('warna hsl menjadi hex', () => {
    expect(warnaHex('#abcdef')).toBe('ABCDEF');
    expect(warnaHex('hsl(0 100% 50%)')).toBe('FF0000');
    expect(warnaHex('hsl(120 100% 25%)')).toBe('008000');
    expect(warnaHex('rgb(1,2,3)')).toBeUndefined();
  });
});

describe('ekspor jadwal ke Excel', () => {
  const p = proyekSekolah('tahun');
  const { lembar, senin, akhir } = lembarEkspor(p, '2026-11-10');

  it('pekan, enam lembar, dan kolom konsisten', () => {
    expect(senin).toBe('2026-11-09');
    expect(akhir).toBe('2026-11-13');
    expect(lembar.map((l) => l.nama)).toEqual(['Kelas', 'Guru', 'Ruang', 'Daftar', 'Beban guru', 'Kode']);
    for (const l of lembar.slice(0, 3)) {
      const lebar = l.baris[2]!.length; // kepala hari
      const lebarJam = l.baris[3]!.length;
      expect(lebarJam).toBe(lebar > 0 ? lebarJam : 0);
      for (const b of l.baris.slice(4)) expect(b.length).toBe(lebarJam);
      // tidak ada gabungan yang saling tumpang tindih atau melewati lebar tabel
      const pakai = new Set<string>();
      for (const [r1, c1, r2, c2] of l.gabung ?? []) {
        expect(c2).toBeLessThan(lebarJam);
        for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) {
          const k = `${r}:${c}`;
          expect(pakai.has(k)).toBe(false);
          pakai.add(k);
        }
      }
    }
  });

  it('isi sesuai data: jumlah JP pada daftar sama dengan jumlah JP semua kelas pada pekan itu', () => {
    const daftar = lembar[3]!.baris.slice(1);
    const jpDaftar = daftar.reduce((a, b) => a + Number((b[4] as { v: number }).v), 0);
    const kelas = lembar[0]!;
    // setiap sel berisi (bukan istirahat/abu) dihitung satu JP: gabungan dihitung lebarnya
    let jpMatriks = 0;
    const gab = new Set((kelas.gabung ?? []).filter(([r]) => r >= 4).map(([r, c1, , c2]) => `${r}:${c1}:${c2 - c1 + 1}`));
    kelas.baris.slice(4).forEach((b, i) => {
      const r = i + 4;
      b.forEach((c, k) => {
        const o = c as { v: string | number | null; s?: number; warna?: string } | null;
        if (!o || k === 0 || o.v === null || o.v === undefined || o.s === 6 || o.s === 5) return;
        const g = [...gab].find((x) => x.startsWith(`${r}:${k}:`));
        jpMatriks += g ? Number(g.split(':')[2]) : 1;
      });
    });
    expect(jpDaftar).toBeGreaterThan(100);
    expect(jpMatriks).toBe(jpDaftar);
  });

  it('berkas xlsx hasil dapat dibaca kembali dan berisi kode kelas', () => {
    const b = tulisXlsx(lembar, 'Jadwal uji');
    writeFileSync('/tmp/ekspor-uji.xlsx', b);
    const nama = daftarLembar(b);
    expect(nama).toEqual(['Kelas', 'Guru', 'Ruang', 'Daftar', 'Beban guru', 'Kode']);
    const kelas = bacaLembar(b, 'Kelas');
    const kolom0 = kelas.baris.map((r) => r?.[0]);
    for (const r of p.master.rombel.filter((x) => x.tingkat === 'XI')) expect(kolom0).toContain(r.kode);
    expect(String(kelas.baris[0]?.[0])).toContain('9 November 2026');
  });
});
