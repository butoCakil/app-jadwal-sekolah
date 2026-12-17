// Halaman jadwal satu kelas/guru/ruang bergaya "aSc timetable": hari ke bawah, nomor pelajaran ke samping, kotak bergaris hitam.
// Hari tanpa pembiasaan dimulai dari kolom 1. Tanpa kolom istirahat dan tanpa waktu pada kepala kolom (waktu ada di halaman poster skema jam).

import type { Proyek } from '../../model/tipe';
import { susunLembar } from '../lembar';
import { daftarEntitasP, type ItemP, type ModeP } from '../tampil';
import { WARNA_DI_SEKOLAH, warnaAlasan } from '../kotak';
import { PenulisPdf, lebarTeks } from './penulis';
import { JUDUL_MODE, bungkus, gambarLegenda, kodeHalaman, muat, rentangPekan, tulisDi, type Kotak } from './umum';

export interface OpsiHalaman {
  diperbarui?: string;
}

/** Tiga teks pada satu kotak: kiri atas, tengah (tebal), kanan bawah. Ukuran asli aSc pada halaman 792 pt. */
function teksKotak(mode: ModeP, it: ItemP): { kiri: string; tengah: string; kanan: string; uKiri: number; uTengah: number; uKanan: number } {
  const guruNama = it.guru.map((g) => g.nama).join(', ');
  const guruKode = it.guru.map((g) => g.kode).join('/');
  const rombel = it.rombel.replace(/\s+/g, ' ');
  if (mode === 'rombel') return { kiri: guruNama, tengah: it.mapel.kode, kanan: it.ruang, uKiri: 8.9, uTengah: 15.4, uKanan: 12.6 };
  if (mode === 'guru') return { kiri: it.mapel.kode, tengah: rombel, kanan: it.ruang, uKiri: 12.4, uTengah: 15.3, uKanan: 11.4 };
  return { kiri: it.mapel.kode, tengah: rombel, kanan: guruKode, uKiri: 12.4, uTengah: 15.3, uKanan: 11.4 };
}

/** Teks kiri atas: bila terlalu lebar dan terlalu mengecil, dipecah menjadi dua baris. */
function kiriAtas(pen: PenulisPdf, teks: string, k: Kotak, ukuran: number): void {
  const lebar = k.w - 3;
  if (muat(teks, lebar, ukuran, false, 3.5) < ukuran * 0.75) {
    const u = ukuran * 0.8;
    const baris = bungkus(teks, lebar, u);
    if (baris.length === 2) {
      baris.forEach((b, i) => tulisDi(pen, b, { ...k, y: k.y + i * u * 1.05 }, 'kiriAtas', u, { min: 3.5 }));
      return;
    }
  }
  tulisDi(pen, teks, k, 'kiriAtas', ukuran, { min: 3.5 });
}

