// Rekap satu pekan semua kelas (atau guru/ruang) dalam satu halaman landscape, ditambah halaman penjelasan kode.

import type { Proyek, Ruang } from '../../model/tipe';
import { warnaMapel } from '../../ui/util';
import { barisKotak, warnaAlasan } from '../kotak';
import { matriksP, type HariP, type ItemP, type ModeP } from '../tampil';
import { RASIO_DENAH } from '../../model/denah';
import { PenulisPdf, lebarTeks } from './penulis';
import { TANDA_JENIS_RUANG, URUT_JENIS_RUANG, petaRuangKode, type TandaRuang } from '../../model/tandaRuang';
import { JUDUL_MODE, KERTAS, bungkus, kodeRekap, kopBawaan, rentangPekan, tulisDi, type UkuranKertas } from './umum';

/** Tinggi baris dan huruf kotak (poin): tiga baris kode per kotak, jadi huruf kecil seperti rekap cetak sebelumnya. */
const UKURAN: Record<UkuranKertas, { tinggi: number; huruf: number }> = { A4: { tinggi: 15.75, huruf: 4.5 }, F4: { tinggi: 16.5, huruf: 4.9 } };

/** Kolom jam (pembiasaan dan pelajaran) satu hari, tanpa kolom istirahat. */
function kolomJam(h: HariP): HariP['kolom'][number][] {
  return h.kolom.filter((c) => c.tipe !== 'istirahat');
}

