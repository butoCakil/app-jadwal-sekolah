// Rekap satu pekan semua kelas (atau guru/ruang) dalam satu halaman landscape, ditambah halaman penjelasan kode.

import { campurPutih, warnaTeks, warnaUntukKelas } from '../../model/warnaKelas';
import type { Proyek, Ruang } from '../../model/tipe';
import { warnaMapel } from '../../ui/util';
import { barHari, barisKotak } from '../kotak';
import { matriksP, type HariP, type ItemP, type ModeP } from '../tampil';
import { denahEfektif } from '../../model/denah';
import { PenulisPdf, lebarTeks } from './penulis';
import { TANDA_JENIS_RUANG, URUT_JENIS_RUANG, petaRuangKode, type TandaRuang } from '../../model/tandaRuang';
import { JUDUL_MODE, KERTAS, bungkus, kodeRekap, kopBawaan, tulisDi, type UkuranKertas } from './umum';

/** Tinggi baris dan huruf kotak (poin): tiga baris kode per kotak, jadi huruf kecil seperti rekap cetak sebelumnya. */
const UKURAN: Record<UkuranKertas, { tinggi: number; huruf: number }> = { A4: { tinggi: 15.75, huruf: 4.5 }, F4: { tinggi: 16.5, huruf: 4.9 } };

/** Kolom jam (pembiasaan dan pelajaran) satu hari, tanpa kolom istirahat. */
function kolomJam(h: HariP): HariP['kolom'][number][] {
  return h.kolom.filter((c) => c.tipe !== 'istirahat');
}