export function halamanAsc(pen: PenulisPdf, p: Proyek, mode: ModeP, id: string, tanggal: string, o: OpsiHalaman = {}): void {
  const s = pen.lebar / 792;
  const m = 28 * s;
  const label = daftarEntitasP(p, mode).find((e) => e.id === id)?.label ?? '';
  const lm = susunLembar(p, tanggal, mode, id, { istirahat: 'garis', rapat: true });
  const kode = kodeHalaman(p, mode, id, tanggal);

  // judul
  const judulBesar = `${pen.identitas.aplikasi} ${pen.identitas.sekolah}`;
  pen.teks(judulBesar, pen.lebar / 2, m + 22 * s, { ukuran: 24 * s, tebal: true, rata: 'tengah' });
  if (pen.punyaGambar('Logo')) {
    const sisi = 34 * s;
    pen.gambar('Logo', pen.lebar / 2 - lebarTeks(judulBesar, 24 * s, true) / 2 - sisi - 10 * s, m + 22 * s - 26 * s, sisi, sisi);
  }
  pen.teks(label, pen.lebar / 2, m + 22 * s + 26 * s, { ukuran: (mode === 'guru' ? 20 : 21) * s, tebal: mode !== 'guru', rata: 'tengah' });
  pen.teks(rentangPekan(p, tanggal), pen.lebar - m, m + 12 * s, { ukuran: 8.5 * s, rata: 'kanan', warna: '#334155' });
  pen.teks(JUDUL_MODE[mode], m, m + 12 * s, { ukuran: 8.5 * s, rata: 'kiri', warna: '#334155' });

  // kolom
  const bobot = lm.baris.map(() => 1);
  const wLabel = (mode === 'guru' ? 46 : 74) * s;
  const lebarTabel = pen.lebar - 2 * m;
  const unit = (lebarTabel - wLabel) / bobot.reduce((a, b) => a + b, 0);
  const kx: number[] = [];
  const kw: number[] = [];
  let x = m + wLabel;
  bobot.forEach((b) => {
    kx.push(x);
    kw.push(b * unit);
    x += b * unit;
  });
  const y0 = m + 62 * s;
  const tHead = 26 * s;
  const nHari = lm.hari.length;
  const tinggiLegenda = 60 * s;
  const tRow = Math.min(80 * s, (pen.tinggi - y0 - tHead - m - tinggiLegenda - 10 * s) / nHari);
  const yTabel = y0 + tHead;

  // kepala kolom: hanya nomor jam (tanpa waktu dan tanpa kolom istirahat)
  pen.persegi(m, y0, wLabel, tHead, { garis: '#000000', tebal: 0.8 });
  lm.baris.forEach((_, ri) => {
    const k = { x: kx[ri] as number, y: y0, w: kw[ri] as number, h: tHead };
    pen.persegi(k.x, k.y, k.w, k.h, { garis: '#000000', tebal: 0.8 });
    tulisDi(pen, lm.labelBersama[ri] ?? '', k, 'tengah', 16.4 * s, { tebal: true });
  });

  // baris hari
  lm.hari.forEach((h, hi) => {
    const y = yTabel + hi * tRow;
    const kotakLabel = { x: m, y, w: wLabel, h: tRow };
    pen.persegi(m, y, wLabel, tRow, { garis: '#000000', tebal: 0.8 });
    if (mode === 'guru') pen.teks(h.hari, m + wLabel / 2 + 6 * s, y + tRow / 2, { ukuran: 13 * s, tebal: true, rata: 'tengah', putar: 90 });
    else {
      tulisDi(pen, h.hari, kotakLabel, 'tengah', 13 * s, { tebal: true });
    }
    if (h.status !== 'normal') {
      const a = h.status === 'tidakAktif' ? h.alasan : undefined;
      const w = a ? warnaAlasan(a.kode) : h.status === 'diSekolah' ? WARNA_DI_SEKOLAH : { bg: '#f1f5f9', fg: '#475569' };
      const lebar = lebarTabel - wLabel;
      pen.persegi(m + wLabel, y, lebar, tRow, { isi: w.bg, garis: '#000000', tebal: 0.8 });
      const ket = h.keterangan || (h.status === 'akhirPekan' ? 'Akhir pekan' : '');
      tulisDi(pen, a ? `${a.kode} · ${ket}` : ket, { x: m + wLabel, y, w: lebar, h: tRow }, 'tengah', 13 * s, { tebal: true, warna: w.fg });
      return;
    }
    // kotak kosong per kolom
    lm.baris.forEach((_, ri) => pen.persegi(kx[ri] as number, y, kw[ri] as number, tRow, { garis: '#000000', tebal: 0.8 }));
  });
  // isi
  for (const c of lm.sel) {
    const h = lm.hari[c.hari];
    if (!h || h.status !== 'normal') continue;
    const y = yTabel + c.hari * tRow;
    const x1 = kx[c.r1] as number;
    const x2 = (kx[c.r2] as number) + (kw[c.r2] as number);
    const kotak = { x: x1, y, w: x2 - x1, h: tRow };
    if (c.isi.jenis === 'ist' || c.isi.jenis === 'kosong') continue;
    if (c.isi.jenis === 'pagi') {
      pen.persegi(kotak.x, kotak.y, kotak.w, kotak.h, { isi: '#e2e8f0', garis: '#000000', tebal: 0.8 });
      tulisDi(pen, c.isi.kode, kotak, 'tengah', 12 * s, { tebal: true, warna: '#334155' });
      continue;
    }
    pen.persegi(kotak.x, kotak.y, kotak.w, kotak.h, { isi: '#ffffff', garis: '#000000', tebal: 0.8 });
    const item = c.isi.item;
    const bagian = tRow / item.length;
    const skala = item.length > 1 ? Math.max(0.55, 1 / item.length + 0.1) : 1;
    item.forEach((it, i) => {
      const sub = { x: kotak.x, y: kotak.y + i * bagian, w: kotak.w, h: bagian };
      if (i > 0) pen.garis(sub.x, sub.y, sub.x + sub.w, sub.y, { warna: '#64748b', tebal: 0.4 });
      const t = teksKotak(mode, it);
      if (mode === 'rombel') kiriAtas(pen, t.kiri, sub, t.uKiri * s * skala);
      else tulisDi(pen, t.kiri, sub, 'kiriAtas', t.uKiri * s * skala, { min: 3.5 });
      tulisDi(pen, t.tengah, sub, 'tengah', t.uTengah * s * skala, { tebal: true, min: 4 });
      tulisDi(pen, t.kanan, sub, 'kananBawah', t.uKanan * s * skala, { min: 4 });
    });
  }

  // legenda kode dan catatan
  const yb = yTabel + nHari * tRow + 8 * s;
  // pada jadwal kelas nama guru sudah tertulis di kotak, jadi daftar kode guru tidak perlu
  gambarLegenda(pen, mode === 'rombel' ? { ...kode, guru: [] } : kode, m, yb, lebarTabel, 6.8 * s, Math.max(0, pen.tinggi - m - 12 * s - yb));
  pen.teks(pen.identitas.sekolah.toLocaleUpperCase('id-ID'), m, pen.tinggi - m + 4 * s, { ukuran: 6.5 * s, warna: '#64748b' });
  if (o.diperbarui) pen.teks(`Jadwal diperbarui ${o.diperbarui} WIB`, pen.lebar - m, pen.tinggi - m + 4 * s, { ukuran: 6.5 * s, rata: 'kanan', warna: '#64748b' });
}
