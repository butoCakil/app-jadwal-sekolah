/**
 * Susunan satu pekan untuk satu kelas/guru/ruang dalam bentuk netral (tanpa HTML), dipakai cetak PDF gaya bawaan dan gaya aSc.
 * Baris/kolom disusun menurut urutan pelajaran supaya istirahat sejajar untuk semua hari (sama dengan tabel Per pekan):
 * pagi (pembiasaan) bila ada hari yang memakainya, lalu pelajaran 1..n, dengan istirahat di antaranya.
 */
import type { Proyek } from '../model/tipe';
import { jadwalPekanP, type HariP, type ItemP, type ModeP } from './tampil';

export interface BarisLembar {
  t: 'pagi' | 'jam' | 'ist';
  /** nomor pelajaran (jam), atau nomor jam setelah istirahat jatuh (ist); 0 = pagi */
  n: number;
}

export type IsiSel =
  | { jenis: 'blok'; item: ItemP[]; mulai: string; selesai: string }
  | { jenis: 'kosong' }
  | { jenis: 'pagi'; kode: string; nama: string }
  | { jenis: 'ist'; nama: string };

/** Satu kotak: hari ke-`hari`, baris `r1`..`r2` (inklusif). */
export interface SelLembar {
  hari: number;
  r1: number;
  r2: number;
  isi: IsiSel;
}

export interface Lembar {
  senin: string;
  hari: HariP[];
  baris: BarisLembar[];
  sel: SelLembar[];
  /** nomor poster menurut skema tiap hari: per hari, indeks baris -> label (pembiasaan dan pelajaran) */
  nomorPoster: Map<number, string>[];
  /** label kepala bersama (tanpa memperhatikan skema tiap hari): urutan 1, 2, 3, ... hanya untuk baris pagi dan pelajaran */
  labelBersama: (string | null)[];
  /** per hari: indeks baris -> rentang waktu "07.00-07.45" menurut skema hari itu */
  waktu: Map<number, string>[];
  /** per hari: indeks baris yang diikuti istirahat hari itu padahal tidak ada kolom istirahat di sana (mode 'acuan', dan semua istirahat pada mode 'garis') */
  istSendiri: Set<number>[];
}

/**
 * `istirahat`: 'gabungan' = satu baris istirahat untuk setiap posisi istirahat yang dipakai hari mana pun (istirahat tiap hari sejajar);
 * 'acuan' = hanya posisi istirahat pola hari yang paling umum pada pekan itu (seperti aSc timetable: satu pola kolom per halaman);
 * istirahat hari yang berbeda dicatat di `istSendiri` (indeks baris sebelum istirahat);
 * 'garis' = tanpa baris/kolom istirahat sama sekali: semua istirahat (hari mana pun) hanya dicatat di `istSendiri` (tidak digambar),
 * sehingga nomor jam tetap berurutan dan tidak ada kolom yang terpakai untuk istirahat.
 * Pada mode 'garis', kotak bersebelahan dengan kelas/mapel/guru/ruang sama digabung menjadi satu (istirahat tidak lagi memotongnya).
 * `rapat`: hari tanpa pembiasaan (mis. skema 10 jam) dimulai dari kolom pertama, tidak menyisakan kolom pembiasaan yang kosong;
 * pelajaran dan garis istirahat hari itu ikut maju satu kolom, sehingga nomor kepala kolom = urutan jam pada hari itu sendiri.
 */
