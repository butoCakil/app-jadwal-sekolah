import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { bersihkanIdentitas } from '../src/model/identitas';
import { alamatFeedbackSah, bersihkanDaftar, rapikanJenis, rapikanVersi, versiKirim, catatKirim, panggilFeedback, periksaFeedback, ringkasPerangkat, sisaKirim, type IsianFeedback } from '../src/model/umpanBalik';
import { bilahBawahHtml } from '../src/publik/bilahBawah';
import { formAwal, formHtml } from '../src/umpan/halaman';

const ALAMAT = `https://script.google.com/macros/s/${'A'.repeat(40)}/exec`;
const ISIAN: IsianFeedback = { jenis: 'Kritik & Saran', pesan: 'Tambahkan warna', nama: '', gambar: [], halaman: '', versi: '1.3.0', perangkat: '', situs: '' };

/** Menjalankan Kode.gs dengan layanan Google tiruan. */
function penerima() {
  const sifat = new Map<string, string>();
  const tabel: unknown[][] = [];
  const berkas = new Map<string, { byte: number[]; dibuang: boolean }>();
  const lembar = {
    appendRow: (r: unknown[]) => void tabel.push([...r]),
    setFrozenRows: () => {},
    getDataRange: () => ({ getValues: () => tabel.map((r) => r.map((v) => (typeof v === 'string' ? v.replace(/^'/, '') : v))) }),
    getRange: (baris: number, kolom: number) => ({ setValue: (v: unknown) => void (tabel[baris - 1]![kolom - 1] = v) }),
    deleteRow: (n: number) => void tabel.splice(n - 1, 1),
  };
  let urut = 0;
  const layanan = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => sifat.get(k) ?? null, setProperty: (k: string, v: string) => void sifat.set(k, v), deleteProperty: (k: string) => void sifat.delete(k), setProperties: (o: Record<string, string>) => Object.entries(o).forEach(([k, v]) => sifat.set(k, v)) }) },
    SpreadsheetApp: { create: () => ({ getSheets: () => [lembar], getId: () => 'buku' }), openById: () => ({ getSheets: () => [lembar], getUrl: () => 'url' }) },
    DriveApp: {
      createFolder: () => ({ getId: () => 'folder' }),
      getFolderById: () => ({ getUrl: () => 'url', createFile: (blob: number[]) => { const id = `f${++urut}`; berkas.set(id, { byte: blob, dibuang: false }); return { getId: () => id }; } }),
      getFileById: (id: string) => ({ setTrashed: () => void (berkas.get(id)!.dibuang = true), getBlob: () => ({ getBytes: () => berkas.get(id)!.byte }) }),
    },
    Utilities: { getUuid: () => `${++urut}abcdefgh-1234-5678-9abc-def012345678`, base64Decode: (s: string) => [...Buffer.from(s, 'base64')], base64Encode: (b: number[]) => Buffer.from(b).toString('base64'), newBlob: (b: number[]) => b, formatDate: () => '20261231' },
    CacheService: { getScriptCache: () => { const c = new Map<string, string>(); return { get: (k: string) => c.get(k) ?? null, put: (k: string, v: string) => void c.set(k, v) }; } },
    LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t: string) => ({ setMimeType: () => t }) },
    Logger: { log: () => {} },
    console,
  };
  const g = new Function(...Object.keys(layanan), `${readFileSync('tools/feedback/Kode.gs', 'utf8')}\nreturn { siapkan, doPost };`)(...Object.values(layanan)) as { siapkan(): void; doPost(e: unknown): string };
  g.siapkan();
  const panggil = (isi: object) => JSON.parse(g.doPost({ postData: { contents: JSON.stringify(isi) } })) as Record<string, any>;
  return { panggil, kunci: sifat.get('KUNCI')!, tabel, berkas };
}
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]).toString('base64');

