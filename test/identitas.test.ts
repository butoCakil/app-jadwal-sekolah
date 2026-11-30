import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { proyekSekolah } from '../src/model/sekolahData';
import {
  APLIKASI_BAWAAN, BATAS_DATA_URL, FAVICON_BAWAAN, SEKOLAH_BAWAAN, bersihkanIdentitas, dataUrlGambarSah, dataUrlSvg, identitasEfektif, judulHalaman, periksaNama,
  pertahankanIdentitas, saringSvg,
} from '../src/model/identitas';
import { bangunTerbit, bacaTerbit, periksaPrivasi } from '../src/terbit/format';
import { bandingkan, gabung } from '../src/sinkron/banding';
import { buatPdf } from '../src/publik/pdf/buat';
import { BERKAS_DENAH } from '../src/model/denah';
import { logoHtml, namaSekolahKapital } from '../src/ui/identitasHtml';
import type { Proyek } from '../src/model/tipe';

const PNG_1PX = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const SVG_OK = '<svg viewBox="0 0 10 10"><rect width="10" height="10" fill="#09264c"/></svg>';
const asli = proyekSekolah('tahun');
const salin = (): Proyek => structuredClone(asli);

describe('identitas: nilai efektif', () => {
  it('tanpa isian memakai bawaan', () => {
    const i = identitasEfektif(asli);
    expect(i).toMatchObject({ sekolah: SEKOLAH_BAWAAN, aplikasi: APLIKASI_BAWAAN, logo: null, favicon: FAVICON_BAWAAN, logoKhusus: false, faviconKhusus: false });
    expect(judulHalaman(i)).toBe('Jadwal Pelajaran · SMK Negeri Bansari');
    expect(identitasEfektif(undefined).sekolah).toBe(SEKOLAH_BAWAAN);
  });

  it('isian sah dipakai; nama dirapikan; isian rusak diabaikan', () => {
    const i = identitasEfektif({ identitas: { sekolah: '  SMK   Contoh  ', aplikasi: '', logo: PNG_1PX, favicon: 'javascript:alert(1)' } });
    expect(i.sekolah).toBe('SMK Contoh');
    expect(i.aplikasi).toBe(APLIKASI_BAWAAN);
    expect(i.logo).toBe(PNG_1PX);
    expect(i.favicon).toBe(FAVICON_BAWAAN);
    expect(i.faviconKhusus).toBe(false);
  });

  it('data URL gambar hanya png, jpeg, svg base64 dan tidak berlebihan', () => {
    expect(dataUrlGambarSah(PNG_1PX)).toBe(true);
    expect(dataUrlGambarSah(FAVICON_BAWAAN)).toBe(true);
    expect(dataUrlGambarSah('data:text/html;base64,PGI+')).toBe(false);
    expect(dataUrlGambarSah('data:image/png;base64,AAAA" onerror="x')).toBe(false);
    expect(dataUrlGambarSah('data:image/gif;base64,R0lGOD')).toBe(false);
    expect(dataUrlGambarSah(`data:image/png;base64,${'A'.repeat(BATAS_DATA_URL)}`)).toBe(false);
    expect(dataUrlGambarSah(undefined)).toBe(false);
  });

  it('bersihkanIdentitas menyaring bidang asing dan kosong', () => {
    expect(bersihkanIdentitas(undefined)).toBeUndefined();
    expect(bersihkanIdentitas({})).toBeUndefined();
    expect(bersihkanIdentitas({ sekolah: ' ', logo: 'x' })).toBeUndefined();
    expect(bersihkanIdentitas({ sekolah: 'A', logo: PNG_1PX, lain: 'x' })).toEqual({ sekolah: 'A', logo: PNG_1PX });
  });

  it('periksaNama menolak kosong dan terlalu panjang', () => {
    expect(periksaNama('  ')).toMatch(/kosong/);
    expect(periksaNama('x'.repeat(81))).toMatch(/panjang/);
    expect(periksaNama('SMK Contoh')).toBeNull();
  });

  it('pertahankanIdentitas membawa identitas lama ke data baru', () => {
    const lama = { identitas: { sekolah: 'Lama' } };
    const baru = pertahankanIdentitas({ identitas: { sekolah: 'Baru' } } as { identitas?: { sekolah?: string } }, lama);
    expect(baru.identitas).toEqual({ sekolah: 'Lama' });
    expect(baru.identitas).not.toBe(lama.identitas);
    expect(pertahankanIdentitas({ identitas: { sekolah: 'Baru' } } as { identitas?: { sekolah?: string } }, {}).identitas).toBeUndefined();
  });
});