export function susunLembar(p: Proyek, tanggal: string, mode: ModeP, id: string, o: { istirahat?: 'gabungan' | 'acuan' | 'garis'; rapat?: boolean } = {}): Lembar {
  const pk = jadwalPekanP(p, tanggal, mode, id);
  const hari = pk.hari;
  const adaPagi = hari.some((h) => h.elemen.some((e) => e.jenis === 'nonKbm'));
  const maks = Math.max(0, ...hari.flatMap((h) => h.elemen.map((e) => (e.jenis === 'blok' || e.jenis === 'kosong' ? e.b : 0))));
  const tandaIst = (h: HariP): string => h.elemen.flatMap((e) => (e.jenis === 'istirahat' ? [e.setelah] : [])).join(',');
  let istSetelah = new Set(hari.flatMap((h) => h.elemen.flatMap((e) => (e.jenis === 'istirahat' ? [e.setelah] : []))));
  if (o.istirahat === 'acuan') {
    const hitung = new Map<string, number>();
    for (const h of hari) if (h.status === 'normal') hitung.set(tandaIst(h), (hitung.get(tandaIst(h)) ?? 0) + 1);
    const acuan = [...hitung.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (acuan !== undefined) istSetelah = new Set(acuan === '' ? [] : acuan.split(',').map(Number));
  }
  if (o.istirahat === 'garis') istSetelah = new Set();
  const baris: BarisLembar[] = [];
  if (adaPagi) baris.push({ t: 'pagi', n: 0 });
  if (istSetelah.has(0)) baris.push({ t: 'ist', n: 0 });
  for (let n = 1; n <= maks; n++) {
    baris.push({ t: 'jam', n });
    if (istSetelah.has(n)) baris.push({ t: 'ist', n });
  }
  const idx = (t: BarisLembar['t'], n: number) => baris.findIndex((r) => r.t === t && r.n === n);

  const sel: SelLembar[] = [];
  const nomorPoster: Map<number, string>[] = [];
  const waktu: Map<number, string>[] = [];
  const istSendiri: Set<number>[] = [];
  hari.forEach((h, hi) => {
    const nomor = new Map<number, string>();
    nomorPoster.push(nomor);
    const wk = new Map<number, string>();
    waktu.push(wk);
    const sendiri = new Set<number>();
    istSendiri.push(sendiri);
    if (h.status !== 'normal') return;
    // hari tanpa pembiasaan pada pekan yang punya hari berpembiasaan: geser satu baris ke atas (kolom ke kiri) bila `rapat`
    const geser = o.rapat && adaPagi && !h.elemen.some((e) => e.jenis === 'nonKbm') ? 1 : 0;
    const rj = (n: number): number => {
      const r = idx('jam', n);
      return r < 0 ? -1 : r - geser;
    };
    let terakhir = 0;
    for (const c of h.kolom) {
      const ri = c.tipe === 'nonKbm' ? idx('pagi', 0) : c.tipe === 'kbm' ? rj(c.nomor ?? -1) : idx('ist', terakhir);
      if (c.tipe === 'kbm') terakhir = c.nomor ?? terakhir;
      if (c.tipe === 'nonKbm') terakhir = 0;
      if (ri >= 0) wk.set(ri, `${c.mulai}-${c.selesai}`);
    }
    const poster = new Map<number, string>();
    for (const c of h.kolom) if (c.tipe === 'kbm' && c.nomor !== null) poster.set(c.nomor, c.label);
    baris.forEach((r, ri) => {
      if (r.t === 'jam' && ri - geser >= 0) nomor.set(ri - geser, poster.get(r.n) ?? '');
    });
    for (const e of h.elemen) {
      if (e.jenis === 'nonKbm') {
        const r = idx('pagi', 0);
        if (r >= 0) {
          nomor.set(r, e.label);
          sel.push({ hari: hi, r1: r, r2: r, isi: { jenis: 'pagi', kode: e.kode, nama: e.nama } });
        }
      } else if (e.jenis === 'istirahat') {
        const r = idx('ist', e.setelah);
        if (r >= 0) sel.push({ hari: hi, r1: r, r2: r, isi: { jenis: 'ist', nama: e.nama } });
        else {
          const dasar = e.setelah === 0 ? idx('pagi', 0) : rj(e.setelah);
          if (dasar >= 0) sendiri.add(dasar);
        }
      } else {
        const r1 = rj(e.a);
        const r2 = rj(e.b);
        if (r1 < 0 || r2 < 0) continue;
        sel.push({ hari: hi, r1, r2, isi: e.jenis === 'kosong' ? { jenis: 'kosong' } : { jenis: 'blok', item: e.item, mulai: e.mulai, selesai: e.selesai } });
      }
    }
  });

  // tanpa kolom istirahat, kotak bersebelahan yang isinya sama (kelas, mapel, guru, ruang) walau semula terpisah istirahat
  // dijadikan satu kotak penuh
  if (o.istirahat === 'garis') {
    const kunci = (item: ItemP[]): string =>
      item
        .map((x) => `${x.rombel}|${x.mapel.kode}|${x.guru.map((g) => g.kode).sort().join(',')}|${x.ruang}`)
        .sort()
        .join('#');
    const urut = [...sel].sort((x, y) => x.hari - y.hari || x.r1 - y.r1);
    const gabung: SelLembar[] = [];
    for (const c of urut) {
      const t = gabung[gabung.length - 1];
      if (t && t.hari === c.hari && t.r2 + 1 === c.r1 && t.isi.jenis === 'blok' && c.isi.jenis === 'blok' && kunci(t.isi.item) === kunci(c.isi.item)) {
        gabung[gabung.length - 1] = { ...t, r2: c.r2, isi: { ...t.isi, selesai: c.isi.selesai } };
      } else gabung.push(c);
    }
    sel.splice(0, sel.length, ...gabung);
  }

  let no = 0;
  const labelBersama = baris.map((r) => (r.t === 'ist' ? null : String(++no)));
  return { senin: pk.senin, hari, baris, sel, nomorPoster, labelBersama, waktu, istSendiri };
}
