// Kalender pendidikan versi aplikasi: satu lembar landscape (A4/F4), dua belas kotak bulan dengan daftar kegiatannya.
// Isinya dari daftar kegiatan yang terbit; hari efektif hanya ditampilkan bila diisi menurut kaldik asli. Tanpa tanda tangan.

import { TINGKAT_KALDIK, bulanDariTahun, kaldikTahun, totalEfektif } from '../../model/kaldik';
import { dalamRentang, hariPekan, liburUmum } from '../../model/kalender';
import { identitasEfektif } from '../../model/identitas';
import type { JenisKegiatan, Kegiatan, Proyek } from '../../model/tipe';
import { WARNA_JENIS } from '../../model/warnaJenis';
import { gabungkanKalender } from '../kalender';
import { PenulisPdf, lebarTeks } from './penulis';
import { KERTAS, muat, potong, type UkuranKertas } from './umum';

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const HARI = ['Sn', 'Sl', 'Rb', 'Km', 'Jm', 'Sb', 'Mg'];
const NAVY = '#09264c';
/** Warna latar muda per jenis kegiatan. */
const MUDA: Record<JenisKegiatan, string> = { TKA: '#dbeef8', PKL: '#fbeedb', ASAS: '#ebe4fd', ASAJ: '#f8e1fb', UKK: '#dbf1ef', ujian: '#e6e5fc', upacara: '#f8efd8', rapor: '#dcf3e3', libur: '#fecaca', lain: '#e8ebf0' };
const LABEL: Record<JenisKegiatan, string> = { libur: 'Libur', ujian: 'Ujian', TKA: 'TKA', ASAS: 'ASAS', ASAJ: 'ASAJ', UKK: 'UKK', PKL: 'PKL', upacara: 'Upacara', rapor: 'Rapor', lain: 'Kegiatan lain' };

const iso = (bulan: string, d: number): string => `${bulan}-${String(d).padStart(2, '0')}`;
const jumlahHari = (bulan: string): number => new Date(Date.UTC(Number(bulan.slice(0, 4)), Number(bulan.slice(5)), 0)).getUTCDate();
/** Kegiatan beberapa hari tidak menandai akhir pekan; acara satu hari tetap. */
const berlaku = (g: Kegiatan, t: string, kerja: boolean): boolean => dalamRentang(t, g.mulai, g.selesai) && (kerja || g.mulai === g.selesai);

const lama = (g: Kegiatan): number => Date.parse(g.selesai) - Date.parse(g.mulai);

export interface ButirBulan {
  tanggal: string;
  teks: string;
  jenis: JenisKegiatan;
}

/** Daftar kegiatan satu bulan: rentang dipotong ke bulan itu, kegiatan bernama sama digabung jadi satu baris. */
export function butirBulan(kalender: Kegiatan[], bulan: string): ButirBulan[] {
  const akhir = jumlahHari(bulan);
  const peta = new Map<string, { jenis: JenisKegiatan; nama: string; rentang: [number, number][] }>();
  for (const g of kalender) {
    if (g.mulai > iso(bulan, akhir) || g.selesai < iso(bulan, 1)) continue;
    const a = g.mulai < iso(bulan, 1) ? 1 : Number(g.mulai.slice(8));
    const b = g.selesai > iso(bulan, akhir) ? akhir : Number(g.selesai.slice(8));
    const untuk = g.untuk && g.untuk !== 'semua' && !/kelas/i.test(g.nama) ? ` (${g.untuk})` : '';
    const nama = `${g.nama}${untuk}`;
    const kunci = `${g.jenis}|${nama.toLowerCase()}`;
    const x = peta.get(kunci) ?? { jenis: g.jenis, nama, rentang: [] };
    x.rentang.push([a, b]);
    peta.set(kunci, x);
  }
  return [...peta.values()]
    .map((x) => {
      const r = x.rentang.sort((a, b) => a[0] - b[0] || a[1] - b[1]).reduce<[number, number][]>((h, [a, b]) => {
        const l = h[h.length - 1];
        if (l && a <= l[1] + 1) l[1] = Math.max(l[1], b);
        else h.push([a, b]);
        return h;
      }, []);
      return { mulai: r[0]![0], tanggal: r.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(', '), teks: x.nama, jenis: x.jenis };
    })
    .sort((a, b) => a.mulai - b.mulai || a.teks.localeCompare(b.teks))
    .map(({ tanggal, teks, jenis }) => ({ tanggal, teks, jenis }));
}