describe('identitas: SVG unggahan', () => {
  it('SVG biasa diterima dan diberi xmlns bila belum ada', () => {
    const h = saringSvg(SVG_OK);
    expect(h.ok).toBe(true);
    if (h.ok) expect(h.svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(dataUrlGambarSah(dataUrlSvg(SVG_OK))).toBe(true);
  });

  it('SVG dengan skrip, penanganan peristiwa, objek asing, atau rujukan luar ditolak', () => {
    for (const buruk of [
      '<svg><script>alert(1)</script></svg>',
      '<svg onload="x()"></svg>',
      '<svg><foreignObject></foreignObject></svg>',
      '<svg><a href="javascript:x()"></a></svg>',
      '<svg><image href="https://contoh.com/a.png"/></svg>',
      '<svg><style>@import url(x.css);</style></svg>',
      '<svg><rect fill="url(//contoh.com/x)"/></svg>',
    ]) expect(saringSvg(buruk).ok, buruk).toBe(false);
    expect(saringSvg('bukan svg').ok).toBe(false);
  });

  it('SVG dengan karakter non-ASCII tetap bisa dikodekan', () => {
    const h = saringSvg('<svg viewBox="0 0 1 1"><title>Sekolah – Bansari ✓</title></svg>');
    expect(h.ok).toBe(true);
    if (h.ok) expect(dataUrlGambarSah(dataUrlSvg(h.svg))).toBe(true);
  });
});

describe('identitas: HTML kepala', () => {
  it('logo bawaan berupa batang; logo unggahan berupa gambar bernama sekolah; nama di-escape', () => {
    const bawaan = logoHtml(identitasEfektif(asli), 'publik');
    expect(bawaan).toContain('bg-sian');
    expect(bawaan).not.toContain('<img');
    const i = identitasEfektif({ identitas: { sekolah: 'SMK <b>X</b>', logo: PNG_1PX } });
    const h = logoHtml(i, 'admin');
    expect(h).toContain(`<img src="${PNG_1PX}"`);
    expect(h).toContain('Logo SMK &lt;b&gt;X&lt;/b&gt;');
    expect(namaSekolahKapital(i)).toBe('SMK &lt;B&gt;X&lt;/B&gt;');
  });
});

describe('identitas: terbit dan sinkron', () => {
  const dengan = (): Proyek => ({ ...salin(), identitas: { sekolah: 'SMK Contoh', aplikasi: 'Jadwal Contoh', logo: PNG_1PX, favicon: PNG_1PX } });

  it('ikut terbit, lolos pemeriksaan privasi, dan terbaca kembali', () => {
    const t = bangunTerbit(dengan());
    expect(t.proyek.identitas).toEqual({ sekolah: 'SMK Contoh', aplikasi: 'Jadwal Contoh', logo: PNG_1PX, favicon: PNG_1PX });
    const baca = bacaTerbit(JSON.stringify(t));
    expect(baca.ok).toBe(true);
    if (baca.ok) expect(identitasEfektif(baca.terbit.proyek).logo).toBe(PNG_1PX);
  });

  it('terbit tanpa identitas tidak punya bidangnya; isian rusak dibuang saat terbit', () => {
    expect(bangunTerbit(salin()).proyek.identitas).toBeUndefined();
    const rusak = { ...salin(), identitas: { sekolah: 'A', logo: 'data:text/html;base64,AAAA' } } as Proyek;
    expect(bangunTerbit(rusak).proyek.identitas).toEqual({ sekolah: 'A' });
  });

  it('gambar base64 tidak dikira angka mirip NIP, tetapi angka NIP tetap terdeteksi', () => {
    const angka = `data:image/png;base64,${'1234567890123456'.repeat(5)}`;
    expect(periksaPrivasi({ logo: angka })).toEqual([]);
    expect(periksaPrivasi({ catatan: '1234567890123456' }).length).toBe(1);
  });

  it('sinkron: perubahan identitas terlihat sebagai beda lokal dan bisa dikirim atau diambil', () => {
    const lokal = dengan();
    const remote = salin();
    const beda = bandingkan(lokal, remote);
    const b = beda.find((x) => x.kunci === 'identitas');
    expect(b?.status).toBe('beda');
    expect(b?.bagian).toBe('Lainnya');
    // pilih lokal: identitas dipertahankan; pilih GitHub: identitas dihapus
    expect(gabung(lokal, remote, new Map([['identitas', 'lokal']])).identitas?.sekolah).toBe('SMK Contoh');
    expect(gabung(lokal, remote, new Map([['identitas', 'remote']])).identitas).toBeUndefined();
    // sisi GitHub yang punya identitas diambil ke lokal
    expect(gabung(salin(), lokal, new Map([['identitas', 'remote']])).identitas?.logo).toBe(PNG_1PX);
    // tanpa pilihan, versi lokal dipakai
    expect(gabung(lokal, remote, new Map()).identitas?.logo).toBe(PNG_1PX);
  });

  it('proyek yang sama tidak menghasilkan beda identitas', () => {
    expect(bandingkan(dengan(), dengan()).some((x) => x.kunci === 'identitas')).toBe(false);
  });
});

describe('identitas: PDF', () => {
  const baca = (b: Uint8Array) => new TextDecoder('latin1').decode(b);
  const jpeg = new Uint8Array(readFileSync(`public/${BERKAS_DENAH}`));
  const dasar = { tanggal: '2026-09-14', diperbarui: '28 Nov 2026 14.00', mode: 'rombel' as const, lingkup: 'satu' as const, id: asli.master.rombel[0]!.id, kertas: 'A4' as const };

  for (const gaya of ['bawaan', 'asc'] as const) {
    it(`gaya ${gaya}: nama sekolah dari identitas dan logo dipasang bila ada`, () => {
      const p: Proyek = { ...salin(), identitas: { sekolah: 'SMK Contoh Mandiri', aplikasi: 'Agenda Belajar' } };
      const tanpa = baca(buatPdf(p, { ...dasar, gaya }));
      expect(tanpa).toContain('SMK CONTOH MANDIRI');
      expect(tanpa).not.toContain('BANSARI');
      expect(tanpa).not.toContain('/Subtype /Image');
      const dengan = baca(buatPdf(p, { ...dasar, gaya, logo: jpeg }));
      expect(dengan).toContain('/Logo Do');
      expect(dengan).toContain('/XObject << /Logo');
    });
  }

  it('tanpa identitas: nama bawaan tetap tercetak; logo rusak tidak menggagalkan PDF', () => {
    const s = baca(buatPdf(asli, { ...dasar, gaya: 'bawaan' }));
    expect(s).toContain('SMK NEGERI BANSARI');
    const rusak = baca(buatPdf(asli, { ...dasar, gaya: 'bawaan', logo: new Uint8Array([1, 2, 3, 4]) }));
    expect(rusak.startsWith('%PDF-1.4')).toBe(true);
    expect(rusak).not.toContain('/Subtype /Image');
  });
});

describe('manifest aplikasi (PWA)', () => {
  it('memuat nama, mulai dari folder aplikasi, dan ikon bawaan; logo khusus ditaruh paling depan', async () => {
    const { buatManifest, identitasEfektif } = await import('../src/model/identitas');
    const dasar = 'https://contoh.id/app/';
    const m = buatManifest(identitasEfektif(null), dasar) as { name: string; start_url: string; scope: string; display: string; icons: { src: string; sizes: string }[] };
    expect(m.name).toBe('Jadwal Pelajaran · SMK Negeri Bansari');
    expect(m.start_url).toBe(dasar);
    expect(m.scope).toBe(dasar);
    expect(m.display).toBe('standalone');
    expect(m.icons.map((x) => x.sizes)).toEqual(['192x192', '512x512']);
    expect(m.icons[0]?.src).toBe(`${dasar}ikon-192.png`);
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    const k = buatManifest(identitasEfektif({ identitas: { aplikasi: 'Jadwal TE', sekolah: 'SMK X', logo: png } }), dasar) as { name: string; short_name: string; icons: { src: string; type: string }[] };
    expect(k.name).toBe('Jadwal TE · SMK X');
    expect(k.short_name).toBe('Jadwal TE');
    expect(k.icons[0]).toMatchObject({ src: png, type: 'image/png' });
    expect(k.icons.length).toBe(3);
  });
});