describe('Feedback: aturan isian', () => {
  it('hanya alamat Aplikasi web Apps Script yang diterima, dan tersimpan di identitas', () => {
    expect(alamatFeedbackSah(ALAMAT)).toBe(true);
    expect(alamatFeedbackSah(ALAMAT.replace('script.google.com', 'contoh.com'))).toBe(false);
    expect(alamatFeedbackSah(ALAMAT.replace('/exec', '/dev'))).toBe(false);
    expect(bersihkanIdentitas({ umpanBalik: ALAMAT })).toEqual({ umpanBalik: ALAMAT });
    expect(bersihkanIdentitas({ umpanBalik: 'javascript:alert(1)' })).toBeUndefined();
  });

  it('memeriksa pesan dan jumlah gambar, membatasi kirim per hari', () => {
    expect(periksaFeedback(ISIAN)).toBeNull();
    expect(periksaFeedback({ ...ISIAN, pesan: ' a ' })).toMatch(/minimal/);
    expect(periksaFeedback({ ...ISIAN, gambar: ['a', 'b', 'c'] })).toMatch(/Maksimal/);
    let c: string | null = null;
    for (let i = 0; i < 5; i++) c = catatKirim(c, 'hari-ini');
    expect(sisaKirim(c, 'hari-ini')).toBe(0);
    expect(sisaKirim(c, 'besok')).toBe(5);
  });

  it('membersihkan daftar dan meringkas perangkat', () => {
    expect(bersihkanDaftar([{ id: 'a', gambar: 9, status: 'aneh', pesan: "'=1+1" }, null, 5])).toEqual([expect.objectContaining({ id: 'a', gambar: 2, status: 'baru', pesan: '=1+1' })]);
    expect(ringkasPerangkat('Mozilla/5.0 (Linux; Android 14) Chrome/130', 390, 844)).toBe('Android · Chrome · 390×844');
  });

  it('versi tetap angka versi, juga kiriman lama yang sudah dibaca Sheets sebagai tanggal', () => {
    expect(rapikanVersi(versiKirim('1.3.1'))).toBe('1.3.1');
    expect(rapikanVersi('2000-02-29T17:00:00.')).toBe('1.3.0');
    expect(rapikanVersi('2000-02-29T17:00:00.000Z')).toBe('1.3.0');
    expect(rapikanVersi('1.3.0')).toBe('1.3.0');
  });

  it('kategori lama ditampilkan sebagai kategori baru; penerima tetap menerima keduanya', () => {
    expect(['Kritik', 'Saran', 'Masalah tampilan', 'Komentar'].map(rapikanJenis)).toEqual(['Kritik & Saran', 'Kritik & Saran', 'Laporkan Masalah', 'Komentar']);
    const p = penerima();
    for (const jenis of ['Saran', 'Komentar', 'Laporkan Masalah']) expect(p.panggil({ aksi: 'kirim', ...ISIAN, jenis }).ok).toBe(true);
  });

  it('galat jaringan menjadi pesan, bukan lemparan', async () => {
    const h = await panggilFeedback(ALAMAT, {}, (async () => { throw new Error('x'); }) as unknown as typeof fetch);
    expect(h.ok).toBe(false);
  });
});

describe('Feedback: tampilan', () => {
  it('tombol di menu HP hanya bila penerima sudah diatur', () => {
    const k = { tab: 'rombel' as const, menu: 'lain' as const, pasang: false, diperbarui: '', versi: '1' };
    expect(bilahBawahHtml(k)).not.toContain('#/feedback');
    const h = bilahBawahHtml({ ...k, feedback: true });
    expect(h.indexOf('data-ke="#/panduan"')).toBeLessThan(h.indexOf('data-ke="#/feedback?dari=rombel"'));
    expect(h.indexOf('#/feedback')).toBeLessThan(h.indexOf('data-ke="./api/"'));
  });

  it('form: belum aktif, isian, dan isian aman dari HTML', () => {
    expect(formHtml({ ...formAwal(), alamat: '' })).toContain('belum diaktifkan');
    const h = formHtml({ ...formAwal(), alamat: ALAMAT, pesan: '<script>' });
    expect(h).toContain('&lt;script&gt;');
    expect(h).toContain('Laporkan Masalah');
    expect(h).toContain('Feedback (Umpan Balik)');
  });
});

describe('Feedback: penerima Apps Script (tiruan layanan Google)', () => {
  it('menyimpan kiriman beserta gambar; membaca perlu kunci', () => {
    const p = penerima();
    expect(p.panggil({ aksi: 'kirim', ...ISIAN, pesan: '=HYPERLINK("x")', gambar: [JPEG] })).toEqual({ ok: true });
    expect(p.panggil({ aksi: 'daftar' }).ok).toBe(false);
    expect(p.panggil({ aksi: 'daftar', kunci: 'salah' }).ok).toBe(false);
    const d = p.panggil({ aksi: 'daftar', kunci: p.kunci }).daftar;
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ jenis: 'Kritik & Saran', gambar: 1, status: 'baru' });
    // setiap sel berawalan petik, sehingga Sheets menyimpannya sebagai teks (tiruan ini tidak membuang petiknya)
    expect(p.tabel[1]![3]).toBe('\'=HYPERLINK("x")');
    expect((p.tabel[1] as string[]).every((s) => s === '' || s.startsWith("'"))).toBe(true);
    expect(p.panggil({ aksi: 'gambar', kunci: p.kunci, id: d[0].id, ke: 0 }).data).toBe(JPEG);
    expect(p.panggil({ aksi: 'status', kunci: p.kunci, id: d[0].id, status: 'selesai' }).ok).toBe(true);
    expect(p.panggil({ aksi: 'daftar', kunci: p.kunci }).daftar[0].status).toBe('selesai');
    expect(p.panggil({ aksi: 'hapus', kunci: p.kunci, id: d[0].id }).ok).toBe(true);
    expect([...p.berkas.values()].every((b) => b.dibuang)).toBe(true);
    expect(p.tabel).toHaveLength(1);
  });

  it('menolak bukan gambar, membuang robot, dan membatasi banjir kiriman', () => {
    const p = penerima();
    expect(p.panggil({ aksi: 'kirim', ...ISIAN, gambar: [Buffer.from('<svg>').toString('base64')] }).ok).toBe(false);
    expect(p.panggil({ aksi: 'kirim', ...ISIAN, situs: 'http://spam' }).ok).toBe(true);
    expect(p.tabel).toHaveLength(1);
    let ditolak = 0;
    for (let i = 0; i < 200; i++) if (!p.panggil({ aksi: 'kirim', ...ISIAN }).ok) ditolak++;
    expect(ditolak).toBeGreaterThan(0);
    expect(p.tabel.length - 1).toBeLessThanOrEqual(150);
  });
});
