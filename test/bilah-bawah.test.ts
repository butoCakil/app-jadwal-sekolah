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

  it('Bagikan membuka Cetak; di Kalender membuka unduh kalender', () => {
    expect(bilahBawahHtml(K)).toContain('data-aksi="cetakBuka"');
    const kal = bilahBawahHtml({ ...K, tab: 'kalender' });
    expect(kal).toContain('data-aksi="kaldikBuka"');
    expect(kal).not.toContain('data-aksi="cetakBuka"');
  });

  it('Jadwal menawarkan Kelas, Guru, Ruang', () => {
    const h = bilahBawahHtml({ ...K, menu: 'jadwal' });
    for (const t of ['rombel', 'guru', 'ruang']) expect(h).toContain(`data-tab="${t}"`);
  });

  it('menu tengah: cari di atas, lalu kotak per kategori; Pasang hanya bila tersedia', () => {
    const h = bilahBawahHtml({ ...K, menu: 'lain' });
    expect(h.indexOf('id="cariBawah"')).toBeLessThan(h.indexOf('>Sekolah<'));
    for (const t of ['>Bantuan<', '>Lanjutan<', 'data-aksi="denahBuka"', 'data-aksi="skemaBuka"', 'data-ke="#/panduan"', 'data-ke="./api/"', 'data-ke="#/admin"']) expect(h).toContain(t);
    expect(h).not.toContain('data-aksi="pasang"');
    expect(bilahBawahHtml({ ...K, menu: 'lain', pasang: true })).toContain('data-aksi="pasang"');
  });
});