export interface OpsiKaldik {
  tahun: string;
  kertas: UkuranKertas;
  diperbarui?: string;
  logo?: Uint8Array;
}

export function buatPdfKaldik(p: Proyek, o: OpsiKaldik): Uint8Array<ArrayBuffer> {
  const k = KERTAS[o.kertas];
  const ident = identitasEfektif(p);
  const pen = new PenulisPdf(k.lebar, k.tinggi, `Kalender Pendidikan ${o.tahun} ${ident.sekolah}`);
  const n = p.polaReguler.length;
  const butir = gabungkanKalender(p.kalender).butir;
  const isiKaldik = kaldikTahun(p, o.tahun);
  const tepi = 20;
  const lebar = k.lebar - tepi * 2;

  // kop
  let geser = 0;
  if (o.logo) {
    try {
      pen.daftarkanJpeg('Logo', o.logo);
      pen.gambar('Logo', tepi, tepi - 2, 28, 28);
      geser = 35;
    } catch {
      // logo tidak terbaca: PDF tetap jadi tanpa logo
    }
  }
  pen.teks(`KALENDER PENDIDIKAN ${o.tahun}`, tepi + geser, tepi + 13, { ukuran: 17, tebal: true, warna: NAVY });
  pen.teks(ident.sekolah, tepi + geser, tepi + 25, { ukuran: 9, warna: '#475569' });
  const bulanAjaran = bulanDariTahun(o.tahun);
  const rentangAwal = iso(bulanAjaran[0]!, 1);
  const rentangAkhir = iso(bulanAjaran[11]!, 30);
  const adaJenis = (Object.keys(LABEL) as JenisKegiatan[]).filter((j) => j !== 'PKL' && butir.some((g) => g.jenis === j && g.mulai <= rentangAkhir && g.selesai >= rentangAwal));
  let lx = k.lebar - tepi - adaJenis.reduce((a, j) => a + 11 + lebarTeks(LABEL[j], 8) + 9, 0) + 9;
  for (const j of adaJenis) {
    pen.persegi(lx, tepi + 16, 7, 7, { isi: WARNA_JENIS[j].titik });
    pen.teks(LABEL[j], lx + 10, tepi + 22.5, { ukuran: 8 });
    lx += 11 + lebarTeks(LABEL[j], 8) + 9;
  }
  const atas = tepi + 36;
  pen.garis(tepi, atas - 5, tepi + lebar, atas - 5, { warna: NAVY, tebal: 1.5 });

  // kotak bulan: 4 lajur, 3 baris; tinggi baris mengikuti daftar kegiatan terpanjang di baris itu
  const data = bulanAjaran.map((b) => {
    const awal = hariPekan(iso(b, 1));
    return { b, awal, pekan: Math.ceil((awal + jumlahHari(b)) / 7), butir: butirBulan(butir, b), hari: isiKaldik?.hari?.find((h) => h.bulan === b) };
  });
  const celah = 6;
  const bawah = k.tinggi - tepi - 12;
  const tersedia = bawah - atas - celah * 2;
  const baris = [0, 1, 2].map((i) => data.slice(i * 4, i * 4 + 4));
  const pekan = baris.map((r) => Math.max(...r.map((x) => x.pekan)));
  const maks = baris.map((r) => Math.max(...r.map((x) => x.butir.length)));
  const adaHari = data.some((x) => x.hari);
  const kepala = 24 + (adaHari ? 8 : 0);
  let lh = 7.6;
  let sel = 8.4;
  const perlu = () => baris.map((_, i) => kepala + pekan[i]! * sel + 5 + maks[i]! * lh + 3);
  while (perlu().reduce((a, b) => a + b, 0) > tersedia && (lh > 4.6 || sel > 6.4)) {
    if (lh > 4.6) lh -= 0.2;
    else sel -= 0.2;
  }
  const tinggiPerlu = perlu();
  const lebih = Math.max(0, tersedia - tinggiPerlu.reduce((a, b) => a + b, 0)) / 3;
  const uk = Math.min(6.4, lh * 0.86);
  const lk = (lebar - celah * 3) / 4;
  let y = atas;
  baris.forEach((r, i) => {
    const h = tinggiPerlu[i]! + lebih;
    r.forEach((m, j) => {
      const x = tepi + j * (lk + celah);
      pen.persegiBulat(x, y, lk, h, 4, { garis: '#cbd5e1', tebal: 0.6 });
      pen.teks(`${BULAN[Number(m.b.slice(5)) - 1]} ${m.b.slice(0, 4)}`, x + 6, y + 11, { ukuran: 9, tebal: true, warna: NAVY });
      if (m.hari) {
        const teks = `Hari efektif: ${TINGKAT_KALDIK.flatMap((t) => (m.hari![t] ? [`${t} ${m.hari![t]!.heb}`] : [])).join(' · ')}`;
        pen.teks(teks, x + 6, y + 19, { ukuran: muat(teks, lk - 12, 6), warna: '#475569' });
      }
      const lc = (lk - 8) / 7;
      const yh = y + kepala - 4;
      HARI.forEach((hr, d) => pen.teks(hr, x + 4 + lc * d + lc / 2, yh, { ukuran: 5.6, tebal: true, rata: 'tengah', warna: d >= n ? '#dc2626' : '#64748b' }));
      for (let d = 1; d <= jumlahHari(m.b); d++) {
        const t = iso(m.b, d);
        const pos = m.awal + d - 1;
        const cx = x + 4 + lc * (pos % 7);
        const cy = y + kepala + Math.floor(pos / 7) * sel;
        const kerja = hariPekan(t) < n;
        const keg = butir.filter((g) => berlaku(g, t, kerja));
        const penuh = keg.some(liburUmum);
        const sebagian = keg.find((g) => g.jenis === 'libur' && !g.tetapMasuk);
        // warna sel = kegiatan terpendek (paling khusus); PKL berbulan-bulan hanya untuk kelas XII, jadi cukup di daftar
        const lain = keg.filter((g) => g.jenis !== 'PKL').sort((a, b) => lama(a) - lama(b))[0];
        let warna = '#111827';
        if (penuh) {
          pen.persegi(cx + 0.5, cy + 0.4, lc - 1, sel - 0.8, { isi: WARNA_JENIS.libur.titik });
          warna = '#ffffff';
        } else if (sebagian) pen.persegi(cx + 0.5, cy + 0.4, lc - 1, sel - 0.8, { isi: MUDA.libur });
        else if (lain) {
          pen.persegi(cx + 0.5, cy + 0.4, lc - 1, sel - 0.8, { isi: MUDA[lain.jenis] });
          pen.persegi(cx + 0.5, cy + sel - 1.9, lc - 1, 1.5, { isi: WARNA_JENIS[lain.jenis].titik });
        } else if (!kerja) pen.persegi(cx + 0.5, cy + 0.4, lc - 1, sel - 0.8, { isi: '#f1f5f9' });
        if (!kerja && !penuh) warna = '#dc2626';
        const ua = Math.min(6.4, sel * 0.74);
        pen.teks(String(d), cx + lc / 2, cy + sel / 2 + ua * 0.3, { ukuran: ua, rata: 'tengah', warna });
      }
      const lt = Math.max(20, ...m.butir.map((b) => lebarTeks(b.tanggal, uk, true) + 4));
      let by = y + kepala + pekan[i]! * sel + 5 + lh * 0.75;
      for (const b of m.butir) {
        pen.teks(b.tanggal, x + 6, by, { ukuran: uk, tebal: true, warna: WARNA_JENIS[b.jenis].titik });
        pen.teks(potong(b.teks, lk - 12 - lt, uk), x + 6 + lt, by, { ukuran: uk });
        by += lh;
      }
    });
    y += h + celah;
  });

  const total = totalEfektif(isiKaldik).map(([t, e]) => `${t}: ${e.heb} hari, ${e.meb} minggu`).join(' · ');
  const catatan = ['Merah = libur, merah muda = libur sebagian kelas', ...(total ? [`Hari dan minggu efektif setahun: ${total}`] : [])].join('   |   ');
  pen.teks(catatan, tepi, k.tinggi - tepi + 2, { ukuran: 7, warna: '#475569' });
  if (o.diperbarui) pen.teks(`Data per ${o.diperbarui} WIB`, k.lebar - tepi, k.tinggi - tepi + 2, { ukuran: 7, rata: 'kanan', warna: '#64748b' });
  return pen.hasil();
}
