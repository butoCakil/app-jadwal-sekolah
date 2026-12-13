import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { jadwalHariP, rombelTidakAktifPekan } from '../src/publik/tampil';
import { bangunTerbit } from '../src/terbit/format';

it('kegiatan di sekolah: label dan ruang utama, PKL tetap, ikut terbit', () => {
  const p = JSON.parse(readFileSync('data/admin/proyek.json', 'utf8'));
  const d = p.proyek ?? p;
  d.kalender.find((k: any) => k.id === 'kmxlyeazhv6').diSekolah = true;
  const terbit: any = bangunTerbit(d);
  for (const x of [d, terbit.proyek ?? terbit]) {
    const h = jadwalHariP(x, '2026-12-14', 'rombel', 'r1');
    expect(h.keterangan).toBe('Classmeet · Ruang P1');
    expect(h.elemen).toEqual([]);
    expect(jadwalHariP(x, '2026-12-14', 'rombel', 'r13').alasan?.kode).toBe('PKL');
    expect(rombelTidakAktifPekan(x, '2026-12-14').has('r1')).toBe(false);
  }
});
