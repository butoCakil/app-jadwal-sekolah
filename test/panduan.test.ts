import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { BAB, KATEGORI } from '../src/panduan/isi';
import { BARIS_GAMBAR, cariPanduan, formatTeks, hasilPanduanHtml, jumlahPertanyaan, panduanHtml } from '../src/panduan/tampil';
import { PERILAKU_TETAP_PENYUSUN } from '../src/mesin/preferensi';
import { PERILAKU_BAWAAN_RUANG } from '../src/model/perilakuTetap';

const semuaTeks = [...BAB.map((b) => b.isi), ...KATEGORI.flatMap((k) => k.butir.map((t) => t.j))].join('\n');
const sumberUi = ['src/ui', 'src/publik'].flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(`${d}/${f}`, 'utf8'))).join('\n');

describe('Panduan dan Tanya-jawab', () => {
  it('id bab dan kategori unik, tiap kategori berisi pertanyaan', () => {
    expect(new Set(BAB.map((b) => b.id)).size).toBe(BAB.length);
    expect(new Set(KATEGORI.map((k) => k.id)).size).toBe(KATEGORI.length);
    for (const k of KATEGORI) expect(k.butir.length).toBeGreaterThan(0);
    expect(jumlahPertanyaan()).toBeGreaterThanOrEqual(150);
  });

  it('setiap letak menu [[...]] memakai nama yang benar-benar ada di layar', () => {
    const letak = [...semuaTeks.matchAll(/\[\[(.+?)\]\]/g)].map((m) => m[1] as string);
    expect(letak.length).toBeGreaterThan(20);
    const tidakAda = new Set<string>();
    for (const l of letak)
      for (const bagian of l.split(' › ')) {
        const html = bagian.replace(/&/g, '&amp;');
        if (![`'${bagian}'`, `>${html}<`, `'${html}'`, `>${bagian}<`].some((x) => sumberUi.includes(x))) tidakAda.add(bagian);
      }
    expect([...tidakAda]).toEqual([]);
  });

  it('sisi pengunjung tidak memuat langkah admin', () => {
    const umum = [...BAB.filter((b) => b.pembaca === 'umum').map((b) => `${b.judul} ${b.ringkas} ${b.isi}`), ...KATEGORI.filter((k) => k.pembaca === 'umum').flatMap((k) => k.butir.map((t) => `${t.t} ${t.j}`))];
    for (const x of umum) expect(x).not.toMatch(/\badmin\b|Terapkan|Sinkron|Master Data|token|\bPIN\b|\[\[/i);
  });

  it('format teks aman dan mengenali butir, langkah, tebal, letak menu', () => {
    const h = formatTeks('Halo <script>x</script> **tebal** [[Master Data › Ruang]]\n\n- satu\n- dua\n\n1. a\n2. b');
    expect(h).not.toContain('<script>');
    expect(h).toContain('&lt;script&gt;');
    expect(h).toContain('<b>tebal</b>');
    expect(h).toContain('Master Data › Ruang</span>');
    expect(h).toMatch(/<ul[^>]*><li>satu<\/li><li>dua<\/li><\/ul>/);
    expect(h).toMatch(/<ol[^>]*><li>a<\/li><li>b<\/li><\/ol>/);
  });

  it('tiap bab bergambar dan berkas gambarnya ada', () => {
    for (const b of BAB) {
      const berkas = b.isi.split('\n').map((x) => BARIS_GAMBAR.exec(x.trim())?.[2]).filter((x): x is string => !!x);
      expect(berkas.length, b.id).toBeGreaterThan(0);
      for (const f of berkas) expect(existsSync(`public/panduan/${f}`), f).toBe(true);
    }
    expect(formatTeks('![Ket](a.jpg)')).toContain('<img src="./panduan/a.jpg" alt="Ket"');
  });

  it('ketentuan tetap diambil dari kode, bukan disalin', () => {
    const h = hasilPanduanHtml({ tab: 'tanya', cari: 'ketentuan tetap penyusun', pembaca: 'semua' });
    expect(h).not.toContain('@@');
    expect(h).toContain(PERILAKU_TETAP_PENYUSUN[1]?.slice(0, 30));
    const r = hasilPanduanHtml({ tab: 'tanya', cari: 'ketentuan tetap soal ruang', pembaca: 'semua' });
    expect(r).toContain(PERILAKU_BAWAAN_RUANG[0]?.slice(0, 30).replace(/"/g, '&quot;'));
  });

  it('pencarian menemukan, menyaring pembaca, dan menyorot', () => {
    const pin = cariPanduan('lupa pin');
    expect(pin.tanya.some((x) => x.butir.t === 'Saya lupa PIN.')).toBe(true);
    expect(cariPanduan('', 'umum').tanya.every((x) => x.kategori.pembaca === 'umum')).toBe(true);
    expect(cariPanduan('', 'admin').bab.every((b) => b.pembaca === 'admin')).toBe(true);
    expect(cariPanduan('zzzqqq').tanya).toHaveLength(0);
    expect(hasilPanduanHtml({ tab: 'panduan', cari: 'zzzqqq', pembaca: 'semua' })).toContain('Tidak ada yang cocok');
    expect(hasilPanduanHtml({ tab: 'tanya', cari: 'ruang utama', pembaca: 'semua' })).toContain('<mark');
    // tanpa tanda baca/huruf besar
    expect(cariPanduan('KANTONG').tanya.length).toBeGreaterThan(0);
  });

  it('halaman lengkap tergambar untuk kedua tab', () => {
    expect(panduanHtml({ tab: 'panduan', cari: '', pembaca: 'semua' })).toContain(BAB[0]?.judul);
    const t = panduanHtml({ tab: 'tanya', cari: '', pembaca: 'semua' });
    for (const k of KATEGORI) expect(t).toContain(`pdk-${k.id}`);
  });
});
