import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BERKAS_DENAH, RASIO_DENAH, blokRuang, ruangPerBlok } from '../src/model/denah';
import { proyekSekolah } from '../src/model/sekolahData';
import { bacaJpeg } from '../src/publik/pdf/penulis';
import { buatPdf } from '../src/publik/pdf/buat';
import { denahHtml } from '../src/ui/denahHtml';

const p = proyekSekolah('tahun');
const jpeg = new Uint8Array(readFileSync(`public/${BERKAS_DENAH}`));
const baca = (b: Uint8Array) => new TextDecoder('latin1').decode(b);
const dasar = { tanggal: '2026-09-14', diperbarui: '28 Nov 2026 14.00', mode: 'rombel' as const, lingkup: 'rekap' as const, id: '', gaya: 'bawaan' as const, kertas: 'A4' as const };

describe('denah sekolah', () => {
  it('blok diambil dari huruf kode ruang', () => {
    expect(blokRuang('G1')).toBe('G');
    expect(blokRuang('RK.J2')).toBe('J');
    expect(blokRuang('q3')).toBe('Q');
    expect(blokRuang('123')).toBe('?');
    expect(blokRuang('LAP')).toBe('?');
    expect(blokRuang('Q')).toBe('Q');
  });

  it('ruang dikelompokkan per gedung dengan urutan kode alami', () => {
    const per = ruangPerBlok(p.master.ruang);
    expect(per.reduce((a, b) => a + b.ruang.length, 0)).toBe(p.master.ruang.length);
    const huruf = per.map((b) => b.blok).filter((b) => b !== '?');
    expect(huruf).toEqual([...huruf].sort());
    for (const b of per) expect(b.ruang.every((r) => blokRuang(r.kode) === b.blok)).toBe(true);
  });

  it('gambar site plan: JPEG valid dan rasio sesuai', () => {
    const info = bacaJpeg(jpeg);
    expect(info.komponen).toBe(3);
    expect(info.lebar / info.tinggi).toBeCloseTo(RASIO_DENAH, 2);
    expect(() => bacaJpeg(new Uint8Array([1, 2, 3, 4]))).toThrow();
  });

  it('PDF rekap melampirkan denah bila diberikan, dan tanpa denah tetap sama seperti semula', () => {
    const tanpa = baca(buatPdf(p, dasar));
    const dengan = baca(buatPdf(p, { ...dasar, denah: jpeg }));
    const halaman = (s: string) => (s.match(/\/Type \/Page /g) ?? []).length;
    expect(tanpa).not.toContain('/Subtype /Image');
    expect(dengan).toContain('/Subtype /Image');
    expect(dengan).toContain('/Filter /DCTDecode');
    expect(dengan).toContain('/XObject << /Denah');
    expect(dengan).toContain('/Denah Do');
    expect(dengan.startsWith('%PDF-1.4')).toBe(true);
    expect(dengan.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(halaman(dengan)).toBe(halaman(tanpa));
    // byte JPEG masuk utuh (penanda awal dan akhir)
    expect(dengan).toContain('\xff\xd8\xff');
    // seluruh byte JPEG masuk utuh (tata letak halaman keterangan berbeda dengan/tanpa denah, jadi panjang lain tidak dibandingkan)
    expect(dengan.includes(new TextDecoder('latin1').decode(jpeg))).toBe(true);
  });

  it('PDF dengan denah: tabel xref menunjuk ke objek yang benar', () => {
    const b = buatPdf(p, { ...dasar, denah: jpeg });
    const s = baca(b);
    const mulaiXref = Number(/startxref\n(\d+)/.exec(s)![1]);
    expect(s.slice(mulaiXref, mulaiXref + 4)).toBe('xref');
    const jumlah = Number(/xref\n0 (\d+)/.exec(s)![1]);
    const baris = s.slice(mulaiXref).split('\n').slice(2, 2 + jumlah);
    baris.slice(1).forEach((l, i) => {
      const off = Number(l.slice(0, 10));
      expect(s.slice(off, off + String(i + 1).length + 6)).toBe(`${i + 1} 0 obj`);
    });
  });

  it('HTML denah: gambar, semua gedung dan sorotan ruang', () => {
    const kode = p.master.ruang[0]!.kode;
    const h = denahHtml(p.master.ruang, kode);
    expect(h).toContain(`src="${BERKAS_DENAH}"`);
    for (const b of ruangPerBlok(p.master.ruang)) expect(h).toContain(b.blok === '?' ? 'Lainnya' : `Gedung ${b.blok}`);
    expect(h).toContain('font-bold text-navy-600');
    expect(denahHtml([])).not.toContain('Gedung');
  });
});
