import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { jumlahJamTampil } from '../src/model/skema';
import { kartuSkema, namaHariBerlaku, polaPekan, skemaJamHtml } from '../src/publik/skemaJam';

describe('skema jam publik', () => {
  const p = proyekSekolah('gasal');

  it('namaHariBerlaku: satu, dua, tiga hari berurutan dan tidak berurutan', () => {
    expect(namaHariBerlaku([])).toBe('');
    expect(namaHariBerlaku([4])).toBe("Jum'at");
    expect(namaHariBerlaku([0, 3])).toBe('Senin & Kamis');
    expect(namaHariBerlaku([1, 2])).toBe('Selasa & Rabu');
    expect(namaHariBerlaku([0, 1, 2])).toBe('Senin–Rabu');
    expect(namaHariBerlaku([0, 2, 4])).toBe("Senin, Rabu & Jum'at");
    expect(namaHariBerlaku([3, 0, 3])).toBe('Senin & Kamis');
  });

  it('kartuSkema pada pola reguler: skema 11, 10, 9 berurutan dari terpanjang', () => {
    const kartu = kartuSkema(p, p.polaReguler);
    expect(kartu.map((k) => jumlahJamTampil(k.skema))).toEqual([11, 10, 9]);
    expect(kartu.map((k) => k.hari)).toEqual([[0, 3], [1, 2], [4]]);
  });

  it('polaPekan sama dengan reguler pada pekan biasa', () => {
    expect(polaPekan(p, '2026-11-09').join('|')).toBe(p.polaReguler.join('|'));
  });

  it('HTML: mode reguler tanpa tombol pekan bila pola sama; ada nomor jam dan warna skema', () => {
    const h = skemaJamHtml(p, '2026-11-09', 'pekan');
    // poster: satu kolom per hari kerja, pil "Skema N JP", tanpa nama kegiatan "Pelajaran" pada jam biasa
    expect(h).toContain('SKEMA PEMBAGIAN JAM');
    expect(h).toContain('JADWAL PELAJARAN');
    expect(h).toContain('Waktu Otomatis');
    expect(h).toContain('Skema 11 JP');
    expect(h).toContain('Skema 10 JP');
    expect(h).toContain('Skema 9 JP');
    expect((h.match(/<article/g) ?? []).length).toBe(p.polaReguler.length);
    for (const hari of ['Senin', 'Selasa', 'Rabu', 'Kamis']) expect(h).toContain(`>${hari}<`);
    expect(h).toContain('Istirahat 1');
    expect(h).not.toContain('>Pelajaran<');
    expect(h).toContain('07.00–07.40');
    expect(h).not.toContain('data-mode="pekan"');
    // poster memakai palet seragam navy dan emas (bukan warna per skema): lencana navy, baris istirahat emas muda
    expect(h).toContain('background:#0c2854');
    expect(h).toContain('background:#facc15');
    expect(h).toContain('background:#fefce8');
  });

  it('HTML: pekan ber-pola berbeda menampilkan tombol "Pekan yang dilihat" dan mode pekan dipakai', () => {
    const pekan = polaPekan(p, '2026-11-30');
    const beda = pekan.join('|') !== p.polaReguler.join('|');
    const h = skemaJamHtml(p, '2026-11-30', 'pekan');
    expect(h.includes('data-mode="pekan"')).toBe(beda);
    if (beda) expect(h).toContain('pekan yang sedang dilihat');
    expect(skemaJamHtml(p, '2026-11-30', 'reguler')).toContain('Pembagian jam pelajaran sehari-hari.');
  });
});

describe('bilah skema jam inline', () => {
  const p = proyekSekolah('gasal');
  it('tertutup: poster mini satu baris Senin-Jumat; terbuka: poster besar tampil di tempat (bukan jendela)', async () => {
    const { skemaBarHtml } = await import('../src/publik/skemaJam');
    const tutup = skemaBarHtml(p, '2026-11-09', undefined);
    expect(tutup).toContain('data-aksi="skemaTukar"');
    expect(tutup).toContain('aria-expanded="false"');
    expect(tutup).toContain('aria-expanded="false"');
    expect(tutup).toContain('<svg');
    const { NAMA_HARI } = await import('../src/model/tipe');
    for (const h of NAMA_HARI.slice(0, 5)) expect(tutup).toContain(h);
    expect(tutup).not.toContain('Skema 11 JP</span>');
    const buka = skemaBarHtml(p, '2026-11-09', 'reguler');
    expect(buka).toContain('aria-expanded="true"');
    expect(buka).toContain('rotate-90');
    expect(buka).toContain('Skema 11');
    expect(buka).not.toContain('role="dialog"');
  });
});
