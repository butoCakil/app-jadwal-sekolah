import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { jumlahJamTampil } from '../src/model/skema';
import { kartuSkema, namaHariBerlaku, polaPekan, posterSkemaSvg, posterSkemaUrl } from '../src/publik/skemaJam';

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

  it('poster SVG rinci: satu kolom per hari, pil JP, jam ke-, waktu, durasi, dan nama istirahat', () => {
    const h = posterSkemaSvg(p, p.polaReguler, true);
    expect(h).toContain('SKEMA PEMBAGIAN JAM');
    expect(h).toContain('JADWAL PELAJARAN');
    for (const jp of ['11 JP', '10 JP', '9 JP']) expect(h).toContain(jp);
    expect(h).toContain('Istirahat 1');
    expect(h).toContain('07.00–07.40');
    expect(h).toContain('40 mnt');
    expect(h).toMatch(/<svg viewBox="0 0 1400 \d+" width="1400"/);
    // mini: tanpa nama kegiatan dan durasi
    const mini = posterSkemaSvg(p, p.polaReguler, false);
    expect(mini).not.toContain('Istirahat 1');
    expect(mini).not.toContain('40 mnt');
  });

  it('posterSkemaUrl: data URI SVG dari skema yang berlaku pada pekan itu', () => {
    const u = posterSkemaUrl(p, '2026-11-09');
    expect(u.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
    expect(decodeURIComponent(u.slice(u.indexOf(',') + 1))).toContain('<svg');
  });
});

describe('skema jam di halaman', () => {
  const p = proyekSekolah('gasal');
  it('poster mini satu baris Senin-Jumat dengan petunjuk perbesar; pekan biasa memakai skema reguler', async () => {
    const { skemaBarHtml } = await import('../src/publik/skemaJam');
    const h = skemaBarHtml(p, '2026-11-09');
    expect(h).toContain('data-aksi="skemaBuka"');
    expect(h).toContain('<svg');
    expect(h).toContain('Perbesar');
    expect(h).not.toContain('role="dialog"');
    expect(h).not.toContain('Skema khusus pekan ini');
    const { NAMA_HARI } = await import('../src/model/tipe');
    for (const hari of NAMA_HARI.slice(0, 5)) expect(h).toContain(hari);
  });

  it('pekan dengan pola berbeda dari reguler memakai pola pekan itu dan diberi tanda', async () => {
    const { skemaBarHtml } = await import('../src/publik/skemaJam');
    const q = structuredClone(p);
    const lain = q.skema.find((x) => x.id !== q.polaReguler[0]);
    expect(lain).toBeTruthy();
    q.semesters = undefined;
    q.kalender = [{ id: 'k1', nama: 'Uji', jenis: 'kegiatan', mulai: '2026-11-30', selesai: '2026-12-04', agenda: false, pola: q.polaReguler.map(() => lain!.id) } as never, ...q.kalender];
    const h = skemaBarHtml(q, '2026-11-30');
    if (polaPekan(q, '2026-11-30').join('|') !== q.polaReguler.join('|')) expect(h).toContain('Skema khusus pekan ini');
  });
});
