// Tanya jadwal di halaman publik: pencarian cerdas berbasis aturan (tanpa AI, tanpa jaringan). Pertanyaan bahasa Indonesia sehari-hari
// dikenali menjadi: entitas (kelas, guru, ruang), waktu (sekarang, besok, hari, tanggal, jam ke-n, pukul), dan maksud (jadwal, kosong/ada,
// kegiatan). Jawaban selalu dihitung dari data terbit yang sama dengan tabel jadwal, jadi tidak pernah menebak.

import { hariPekan } from '../model/kalender';
import type { Kegiatan, Proyek } from '../model/tipe';
import { NAMA_HARI } from '../model/tipe';
import { tambahHari } from '../ui/util';
import { peranWali, guruWaliRombel, waliKelasRombel } from '../model/wali';
import { hariBerjadwalTerdekat } from './kosong';
import { liburTingkat } from './libur';
import { daftarEntitasP, jadwalHariP, type ElemenHari, type HariP, type ModeP } from './tampil';

export interface Kini {
  tanggal: string;
  /** menit sejak tengah malam (WIB) */
  menit: number;
}

export function kiniJakarta(d: Date = new Date()): Kini {
  const bagian = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d);
  const v = (t: string) => bagian.find((x) => x.type === t)?.value ?? '0';
  return { tanggal: `${v('year')}-${v('month')}-${v('day')}`, menit: Number(v('hour')) * 60 + Number(v('minute')) };
}

export interface Tautan {
  label: string;
  tab: 'rombel' | 'guru' | 'ruang' | 'kalender';
  id?: string;
  tanggal: string;
}

/** Satu baris jadwal: waktu di kiri, isi di kanan. */
export interface Sesi {
  mulai: string;
  selesai: string;
  jam: string;
  /** mis. "Mengajar", "Berikutnya" */
  tanda?: string;
  isi: { judul: string; rinci?: string; ruang?: string }[];
}

export interface HariJawab {
  nama: string;
  jp?: number;
  /** hari tanpa sesi: libur, tidak ada jadwal, dsb. */
  ket?: string;
  sesi: Sesi[];
}

/** Baris berjudul dengan keterangan di bawahnya (kegiatan, wali kelas). */
export interface Butir {
  judul: string;
  rinci?: string;
  /** id kelas bila `rinci` berupa nama kelas (ditampilkan berwarna) */
  kelas?: string;
}

export interface Jawaban {
  judul: string;
  /** ada = ada jadwal/kegiatan; kosong = tidak ada; info = keterangan biasa */
  status: 'ada' | 'kosong' | 'info';
  baris: string[];
  hari?: HariJawab[];
  butir?: Butir[];
  /** daftar nama/kode pendek, ditampilkan sebagai lencana di bawah baris */
  lencana?: string[];
  tautan?: Tautan;
}

export interface HasilTanya {
  /** cara pertanyaan dipahami (ditampilkan agar pengguna bisa memeriksa) */
  dipahami: string;
  jawaban: Jawaban[];
}

const BULAN = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'];
const NAMA_BULAN = BULAN.map((b) => b[0]!.toUpperCase() + b.slice(1));
const HARI_KATA: Record<string, number> = { senin: 0, selasa: 1, rabu: 2, kamis: 3, jumat: 4, "jum'at": 4, sabtu: 5, ahad: 6 };
const GELAR = new Set(['spd', 'skom', 'sag', 'mpd', 'st', 'se', 'sh', 'ssi', 'spdsi', 'mkom', 'drs', 'dra', 'dr', 'pd', 'kom', 'ag', 'si', 'kor', 'sos', 'tr', 'anim', 'mm', 'mt', 'sst', 'amd', 'sp', 'spdi', 'mpdi', 'pdi']);
const KATA_UMUM = new Set([
  'kelas', 'guru', 'jadwal', 'hari', 'ini', 'sekarang', 'apakah', 'apa', 'siapa', 'kapan', 'dimana', 'di', 'ke', 'ada', 'kosong', 'mengajar', 'ngajar', 'pak', 'bu', 'ibu', 'bapak', 'dan', 'yang', 'untuk', 'pada', 'jam', 'ruang',
  'lab', 'besok', 'lusa', 'kemarin', 'bulan', 'event', 'kegiatan', 'agenda', 'libur', 'tanggal', 'pelajaran', 'mapel', 'sedang', 'lagi', 'saat', 'pukul', 'ke', 'dari', 'itu', 'saya', 'mau', 'cari', 'lihat', 'tampilkan', 'minggu', 'pekan', 'depan', 'ini',
  'dipakai', 'dipake', 'terpakai', 'digunakan', 'masuk', 'pelajaran', 'tidak', 'nggak', 'gak', 'kah', 'sih', 'dong', 'aja', 'saja', 'semua', 'semuanya', 'ujian', 'tes', 'sekolah', 'bagaimana', 'gimana', 'berapa', 'jadwalnya', 'mana', 'wali', 'walikelas', 'perwalian',
]);

