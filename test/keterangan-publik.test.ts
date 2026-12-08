import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { bacaTerbit } from '../src/terbit/format';
import { tabelSemua, type Keadaan } from '../src/publik/halaman';
import { buatPdf } from '../src/publik/pdf/buat';
import { BERKAS_DENAH, RASIO_DENAH } from '../src/model/denah';
import { bacaJpeg } from '../src/publik/pdf/penulis';
import type { Proyek } from '../src/model/tipe';

const t = bacaTerbit(readFileSync('data/terbit/jadwal.json', 'utf8'));
if (!t.ok) throw new Error(t.galat);
const p = t.terbit.proyek;
const k: Keadaan = { tab: 'semua', baris: 'rombel', id: '', tanggal: '2026-12-07', tata: 'pekan', zoom: 'sedang', hariSemua: -1 };
const halaman = (b: Uint8Array) => (new TextDecoder('latin1').decode(b).match(/\/Type \/Page /g) ?? []).length;

describe('keterangan halaman publik', () => {
  it('P1 masuk keterangan seperti PKL, ruang diberi penanda jenis', () => {
    const h = tabelSemua(p, k, '2026-12-07', 390);
    expect(h).toContain('Kegiatan di luar jam pelajaran');
    expect(h).toMatch(/P1<\/span><\/td><td[^>]*>Pembiasaan/);
    expect(h).toContain('ruang kelas (teori)');
    expect(h).not.toContain('Ketuk gambar untuk membukanya layar penuh');
    // daftar ruang per gedung tidak diulang di bawah denah tab Semua
    expect(h).not.toContain('Gedung B');
  });

  it('kelompok paralel hanya disebut bila ada pada tampilan', () => {
    const h = tabelSemua(p, k, '2026-12-07', 390);
    const ada = /<td colspan="\d+"[^>]*data-aksi="det"[^>]*>(?:<span[^>]*>)[^<]*\+</.test(h);
    expect(h.includes('kelompok paralel')).toBe(ada);
  });

  it('nama dan jenis ruang mengikuti Master Data yang diterbitkan', () => {
    const ubah: Proyek = structuredClone(p);
    const r = ubah.master.ruang.find((x) => x.kode === 'RK.J1');
    if (!r) throw new Error('RK.J1 tidak ada');
    r.nama = 'Ruang Uji Coba';
    r.jenis = 'lab';
    const h = tabelSemua(ubah, k, '2026-12-07', 390);
    expect(h).toContain('Ruang Uji Coba');
    expect(h).toMatch(/RK\.J1<span[^>]*title="laboratorium"/);
  });
});

describe('denah dan halaman penjelasan kode PDF', () => {
  const jpeg = new Uint8Array(readFileSync(`public/${BERKAS_DENAH}`));
  it('gambar denah tanpa kotak keterangan bawaan (rasio hampir persegi)', () => {
    const info = bacaJpeg(jpeg);
    expect(info.lebar / info.tinggi).toBeCloseTo(RASIO_DENAH, 2);
    expect(RASIO_DENAH).toBeLessThan(1.2);
  });
  for (const kertas of ['A4', 'F4'] as const) {
    it(`penjelasan kode + denah tepat satu halaman (${kertas})`, () => {
      const o = { tanggal: '2026-12-07', diperbarui: '8 Des 2026', mode: 'rombel' as const, lingkup: 'rekap' as const, id: '', gaya: 'bawaan' as const, kertas };
      const tanpa = buatPdf(p, o);
      const dengan = buatPdf(p, { ...o, denah: jpeg });
      // rekap pekan + 1 halaman penjelasan kode
      expect(halaman(dengan)).toBe(halaman(tanpa));
      const s = new TextDecoder('latin1').decode(dengan);
      expect(s).not.toContain('lanjutan');
    });
  }
});

describe('lampiran PDF', () => {
  const jpeg = new Uint8Array(readFileSync(`public/${BERKAS_DENAH}`));
  const id = p.master.rombel.find((r) => r.kode.startsWith('X '))!.id;
  const dasar = { tanggal: '2026-12-07', diperbarui: '8 Des 2026', mode: 'rombel' as const, lingkup: 'satu' as const, id, gaya: 'bawaan' as const, kertas: 'A4' as const, denah: jpeg };
  it('cetak satu kelas: rekap 1 lembar dan denah + keterangan bisa disertakan atau tidak', () => {
    const tanpa = halaman(buatPdf(p, dasar));
    expect(halaman(buatPdf(p, { ...dasar, lampiranRekap: true }))).toBe(tanpa + 1);
    expect(halaman(buatPdf(p, { ...dasar, lampiranKode: true }))).toBe(tanpa + 1);
    const dua = buatPdf(p, { ...dasar, lampiranRekap: true, lampiranKode: true });
    expect(halaman(dua)).toBe(tanpa + 2);
    const s = new TextDecoder('latin1').decode(dua);
    expect(s).toContain('/Denah Do');
    expect(s).toContain('Rekap semua kelas');
    expect(new TextDecoder('latin1').decode(buatPdf(p, dasar))).not.toContain('/Denah Do');
  });
  it('rekap tanpa lampiran keterangan: hanya poster + rekap', () => {
    const o = { ...dasar, lingkup: 'rekap' as const };
    expect(halaman(buatPdf(p, { ...o, lampiranKode: false }))).toBe(halaman(buatPdf(p, o)) - 1);
  });
});

describe('kotak per pekan: satu baris satu kode', () => {
  for (const mode of ['rombel', 'guru', 'ruang'] as const) {
    it(`tab ${mode}`, async () => {
      const { tabelPekan, tabelHariBaris } = await import('../src/publik/halaman');
      const { daftarEntitasP } = await import('../src/publik/tampil');
      const id = daftarEntitasP(p, mode)[0]!.id;
      const kk: Keadaan = { ...k, tab: mode, id, tata: 'pekan' };
      for (const h of [tabelPekan(p, kk, '2026-12-07'), tabelHariBaris(p, { ...kk, tata: 'hari', semuaHari: true }, '2026-12-07')]) {
        // tiap kotak: isinya hanya div satu-kode, tanpa dua kode dalam satu baris
        const kotak = [...h.matchAll(/data-aksi="det"[^>]*>(.*?)<\/td>/g)].map((m) => m[1]!);
        expect(kotak.length).toBeGreaterThan(0);
        for (const isi of kotak) {
          const baris = [...isi.matchAll(/<div class="truncate[^"]*">([^<]*)<\/div>/g)].map((m) => m[1]!);
          expect(baris.length).toBeGreaterThanOrEqual(2);
          expect(isi).not.toMatch(/<b>|<span class="font-mono/);
        }
      }
    });
  }
});
