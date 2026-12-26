import { describe, expect, it } from 'vitest';
import { bersihkanKaldik, bulanDariTahun, kaldikTahun, tahunAjaranProyek, totalEfektif, ubahKaldik } from '../src/model/kaldik';
import { bersihkanIdentitas } from '../src/model/identitas';
import { terapkanPengaturan, uraiPengaturan, type OpPengaturan } from '../src/ai/pengaturanAi';
import { butirBulan, buatPdfKaldik } from '../src/publik/pdf/kaldik';
import { jenisBerkasKaldik } from '../src/ui/unggahKaldik';
import { proyekContoh } from '../src/model/contoh';
import type { Kegiatan } from '../src/model/tipe';

// hari/minggu efektif X, XI, XII per bulan menurut kaldik 2026/2027 SMKN Bansari (total tercetak: 165/35, 171/37, 158/33)
const ANGKA: [number, number][][] = [
  [[9, 2], [14, 3], [14, 3]], [[21, 4], [17, 4], [21, 4]], [[16, 3], [21, 4], [16, 3]], [[23, 5], [23, 5], [23, 5]],
  [[20, 4], [20, 4], [12, 2]], [[0, 0], [0, 0], [11, 3]], [[19, 4], [19, 4], [19, 4]], [[18, 4], [18, 4], [18, 4]],
  [[7, 2], [7, 2], [12, 3]], [[16, 3], [16, 3], [12, 2]], [[16, 4], [16, 4], [0, 0]], [[0, 0], [0, 0], [0, 0]],
];
const e = ([heb, meb]: [number, number]) => ({ heb, meb });
const op = {
  op: 'hariEfektif',
  tahun: '2026/2027',
  bulan: bulanDariTahun('2026/2027').map((bulan, i) => ({ bulan, X: e(ANGKA[i]![0]!), XI: e(ANGKA[i]![1]!), XII: e(ANGKA[i]![2]!) })),
};
const asli = { berkas: 'berkas/kaldik-0123456789ab.pdf', ukuran: 1000 };

describe('kaldik', () => {
  it('tahun ajaran dan bulannya', () => {
    expect(bulanDariTahun('2026/2027')[0]).toBe('2026-07');
    expect(bulanDariTahun('2026/2027')[11]).toBe('2027-06');
    expect(tahunAjaranProyek({ semesters: [{ mulai: '2027-01-04' }, { mulai: '2026-07-13' }] }, '2030-01-01')).toBe('2026/2027');
    expect(tahunAjaranProyek({}, '2027-03-01')).toBe('2026/2027');
  });

  it('menyaring isian dari luar', () => {
    expect(bersihkanKaldik([{ tahun: '2026/2027', asli: { berkas: '../x.pdf', ukuran: 1 }, hari: [{ bulan: '2025-07', X: { heb: 1, meb: 1 } }] }])).toBeUndefined();
    expect(bersihkanIdentitas({ kaldik: [{ tahun: '2026/2027', asli }] })?.kaldik).toEqual([{ tahun: '2026/2027', asli }]);
    const p: Parameters<typeof ubahKaldik>[0] = {};
    ubahKaldik(p, '2026/2027', (k) => (k.asli = asli));
    ubahKaldik(p, '2026/2027', (k) => delete k.asli);
    expect(p.identitas).toBeUndefined();
  });

  it('op Asisten: hari efektif menghasilkan jumlah setahun seperti di kaldik', () => {
    const galat: string[] = [];
    const ins = uraiPengaturan(op, 'i1', galat) as OpPengaturan;
    expect(galat).toEqual([]);
    const p = proyekContoh();
    const baris = terapkanPengaturan(p, ins, 'i1', galat);
    expect(totalEfektif(kaldikTahun(p, '2026/2027'))).toEqual([['X', e([165, 35])], ['XI', e([171, 37])], ['XII', e([158, 33])]]);
    expect(baris.at(-1)?.teks).toContain('XII 158 hari/33 minggu');
  });

  it('op Asisten: isian salah ditolak; kaldik lampiran dan hapus', () => {
    const galat: string[] = [];
    expect(uraiPengaturan({ op: 'hariEfektif', tahun: '2026/2027', bulan: [{ bulan: '2026-07', X: { heb: 40, meb: 1 } }] }, 'i', galat)).toBeNull();
    expect(uraiPengaturan({ op: 'kaldik', tahun: '2026', dari: 'lampiran' }, 'i', galat)).toBeNull();
    expect(uraiPengaturan({ op: 'kaldik', tahun: '2026/2027', dari: 'lampiran', unggahan: asli }, 'i', galat)).toBeNull();
    const p = proyekContoh();
    terapkanPengaturan(p, { op: 'kaldik', tahun: '2026/2027', dari: 'lampiran', unggahan: asli }, 'i', []);
    expect(kaldikTahun(p, '2026/2027')?.asli).toEqual(asli);
    terapkanPengaturan(p, { op: 'kaldik', tahun: '2026/2027', dari: 'hapus' }, 'i', []);
    expect(p.identitas).toBeUndefined();
  });

  it('jenis berkas dibaca dari isinya', () => {
    expect(jenisBerkasKaldik(new TextEncoder().encode('%PDF-1.7'))).toBe('pdf');
    expect(jenisBerkasKaldik(new TextEncoder().encode('<html>'))).toBeNull();
  });

  it('daftar bulanan menggabungkan tanggal; PDF A4 dan F4 satu halaman', () => {
    const k = (mulai: string, selesai: string, nama = 'Rapor'): Kegiatan => ({ id: mulai + nama, nama, jenis: 'rapor', mulai, selesai, rombelTidakAktif: [], agenda: true });
    expect(butirBulan([k('2026-12-17', '2026-12-17'), k('2026-12-18', '2026-12-18'), k('2026-11-28', '2026-12-02', 'Ujian')], '2026-12').map((x) => `${x.tanggal} ${x.teks}`)).toEqual(['1–2 Ujian', '17–18 Rapor']);
    for (const kertas of ['A4', 'F4'] as const) {
      const teks = new TextDecoder('latin1').decode(buatPdfKaldik(proyekContoh(), { tahun: '2026/2027', kertas }));
      expect(teks.match(/\/Type \/Page /g)).toHaveLength(1);
      expect(teks).toContain('KALENDER PENDIDIKAN 2026/2027');
    }
  });
});
