import { describe, expect, it } from 'vitest';
import { bilahBawahHtml, type KeadaanBilah } from '../src/publik/bilahBawah';

const K: KeadaanBilah = { tab: 'rombel', pasang: false, diperbarui: '', versi: '1.1.0' };

describe('bilah bawah HP', () => {
  it('lima tombol, hanya untuk layar sempit', () => {
    const h = bilahBawahHtml(K);
    expect(h).toContain('sm:hidden');
    expect((h.match(/<button /g) ?? []).length).toBe(5);
    for (const teks of ['>Semua<', '>Jadwal<', '>Kalender<', '>Bagikan<', 'data-aksi="menuLain"']) expect(h.replace(/<\/span>(\w+)<\/button>/g, '>$1<')).toContain(teks);
  });

  it('Bagikan selalu membagikan jadwal, juga di halaman Kalender', () => {
    for (const tab of ['semua', 'rombel', 'kalender'] as const) {
      const h = bilahBawahHtml({ ...K, tab });
      expect(h).toContain('data-aksi="cetakBuka"');
      expect(h).not.toContain('kaldikBuka');
    }
  });

  it('Jadwal menawarkan Kelas, Guru, Ruang', () => {
    const h = bilahBawahHtml({ ...K, menu: 'jadwal' });
    for (const t of ['rombel', 'guru', 'ruang']) expect(h).toContain(`data-tab="${t}"`);
  });

  it('menu tengah: cari di atas, lalu Bantuan dan Lanjutan; Pasang hanya bila tersedia', () => {
    const h = bilahBawahHtml({ ...K, menu: 'lain' });
    expect(h.indexOf('data-aksi="tanyaBuka"')).toBeLessThan(h.indexOf('>Bantuan<'));
    for (const t of ['>Lanjutan<', 'data-ke="#/panduan"', 'data-ke="./api/"', 'data-ke="#/admin"']) expect(h).toContain(t);
    // denah dan skema jam sudah ada di halaman, tidak diulang di menu
    for (const t of ['denahBuka', 'skemaBuka', '>Sekolah<', 'data-aksi="pasang"']) expect(h).not.toContain(t);
    expect(bilahBawahHtml({ ...K, menu: 'lain', pasang: true })).toContain('data-aksi="pasang"');
  });
});