export function rekapPdf(pen: PenulisPdf, p: Proyek, mode: ModeP, tanggal: string, ukuran: UkuranKertas, diperbarui?: string, denah?: Uint8Array, lewati?: ReadonlySet<string>): void {
  const kertas = KERTAS[ukuran];
  const { tinggi: tBaris, huruf } = UKURAN[ukuran];
  const m = 22;
  const lebarIsi = kertas.lebar - 2 * m;
  const mt = matriksP(p, tanggal, mode);
  const ids = lewati?.size ? mt.baris.filter((b) => !lewati.has(b.id)) : mt.baris;
  const kegiatan = [...new Set(mt.hari.map((h) => h.kegiatan?.nama).filter((x): x is string => !!x))];
  const tKop = 30;
  const tHead = 26;
  const tKaki = 12;
  const perHalaman = Math.max(1, Math.floor((kertas.tinggi - 2 * m - tKop - tHead - tKaki) / tBaris));
  const jumlah = Math.max(1, Math.ceil(ids.length / perHalaman));
  const rata = Math.ceil(ids.length / jumlah);

  const wLabel = mode === 'rombel' ? 42 : 34;
  const bobot = (h: HariP) => (h.status === 'normal' ? kolomJam(h).length : 1.5);
  const unit = (lebarIsi - wLabel) / mt.hari.reduce((a, h) => a + bobot(h), 0);
  const hx: number[] = [];
  let x = m + wLabel;
  for (const h of mt.hari) {
    hx.push(x);
    x += bobot(h) * unit;
  }
  const xAkhir = x;

  for (let hal = 0; hal < jumlah; hal++) {
    if (hal > 0) pen.halamanBaru();
    const bagian = ids.slice(hal * rata, (hal + 1) * rata);
    kopBawaan(pen, m, m, lebarIsi, `Rekap semua ${JUDUL_MODE[mode].toLowerCase()}`, rentangPekan(p, tanggal), kegiatan, 0.85);
    const y0 = m + tKop;
    // kepala
    pen.persegi(m, y0, wLabel, tHead, { isi: '#f1f5f9', garis: '#e2e8f0', tebal: 0.4 });
    tulisDi(pen, JUDUL_MODE[mode], { x: m, y: y0, w: wLabel, h: tHead }, 'tengah', 6.5, { tebal: true, warna: '#64748b' });
    mt.hari.forEach((h, hi) => {
      const xx = hx[hi] as number;
      const w = bobot(h) * unit;
      pen.persegi(xx, y0, w, 12, { isi: h.warna ?? '#64748b', garis: '#ffffff', tebal: 0.4 });
      tulisDi(pen, `${h.hari} ${Number(h.tanggal.slice(8))}`, { x: xx, y: y0, w, h: 12 }, 'tengah', 7, { tebal: true, warna: '#ffffff' });
      if (h.status !== 'normal') {
        pen.persegi(xx, y0 + 12, w, tHead - 12, { isi: '#f1f5f9', garis: '#e2e8f0', tebal: 0.4 });
        tulisDi(pen, h.status === 'libur' ? 'libur' : '–', { x: xx, y: y0 + 12, w, h: tHead - 12 }, 'tengah', 5.5, { warna: '#64748b' });
        return;
      }
      let cx = xx;
      for (const c of kolomJam(h)) {
        pen.persegi(cx, y0 + 12, unit, tHead - 12, { isi: '#f1f5f9', garis: '#e2e8f0', tebal: 0.4 });
        tulisDi(pen, c.label, { x: cx, y: y0 + 12, w: unit, h: tHead - 12 }, 'tengah', 6, { tebal: true, warna: '#64748b', pad: 0.5 });
        cx += unit;
      }
    });

    // isi
    let grupLalu = '';
    bagian.forEach((b, bi) => {
      const y = y0 + tHead + bi * tBaris;
      if (b.grup && grupLalu && b.grup !== grupLalu) pen.garis(m, y, xAkhir, y, { warna: '#94a3b8', tebal: 1 });
      grupLalu = b.grup || grupLalu;
      pen.persegi(m, y, wLabel, tBaris, { isi: '#f8fafc', garis: '#e2e8f0', tebal: 0.4 });
      tulisDi(pen, b.label, { x: m, y, w: wLabel, h: tBaris }, 'kiriAtas', 6.5, { tebal: true, warna: '#334155', pad: 2, min: 4 });
      b.hari.forEach((h, hi) => {
        const xx = hx[hi] as number;
        const w = bobot(mt.hari[hi] as HariP) * unit;
        if (h.status === 'tidakAktif' && h.alasan) {
          const wa = warnaAlasan(h.alasan.kode);
          pen.persegi(xx, y, w, tBaris, { isi: wa.bg, garis: '#ffffff', tebal: 0.4 });
          tulisDi(pen, h.alasan.kode, { x: xx, y, w, h: tBaris }, 'tengah', 6.5, { tebal: true, warna: wa.fg });
          return;
        }
        if (h.status !== 'normal') {
          pen.persegi(xx, y, w, tBaris, { isi: '#f1f5f9', garis: '#e2e8f0', tebal: 0.4 });
          return;
        }
        // posisi tiap kolom skema hari itu
        const kolom: { c: (typeof h.kolom)[number]; x: number; w: number }[] = [];
        let cx = xx;
        for (const c of kolomJam(h)) {
          kolom.push({ c, x: cx, w: unit });
          pen.persegi(cx, y, unit, tBaris, { isi: '#ffffff', garis: '#e2e8f0', tebal: 0.4 });
          cx += unit;
        }
        for (const e of h.elemen) {
          if (e.jenis === 'nonKbm') {
            const kk = kolom.find((q) => q.c.tipe === 'nonKbm');
            if (!kk) continue;
            pen.persegi(kk.x, y, kk.w, tBaris, { isi: '#e2e8f0', garis: '#ffffff', tebal: 0.4 });
            tulisDi(pen, e.kode, { x: kk.x, y, w: kk.w, h: tBaris }, 'tengah', huruf, { warna: '#475569', min: 3 });
          } else if (e.jenis === 'blok') {
            // lebar kotak = kolom dari jam a hingga jam b
            const dari = kolom.findIndex((q) => q.c.tipe === 'kbm' && q.c.nomor === e.a);
            const sampai = kolom.findIndex((q) => q.c.tipe === 'kbm' && q.c.nomor === e.b);
            if (dari < 0 || sampai < dari) continue;
            const px = (kolom[dari] as { x: number }).x;
            const lebar = kolom.slice(dari, sampai + 1).reduce((a, q) => a + q.w, 0);
            const it = e.item[0] as ItemP;
            const wm = warnaMapel(it.mapel.kode);
            pen.persegi(px, y, lebar, tBaris, { isi: wm.bg, garis: '#ffffff', tebal: 0.4 });
            pen.persegi(px, y, 1, tBaris, { isi: wm.garis });
            const baris = barisKotak(mode, it, e.item.length > 1).filter((t) => t !== '');
            const lh = huruf * 1.02;
            const total = baris.length * lh;
            baris.forEach((t, i) => tulisDi(pen, t, { x: px + 1, y: y + (tBaris - total) / 2 + i * lh, w: lebar - 1, h: lh }, 'tengah', huruf, { tebal: i === 0, warna: '#0f172a', pad: 0.5, min: 2.6 }));
          }
        }
      });
    });
    pen.teks(`${jumlah > 1 ? `Halaman ${hal + 1} dari ${jumlah} · ` : ''}penjelasan kode ada di halaman berikutnya`, m, kertas.tinggi - m + 6, { ukuran: 6.5, warna: '#64748b' });
    if (diperbarui) pen.teks(`Jadwal diperbarui ${diperbarui} WIB`, kertas.lebar - m, kertas.tinggi - m + 6, { ukuran: 6.5, rata: 'kanan', warna: '#64748b' });
  }

  // penjelasan kode
  pen.halamanBaru();
  halamanKodePdf(pen, p, mode, tanggal, diperbarui, denah);
}

