import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { bacaTerbit } from '../src/terbit/format';
import { JEDA_HARI_SAMBUTAN, daftarGuru, htmlSambutan, perluSambutan } from '../src/publik/sambutan';

const t = bacaTerbit(readFileSync('data/terbit/jadwal.json', 'utf8'));
if (!t.ok) throw new Error(t.galat);
const p = t.terbit.proyek;

describe('modal sambutan pilih peran', () => {
  it('tampil otomatis hanya bila belum ada tampilan awal dan masa tunda Nanti saja lewat', () => {
    expect(perluSambutan({}, false, '2026-12-08')).toBe(true);
    expect(perluSambutan({}, true, '2026-12-08')).toBe(false);
    expect(perluSambutan({ ingatkan: '2026-12-09' }, false, '2026-12-08')).toBe(false);
    expect(perluSambutan({ ingatkan: '2026-12-09' }, false, '2026-12-09')).toBe(true);
    expect(JEDA_HARI_SAMBUTAN).toBeGreaterThan(0);
  });

  it('langkah awal: tiga peran, Nanti saja, dan aturan pengingat tertulis', () => {
    const h = htmlSambutan(p, {}, true);
    for (const peran of ['siswa', 'guru', 'lainnya']) expect(h).toContain(`data-peran="${peran}"`);
    expect(h).toContain('Nanti saja');
    expect(h).not.toContain('Jangan tampilkan lagi');
    expect(h).toContain('muncul lagi besok');
    // dibuka sendiri lewat tombol: tanpa pengingat dan tanpa "Jangan tampilkan lagi"
    expect(htmlSambutan(p, {}, false)).not.toContain('Jangan tampilkan lagi');
  });

  it('siswa: jurusan lalu tingkat lalu kelas sesuai master rombel', () => {
    const j = p.master.rombel[0]!;
    expect(htmlSambutan(p, { peran: 'siswa' }, true)).toContain('Pilih jurusan dan tingkat dulu.');
    const h = htmlSambutan(p, { peran: 'siswa', jurusan: j.jurusan, tingkat: j.tingkat }, true);
    const harap = p.master.rombel.filter((r) => r.jurusan === j.jurusan && r.tingkat === j.tingkat);
    expect((h.match(/data-tab="rombel"/g) ?? []).length).toBe(harap.length);
    for (const r of harap) expect(h).toContain(`data-id="${r.id}"`);
  });

  it('guru: pencarian nama atau kode; lainnya: semua kelas/guru/ruang dan satu ruang', () => {
    const g = htmlSambutan(p, { peran: 'guru', cari: 'zzzz' }, true);
    expect(g).toContain('sambutCari');
    expect(daftarGuru([])).toContain('Tidak ada guru');
    const l = htmlSambutan(p, { peran: 'lainnya', pilihRuang: true }, true);
    for (const b of ['rombel', 'guru', 'ruang']) expect(l).toContain(`data-tab="semua" data-baris="${b}"`);
    expect(l).toContain('data-tab="ruang"');
    // keempat pilihan berupa kartu seragam; "Pilih satu ruang" bukan lagi tautan bergaris bawah
    expect(l).toContain('Pilih satu ruang');
    expect(l).not.toContain('Satu ruang tertentu');
    expect(l).not.toMatch(/data-sambut="ruangTukar"[^>]*underline/);
    expect(htmlSambutan(p, { peran: 'lainnya' }, true)).not.toContain('data-tab="ruang"');
    expect(htmlSambutan(p, {}, true)).not.toContain('Pilih peran</b>');
  });
});
