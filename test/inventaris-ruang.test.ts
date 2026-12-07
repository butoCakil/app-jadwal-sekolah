import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { inventarisAturanRuang, uraiPembatas } from '../src/model/ruangAturan';
import { idAkses } from '../src/model/akses';
import type { Proyek } from '../src/model/tipe';

const p = JSON.parse(readFileSync('test/fixtures/proyek-admin-8des.json', 'utf8')).proyek as Proyek;

describe('inventaris aturan ruang', () => {
  it('menghitung semua mekanisme pada data nyata', () => {
    const bar = inventarisAturanRuang(p, undefined, undefined);
    const per = (n: string) => bar.find((x) => x.nama.startsWith(n))?.jumlah;
    expect(per('Daftar putih ruang per kelas')).toBeGreaterThan(0);
    expect(per('Ruang prioritas yang menempel')).toBeGreaterThan(0);
    expect(per('Aturan ruang terlarang')).toBeGreaterThan(0);
    expect(bar.every((x) => x.cara.length > 0)).toBe(true);
  });
  it('pemeriksa memuat lapisan Akses ruang', () => {
    const q = structuredClone(p);
    const b = q.beban.find((x) => !x.nonTatapMuka)!;
    const ruang = q.master.ruang.find((r) => r.jenis === 'teori')!;
    q.akses = [{ id: idAkses(), subjek: { rombelIds: [b.rombelId] }, ruangIds: [ruang.id], status: 'utama' }];
    const u = uraiPembatas(q, undefined, undefined, b).find((x) => x.sumber === 'akses');
    expect(u?.teks).toContain('Utama');
    expect(u?.ruang).toEqual([ruang.kode]);
    expect(u?.asal).toContain('Master');
  });
});