export const norm = (t: string): string => t.toLowerCase().replace(/[^a-z0-9:'\-\s.]/g, ' ').replace(/[-.]/g, (c, i, s: string) => (c === '.' && /\d/.test(s[i - 1] ?? '') && /\d/.test(s[i + 1] ?? '') ? ':' : ' ')).replace(/\s+/g, ' ').trim();
const kata = (n: string): string[] => n.split(' ').filter(Boolean);
const punya = (n: string, ...ks: string[]): boolean => ks.some((k) => new RegExp(`(^| )${k}( |$)`).test(n));
const hhmm = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, '0')}.${String(m % 60).padStart(2, '0')}`;
const menitDari = (s: string): number => {
  const [h, m] = s.split(':').map(Number) as [number, number];
  return h * 60 + m;
};
const tglPanjang = (iso: string): string => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const h = hariPekan(iso);
  return `${h <= 5 ? NAMA_HARI[h] : 'Minggu'}, ${d} ${NAMA_BULAN[m - 1]} ${y}`;
};

// ------------------------------------------------------------------ waktu

interface Waktu {
  tanggal: string;
  /** tanggal disebut dalam pertanyaan */
  eksplisit: boolean;
  /** menit di hari itu (dari "sekarang" atau "pukul 09.30") */
  menit?: number;
  /** jam ke-n menurut poster skema */
  jamKe?: number;
  /** keterangan ringkas */
  ket: string;
  /** bulan (YYYY-MM) bila hanya bulan yang disebut */
  bulan?: string;
  /** pekan ("pekan ini", "minggu depan", "seminggu"): tanggal = hari di pekan itu */
  pekan?: boolean;
}

// ------------------------------------------------------------------ kata sehari-hari (salah ketik, singkatan)

const KOSAKATA = ['mengajar', 'jadwal', 'kosong', 'tersedia', 'sekarang', 'berapa', 'kapan', 'kegiatan', 'libur', 'besok', 'lusa', 'kemarin', 'minggu', 'pekan', 'ruangan', 'pelajaran', 'seminggu', 'sepekan', 'tanggal', 'dipakai', 'masuk'];
const SINONIM: Record<string, string> = { ngajar: 'mengajar', ngajarnya: 'mengajar', mengajarnya: 'mengajar', mngajar: 'mengajar', luang: 'kosong', longgar: 'kosong', free: 'kosong', nganggur: 'kosong', kosongnya: 'kosong', jadwalnya: 'jadwal' };

function jarak(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length]![b.length]!;
}

/** Memperbaiki kata perintah yang salah ketik ("megajar" → "mengajar"). Hanya kosakata perintah; nama orang dan ruang tidak disentuh. */
export function koreksi(n: string): string {
  return n.split(' ').map((t) => {
    if (SINONIM[t]) return SINONIM[t] as string;
    if (t.length < 5 || KOSAKATA.includes(t) || /\d/.test(t)) return t;
    const batas = t.length >= 8 ? 2 : 1;
    const dekat = KOSAKATA.filter((k) => Math.abs(k.length - t.length) <= batas && jarak(t, k) <= batas);
    return dekat.length === 1 ? (dekat[0] as string) : t;
  }).join(' ');
}

/** Tanggal tanpa tahun = yang terdekat dengan hari ini (mis. "6 Januari" ditanyakan Desember berarti tahun depan). */
function tahunTerdekat(kini: Kini, bulan: number, hari: number): number {
  const y = Number(kini.tanggal.slice(0, 4));
  const dasar = Date.parse(kini.tanggal);
  const jarak = (t: number) => Math.abs(Date.UTC(t, bulan - 1, hari) - dasar);
  return [y, y + 1, y - 1].reduce((a, b) => (jarak(b) < jarak(a) ? b : a));
}

export function bacaWaktu(n: string, kini: Kini): Waktu {
  let tanggal = kini.tanggal;
  let eksplisit = false;
  let bulan: string | undefined;
  let pekan = false;
  const ket: string[] = [];
  const pekanKata = /(^| )(pekan|minggu) (ini|depan|lalu|kemarin)( |$)|(^| )(seminggu|sepekan|semingguan)( |$)/.exec(n);
  if (pekanKata) {
    pekan = true;
    if (/depan/.test(pekanKata[0])) tanggal = tambahHari(kini.tanggal, 7);
    else if (/lalu|kemarin/.test(pekanKata[0])) tanggal = tambahHari(kini.tanggal, -7);
  }
  const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(n);
  const tglBulan = new RegExp(`\\b(\\d{1,2}) (${BULAN.join('|')})( (\\d{4}))?\\b`).exec(n);
  if (iso) {
    tanggal = iso[0];
    eksplisit = true;
  } else if (tglBulan) {
    const y = tglBulan[4] ? Number(tglBulan[4]) : tahunTerdekat(kini, BULAN.indexOf(tglBulan[2]!) + 1, Number(tglBulan[1]));
    tanggal = `${y}-${String(BULAN.indexOf(tglBulan[2] as string) + 1).padStart(2, '0')}-${String(Number(tglBulan[1])).padStart(2, '0')}`;
    eksplisit = true;
  } else if (pekan) {
    /* tanggal sudah ditetapkan di atas */
  } else if (punya(n, 'hari ini', 'sekarang', 'saat ini', 'tadi')) {
    eksplisit = true;
  } else if (punya(n, 'besok')) {
    tanggal = tambahHari(kini.tanggal, 1);
    eksplisit = true;
  } else if (punya(n, 'lusa')) {
    tanggal = tambahHari(kini.tanggal, 2);
    eksplisit = true;
  } else if (punya(n, 'kemarin')) {
    tanggal = tambahHari(kini.tanggal, -1);
    eksplisit = true;
  } else {
    for (const [nama, idx] of Object.entries(HARI_KATA)) {
      if (!punya(n, nama)) continue;
      // hari yang disebut: kemunculan berikutnya mulai hari ini (atau pekan depan bila ada kata "depan")
      const sekarang = hariPekan(kini.tanggal);
      let selisih = (idx - sekarang + 7) % 7;
      if (punya(n, 'depan')) selisih += selisih === 0 ? 7 : sekarang > idx ? 0 : 7;
      tanggal = tambahHari(kini.tanggal, selisih);
      eksplisit = true;
      break;
    }
  }
  if (!eksplisit && !pekan) {
    const bln = BULAN.findIndex((b) => punya(n, b));
    if (bln >= 0) bulan = `${tahunTerdekat(kini, bln + 1, 15)}-${String(bln + 1).padStart(2, '0')}`;
    else if (/(^| )bulan ini( |$)/.test(n)) bulan = kini.tanggal.slice(0, 7);
  }
  let menit: number | undefined;
  let jamKe: number | undefined;
  const clock = /\b(?:jam|pukul) (\d{1,2}):(\d{2})\b/.exec(n) ?? /\b(\d{1,2}):(\d{2})\b/.exec(n);
  const ke = /\b(?:jam|pelajaran|jp) ke ?(\d{1,2})\b/.exec(n) ?? /\bjam (\d{1,2})\b/.exec(n);
  if (clock) menit = Number(clock[1]) * 60 + Number(clock[2]);
  else if (ke && Number(ke[1]) <= 12) jamKe = Number(ke[1]);
  else if (ke) menit = Number(ke[1]) * 60;
  else if (punya(n, 'sekarang', 'saat ini', 'sedang') || /(^| )lagi (mengajar|ada|kosong|dipakai|masuk)/.test(n)) menit = kini.menit;
  if (menit !== undefined) ket.push(`pukul ${hhmm(menit)}`);
  if (jamKe !== undefined) ket.push(`jam ke-${jamKe}`);
  // "hari minggu" (bukan "minggu ini")
  if (!eksplisit && !pekan && /(^| )hari minggu( |$)/.test(n)) {
    tanggal = tambahHari(kini.tanggal, (6 - hariPekan(kini.tanggal) + 7) % 7);
    eksplisit = true;
  }
  return { tanggal, eksplisit, ...(pekan ? { pekan } : {}), ...(menit !== undefined ? { menit } : {}), ...(jamKe !== undefined ? { jamKe } : {}), ket: ket.join(', '), ...(bulan ? { bulan } : {}) };
}

// ------------------------------------------------------------------ entitas

interface Ditemukan {
  mode: ModeP;
  id: string;
  label: string;
  /** guru: nama lengkap; lainnya sama dengan label */
  nama: string;
}

const kodeNorm = (k: string): string => norm(k);

/** Kelas ("XI TE 2"), ruang ("G3", "RK.J2"), dan guru (nama atau kode huruf besar). `ambigu` berisi kandidat guru bila nama kurang jelas. */
export function cariEntitas(p: Proyek, teks: string): { kelas: Ditemukan[]; ruang: Ditemukan[]; guru: Ditemukan[]; ambigu: Ditemukan[] } {
  const n = norm(teks);
  const kelas: Ditemukan[] = [];
  const kunciKelas = new Set<string>();
  for (const r of p.master.rombel) {
    const k = kodeNorm(r.kode);
    if (new RegExp(`(^| )${k.replace(/ /g, ' ?')}( |$)`).test(n) || new RegExp(`(^| )${k.replace(/ /g, '')}( |$)`).test(n)) {
      kelas.push({ mode: 'rombel', id: r.id, label: r.kode, nama: r.kode });
      kunciKelas.add(k);
    }
  }
  // "XI TE" tanpa nomor: tidak ditebak (diabaikan)
  const ruang: Ditemukan[] = [];
  for (const r of p.master.ruang) {
    const k = kodeNorm(r.kode);
    if (!k || k.length < 2) continue;
    if (new RegExp(`(^| )${k.replace(/ /g, ' ?')}( |$)`).test(n) && !kunciKelas.has(k)) ruang.push({ mode: 'ruang', id: r.id, label: r.kode, nama: r.nama || r.kode });
  }
  // kata yang sudah dipakai kelas dan ruang tidak ikut dicocokkan dengan nama guru
  const dipakai = new Set<string>([...kelas, ...ruang].flatMap((e) => kata(kodeNorm(e.label))));
  const token = kata(n).filter((t) => t.length >= 3 && !KATA_UMUM.has(t) && !dipakai.has(t) && !/^\d/.test(t) && !(t in HARI_KATA) && !BULAN.includes(t));
  const kodeAsli = new Set(teks.split(/[^A-Za-z0-9]+/).filter((t) => /^[A-Z]{2,4}$/.test(t)).map((t) => t.toLowerCase()));
  const skor: { g: (typeof p.master.guru)[number]; s: number }[] = [];
  for (const g of p.master.guru) {
    const namaToken = kata(norm(g.nama.split(',')[0] ?? g.nama)).filter((t) => t.length >= 2 && !GELAR.has(t));
    let s = 0;
    if (kodeAsli.has(g.kode.toLowerCase())) s += 3;
    for (const t of token) {
      if (namaToken.includes(t)) s += 2;
      else if (t.length >= 4 && namaToken.some((x) => x.startsWith(t))) s += 1;
    }
    if (s > 0) skor.push({ g, s });
  }
  skor.sort((a, b) => b.s - a.s);
  const terbaik = skor[0]?.s ?? 0;
  const teratas = skor.filter((x) => x.s === terbaik);
  const guru: Ditemukan[] = [];
  const ambigu: Ditemukan[] = [];
  const ke = (x: { g: (typeof p.master.guru)[number] }): Ditemukan => ({ mode: 'guru', id: x.g.id, label: `${x.g.nama} (${x.g.kode})`, nama: x.g.nama });
  if (teratas.length === 1) guru.push(ke(teratas[0]!));
  else if (teratas.length > 1) ambigu.push(...teratas.slice(0, 6).map(ke));
  return { kelas, ruang, guru, ambigu };
}

// ------------------------------------------------------------------ jawaban jadwal

const tglSingkat = (iso: string): string => `${Number(iso.slice(8))} ${NAMA_BULAN[Number(iso.slice(5, 7)) - 1]!.slice(0, 3)}`;
const hariSingkat = (iso: string): string => `${hariPekan(iso) <= 5 ? NAMA_HARI[hariPekan(iso)] : 'Minggu'} ${tglSingkat(iso)}`;

/** Senin pekan itu; bila tanggal jatuh di akhir pekan, pekan berikutnya. */
const seninUntuk = (tanggal: string, n: number): string => {
  const h = hariPekan(tanggal);
  return h >= n ? tambahHari(tanggal, 7 - h) : tambahHari(tanggal, -h);
};

const blokDi = (h: HariP): Extract<ElemenHari, { jenis: 'blok' }>[] => h.elemen.filter((e): e is Extract<ElemenHari, { jenis: 'blok' }> => e.jenis === 'blok');

const sesiDari = (mode: ModeP, e: Extract<ElemenHari, { jenis: 'blok' }>, tanda?: string): Sesi => ({
  mulai: e.mulai.replace(':', '.'),
  selesai: e.selesai.replace(':', '.'),
  jam: e.dari === e.sampai ? `jam ${e.dari}` : `jam ${e.dari}–${e.sampai}`,
  ...(tanda ? { tanda } : {}),
  isi: e.item.map((x) => {
    const guru = x.guru.map((g) => g.nama).join(' & ');
    const ruang = x.ruang ? { ruang: x.ruang } : {};
    if (mode === 'guru') return { judul: x.mapel.nama, rinci: x.rombel, ...ruang };
    if (mode === 'ruang') return { judul: x.rombel, rinci: [x.mapel.nama, guru].filter(Boolean).join(' · ') };
    return { judul: x.mapel.nama, ...(guru ? { rinci: guru } : {}), ...ruang };
  }),
});

/** Blok yang berlangsung pada waktu itu (pukul tertentu atau jam ke-n). */
function blokPada(h: HariP, w: Waktu): { blok?: Extract<ElemenHari, { jenis: 'blok' }>; istirahat?: string; di?: string } {
  if (w.jamKe !== undefined) {
    const kol = h.kolom.find((c) => c.tipe === 'kbm' && c.label === String(w.jamKe));
    if (!kol || kol.nomor === null) return { di: `jam ke-${w.jamKe}` };
    return { blok: blokDi(h).find((e) => e.a <= (kol.nomor as number) && (kol.nomor as number) <= e.b), di: `jam ke-${w.jamKe} (${kol.mulai.replace(':', '.')}–${kol.selesai.replace(':', '.')})` };
  }
  if (w.menit !== undefined) {
    const m = w.menit;
    const blok = blokDi(h).find((e) => menitDari(e.mulai) <= m && m < menitDari(e.selesai));
    const rehat = h.elemen.find((e) => e.jenis === 'istirahat' && menitDari(e.mulai) <= m && m < menitDari(e.selesai));
    return { ...(blok ? { blok } : {}), ...(rehat && rehat.jenis === 'istirahat' ? { istirahat: rehat.nama } : {}), di: `pukul ${hhmm(m)}` };
  }
  return {};
}

/** Keterangan hari tanpa jadwal: libur tingkat itu menurut Kalender (mis. libur semester) lebih jelas daripada "di luar semester". */
function ketHari(p: Proyek, h: HariP, e: Ditemukan): string {
  if (h.status === 'tidakAktif') return `tidak belajar di sekolah (${h.keterangan})`;
  const tingkat = e.mode === 'rombel' ? p.master.rombel.find((r) => r.id === e.id)?.tingkat : undefined;
  const libur = h.status === 'diluarSemester' && tingkat ? liburTingkat(p, h.tanggal, h.tanggal, tingkat)[0] : undefined;
  return libur?.nama ?? (h.keterangan || 'tidak ada KBM');
}

function jawabanEntitas(p: Proyek, e: Ditemukan, w: Waktu, kini: Kini): Jawaban {
  const h = jadwalHariP(p, w.tanggal, e.mode, e.id);
  const tautan: Tautan = { label: `Buka jadwal ${e.mode === 'guru' ? e.nama : e.label}`, tab: e.mode, id: e.id, tanggal: w.tanggal };
  const judulDasar = e.mode === 'guru' ? e.nama : e.mode === 'ruang' ? `Ruang ${e.label}` : `Kelas ${e.label}`;
  if (h.status !== 'normal') {
    const kata = ketHari(p, h, e);
    return { judul: `${judulDasar} · ${tglPanjang(w.tanggal)}`, status: 'kosong', baris: [`Tidak ada jadwal: ${kata}.`], tautan };
  }
  const at = blokPada(h, w);
  if (w.jamKe !== undefined || w.menit !== undefined) {
    const di = at.di ?? '';
    const sayaKosong = e.mode === 'guru' ? 'tidak mengajar (kosong)' : e.mode === 'ruang' ? 'tidak dipakai (kosong)' : 'tidak ada pelajaran';
    const baris: string[] = [];
    const sesi: Sesi[] = [];
    if (at.blok) sesi.push(sesiDari(e.mode, at.blok, e.mode === 'guru' ? 'Mengajar' : e.mode === 'ruang' ? 'Dipakai' : 'Pelajaran'));
    else baris.push(at.istirahat ? `Waktu istirahat (${at.istirahat}); ${sayaKosong}.` : `${e.mode === 'guru' ? 'Guru ini' : e.mode === 'ruang' ? 'Ruang ini' : 'Kelas ini'} ${sayaKosong} ${di}.`);
    // berikutnya
    const menitSekarang = w.menit ?? (w.jamKe !== undefined ? (h.kolom.find((c) => c.tipe === 'kbm' && c.label === String(w.jamKe)) ? menitDari((h.kolom.find((c) => c.tipe === 'kbm' && c.label === String(w.jamKe)) as { mulai: string }).mulai) : undefined) : undefined);
    if (menitSekarang !== undefined) {
      const lanjut = blokDi(h).find((b) => menitDari(b.mulai) > menitSekarang && b !== at.blok);
      if (lanjut) sesi.push(sesiDari(e.mode, lanjut, 'Berikutnya'));
      else if (!at.blok) baris.push('Tidak ada jadwal lagi hari ini.');
    }
    return { judul: `${judulDasar} · ${tglPanjang(w.tanggal)}${di ? ` · ${di}` : ''}`, status: at.blok ? 'ada' : 'kosong', baris, ...(sesi.length ? { hari: [{ nama: '', sesi }] } : {}), tautan };
  }
  const daftar = blokDi(h);
  if (!daftar.length) return { judul: `${judulDasar} · ${tglPanjang(w.tanggal)}`, status: 'kosong', baris: ['Tidak ada jadwal pada hari ini.'], tautan };
  const hariIni = w.tanggal === kini.tanggal;
  return { judul: `${judulDasar} · ${tglPanjang(w.tanggal)}${hariIni ? ' (hari ini)' : ''}`, status: 'ada', baris: [`${h.totalJp} jam pelajaran`], hari: [{ nama: '', sesi: daftar.map((b) => sesiDari(e.mode, b)) }], tautan };
}

const judulEntitas = (e: Ditemukan): string => (e.mode === 'guru' ? e.nama : e.mode === 'ruang' ? `Ruang ${e.label}` : `Kelas ${e.label}`);

/** Semua hari satu pekan untuk satu kelas/guru/ruang: hari apa saja ada jadwal, total JP, dan rinciannya. */
function jawabanPekan(p: Proyek, e: Ditemukan, senin: string): Jawaban {
  const n = p.polaReguler.length;
  const hari: HariJawab[] = [];
  const hariAda: string[] = [];
  let total = 0;
  let pertama: string | undefined;
  for (let i = 0; i < n; i++) {
    const t = tambahHari(senin, i);
    const h = jadwalHariP(p, t, e.mode, e.id);
    if (h.status !== 'normal') {
      hari.push({ nama: hariSingkat(t), ket: ketHari(p, h, e), sesi: [] });
      continue;
    }
    const daftar = blokDi(h);
    if (!daftar.length) {
      hari.push({ nama: hariSingkat(t), ket: 'tidak ada jadwal', sesi: [] });
      continue;
    }
    total += h.totalJp;
    hariAda.push(NAMA_HARI[i] ?? '');
    pertama ??= t;
    hari.push({ nama: hariSingkat(t), jp: h.totalJp, sesi: daftar.map((b) => sesiDari(e.mode, b)) });
  }
  const pakai = e.mode === 'guru' ? 'mengajar' : e.mode === 'ruang' ? 'dipakai' : 'ada pelajaran';
  const ringkas = total ? [`${total} JP dalam pekan ini. Hari ${pakai}: ${hariAda.join(', ')}.`] : ['Tidak ada jadwal pada pekan ini.'];
  return { judul: `${judulEntitas(e)} · pekan ${tglSingkat(senin)} – ${tglSingkat(tambahHari(senin, n - 1))}`, status: total ? 'ada' : 'kosong', baris: ringkas, hari, tautan: { label: `Buka jadwal ${e.mode === 'guru' ? e.nama : e.label}`, tab: e.mode, id: e.id, tanggal: pertama ?? senin } };
}

/** Jam yang kosong (tidak ada jadwal) satu entitas pada satu hari atau satu pekan. */
function jawabanBebas(p: Proyek, e: Ditemukan, tanggal: string, pekan: boolean): Jawaban {
  const n = p.polaReguler.length;
  const senin = seninUntuk(tanggal, n);
  const tgls = pekan ? Array.from({ length: n }, (_, i) => tambahHari(senin, i)) : [tanggal];
  const hari: HariJawab[] = [];
  let adaKosong = false;
  for (const t of tgls) {
    const h = jadwalHariP(p, t, e.mode, e.id);
    if (h.status !== 'normal') {
      hari.push({ nama: hariSingkat(t), ket: ketHari(p, h, e), sesi: [] });
      continue;
    }
    const daftar = blokDi(h);
    const kbm = h.kolom.filter((c) => c.tipe === 'kbm' && c.nomor !== null);
    const bebas = kbm.filter((c) => !daftar.some((b) => b.a <= (c.nomor as number) && (c.nomor as number) <= b.b));
    if (!bebas.length) {
      hari.push({ nama: hariSingkat(t), ket: 'penuh, tidak ada jam kosong', sesi: [] });
      continue;
    }
    adaKosong = true;
    const sesi: Sesi[] = [];
    let awal = 0;
    for (let i = 1; i <= bebas.length; i++) {
      if (i === bebas.length || (bebas[i]!.nomor as number) !== (bebas[i - 1]!.nomor as number) + 1) {
        const a = bebas[awal]!, b = bebas[i - 1]!;
        sesi.push({ mulai: a.mulai.replace(':', '.'), selesai: b.selesai.replace(':', '.'), jam: a === b ? `jam ${a.label}` : `jam ${a.label}–${b.label}`, isi: [{ judul: daftar.length ? 'Kosong' : 'Kosong sepanjang hari' }] });
        awal = i;
      }
    }
    hari.push({ nama: hariSingkat(t), sesi });
  }
  return { judul: `${judulEntitas(e)} · jam kosong · ${pekan ? `pekan ${tglSingkat(senin)} – ${tglSingkat(tambahHari(senin, n - 1))}` : tglPanjang(tanggal)}`, status: adaKosong ? 'ada' : 'kosong', baris: [], hari, tautan: { label: `Buka jadwal ${e.mode === 'guru' ? e.nama : e.label}`, tab: e.mode, id: e.id, tanggal } };
}

/** "Siapa guru yang kosong sekarang" / "ruang apa yang kosong": daftar yang tidak punya blok pada waktu itu. */
function daftarKosong(p: Proyek, mode: 'guru' | 'ruang', w: Waktu): Jawaban {
  const semua = daftarEntitasP(p, mode);
  const sedia: string[] = [];
  const terpakai: string[] = [];
  for (const e of semua) {
    const h = jadwalHariP(p, w.tanggal, mode, e.id);
    if (h.status !== 'normal') continue;
    if (mode === 'guru' && h.totalJp === 0) continue; // guru tanpa jadwal hari itu tidak disebut "kosong"
    const at = blokPada(h, w);
    (at.blok ? terpakai : sedia).push(mode === 'guru' ? e.label : e.label);
  }
  const di = w.menit !== undefined ? `pukul ${hhmm(w.menit)}` : `jam ke-${w.jamKe}`;
  const batas = 40;
  return {
    judul: `${mode === 'guru' ? 'Guru' : 'Ruang'} yang kosong · ${tglPanjang(w.tanggal)} · ${di}`,
    status: sedia.length ? 'ada' : 'kosong',
    baris: [
      `${sedia.length} ${mode === 'guru' ? 'guru (yang hari itu punya jadwal)' : 'ruang'} kosong, ${terpakai.length} sedang dipakai.`,
      ...(sedia.length > batas ? [`${sedia.length - batas} lainnya tidak ditampilkan.`] : []),
    ],
    lencana: sedia.slice(0, batas),
  };
}

// ------------------------------------------------------------------ wali kelas

/** "Siapa wali kelas XI TE 2?", "Pak Benny wali kelas apa?", atau daftar semua wali kelas. Sumber: Master Data yang terbit. */
function jawabanWali(p: Proyek, kelas: Ditemukan[], guru: Ditemukan[], kini: Kini): Jawaban[] {
  const nama = (xs: { nama: string }[]): string => xs.map((g) => g.nama).join('\n') || 'Belum diisi';
  if (kelas.length) {
    return kelas.slice(0, 3).map((e) => {
      const r = p.master.rombel.find((x) => x.id === e.id)!;
      const wk = waliKelasRombel(p, r);
      const gw = guruWaliRombel(p, r);
      return { judul: `Wali kelas ${e.label}`, status: wk || gw.length ? 'ada' : 'kosong', baris: [], butir: [{ judul: wk?.nama ?? 'Belum diisi', rinci: 'Wali kelas' }, { judul: nama(gw), rinci: 'Guru wali' }], tautan: { label: `Buka jadwal ${e.label}`, tab: 'rombel', id: e.id, tanggal: kini.tanggal } };
    });
  }
  if (guru.length) {
    return guru.slice(0, 3).map((e) => {
      const peran = peranWali(p, e.id);
      const daftar = (xs: { kode: string }[]): string => xs.map((r) => r.kode).join(', ') || '-';
      return { judul: e.nama, status: peran.waliDi.length || peran.guruWaliDi.length ? 'ada' : 'kosong', baris: [], butir: [{ judul: daftar(peran.waliDi), rinci: 'Wali kelas di' }, { judul: daftar(peran.guruWaliDi), rinci: 'Guru wali di' }], tautan: { label: `Buka jadwal ${e.nama}`, tab: 'guru', id: e.id, tanggal: kini.tanggal } };
    });
  }
  const butir = daftarEntitasP(p, 'rombel').map((e) => ({ judul: waliKelasRombel(p, p.master.rombel.find((r) => r.id === e.id)!)?.nama ?? 'Belum diisi', rinci: e.label, kelas: e.id }));
  return [{ judul: 'Wali kelas', status: 'ada', baris: [], butir }];
}

// ------------------------------------------------------------------ kegiatan

const rentangKeg = (g: Kegiatan): string => (g.mulai === g.selesai ? tglPanjang(g.mulai) : `${tglPanjang(g.mulai)} s.d. ${tglPanjang(g.selesai)}`);

function jawabanKegiatan(p: Proyek, n: string, w: Waktu, kini: Kini): Jawaban[] {
  const semua = [...p.kalender].sort((a, b) => a.mulai.localeCompare(b.mulai));
  const kunci = kata(n).filter((t) => t.length >= 3 && !KATA_UMUM.has(t) && !BULAN.includes(t) && !(t in HARI_KATA));
  const baris = (g: Kegiatan): Butir => ({ judul: g.nama, rinci: [rentangKeg(g), g.agenda ? '' : 'mengubah jadwal', g.keteranganPublik ?? ''].filter(Boolean).join(' · ') });
  const tautKal = (tgl: string): Tautan => ({ label: 'Buka kalender', tab: 'kalender', tanggal: tgl });
  // libur
  if (punya(n, 'libur') && !kunci.length) {
    const depan = semua.filter((g) => g.jenis === 'libur' && (w.bulan ? g.mulai <= `${w.bulan}-31` && g.selesai >= `${w.bulan}-01` : g.selesai >= kini.tanggal));
    return [{ judul: w.bulan ? `Libur bulan ${NAMA_BULAN[Number(w.bulan.slice(5)) - 1]}` : 'Libur yang akan datang', status: depan.length ? 'ada' : 'kosong', baris: depan.length ? [] : ['Tidak ada libur tercatat.'], butir: depan.slice(0, 12).map(baris), tautan: tautKal(depan[0]?.mulai ?? kini.tanggal) }];
  }
  // menurut nama (kapan UKK, jadwal ASAS, ...)
  if (kunci.length) {
    const cocok = semua.filter((g) => {
      const nm = norm(`${g.nama} ${g.jenis}`);
      return kunci.every((t) => nm.includes(t)) || kunci.some((t) => t.length >= 3 && kata(nm).includes(t));
    });
    if (cocok.length) {
      const depan = cocok.filter((g) => g.selesai >= kini.tanggal);
      const pakai = (depan.length ? depan : cocok).slice(0, 8);
      return [{ judul: `Kegiatan: ${kunci.join(' ')}`, status: 'ada', baris: [], butir: pakai.map(baris), tautan: tautKal(pakai[0]!.mulai) }];
    }
  }
  // menurut tanggal atau bulan
  if (w.bulan) {
    const d = semua.filter((g) => g.mulai <= `${w.bulan}-31` && g.selesai >= `${w.bulan}-01`);
    return [{ judul: `Kegiatan ${NAMA_BULAN[Number(w.bulan.slice(5)) - 1]} ${w.bulan.slice(0, 4)}`, status: d.length ? 'ada' : 'kosong', baris: d.length ? [] : ['Tidak ada kegiatan tercatat.'], butir: d.map(baris), tautan: tautKal(`${w.bulan}-01`) }];
  }
  const hari = semua.filter((g) => g.mulai <= w.tanggal && g.selesai >= w.tanggal);
  return [{ judul: `Kegiatan ${tglPanjang(w.tanggal)}${w.tanggal === kini.tanggal ? ' (hari ini)' : ''}`, status: hari.length ? 'ada' : 'kosong', baris: hari.length ? [] : ['Tidak ada kegiatan khusus pada tanggal ini.'], butir: hari.map(baris), tautan: tautKal(w.tanggal) }];
}

// ------------------------------------------------------------------ pintu masuk

export const CONTOH_TANYA = [
  'Jadwal XI TE 2 hari ini',
  'Apakah Pak Benny sekarang kosong?',
  'Guru yang kosong jam ke-3',
  'Ruang G3 besok jam 08.00',
  'Kapan UKK?',
  'Libur bulan Desember',
];

export function tanya(p: Proyek, teks: string, kini: Kini = kiniJakarta()): HasilTanya {
  const n = koreksi(norm(teks));
  if (!n) return { dipahami: '', jawaban: [] };
  const w = bacaWaktu(n, kini);
  const { kelas, ruang, guru, ambigu } = cariEntitas(p, teks);
  const entitas = [...kelas, ...guru, ...ruang];
  const waktuTegas = w.menit !== undefined || w.jamKe !== undefined;
  const kataKegiatan = punya(n, 'event', 'kegiatan', 'agenda', 'libur', 'kapan', 'ukk', 'asas', 'asaj', 'tka', 'pkl', 'rapor', 'psas', 'ujian', 'remedial', 'upacara');

  const dipahami = [entitas.length ? entitas.map((e) => (e.mode === 'guru' ? e.nama : e.label)).join(' + ') : '', w.bulan && !entitas.length ? `${NAMA_BULAN[Number(w.bulan.slice(5)) - 1]} ${w.bulan.slice(0, 4)}` : w.eksplisit || waktuTegas || !entitas.length ? tglPanjang(w.tanggal) : '', w.ket].filter(Boolean).join(' · ');

  if (punya(n, 'wali', 'walikelas', 'perwalian') && !ruang.length) {
    const sasaran = kelas.length ? kelas.map((e) => e.label) : guru.map((e) => e.nama);
    if (!sasaran.length && ambigu.length) return { dipahami: 'Nama guru kurang jelas', jawaban: [{ judul: 'Maksud Anda guru yang mana?', status: 'info', baris: ambigu.map((a) => a.label) }] };
    return { dipahami: ['Wali kelas', sasaran.join(' + ')].filter(Boolean).join(' · '), jawaban: jawabanWali(p, kelas, guru, kini) };
  }
  // guru + kelas: kapan guru itu mengajar di kelas itu (sepekan)
  if (guru.length && kelas.length && !waktuTegas) {
    const senin = tambahHari(w.tanggal, -hariPekan(w.tanggal));
    const hari: HariJawab[] = [];
    for (let i = 0; i < p.polaReguler.length; i++) {
      const t = tambahHari(senin, i);
      const h = jadwalHariP(p, t, 'guru', guru[0]!.id);
      if (h.status !== 'normal') continue;
      const sesi = blokDi(h).filter((b) => b.item.some((x) => x.rombel === kelas[0]!.label)).map((b) => sesiDari('guru', b));
      if (sesi.length) hari.push({ nama: hariSingkat(t), sesi });
    }
    return { dipahami, jawaban: [{ judul: `${guru[0]!.nama} di ${kelas[0]!.label} · pekan ${senin}`, status: hari.length ? 'ada' : 'kosong', baris: hari.length ? [] : ['Tidak ada jadwal mengajar di kelas itu pada pekan ini.'], hari, tautan: { label: `Buka jadwal ${guru[0]!.nama}`, tab: 'guru', id: guru[0]!.id, tanggal: w.tanggal } }] };
  }
  if (entitas.length) {
    const aktif = entitas.slice(0, 3);
    const minatKosong = punya(n, 'kosong', 'tersedia') || /(^| )jam kosong( |$)/.test(n);
    const pekan = !waktuTegas && (!!w.pekan || !w.eksplisit);
    const n7 = p.polaReguler.length;
    const bagianWaktu = waktuTegas ? w.ket : pekan ? `pekan ${tglSingkat(seninUntuk(w.tanggal, n7))}` : tglPanjang(w.tanggal);
    const paham = `${entitas.map((e) => (e.mode === 'guru' ? e.nama : e.label)).join(' + ')} · ${bagianWaktu}${waktuTegas && w.eksplisit ? ` · ${tglPanjang(w.tanggal)}` : ''}${minatKosong && !waktuTegas ? ' · jam kosong' : ''}`;
    if (minatKosong && !waktuTegas) return { dipahami: paham, jawaban: aktif.map((e) => jawabanBebas(p, e, w.tanggal, pekan)) };
    if (pekan) {
      let dipakai = paham;
      const jawaban = aktif.map((e) => {
        const senin = seninUntuk(w.tanggal, n7);
        const kini7 = jawabanPekan(p, e, senin);
        if (w.pekan || kini7.status !== 'kosong') return kini7;
        const depan = hariBerjadwalTerdekat(p, senin, { mode: e.mode, id: e.id }, 1);
        if (!depan) return kini7;
        const lanjut = jawabanPekan(p, e, seninUntuk(depan, n7));
        dipakai = paham.replace(`pekan ${tglSingkat(senin)}`, `pekan ${tglSingkat(seninUntuk(depan, n7))}`);
        return { ...lanjut, baris: [`Pekan ${tglSingkat(senin)} tidak ada jadwal; ini pekan berjadwal berikutnya.`, ...lanjut.baris] };
      });
      return { dipahami: dipakai, jawaban };
    }
    return { dipahami, jawaban: aktif.map((e) => jawabanEntitas(p, e, w, kini)) };
  }
  if (ambigu.length) {
    return { dipahami: 'Nama guru kurang jelas', jawaban: [{ judul: 'Maksud Anda guru yang mana?', status: 'info', baris: ambigu.map((a) => a.label), }] };
  }
  // tanpa entitas: guru/ruang yang kosong pada waktu tertentu
  if (waktuTegas && punya(n, 'kosong', 'ada', 'tersedia', 'free') && !punya(n, 'kegiatan', 'event', 'agenda')) {
    const mode: 'guru' | 'ruang' = punya(n, 'ruang', 'ruangan', 'lab') ? 'ruang' : 'guru';
    return { dipahami, jawaban: [daftarKosong(p, mode, w)] };
  }
  if (kataKegiatan || w.bulan) return { dipahami, jawaban: jawabanKegiatan(p, n, w, kini) };
  return { dipahami: '', jawaban: [] };
}
