import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { bacaTerbit } from '../src/terbit/format';
import { daftarGuruPemilih, guruTerpakai, htmlPemilih } from '../src/publik/pemilih';
import { daftarEntitasP } from '../src/publik/tampil';

const t = bacaTerbit(readFileSync('data/terbit/jadwal.json', 'utf8'));
if (!t.ok) throw new Error(t.galat);
const p = t.terbit.proyek;
const jumlahKartu = (h: string) => (h.match(/data-pemilih-id="(?!\*")/g) ?? []).length;

describe('jendela pemilih kelas/guru/ruang', () => {
  it('kelas: semua rombel sebagai kartu, dikelompokkan per tingkat, yang aktif ditandai', () => {
    const id = p.master.rombel[3]!.id;
    const h = htmlPemilih(p, { mode: 'rombel', cari: '', huruf: '' }, id);
    expect(jumlahKartu(h)).toBe(daftarEntitasP(p, 'rombel').length);
    for (const tk of ['Kelas X', 'Kelas XI', 'Kelas XII']) expect(h).toContain(tk);
    expect(h).toContain(`data-pemilih-id="${id}" aria-pressed="true"`);
    expect((h.match(/aria-pressed="true"/g) ?? []).length).toBe(1);
    // satu baris per jurusan di tiap tingkat
    const barisJurusan = (h.match(/title="Jurusan /g) ?? []).length;
    const harap = ['X', 'XI', 'XII'].reduce((n, tk) => n + new Set(p.master.rombel.filter((r) => r.tingkat === tk).map((r) => r.jurusan)).size, 0);
    expect(barisJurusan).toBe(harap);
  });

  it('ruang: sama dengan daftar ruang halaman, dikelompokkan per jenis dengan penanda', () => {
    const h = htmlPemilih(p, { mode: 'ruang', cari: '', huruf: '' }, '');
    expect(jumlahKartu(h)).toBe(daftarEntitasP(p, 'ruang').length);
    expect(h).toContain('ruang kelas (teori)');
    expect(h).toContain('>Gd J<');
  });

  it('ruang: subkategori tampil bila satu jenis punya lebih dari satu kategori; tanpa huruf gedung = Lain', () => {
    const q = structuredClone(p);
    const lab = q.master.ruang.filter((r) => r.jenis === 'lab');
    expect(lab.length).toBeGreaterThanOrEqual(2);
    lab[0]!.kategori = 'Lab TE';
    lab[1]!.kategori = 'Lab AT';
    const h = htmlPemilih(q, { mode: 'ruang', cari: '', huruf: '' }, '');
    expect(h).toContain('Lab TE');
    expect(h).toContain('Lab AT');
    if (q.master.ruang.some((r) => /^LAP/i.test(r.kode))) expect(h).toContain('>Lain<');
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

describe('pilih kelas untuk dicetak', () => {
  it('pintasan semua / tingkat / jurusan dan pilih satu per satu', async () => {
    const { htmlPemilihKelasCetak, kelompokKelas, ubahKelompokKelas } = await import('../src/publik/pemilih');
    const semua = daftarEntitasP(p, 'rombel').map((e) => e.id);
    expect(ubahKelompokKelas(p, [], 'semua')).toEqual(semua);
    expect(ubahKelompokKelas(p, semua, 'semua')).toEqual([]);
    const x = kelompokKelas(p).find((g) => g.kunci === 't:X')!;
    const pilih = ubahKelompokKelas(p, [], 't:X');
    expect(pilih.sort()).toEqual([...x.ids].sort());
    const gabung = ubahKelompokKelas(p, pilih, `j:${p.master.rombel[0]!.jurusan}`);
    expect(gabung.length).toBeGreaterThanOrEqual(pilih.length);
    expect(ubahKelompokKelas(p, gabung, 'kosong')).toEqual([]);
    const h = htmlPemilihKelasCetak(p, pilih);
    expect((h.match(/data-pc-id=/g) ?? []).length).toBe(semua.length);
    expect((h.match(/data-pc-id="[^"]+" aria-pressed="true"/g) ?? []).length).toBe(pilih.length);
  });

  it('jendela pilih kelas/guru/ruang tidak bisa ditutup dengan menyentuh latar (tanpa penutup di latar)', () => {
    expect(htmlPemilih(p, { mode: 'rombel', cari: '', huruf: '' }, '')).toContain('data-pemilih-tutup');
  });
});

describe('pilihan Semua guru / Semua ruang', () => {
  it('muncul di jendela pilih guru dan ruang (bukan kelas, bukan saat memilih untuk dicetak); aktif bila id = *', () => {
    for (const mode of ['guru', 'ruang'] as const) {
      const h = htmlPemilih(p, { mode, cari: '', huruf: '' }, '');
      expect(h).toContain('data-pemilih-id="*" aria-pressed="false"');
      expect(h).toContain(`Semua ${mode}`);
      expect(htmlPemilih(p, { mode, cari: '', huruf: '' }, '*')).toContain('data-pemilih-id="*" aria-pressed="true"');
      expect(htmlPemilih(p, { mode, cari: '', huruf: '', untuk: 'cetak' }, '')).not.toContain('data-pemilih-id="*"');
    }
    expect(htmlPemilih(p, { mode: 'rombel', cari: '', huruf: '' }, '')).not.toContain('data-pemilih-id="*"');
  });
});

describe('Semua guru/ruang sebagai pilihan awal', () => {
  it('daftar guru: kartu Semua guru pertama dan aktif bila id *, tanpa saat dicari atau tanpa opsi', () => {
    const pakai = guruTerpakai(p);
    const h = daftarGuruPemilih(p, '*', '', '', pakai, true);
    expect(h.indexOf('data-pemilih-id="*"')).toBeGreaterThan(-1);
    expect(h.indexOf('data-pemilih-id="*"')).toBeLessThan(h.indexOf('data-pemilih-id="', h.indexOf('data-pemilih-id="*"') + 10));
    expect(h).toContain('aria-pressed="true"');
    expect(daftarGuruPemilih(p, '*', 'a', '', pakai, true)).not.toContain('data-pemilih-id="*"');
    expect(daftarGuruPemilih(p, '*', '', '', pakai)).not.toContain('data-pemilih-id="*"');
  });
});