type Entri = { kode: string; teks: string; tanda?: TandaRuang };
interface Bagian {
  judul: string;
  entri: Entri[];
  /** keterangan penanda jenis ruang di bawah daftar (bagian Ruang) */
  tanda?: TandaRuang[];
}
/** Satu kelompok lajur, dipisah garis tegas dari kelompok lain (mis. Guru | Ruang + Mapel). */
type Kelompok = Bagian[];

const CELAH_LAJUR = 8;
const CELAH_KELOMPOK = 14;
const lebarTanda = (t: TandaRuang, f: number): number => lebarTeks(t.huruf, f * 0.78, true) + f * 0.7;
const tinggiJudul = (lh: number): number => lh + 4;
const tinggiTanda = (b: Bagian, lh: number): number => (b.tanda?.length ? 3 + b.tanda.length * lh : 0);
/** Jarak sebelum bagian kedua dan seterusnya dalam satu lajur. */
const JEDA_BAGIAN = 7;

/** Lebar kolom kode (termasuk penanda ruang) satu kelompok. */
function lebarKode(k: Kelompok, f: number): number {
  let w = 0;
  for (const b of k) for (const e of b.entri) w = Math.max(w, lebarTeks(e.kode, f, true) + (e.tanda ? lebarTanda(e.tanda, f) + 2 : 0));
  return w + f * 0.9;
}

/** Lebar alami satu lajur: kode + teks terpanjang, dibatasi agar nama yang sangat panjang dibungkus. */
function lebarAlami(k: Kelompok, f: number): number {
  const wKode = lebarKode(k, f);
  let w = 0;
  for (const b of k) {
    w = Math.max(w, lebarTeks(b.judul.toUpperCase(), f * 0.95, true) - wKode);
    for (const e of b.entri) w = Math.max(w, lebarTeks(e.teks, f));
    for (const t of b.tanda ?? []) w = Math.max(w, lebarTanda(t, f) + 2 + lebarTeks(`= ${t.nama}`, f * 0.92) - wKode);
  }
  return wKode + Math.min(w, f * 22) + 1;
}

type Butir = { judul: string } | { entri: Entri } | { tanda: TandaRuang };

/**
 * Menata kelompok ke lajur-lajur: lajur ke-l selebar `lebar(l)` dan setinggi `tinggi(l)`. Entri tidak dipotong antar lajur,
 * judul tidak terpisah dari entri pertamanya. `gambar` dipanggil untuk tiap butir beserta lajur dan posisi y-nya;
 * tanpa `gambar` hanya menghitung jumlah lajur.
 */
function alirkan(k: Kelompok, lebar: (l: number) => number, wKode: number, f: number, tinggi: (l: number) => number, gambar?: (lajur: number, y: number, butir: Butir) => void): number {
  const lh = f * 1.32;
  let lajur = 0;
  let y = 0;
  const muat = (t: number): boolean => {
    if (y > 0 && y + t > tinggi(lajur)) {
      lajur++;
      y = 0;
      return true;
    }
    return false;
  };
  const tEntri = (e: Entri): number => Math.max(1, bungkus(e.teks, lebar(lajur) - wKode, f).length) * lh;
  for (const b of k) {
    if (!b.entri.length) continue;
    if (y > 0) y += JEDA_BAGIAN;
    muat(tinggiJudul(lh) + lh);
    gambar?.(lajur, y, { judul: b.judul });
    y += tinggiJudul(lh);
    for (const e of b.entri) {
      muat(tEntri(e));
      gambar?.(lajur, y, { entri: e });
      y += tEntri(e);
    }
    if (b.tanda?.length) {
      muat(tinggiTanda(b, lh));
      y += 3;
      for (const t of b.tanda) {
        gambar?.(lajur, y, { tanda: t });
        y += lh;
      }
    }
  }
  return lajur + 1;
}

