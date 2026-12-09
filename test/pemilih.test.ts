import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { bacaTerbit } from '../src/terbit/format';
import { daftarGuruPemilih, guruTerpakai, htmlPemilih } from '../src/publik/pemilih';
import { daftarEntitasP } from '../src/publik/tampil';

const t = bacaTerbit(readFileSync('data/terbit/jadwal.json', 'utf8'));
if (!t.ok) throw new Error(t.galat);
const p = t.terbit.proyek;
const jumlahKartu = (h: string) => (h.match(/data-pemilih-id=/g) ?? []).length;

describe('jendela pemilih kelas/guru/ruang', () => {
  it('kelas: semua rombel sebagai kartu, dikelompokkan per tingkat, yang aktif ditandai', () => {
    const id = p.master.rombel[3]!.id;
    const h = htmlPemilih(p, { mode: 'rombel', cari: '', huruf: '' }, id);
    expect(jumlahKartu(h)).toBe(daftarEntitasP(p, 'rombel').length);
    for (const tk of ['Kelas X', 'Kelas XI', 'Kelas XII']) expect(h).toContain(tk);
    expect(h).toContain(`data-pemilih-id="${id}" aria-pressed="true"`);
    expect((h.match(/aria-pressed="true"/g) ?? []).length).toBe(1);
  });

  it('ruang: sama dengan daftar ruang halaman, dikelompokkan per jenis dengan penanda', () => {
    const h = htmlPemilih(p, { mode: 'ruang', cari: '', huruf: '' }, '');
    expect(jumlahKartu(h)).toBe(daftarEntitasP(p, 'ruang').length);
    expect(h).toContain('ruang kelas (teori)');
  });

  it('guru: semua guru yang mengajar; saringan huruf dan pencarian nama/kode', () => {
    const pakai = guruTerpakai(p);
    const semua = daftarEntitasP(p, 'guru');
    expect(jumlahKartu(htmlPemilih(p, { mode: 'guru', cari: '', huruf: '' }, ''))).toBe(semua.length);
    const g = p.master.guru.find((x) => pakai.has(x.id))!;
    const huruf = g.nama.charAt(0).toUpperCase();
    const hasilHuruf = daftarGuruPemilih(p, '', '', huruf, pakai);
    expect(hasilHuruf).toContain(`data-pemilih-id="${g.id}"`);
    expect(jumlahKartu(hasilHuruf)).toBe(semua.filter((e) => e.label.toUpperCase().startsWith(huruf)).length);
    expect(jumlahKartu(daftarGuruPemilih(p, '', g.kode.toLowerCase(), '', pakai))).toBeGreaterThanOrEqual(1);
    expect(daftarGuruPemilih(p, '', 'zzzzqq', '', pakai)).toContain('Tidak ada guru');
  });
});
