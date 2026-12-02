// Halaman poster "Skema Pembagian Jam Jadwal Pelajaran": halaman pertama setiap PDF (satu kelas, satu guru, semua, rekap). Spanduk navy beraksen emas
// dan satu kartu per hari kerja pada pola pekan yang dicetak, berisi jam ke-, waktu, dan durasi menurut skema hari itu. Dibuat dari data skema,
// jadi ikut berubah bila jam diubah.

import type { Proyek } from '../../model/tipe';
import { NAMA_HARI } from '../../model/tipe';
import { hitungSkema, jumlahJamTampil } from '../../model/skema';
import { polaPekan } from '../skemaJam';
import { PenulisPdf, lebarTeks } from './penulis';
import { muat, rentangPekan, tulisDi } from './umum';
import { kodeNonKbm } from '../tampil';

const NAVY = '#0c2854';
const NAVY8 = '#13376e';
const NAVY7 = '#1d498c';
const NAVY50 = '#eef4fb';
const NAVY100 = '#dae7f7';
const GOLD = '#facc15';
const TEAL = '#0e7490';
const GOLD50 = '#fefce8';
const AMBER9 = '#78350f';
const waktu = (x: string): string => x.replace(':', '.');

export function halamanPoster(pen: PenulisPdf, p: Proyek, tanggal: string, o: { diperbarui?: string } = {}): void {
  const s = pen.lebar / 842;
  const m = 22 * s;
  const lebarIsi = pen.lebar - 2 * m;
  const pola = polaPekan(p, tanggal);
  const skemaHari = pola.map((id) => p.skema.find((x) => x.id === id));

  // spanduk navy
  const tBanner = 66 * s;
  pen.persegiBulat(m, m, lebarIsi, tBanner, 12 * s, { isi: NAVY, garis: NAVY8, tebal: 0.6 });
  let gx = m + 22 * s;
  if (pen.punyaGambar('Logo')) {
    // logo berlatar putih: dipasang di lencana putih bersudut bulat (bukan kotak tajam) supaya warna logo tetap terbaca di latar navy
    const sisi = 40 * s;
    const ly = m + (tBanner - sisi) / 2;
    pen.persegiBulat(gx, ly, sisi, sisi, 10 * s, { isi: '#ffffff' });
    pen.mulaiKlipBulat(gx, ly, sisi, sisi, 10 * s);
    pen.gambar('Logo', gx, ly, sisi, sisi);
    pen.akhiriKlip();
    gx += sisi + 12 * s;
  }
  pen.persegiBulat(gx, m + 17.5 * s, 14 * s, 1.8 * s, 0.9 * s, { isi: GOLD });
  pen.teks(pen.identitas.sekolah.toLocaleUpperCase('id-ID'), gx + 20 * s, m + 22 * s, { ukuran: 8.5 * s, tebal: true, warna: GOLD });
  const nHariKet = Math.max(1, pola.length);
  const ketPil = `${NAMA_HARI[0] ?? ''}–${NAMA_HARI[nHariKet - 1] ?? ''}  •  ${rentangPekan(p, tanggal)}`;
  const wPilAwal = lebarTeks(ketPil, 8 * s, true) + 30 * s;
  // judul mengecil bila logo dan pil keterangan membuatnya menabrak pil
  const maksJudul = m + lebarIsi - wPilAwal - 18 * s - 14 * s - gx;
  const lebarJudul21 = lebarTeks('SKEMA PEMBAGIAN JAM JADWAL PELAJARAN', 21 * s, true);
  const uJudul = lebarJudul21 > maksJudul ? (21 * s * maksJudul) / lebarJudul21 : 21 * s;
  const awal = 'SKEMA PEMBAGIAN JAM ';
  pen.teks(awal, gx, m + 47 * s, { ukuran: uJudul, tebal: true, warna: '#ffffff' });
  pen.teks('JADWAL PELAJARAN', gx + lebarTeks(awal, uJudul, true), m + 47 * s, { ukuran: uJudul, tebal: true, warna: GOLD });
  // pil keterangan di kanan: rentang hari kerja dan pekan yang dicetak
  const nHari = Math.max(1, pola.length);
  const ket = `${NAMA_HARI[0] ?? ''}–${NAMA_HARI[nHari - 1] ?? ''}  •  ${rentangPekan(p, tanggal)}`;
  const uPil = 8 * s;
  const wPil = lebarTeks(ket, uPil, true) + 30 * s;
  const xPil = m + lebarIsi - wPil - 18 * s;
  pen.persegiBulat(xPil, m + (tBanner - 22 * s) / 2, wPil, 22 * s, 7 * s, { isi: NAVY8, garis: NAVY7, tebal: 0.6 });
  pen.lingkaran(xPil + 12 * s, m + tBanner / 2, 2.4 * s, { isi: GOLD });
  pen.teks(ket, xPil + 21 * s, m + tBanner / 2 + 2.8 * s, { ukuran: uPil, tebal: true, warna: '#e2e8f0' });

  // kartu per hari
  const celah = 9 * s;
  const wKol = (lebarIsi - celah * (nHari - 1)) / nHari;
  const y0 = m + tBanner + 11 * s;
  const tHead = 34 * s;
  const tSub = 16 * s;
  const maksBaris = Math.max(1, ...skemaHari.map((sk) => (sk ? sk.baris.length : 0)));
  const tKaki = 22 * s;
  const rh = Math.min(30 * s, (pen.tinggi - m - tKaki - (y0 + tHead + tSub)) / maksBaris);
  const yBawah = y0 + tHead + tSub + maksBaris * rh;

  skemaHari.forEach((sk, hi) => {
    const x = m + hi * (wKol + celah);
    const nama = NAMA_HARI[hi] ?? `Hari ${hi + 1}`;
    if (!sk) return;
    const hitung = hitungSkema(sk);
    const tKartu = tHead + tSub + hitung.length * rh;
    const rK = 9 * s;
    pen.persegiBulat(x, y0, wKol, tKartu, rK, { isi: '#ffffff' });
    pen.mulaiKlipBulat(x, y0, wKol, tKartu, rK);
    // kepala kartu: nama hari + pil skema
    pen.persegi(x, y0, wKol, tHead, { isi: NAVY50, garis: NAVY100, tebal: 0.5 });
    pen.teks(nama, x + 10 * s, y0 + tHead / 2 + 4.6 * s, { ukuran: 13 * s, tebal: true, warna: NAVY });
    const label = `Skema ${jumlahJamTampil(sk)} JP`;
    const uLabel = 7.2 * s;
    const wLabel = lebarTeks(label, uLabel, true) + 12 * s;
    pen.persegiBulat(x + wKol - wLabel - 8 * s, y0 + (tHead - 15 * s) / 2, wLabel, 15 * s, 5 * s, { isi: NAVY });
    pen.teks(label, x + wKol - wLabel / 2 - 8 * s, y0 + tHead / 2 + 2.5 * s, { ukuran: uLabel, tebal: true, rata: 'tengah', warna: GOLD });
    // kepala tabel
    const ys = y0 + tHead;
    pen.persegi(x, ys, wKol, tSub, { isi: '#f8fafc', garis: '#e2e8f0', tebal: 0.4 });
    const uK = 6.2 * s;
    pen.teks('JAM KE-', x + 10 * s, ys + tSub / 2 + 2.2 * s, { ukuran: uK, tebal: true, warna: '#64748b' });
    pen.teks('WAKTU', x + wKol * 0.66, ys + tSub / 2 + 2.2 * s, { ukuran: uK, tebal: true, rata: 'tengah', warna: '#64748b' });
    pen.teks('DURASI', x + wKol - 8 * s, ys + tSub / 2 + 2.2 * s, { ukuran: uK, tebal: true, rata: 'kanan', warna: '#64748b' });

    hitung.forEach((b, bi) => {
      const y = ys + tSub + bi * rh;
      const ist = b.baris.tipe === 'istirahat';
      const non = b.baris.tipe === 'nonKbm';
      pen.persegi(x, y, wKol, rh, { isi: ist ? GOLD50 : non ? NAVY50 : '#ffffff', garis: '#f1f5f9', tebal: 0.5 });
      const sisi = Math.min(15 * s, rh * 0.6);
      const bx = x + 10 * s;
      const by = y + (rh - sisi) / 2;
      pen.persegiBulat(bx, by, sisi, sisi, sisi * 0.3, { isi: ist ? GOLD : non ? TEAL : NAVY });
      const nomor = non ? kodeNonKbm(b.baris.kegiatan) : b.label;
      tulisDi(pen, nomor, { x: bx, y: by, w: sisi, h: sisi }, 'tengah', (nomor.length > 1 ? 6.4 : 7.6) * s, { tebal: true, warna: ist ? NAVY : '#ffffff', pad: 0, min: 4 });
      const kegiatan = ist || non ? b.baris.kegiatan : '';
      if (kegiatan) {
        const xk = bx + sisi + 5 * s;
        const uk = muat(kegiatan, x + wKol * 0.5 - xk, 7.4 * s, true, 4);
        pen.teks(kegiatan, xk, y + rh / 2 + uk * 0.35, { ukuran: uk, tebal: ist, warna: ist ? AMBER9 : NAVY8 });
      }
      pen.teks(`${waktu(b.mulai)}–${waktu(b.selesai)}`, x + wKol * 0.66, y + rh / 2 + 2.5 * s, { ukuran: 7 * s, tebal: true, rata: 'tengah', warna: NAVY });
      pen.teks(`${b.baris.durasi} mnt`, x + wKol - 8 * s, y + rh / 2 + 2.4 * s, { ukuran: 6.6 * s, tebal: ist, rata: 'kanan', warna: ist ? AMBER9 : '#64748b' });
    });
    pen.akhiriKlip();
    pen.persegiBulat(x, y0, wKol, tKartu, rK, { garis: '#cbd5e1', tebal: 0.8 });
  });

  pen.teks('Pembiasaan dihitung sebagai jam ke-1 pada skema yang memilikinya. Nomor jam pada tabel jadwal mengikuti poster ini.', m, Math.max(yBawah + 12 * s, pen.tinggi - m + 2 * s), { ukuran: 6.5 * s, warna: '#64748b' });
  if (o.diperbarui) pen.teks(`Jadwal diperbarui ${o.diperbarui} WIB`, pen.lebar - m, Math.max(yBawah + 12 * s, pen.tinggi - m + 2 * s), { ukuran: 6.5 * s, rata: 'kanan', warna: '#64748b' });
}