/** `kode` = sambung halaman penjelasan kode (+ denah bila ada) setelah rekap. */
export function rekapPdf(pen: PenulisPdf, p: Proyek, mode: ModeP, tanggal: string, ukuran: UkuranKertas, diperbarui?: string, denah?: Uint8Array, lewati?: ReadonlySet<string>, kode = true): void {
  const kertas = KERTAS[ukuran];
  const { tinggi: tDasar, huruf: hurufDasar } = UKURAN[ukuran];
  const m = 22;
  const lebarIsi = kertas.lebar - 2 * m;
  const mt = matriksP(p, tanggal, mode);
  const ids = lewati?.size ? mt.baris.filter((b) => !lewati.has(b.id)) : mt.baris;
  const kegiatan = [...new Set(mt.hari.map((h) => h.kegiatan?.nama).filter((x): x is string => !!x))];
  const tKop = 30;
  const tHead = 26;
  const tKaki = 12;
  const ruangBaris = kertas.tinggi - 2 * m - tKop - tHead - tKaki;
  const perHalaman = Math.max(1, Math.floor(ruangBaris / tDasar));
  const jumlah = Math.max(1, Math.ceil(ids.length / perHalaman));
  const rata = Math.ceil(ids.length / jumlah);
  // baris direnggangkan agar tabel mengisi satu lembar penuh (paling banyak 1,8 kali), huruf ikut sedikit membesar
  const tBaris = Math.max(tDasar, Math.min(tDasar * 1.8, ruangBaris / Math.max(1, rata)));
  const huruf = hurufDasar * Math.min(1.3, tBaris / tDasar);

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
    kopBawaan(pen, m, m, lebarIsi, `Rekap semua ${JUDUL_MODE[mode].toLowerCase()}`, kegiatan, 0.85);
    const y0 = m + tKop;
    // kepala
    pen.persegi(m, y0, wLabel, tHead, { isi: '#f1f5f9', garis: '#e2e8f0', tebal: 0.4 });
    tulisDi(pen, JUDUL_MODE[mode], { x: m, y: y0, w: wLabel, h: tHead }, 'tengah', 6.5, { tebal: true, warna: '#64748b' });
    mt.hari.forEach((h, hi) => {
      const xx = hx[hi] as number;
      const w = bobot(h) * unit;
      pen.persegi(xx, y0, w, 12, { isi: h.warna ?? '#64748b', garis: '#ffffff', tebal: 0.4 });
      tulisDi(pen, h.hari, { x: xx, y: y0, w, h: 12 }, 'tengah', 7, { tebal: true, warna: '#ffffff' });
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
      const wk = mode === 'rombel' ? warnaUntukKelas(p, b.id) : undefined;
      let warnaLabel = '#334155';
      if (wk?.gaya === 'penuh') {
        pen.persegi(m, y, wLabel, tBaris, { isi: wk.warna, garis: '#ffffff', tebal: 0.4 });
        warnaLabel = warnaTeks(wk.warna);
      } else if (wk?.gaya === 'gradasi') {
        const n = 16;
        for (let i = 0; i < n; i++) pen.persegi(m + (i * wLabel) / n, y, wLabel / n + 0.3, tBaris, { isi: campurPutih(wk.warna, 0.12 + (0.43 * i) / (n - 1)) });
      } else if (wk) pen.persegi(m, y, 3, tBaris, { isi: wk.warna });
      tulisDi(pen, b.label, { x: m + (wk?.gaya === 'palet' ? 3 : 0), y, w: wLabel, h: tBaris }, 'kiriAtas', 6.5, { tebal: true, warna: warnaLabel, pad: 2, min: 4 });
      b.hari.forEach((h, hi) => {
        const xx = hx[hi] as number;
        const w = bobot(mt.hari[hi] as HariP) * unit;
        const bar = barHari(h);
        if (bar) {
          pen.persegi(xx, y, w, tBaris, { isi: bar.bg, garis: '#ffffff', tebal: 0.4 });
          tulisDi(pen, bar.teks, { x: xx, y, w, h: tBaris }, 'tengah', 6.5, { tebal: true, warna: bar.fg });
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
    const kaki = [jumlah > 1 ? `Halaman ${hal + 1} dari ${jumlah}` : '', kode && hal === jumlah - 1 ? 'penjelasan kode ada di halaman berikutnya' : ''].filter(Boolean).join(' · ');
    if (kaki) pen.teks(kaki, m, kertas.tinggi - m + 6, { ukuran: 6.5, warna: '#64748b' });
    if (diperbarui) pen.teks(`Jadwal diperbarui ${diperbarui} WIB`, kertas.lebar - m, kertas.tinggi - m + 6, { ukuran: 6.5, rata: 'kanan', warna: '#64748b' });
  }

  if (!kode) return;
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
    if (b.judul) {
      if (y > 0) y += JEDA_BAGIAN;
      muat(tinggiJudul(lh) + lh);
      gambar?.(lajur, y, { judul: b.judul });
      y += tinggiJudul(lh);
    }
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
 * Halaman penjelasan kode, satu halaman penuh. Dibaca dari kiri: Guru, lalu Mapel dan kegiatan (disusul kelas tidak belajar),
 * lalu di kanan denah sekolah sebesar mungkin dengan daftar Ruang (dan penanda jenisnya) tepat di bawah denah.
 * Kelompok dipisah garis tegas. Ukuran huruf dan besar denah dicari agar semua muat.
 */
export function halamanKodePdf(pen: PenulisPdf, p: Proyek, mode: ModeP, tanggal: string, diperbarui?: string, denah?: Uint8Array): void {
  const rasioDenah = denahEfektif(p).rasio;
  const m = 22;
  const lebarIsi = pen.lebar - 2 * m;
  const kode = kodeRekap(p, tanggal);
  const cara: Record<ModeP, string> = { rombel: 'kode mapel, kode guru, kode ruang', guru: 'kelas, kode mapel, kode ruang', ruang: 'kelas, kode mapel, kode guru' };
  const kop = kopBawaan(pen, m, m, lebarIsi, 'Penjelasan kode', [], 0.85);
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
  const entriRuang: Entri[] = kode.ruang.map(([k, n]) => {
    const r = petaRuang.get(k.trim().toUpperCase());
    if (r) jenisAda.add(r.jenis);
    return { kode: k, teks: n || k, tanda: r ? TANDA_JENIS_RUANG[r.jenis] : undefined };
  });
  const tandaAda = URUT_JENIS_RUANG.filter((j) => jenisAda.has(j)).map((j) => TANDA_JENIS_RUANG[j]);
  const ada = (k: Kelompok): Kelompok => k.filter((b) => b.entri.length);
  const kelompokKiri: Kelompok[] = [
    ada([{ judul: 'Guru', entri: kode.guru.map(([k, n]) => ({ kode: k, teks: n })) }]),
    ada([
      { judul: 'Mapel dan kegiatan', entri: kode.mapel.map(([k, n]) => ({ kode: k, teks: n })) },
      { judul: 'Kelas tidak belajar di sekolah', entri: kode.alasan.map(([k, n]) => ({ kode: k, teks: n })) },
    ]),
  ].filter((k) => k.length);
  // ruang: judul (dengan penjelasan penanda di kanannya) digambar sekali selebar blok, entri mengalir ke beberapa lajur seimbang
  const ruang: Kelompok = entriRuang.length ? [{ judul: '', entri: entriRuang }] : [];
  // tanpa denah: ruang menjadi kelompok ketiga di kiri, setinggi halaman
  if (!denah && ruang.length) kelompokKiri.push([{ judul: 'Ruang', entri: entriRuang, tanda: tandaAda }]);

  interface Kiri {
    k: Kelompok;
    w: number;
    wKode: number;
    lajur: number;
  }
  const lebarKiri = (t: Kiri): number => t.lajur * t.w + (t.lajur - 1) * CELAH_LAJUR;
  interface Rencana {
    f: number;
    kiri: Kiri[];
    wKanan: number;
    hDenah: number;
    lajurRuang: number;
    wRuang: number;
    /** tinggi satu lajur entri ruang (tanpa judul) */
    hLajurRuang: number;
    /** penjelasan penanda di baris tersendiri di bawah judul ruang (tidak muat di sebelah judul) */
    tandaBaris: boolean;
    skor: number;
    /** ruang ditumpuk di bawah mapel (bukan di bawah denah) */
    tumpuk?: boolean;
  }
  const lebarTandaSemua = (f: number): number => tandaAda.reduce((a, t) => a + lebarTanda(t, f) + 2 + lebarTeks(`= ${t.nama}`, f * 0.92) + 8, 0);
  // susunan kedua: ruang langsung di bawah mapel (lajur kiri), denah bisa setinggi halaman
  const kiriTumpuk: Kelompok[] | null = denah && ruang.length && kelompokKiri.length ? [...kelompokKiri.slice(0, -1), [...(kelompokKiri[kelompokKiri.length - 1] as Kelompok), { judul: 'Ruang', entri: entriRuang, tanda: tandaAda }]] : null;
  const rencanaPada = (f: number, tumpuk: boolean): Rencana | null => {
    const lh = f * 1.32;
    const kel = tumpuk && kiriTumpuk ? kiriTumpuk : kelompokKiri;
    const kiri = kel.map((k) => {
      const w = lebarAlami(k, f);
      const wKode = lebarKode(k, f);
      return { k, w, wKode, lajur: alirkan(k, () => w, wKode, f, () => tinggi) };
    });
    const wKanan = lebarIsi - kiri.reduce((a, t) => a + lebarKiri(t) + CELAH_KELOMPOK, 0);
    if (!denah) return wKanan >= -0.5 ? { f, kiri, wKanan: Math.max(0, wKanan), hDenah: 0, lajurRuang: 0, wRuang: 0, hLajurRuang: 0, tandaBaris: false, skor: f } : null;
    if (wKanan < lebarIsi * 0.3) return null;
    let lajurRuang = 0;
    let wRuang = 0;
    let hLajurRuang = 0;
    let tandaBaris = false;
    let hBlok = 0;
    if (ruang.length && !tumpuk) {
      wRuang = lebarAlami(ruang, f);
      const wKode = lebarKode(ruang, f);
      lajurRuang = Math.max(1, Math.floor((wKanan + CELAH_LAJUR) / (wRuang + CELAH_LAJUR)));
      // lajur seimbang: tinggi terkecil yang memuat semua entri dalam jumlah lajur itu
      hLajurRuang = Math.ceil(entriRuang.length / lajurRuang) * lh;
      while (alirkan(ruang, () => wRuang, wKode, f, () => hLajurRuang) > lajurRuang) hLajurRuang += lh;
      lajurRuang = alirkan(ruang, () => wRuang, wKode, f, () => hLajurRuang);
      tandaBaris = lebarTeks('RUANG', f * 0.95, true) + 12 + lebarTandaSemua(f) > wKanan;
      hBlok = tinggiJudul(lh) + (tandaBaris ? lh : 0) + hLajurRuang;
    }
    const hDenah = Math.min(tinggi - (hBlok ? hBlok + 10 : 0), wKanan / rasioDenah);
    if (hDenah < tinggi * 0.45) return null;
    // skor: denah sebesar mungkin dan huruf sebesar mungkin; huruf di bawah 5,6 pt dihindari
    const skor = (hDenah * hDenah * rasioDenah) / (lebarIsi * tinggi) + 0.06 * f - (f < 5.6 ? 0.3 : 0);
    return { f, kiri, wKanan, hDenah, lajurRuang, wRuang, hLajurRuang, tandaBaris, skor, tumpuk };
  };
  let rencana: Rencana | null = null;
  for (let f = 7.6; f >= 4.6; f -= 0.2) {
    for (const tumpuk of kiriTumpuk ? [false, true] : [false]) {
      const r = rencanaPada(f, tumpuk);
      if (r && (!rencana || r.skor > rencana.skor)) rencana = r;
    }
  }
  // data sangat banyak sehingga tidak muat: huruf terkecil, lajur yang tidak muat berlanjut ke halaman berikutnya
  const f = rencana?.f ?? 4.6;
  const lh = f * 1.32;
  const kiri = rencana?.kiri ?? kelompokKiri.map((k) => ({ k, w: lebarAlami(k, f), wKode: lebarKode(k, f), lajur: 1 }));
  let wKanan = rencana?.wKanan ?? (denah ? lebarIsi * 0.3 : 0);
  const hDenah = denah ? (rencana?.hDenah ?? Math.min(tinggi * 0.6, wKanan / rasioDenah)) : 0;
  const lajurRuang = rencana?.lajurRuang ?? 1;
  const hLajurRuang = rencana?.hLajurRuang ?? tinggi;
  const tandaBaris = rencana?.tandaBaris ?? true;
  // panel kanan cukup selebar denah atau daftar ruang; sisa lebar dibagi ke lajur kiri agar tanpa celah
  if (rencana && denah) {
    const butuhRuang = rencana.tumpuk ? 0 : lajurRuang * rencana.wRuang + (lajurRuang - 1) * CELAH_LAJUR;
    const butuh = Math.max(hDenah * rasioDenah, butuhRuang);
    const sisa = wKanan - butuh;
    const nKiri = kiri.reduce((a, t) => a + t.lajur, 0);
    if (sisa > 0 && nKiri) {
      for (const t of kiri) t.w += sisa / nKiri;
      wKanan = butuh;
    }
  } else if (rencana && !denah && wKanan > 0) {
    const nKiri = kiri.reduce((a, t) => a + t.lajur, 0);
    for (const t of kiri) t.w += wKanan / nKiri;
    wKanan = 0;
  }
  const xKanan = m + lebarIsi - wKanan;
  const wRuang = lajurRuang > 0 ? (wKanan - (lajurRuang - 1) * CELAH_LAJUR) / lajurRuang : 0;

  const garisPisah = (x: number): void => pen.garis(x, yMulai, x, yAkhir, { warna: '#64748b', tebal: 1 });
  const judul = (teks: string, x: number, y: number, w: number): void => {
    pen.teks(teks.toUpperCase(), x, y + f, { ukuran: f * 0.95, tebal: true, warna: '#1e3a8a' });
    pen.garis(x, y + f + 2, x + w, y + f + 2, { warna: '#1e3a8a', tebal: 0.7 });
  };
  const keteranganTanda = (x: number, y: number, xKananMaks?: number): void => {
    let cx = xKananMaks !== undefined ? xKananMaks - lebarTandaSemua(f) + 8 : x;
    for (const t of tandaAda) {
      gambarTanda(pen, t, cx, y, f);
      cx += lebarTanda(t, f) + 2;
      pen.teks(`= ${t.nama}`, cx, y + f, { ukuran: f * 0.92, warna: '#475569' });
      cx += lebarTeks(`= ${t.nama}`, f * 0.92) + 8;
    }
  };
  const tulisButir = (x: number, yy: number, w: number, wKode: number, butir: Butir): void => {
    if ('judul' in butir) judul(butir.judul, x, yy, w);
    else if ('entri' in butir) {
      const e = butir.entri;
      pen.teks(e.kode, x, yy + f, { ukuran: f, tebal: true });
      if (e.tanda) gambarTanda(pen, e.tanda, x + lebarTeks(e.kode, f, true) + 2, yy, f);
      bungkus(e.teks, w - wKode, f).forEach((s, j) => pen.teks(s, x + wKode, yy + f + j * lh, { ukuran: f, warna: '#1e293b' }));
    } else {
      gambarTanda(pen, butir.tanda, x, yy, f);
      pen.teks(`= ${butir.tanda.nama}`, x + lebarTanda(butir.tanda, f) + 2, yy + f, { ukuran: f * 0.92, warna: '#475569' });
    }
  };

  // kiri: Guru lalu Mapel (dan ruang bila tanpa denah); lajur yang melewati batas pindah ke halaman lanjutan
  let x = m;
  let halamanKe = 0;
  const batas = (): number => (halamanKe === 0 ? xKanan - (wKanan > 0 ? CELAH_KELOMPOK : 0) : m + lebarIsi) + 0.5;
  kiri.forEach((t, i) => {
    if (i > 0) garisPisah(x - CELAH_KELOMPOK / 2);
    let lajurKini = 0;
    let xl = x;
    alirkan(t.k, () => t.w, t.wKode, f, () => tinggi, (l, y, b) => {
      while (lajurKini < l) {
        lajurKini++;
        xl += t.w + CELAH_LAJUR;
        if (xl + t.w > batas()) {
          pen.halamanBaru();
          halamanKe++;
          kopBawaan(pen, m, m, lebarIsi, 'Penjelasan kode (lanjutan)', [], 0.85);
          xl = m;
        }
      }
      tulisButir(xl, yMulai + y, t.w, t.wKode, b);
    });
    x = xl + t.w + CELAH_KELOMPOK;
  });

  // kanan: denah, lalu daftar ruang tepat di bawahnya (hanya di halaman pertama)
  if (denah && wKanan > 0 && halamanKe === 0) {
    if (kiri.length) garisPisah(xKanan - CELAH_KELOMPOK / 2);
    const wDenah = hDenah * rasioDenah;
    const xd = xKanan + (wKanan - wDenah) / 2;
    pen.daftarkanJpeg('Denah', denah);
    pen.gambar('Denah', xd, yMulai, wDenah, hDenah);
    pen.persegi(xd, yMulai, wDenah, hDenah, { garis: '#cbd5e1', tebal: 0.5 });
    if (ruang.length && !rencana?.tumpuk) {
      // blok ruang menempel ke bawah halaman agar sisa ruang kosong ada di antara denah dan daftar, bukan di bawah
      const hBlok = tinggiJudul(lh) + (tandaBaris ? lh : 0) + hLajurRuang;
      const yJudul = Math.max(yMulai + hDenah + 10, yAkhir - hBlok);
      judul('Ruang', xKanan, yJudul, wKanan);
      if (tandaAda.length) {
        if (tandaBaris) keteranganTanda(xKanan, yJudul + tinggiJudul(lh));
        else keteranganTanda(xKanan, yJudul - 0.5, xKanan + wKanan);
      }
      const yIsi = yJudul + tinggiJudul(lh) + (tandaBaris ? lh : 0);
      const wKode = lebarKode(ruang, f);
      alirkan(ruang, () => wRuang, wKode, f, () => hLajurRuang, (l, y, b) => tulisButir(xKanan + l * (wRuang + CELAH_LAJUR), yIsi + y, wRuang, wKode, b));
    }
  }
  if (diperbarui) pen.teks(`Jadwal diperbarui ${diperbarui} WIB`, pen.lebar - m, pen.tinggi - m + 6, { ukuran: 6.5, rata: 'kanan', warna: '#64748b' });
}

/** Penanda jenis ruang: kotak kecil berwarna berisi huruf singkat. */
function gambarTanda(pen: PenulisPdf, t: TandaRuang, x: number, y: number, f: number): void {
  const w = lebarTanda(t, f);
  pen.persegiBulat(x, y + f * 0.12, w, f * 1.08, f * 0.25, { isi: t.bg });
  pen.teks(t.huruf, x + w / 2, y + f * 0.92, { ukuran: f * 0.78, tebal: true, warna: t.fg, rata: 'tengah' });
}