/**
 * Halaman penjelasan kode, satu halaman penuh: daftar guru paling kiri, lalu lajur ruang (dengan penanda jenis) yang
 * bersambung ke mapel/kegiatan dan alasan kelas tidak belajar; denah sekolah di kanan atas sebesar mungkin, dan sambungan
 * daftar mengisi ruang di bawah denah. Kelompok dipisah garis tegas. Ukuran huruf dicari agar semua muat.
 */
export function halamanKodePdf(pen: PenulisPdf, p: Proyek, mode: ModeP, tanggal: string, diperbarui?: string, denah?: Uint8Array): void {
  const m = 22;
  const lebarIsi = pen.lebar - 2 * m;
  const kode = kodeRekap(p, tanggal);
  const cara: Record<ModeP, string> = { rombel: 'kode mapel, kode guru, kode ruang', guru: 'kelas, kode mapel, kode ruang', ruang: 'kelas, kode mapel, kode guru' };
  const kop = kopBawaan(pen, m, m, lebarIsi, 'Penjelasan kode', rentangPekan(p, tanggal), [], 0.85);
  const kalimat = [
    `Isi tiap kotak jadwal dari atas: ${cara[mode]}.`,
    kode.paralel ? 'Tanda + pada kode mapel = ada kelompok paralel (mis. pendidikan agama).' : '',
    kode.gabung ? 'Jam berurutan dengan guru dan mapel yang sama digabung.' : '',
    'Kolom istirahat tidak ditampilkan.',
  ].filter(Boolean).join(' ');
  const fCara = 7.5;
  const barisCara = bungkus(kalimat, lebarIsi, fCara);
  barisCara.forEach((t, i) => pen.teks(t, m, m + kop + 11 + i * fCara * 1.3, { ukuran: fCara, warna: '#334155' }));
  const yMulai = m + kop + 11 + barisCara.length * fCara * 1.3 + 3;
  const yAkhir = pen.tinggi - m - 2;
  const tinggi = yAkhir - yMulai;

  const petaRuang = petaRuangKode(p.master.ruang);
  const jenisAda = new Set<Ruang['jenis']>();
  const ruang: Bagian = {
    judul: 'Ruang',
    entri: kode.ruang.map(([k, n]) => {
      const r = petaRuang.get(k.trim().toUpperCase());
      if (r) jenisAda.add(r.jenis);
      return { kode: k, teks: n || k, tanda: r ? TANDA_JENIS_RUANG[r.jenis] : undefined };
    }),
  };
  ruang.tanda = URUT_JENIS_RUANG.filter((j) => jenisAda.has(j)).map((j) => TANDA_JENIS_RUANG[j]);
  const ada = (k: Kelompok): Kelompok => k.filter((b) => b.entri.length);
  const guru: Kelompok = ada([{ judul: 'Guru', entri: kode.guru.map(([k, n]) => ({ kode: k, teks: n })) }]);
  // aliran kedua: ruang lalu mapel lalu alasan; lajur pertamanya di kiri (setinggi halaman), lanjutannya di bawah denah
  const aliran: Kelompok = ada([
    ruang,
    { judul: 'Mapel dan kegiatan', entri: kode.mapel.map(([k, n]) => ({ kode: k, teks: n })) },
    { judul: 'Kelas tidak belajar di sekolah', entri: kode.alasan.map(([k, n]) => ({ kode: k, teks: n })) },
  ]);

  interface Rencana {
    f: number;
    wGuru: number;
    lajurGuru: number;
    wAliran: number;
    /** lebar panel kanan: denah di atas, sambungan aliran di bawahnya */
    wKanan: number;
    hDenah: number;
    /** jumlah lajur sambungan di bawah denah */
    lajurBawah: number;
    skor: number;
  }
  const rencanaPada = (f: number): Rencana | null => {
    const lh = f * 1.32;
    const wGuru = guru.length ? lebarAlami(guru, f) : 0;
    const kGuru = guru.length ? lebarKode(guru, f) : 0;
    const lajurGuru = guru.length ? alirkan(guru, () => wGuru, kGuru, f, () => tinggi) : 0;
    const wAliran = aliran.length ? lebarAlami(aliran, f) : 0;
    const kAliran = aliran.length ? lebarKode(aliran, f) : 0;
    const wKiri = (guru.length ? lajurGuru * wGuru + (lajurGuru - 1) * CELAH_LAJUR + CELAH_KELOMPOK : 0) + (aliran.length ? wAliran + CELAH_KELOMPOK : 0);
    const wKanan = lebarIsi - wKiri;
    if (wKanan < lebarIsi * 0.25) return null;
    if (!denah) {
      // tanpa denah: aliran memakai lajur-lajur setinggi halaman di kanan
      const maks = 1 + Math.floor((wKanan + CELAH_LAJUR) / (wAliran + CELAH_LAJUR));
      const n = alirkan(aliran, () => wAliran, kAliran, f, () => tinggi);
      return n <= maks ? { f, wGuru, lajurGuru, wAliran, wKanan, hDenah: 0, lajurBawah: n - 1, skor: f } : null;
    }
    const maksBawah = Math.max(1, Math.floor((wKanan + CELAH_LAJUR) / (wAliran + CELAH_LAJUR)));
    // tinggi blok bawah sekecil mungkin agar denah sebesar mungkin
    let hBawah = tinggiJudul(lh) + lh * 2;
    while (hBawah <= tinggi * 0.55 && alirkan(aliran, () => wAliran, kAliran, f, (l) => (l === 0 ? tinggi : hBawah)) > 1 + maksBawah) hBawah += lh;
    if (hBawah > tinggi * 0.55) return null;
    const lajurBawah = alirkan(aliran, () => wAliran, kAliran, f, (l) => (l === 0 ? tinggi : hBawah)) - 1;
    const hDenah = Math.min(tinggi - (lajurBawah > 0 ? hBawah + 10 : 0), wKanan / RASIO_DENAH);
    // skor: denah sebesar mungkin dan huruf sebesar mungkin; huruf di bawah 5,6 pt dihindari
    const skor = (hDenah * hDenah * RASIO_DENAH) / (lebarIsi * tinggi) + 0.06 * f - (f < 5.6 ? 0.3 : 0);
    return { f, wGuru, lajurGuru, wAliran, wKanan, hDenah, lajurBawah, skor };
  };
  let rencana: Rencana | null = null;
  for (let f = 7.6; f >= 4.6; f -= 0.2) {
    const r = rencanaPada(f);
    if (r && (!rencana || r.skor > rencana.skor)) rencana = r;
  }
  // data sangat banyak sehingga tidak muat: huruf terkecil, sisa lajur berlanjut ke halaman berikutnya
  const f = rencana?.f ?? 4.6;
  const lh = f * 1.32;
  let wGuru = rencana?.wGuru ?? (guru.length ? lebarAlami(guru, f) : 0);
  const lajurGuru = rencana?.lajurGuru ?? 1;
  let wAliran = rencana?.wAliran ?? (aliran.length ? lebarAlami(aliran, f) : 0);
  let wKanan = rencana?.wKanan ?? lebarIsi * 0.3;
  const hDenah = denah ? (rencana?.hDenah ?? Math.min(tinggi * 0.6, wKanan / RASIO_DENAH)) : 0;
  const lajurBawah = rencana?.lajurBawah ?? 1;
  // panel kanan cukup selebar yang dipakai (denah atau sambungan daftar); sisa lebar dibagi ke lajur kiri agar tanpa celah
  if (rencana) {
    const butuhBawah = lajurBawah > 0 ? lajurBawah * wAliran + (lajurBawah - 1) * CELAH_LAJUR : 0;
    const butuh = Math.max(hDenah * RASIO_DENAH, butuhBawah);
    const sisa = wKanan - butuh;
    const nKiri = (guru.length ? lajurGuru : 0) + (aliran.length ? 1 : 0);
    if (sisa > 0 && nKiri) {
      wGuru += sisa / nKiri;
      wAliran += sisa / nKiri;
      wKanan = butuh;
    }
  }
  const kGuru = guru.length ? lebarKode(guru, f) : 0;
  const kAliran = aliran.length ? lebarKode(aliran, f) : 0;
  const xKanan = m + lebarIsi - wKanan;
  const yBawah = yMulai + (denah ? hDenah + 10 : 0);
  const wBawah = lajurBawah > 0 ? (wKanan - (lajurBawah - 1) * CELAH_LAJUR) / lajurBawah : wAliran;

  if (denah) {
    const wDenah = hDenah * RASIO_DENAH;
    const xd = xKanan + (wKanan - wDenah) / 2;
    pen.daftarkanJpeg('Denah', denah);
    pen.gambar('Denah', xd, yMulai, wDenah, hDenah);
    pen.persegi(xd, yMulai, wDenah, hDenah, { garis: '#cbd5e1', tebal: 0.5 });
  }

  const garisPisah = (x: number): void => pen.garis(x, yMulai, x, yAkhir, { warna: '#64748b', tebal: 1 });
  const tulisButir = (x: number, yy: number, w: number, wKode: number, butir: Butir): void => {
    if ('judul' in butir) {
      pen.teks(butir.judul.toUpperCase(), x, yy + f, { ukuran: f * 0.95, tebal: true, warna: '#1e3a8a' });
      pen.garis(x, yy + f + 2, x + w, yy + f + 2, { warna: '#1e3a8a', tebal: 0.7 });
    } else if ('entri' in butir) {
      const e = butir.entri;
      pen.teks(e.kode, x, yy + f, { ukuran: f, tebal: true });
      if (e.tanda) gambarTanda(pen, e.tanda, x + lebarTeks(e.kode, f, true) + 2, yy, f);
      bungkus(e.teks, w - wKode, f).forEach((s, j) => pen.teks(s, x + wKode, yy + f + j * lh, { ukuran: f, warna: '#1e293b' }));
    } else {
      gambarTanda(pen, butir.tanda, x, yy, f);
      pen.teks(`= ${butir.tanda.nama}`, x + lebarTanda(butir.tanda, f) + 2, yy + f, { ukuran: f * 0.92, warna: '#475569' });
    }
  };
  // lajur yang tidak muat di halaman pertama (hanya bila data sangat banyak) pindah ke halaman lanjutan, lajur setinggi halaman
  let halamanLanjut = -1;
  const lanjut = (): void => {
    pen.halamanBaru();
    kopBawaan(pen, m, m, lebarIsi, 'Penjelasan kode (lanjutan)', rentangPekan(p, tanggal), [], 0.85);
  };

  // 1) Guru paling kiri
  let x = m;
  if (guru.length) {
    alirkan(guru, () => wGuru, kGuru, f, () => tinggi, (l, y, b) => tulisButir(m + l * (wGuru + CELAH_LAJUR), yMulai + y, wGuru, kGuru, b));
    x = m + lajurGuru * wGuru + (lajurGuru - 1) * CELAH_LAJUR + CELAH_KELOMPOK;
  }
  // 2) Ruang (lalu mapel) di lajur berikutnya, dipisah garis; sambungannya di bawah denah
  if (aliran.length) {
    if (guru.length) garisPisah(x - CELAH_KELOMPOK / 2);
    const xAliran = x;
    const lebar = (l: number): number => (l === 0 ? wAliran : wBawah);
    const tinggiL = (l: number): number => (l === 0 ? tinggi : l <= lajurBawah ? yAkhir - yBawah : tinggi);
    alirkan(aliran, lebar, kAliran, f, tinggiL, (l, y, b) => {
      if (l === 0) return tulisButir(xAliran, yMulai + y, wAliran, kAliran, b);
      if (l <= lajurBawah) return tulisButir(xKanan + (l - 1) * (wBawah + CELAH_LAJUR), yBawah + y, wBawah, kAliran, b);
      // luapan
      const ke = l - lajurBawah - 1;
      const per = Math.max(1, Math.floor((lebarIsi + CELAH_LAJUR) / (wBawah + CELAH_LAJUR)));
      const hal = Math.floor(ke / per);
      while (halamanLanjut < hal) {
        lanjut();
        halamanLanjut++;
      }
      tulisButir(m + (ke % per) * (wBawah + CELAH_LAJUR), yMulai + y, wBawah, kAliran, b);
    });
    garisPisah(xKanan - CELAH_KELOMPOK / 2);
  }
  if (diperbarui) pen.teks(`Jadwal diperbarui ${diperbarui} WIB`, pen.lebar - m, pen.tinggi - m + 6, { ukuran: 6.5, rata: 'kanan', warna: '#64748b' });
}

/** Penanda jenis ruang: kotak kecil berwarna berisi huruf singkat. */
function gambarTanda(pen: PenulisPdf, t: TandaRuang, x: number, y: number, f: number): void {
  const w = lebarTanda(t, f);
  pen.persegiBulat(x, y + f * 0.12, w, f * 1.08, f * 0.25, { isi: t.bg });
  pen.teks(t.huruf, x + w / 2, y + f * 0.92, { ukuran: f * 0.78, tebal: true, warna: t.fg, rata: 'tengah' });
}
