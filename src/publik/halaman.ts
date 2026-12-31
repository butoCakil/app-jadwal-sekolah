// Halaman publik: hanya membaca data terbit (terbit/jadwal.json), tanpa login, dirancang untuk ponsel.

import { tombolSibuk } from './putaran';
import { skemaKhususPekan } from './periodeCetak';
import { versiAplikasi } from '../versi';
import { gayaKelas, namaKelas } from '../ui/namaKelas';
import type { Proyek, Ruang } from '../model/tipe';
import { NAMA_HARI } from '../model/tipe';
import { hariPekan } from '../model/kalender';
import { keMenit } from '../model/skema';
import { bacaTerbit, type Terbit } from '../terbit/format';
import { IKON_CETAK, htmlDialogCetak, keadaanCetakAwal, namaBerkas, rencanaCetak, type KeadaanCetak } from './dialogCetak';
import { buatPdf, type Gaya } from './pdf/buat';
import type { UkuranKertas } from './pdf/umum';
import { gambarKalender } from './kalender';
import { barHari, barisKotak, warnaAlasan } from './kotak';
import { daftarEntitasP, jadwalHariTampil, jadwalPekanTampil, matriksTampil, type ElemenHari, type HariP, type ItemP, type ModeP } from './tampil';
import { esc, isoLokal, seninPekan, tambahHari, warnaMapel } from '../ui/util';
import { denahHtml, denahSemat } from '../ui/denahHtml';
import { grupGuru, grupMapel, pengampuPekan, urutanGrup, type GrupKode, type JpKelas, type Pengampu } from './pengampu';
import { TANDA_JENIS_RUANG, URUT_JENIS_RUANG, petaRuangKode, satuJenis, type TandaRuang } from '../model/tandaRuang';
import { bukaPenampil } from './penampilGambar';
import { posterSkemaUrl, skemaBarHtml } from './skemaJam';
import { panahBuka, tombolLipat } from './panah';
import { blokWaliGuru, blokWaliKelas, blokWaliSemua } from './wali';
import { kartuPekanKosong, pekanKosong } from './kosong';
import { cssWarnaKelas, warnaUntukKelas } from '../model/warnaKelas';
import { bagikanTautan, htmlSekarang, peringatanCetak, tautanKelas, tombolBagikanKelas } from './lanjutan';
import { bisaBagikanBerkas, bukaPratinjauPdf, pratinjauPdfTerbuka, tutupPratinjauPdf } from './pratinjauPdf';
import { daftarLencana, lencana } from './lencana';
import { infoLiburTingkat, kartuLiburKelas, kartuLiburSemua } from './libur';
import { CONTOH_TANYA, kiniJakarta, tanya, type HariJawab, type HasilTanya, type Jawaban, type Sesi } from './tanya';
import { caraPasang, jalankanPasang, saatPasangBerubah } from './pasang';
import { logoUntukPdf } from './logoPdf';
import { jendelaKaldik, type VersiKaldik } from './kaldikKartu';
import { buatPdfKaldik } from './pdf/kaldik';
import { ambilKaldik, kaldikTahun, tahunAjaranProyek } from '../model/kaldik';
import { daftarGuruPemilih, guruTerpakai, htmlPemilih, htmlPemilihKelasCetak, ubahKelompokKelas, type KeadaanPemilih } from './pemilih';
import { denganIkon } from '../ui/ikon';
import { pasangRiwayatLapis } from './riwayatLapis';
import { pasangPapanKetik } from './papanKetik';
import { IKON_BAGIKAN_BILAH, bilahBawahHtml, type MenuBawah } from './bilahBawah';
import { JEDA_HARI_SAMBUTAN, bacaSambutan, daftarGuru, htmlSambutan, perluSambutan, simpanSambutan, type KeadaanSambutan, type Peran } from './sambutan';
import { cadanganDenah, denahEfektif } from '../model/denah';
import { identitasEfektif } from '../model/identitas';
import { alamatFeedbackSah } from '../model/umpanBalik';
import { logoHtml, namaSekolahKapital, terapkanKeDokumen } from '../ui/identitasHtml';

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const tglPanjang = (iso: string): string => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return `${d} ${BULAN[m - 1]} ${y}`;
};
const tglPendek = (iso: string): string => {
  const [, m, d] = iso.split('-').map(Number) as [number, number, number];
  return `${d} ${(BULAN[m - 1] ?? '').slice(0, 3)}`;
};

export type Tab = 'semua' | 'kalender' | ModeP;
export type Zoom = 'peta' | 'sedang' | 'besar';

const NAMA_MODE: Record<ModeP, string> = { rombel: 'Kelas', guru: 'Guru', ruang: 'Ruang' };
let KUNCI_SIMPAN = 'jadwal-publik';
/** Tampilan awal yang dipilih pengunjung (kelas/guru/ruang tertentu); dipakai saat halaman dibuka tanpa tautan khusus. */
let KUNCI_AWAL = 'jadwal-publik-awal';
/** true = halaman ini pratinjau draf di dalam admin (Jadwal Berlangsung): pilihan disimpan terpisah, tanpa sambutan dan tombol pasang. */
let pratinjau = false;
export function aturPratinjau(): void {
  pratinjau = true;
  KUNCI_SIMPAN = 'jadwal-pratinjau';
  KUNCI_AWAL = 'jadwal-pratinjau-awal';
}

export interface TampilanAwal {
  /** tab Kelas/Guru/Ruang dengan satu kelas/guru/ruang, tab Semua dengan jenis baris tertentu, atau tab Kalender */
  tab: 'rombel' | 'guru' | 'ruang' | 'semua' | 'kalender';
  /** kosong untuk tab Semua dan Kalender */
  id: string;
  /** jenis baris tab Semua */
  baris?: ModeP;
  tata: 'hari' | 'pekan';
  zoom: Zoom;
}

export function bacaAwal(): TampilanAwal | undefined {
  try {
    const a = JSON.parse(localStorage.getItem(KUNCI_AWAL) ?? 'null') as Partial<TampilanAwal> | null;
    if (!a) return undefined;
    const zoom: Zoom = a.zoom === 'peta' || a.zoom === 'besar' ? a.zoom : 'sedang';
    if (a.tab === 'kalender') return { tab: 'kalender', id: '', tata: 'pekan', zoom };
    if (a.tab === 'semua') {
      if (a.baris === 'rombel') return { tab: 'semua', id: '', baris: 'rombel', tata: 'pekan', zoom };
      // tampilan awal lama "semua guru/ruang" di tab Semua = pilihan "Semua guru/ruang" di tab Guru/Ruang
      return a.baris === 'guru' || a.baris === 'ruang' ? { tab: a.baris, id: '*', tata: 'pekan', zoom } : undefined;
    }
    if ((a.tab !== 'rombel' && a.tab !== 'guru' && a.tab !== 'ruang') || typeof a.id !== 'string' || !a.id) return undefined;
    return { tab: a.tab, id: a.id, tata: a.tata === 'hari' ? 'hari' : 'pekan', zoom };
  } catch {
    return undefined;
  }
}

/** Apakah halaman yang sedang tampil adalah halaman berbintang. */
function halamanBerbintang(a: TampilanAwal | undefined, k: Keadaan): boolean {
  if (!a || a.tab !== k.tab) return false;
  if (k.tab === 'kalender') return true;
  return k.tab === 'semua' ? a.baris === k.baris : a.id === k.id;
}

export function simpanAwal(a: TampilanAwal | undefined): void {
  try {
    if (a) localStorage.setItem(KUNCI_AWAL, JSON.stringify(a));
    else localStorage.removeItem(KUNCI_AWAL);
  } catch {
    /* abaikan */
  }
}

export interface Keadaan {
  tab: Tab;
  /** jenis baris pada tab Semua */
  baris: ModeP;
  /** kelas/guru/ruang yang dipilih pada tab per-entitas */
  id: string;
  tanggal: string;
  tata: 'hari' | 'pekan';
  zoom: Zoom;
  /** hari yang ditampilkan pada tab Semua (0 = Senin); -1 = semua hari */
  hariSemua: number;
  /** tab Kelas/Guru/Ruang pada tampilan Per hari: tampilkan semua hari pekan itu sekaligus */
  semuaHari?: boolean;
  /** bulan yang ditampilkan di tab Kalender (YYYY-MM); kosong = bulan tanggal terpilih */
  bulan?: string;
  /** tanggal yang disorot di tab Kalender; terpisah dari `tanggal` (pekan jadwal) supaya menjelajah kalender tidak mengubah jadwal di tab lain */
  kalTgl?: string;
  /** tab Kalender: tampilan setahun */
  kalTahun?: boolean;
  /** tab Kalender: jendela unduh/bagikan kaldik sedang terbuka */
  kaldikBuka?: boolean;
  /** tab Kalender: versi kaldik yang dipilih di jendela */
  kalVersi?: VersiKaldik;
  /** tab Kalender: ukuran kertas unduhan kaldik versi aplikasi */
  kalKertas?: UkuranKertas;
  /** HP: jendela yang terbuka dari bilah bawah (pilihan Jadwal atau menu tengah); tidak disimpan */
  menu?: MenuBawah;
  /** denah sekolah terbuka di tab Ruang */
  denah?: boolean;
  /** daftar Mapel / Guru di keterangan terbuka (bawaan tersembunyi) */
  ketMapel?: boolean;
  ketGuru?: boolean;
  ketWali?: boolean;
  /** baris keterangan yang detail pengampunya terbuka: "m:KODE" atau "g:KODE" */
  ketDetail?: string[];
  /** cara memasang aplikasi yang tersedia sekarang (kosong = sudah terpasang atau tidak didukung: tombol tidak tampil) */
  pasang?: 'prompt' | 'ios';
  /** petunjuk pemasangan manual (iPhone/iPad) terbuka */
  petunjukPasang?: boolean;
}

/** Lebar isi halaman: sama di semua tab agar tampilan tidak berubah ukuran saat berpindah tab. */
const LEBAR_ISI = 'max-w-6xl';

/** Ikon tanda tanya dalam lingkaran untuk tautan Panduan. */
const IKON_PANDUAN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.6"/><path d="M12 17h.01"/></svg>';

/** Ikon unduh ke perangkat (panah ke bawah di atas baki) untuk tombol Pasang. */
const IKON_PASANG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19h14"/></svg>';

const IKON_TGL = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';

const WARNA_STATUS: Record<string, string> = {
  libur: 'bg-red-50 text-red-800 border-red-200',
  akhirPekan: 'bg-slate-100 text-slate-600 border-slate-200',
  diluarSemester: 'bg-slate-100 text-slate-600 border-slate-200',
  tidakAktif: 'bg-amber-50 text-amber-900 border-amber-200',
  diSekolah: 'bg-teal-50 text-teal-900 border-teal-200',
};

/** Hari kerja terdekat (hari ini bila hari kerja; selain itu berikutnya). */
export function hariKerjaTerdekat(tanggal: string, hariKerja: number): string {
  let t = tanggal;
  for (let i = 0; i < 7 && hariPekan(t) >= hariKerja; i++) t = tambahHari(t, 1);
  return t;
}

/** Hari kerja sebelum/sesudah tanggal. */
export function langkahHari(tanggal: string, arah: 1 | -1, hariKerja: number): string {
  let t = tambahHari(tanggal, arah);
  for (let i = 0; i < 7 && hariPekan(t) >= hariKerja; i++) t = tambahHari(t, arah);
  return t;
}

function bacaPilihan(): Partial<Keadaan> {
  const o: Partial<Keadaan> = {};
  try {
    const dariHash = new URLSearchParams(location.hash.split('?')[1] ?? '');
    const terakhir = JSON.parse(localStorage.getItem(KUNCI_SIMPAN) ?? '{}') as Partial<Keadaan>;
    // tanpa tautan khusus (tanpa m=), tampilan awal pilihan pengunjung didahulukan daripada yang terakhir dilihat
    const awal = dariHash.has('m') ? undefined : bacaAwal();
    const simpan: Partial<Keadaan> = awal
      ? awal.tab === 'semua'
        ? { ...terakhir, tab: 'semua', baris: awal.baris ?? 'rombel', zoom: awal.zoom }
        : awal.tab === 'kalender'
        ? { ...terakhir, tab: 'kalender', zoom: awal.zoom }
        : { ...terakhir, tab: awal.tab, baris: awal.tab, id: awal.id, tata: awal.tata, zoom: awal.zoom }
      : terakhir;
    const ambil = (kunci: string, lama: unknown): string | undefined => dariHash.get(kunci) ?? (typeof lama === 'string' ? lama : undefined);
    const m = ambil('m', simpan.tab);
    if (m === 'semua' || m === 'kalender' || m === 'rombel' || m === 'guru' || m === 'ruang') o.tab = m;
    const b = ambil('b', simpan.baris);
    if (b === 'rombel' || b === 'guru' || b === 'ruang') o.baris = b;
    const id = ambil('id', simpan.id);
    if (id) o.id = id;
    const t = dariHash.get('t');
    if (t && /^\d{4}-\d{2}-\d{2}$/.test(t)) o.tanggal = t;
    const v = ambil('v', simpan.tata);
    if (v === 'hari' || v === 'pekan') o.tata = v;
    const z = ambil('z', simpan.zoom);
    if (z === 'peta' || z === 'sedang' || z === 'besar') o.zoom = z;
    const bl = dariHash.get('bl');
    if (bl && /^\d{4}-\d{2}$/.test(bl)) o.bulan = bl;
    const kt = dariHash.get('kt');
    if (kt && /^\d{4}-\d{2}-\d{2}$/.test(kt)) o.kalTgl = kt;
    // param lama `d` (satu hari saja di tab Semua) sengaja diabaikan: pilihan hari itu sudah tidak punya kontrol,
    // tautan lama berisi d=0 akan mengunci tabel pada Senin saja
  } catch {
    /* penyimpanan peramban boleh gagal */
  }
  return o;
}

function simpanPilihan(k: Keadaan): void {
  try {
    localStorage.setItem(KUNCI_SIMPAN, JSON.stringify({ tab: k.tab, baris: k.baris, id: k.id, tata: k.tata, zoom: k.zoom }));
    history.replaceState(history.state, '', `#/?${new URLSearchParams({ m: k.tab, b: k.baris, id: k.id, t: k.tanggal, v: k.tata, z: k.zoom, ...(k.tab === 'kalender' ? { bl: k.bulan ?? (k.kalTgl ?? k.tanggal).slice(0, 7), ...(k.kalTgl ? { kt: k.kalTgl } : {}) } : {}) }).toString()}`);
  } catch {
    /* abaikan */
  }
}

const rentangJam = (dari: string, sampai: string): string => (dari === sampai ? `Jam ${dari}` : `Jam ${dari}–${sampai}`);
const skemaPendek = (nama: string | undefined): string => (nama ? `Skema ${/\d+/.exec(nama)?.[0] ?? nama}` : '');

// ------------------------------------------------------------------ tampilan per hari (daftar kartu)

function subBaris(mode: ModeP, it: ItemP): string {
  if (mode === 'guru') return '';
  return it.guru.map((g) => `${esc(g.nama)} <span class="text-slate-400">(${esc(g.kode)})</span>`).join(' &amp; ');
}

function kartuBlok(p: Proyek, mode: ModeP, e: Extract<ElemenHari, { jenis: 'blok' }>, sedang: boolean, atr: string): string {
  const isi = e.item
    .map((it, i) => {
      const judul = mode === 'rombel' ? esc(it.mapel.nama) : `${namaKelas(p, it.rombel)} · ${esc(it.mapel.nama)}`;
      const sub = subBaris(mode, it);
      return `<div class="${i ? 'mt-2 border-t border-dashed border-slate-300 pt-2' : ''} flex items-start gap-2">
        <div class="min-w-0 flex-1"><div class="text-[15px] font-semibold leading-snug">${judul}</div>${sub ? `<div class="text-[13px] leading-snug text-slate-600">${sub}</div>` : ''}</div>
        ${mode === 'ruang' ? '' : it.ruang ? `<span class="shrink-0 rounded-md border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-xs font-bold text-slate-700" title="Ruang">${esc(it.ruang)}</span>` : ''}</div>`;
    })
    .join('');
  const w = warnaMapel(e.item[0]?.mapel.kode ?? '');
  return `<div class="flex gap-3">
    <div class="w-[4.2rem] shrink-0 pt-2 text-right"><div class="text-[13px] font-semibold tabular-nums">${esc(e.mulai)}</div><div class="text-[11px] tabular-nums text-slate-500">${esc(e.selesai)}</div><div class="mt-0.5 text-[11px] text-slate-500">${esc(rentangJam(e.dari, e.sampai))}</div></div>
    <div class="min-w-0 flex-1 rounded-xl border-l-[5px] px-3 py-2 shadow-sm ${sedang ? 'ring-2 ring-navy-600' : ''}" style="background:${w.bg};border-color:${w.garis}" ${atr}>
      ${sedang ? '<div class="mb-1 inline-block rounded-full bg-navy-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">Sedang berlangsung</div>' : ''}${isi}</div></div>`;
}

function elemenHtml(p: Proyek, mode: ModeP, e: ElemenHari, sekarang: number | null, atr: string): string {
  const sedang = sekarang !== null && sekarang >= keMenit(e.mulai) && sekarang < keMenit(e.selesai);
  if (e.jenis === 'blok') return kartuBlok(p, mode, e, sedang, atr);
  if (e.jenis === 'kosong') {
    return `<div class="flex gap-3"><div class="w-[4.2rem] shrink-0 text-right text-[12px] tabular-nums text-slate-400">${esc(e.mulai)}<br>${esc(e.selesai)}</div>
      <div class="flex-1 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-sm text-slate-400 ${sedang ? 'ring-2 ring-navy-600/50' : ''}">${mode === 'rombel' ? 'Belum ada pelajaran' : 'Kosong'} <span class="text-[11px]">(${esc(rentangJam(e.dari, e.sampai))})</span></div></div>`;
  }
  const teks = e.jenis === 'nonKbm' ? `<b>${esc(e.kode)}</b> · ${esc(e.nama)}` : esc(e.nama);
  return `<div class="flex items-center gap-3"><div class="w-[4.2rem] shrink-0 text-right text-[11px] tabular-nums text-slate-400">${esc(e.mulai)}</div>
    <div class="flex-1 rounded-full px-3 py-1 text-center text-xs ${e.jenis === 'istirahat' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'} ${sedang ? 'ring-2 ring-navy-600/50' : ''}">${teks} · ${esc(e.mulai)}–${esc(e.selesai)}</div></div>`;
}

/** Penanda kecil pada hari libur: jadwalnya tetap tampil. */
const tandaLibur = (h: HariP, kelas = ''): string => (h.libur ? `<span class="${kelas} rounded bg-white px-1 text-[8px] font-bold uppercase leading-[11px] text-red-700 ring-1 ring-red-200" title="${esc(h.libur)}">libur</span>` : '');

/** Keterangan hari tidak biasa; bila berisi beberapa kelas (ruang dipakai saat kegiatan), kelasnya dijadikan lencana. */
function teksStatus(p: Proyek, h: HariP): string {
  if (!h.kelas || h.kelas.length < 2) return esc(h.keterangan);
  return `${esc(h.keterangan.split(' · ')[0] ?? '')}${daftarLencana(h.kelas, 'justify-center text-[11px]', (x) => gayaKelas(p, x))}`;
}

function banner(p: Proyek, h: HariP): string {
  const bagian: string[] = [];
  if (h.libur) bagian.push(`<div class="text-xs text-slate-600"><span class="rounded bg-red-50 px-1.5 py-0.5 font-bold text-red-700 ring-1 ring-red-200">Libur</span> ${esc(h.libur)}</div>`);
  if (h.status !== 'normal') bagian.push(`<div class="rounded-xl border px-3 py-2 text-sm font-medium ${WARNA_STATUS[h.status] ?? ''}">${teksStatus(p, h)}</div>`);
  if (h.kegiatan) bagian.push(`<div class="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-900"><b>${esc(h.kegiatan.nama)}</b>${h.kegiatan.keteranganPublik ? `<div class="mt-0.5 whitespace-pre-line text-xs text-blue-800">${esc(h.kegiatan.keteranganPublik)}</div>` : ''}</div>`);
  if (h.agenda.length) {
    bagian.push(`<div class="flex flex-wrap gap-1.5">${h.agenda.map((a) => `<span class="rounded-full bg-violet-100 px-2.5 py-1 text-xs text-violet-900" title="${esc(a.jenis)}">${esc(a.nama)}${a.untuk && a.untuk !== 'semua' ? ` · ${esc(a.untuk)}` : ''}</span>`).join('')}</div>`);
  }
  return bagian.length ? `<div class="mb-3 space-y-2">${bagian.join('')}</div>` : '';
}

/** Penjelasan kode guru, ruang, dan mapel yang tampil pada halaman satu kelas/guru/ruang (hari terpilih, atau seluruh pekan). */
function legendaEntitas(p: Proyek, k: Keadaan, mode: ModeP, n: number): string {
  const pk = jadwalPekanTampil(p, k.tanggal, mode, k.id);
  const semuaHariTampil = k.tata !== 'hari' || !!k.semuaHari;
  const tampil = semuaHariTampil ? pk.hari.map((_, i) => i) : [hariPekan(k.tanggal)].filter((i) => i < n);
  return legendaKode(p, k, { baris: [{ hari: pk.hari }] }, tampil, mode) + (mode === 'rombel' ? blokWaliKelas(p, k.id) : mode === 'guru' ? blokWaliGuru(p, k.id) : '');
}

function tampilanHari(p: Proyek, k: Keadaan, hariIni: string): string {
  const mode = k.tab as ModeP;
  const h = jadwalHariTampil(p, k.tanggal, mode, k.id);
  const now = new Date();
  const sekarang = k.tanggal === hariIni ? now.getHours() * 60 + now.getMinutes() : null;
  const daftar = h.elemen
    .map((e) => elemenHtml(p, mode, e, sekarang, e.jenis === 'blok' ? `data-aksi="det" data-tgl="${k.tanggal}" data-a="${e.a}" data-id="${esc(k.id)}"` : ''))
    .join('');
  if (h.status !== 'normal') return banner(p, h);
  if (h.totalJp === 0) {
    const kata = mode === 'rombel' ? 'Belum ada pelajaran terjadwal pada hari ini.' : mode === 'guru' ? 'Tidak ada jadwal mengajar pada hari ini.' : 'Ruang ini tidak dipakai pada hari ini.';
    return `${banner(p, h)}<div class="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-500">${kata}</div>`;
  }
  return `${banner(p, h)}<div class="mb-2 text-xs text-slate-500">${h.totalJp} jam pelajaran${h.skema ? ` · ${esc(h.skema)}` : ''}</div><div class="space-y-2">${daftar}</div>`;
}

// ------------------------------------------------------------------ tabel pekan satu kelas/guru/ruang (bentuk grid: pagi, jam ke-n; istirahat tidak punya baris sendiri)

/**
 * Isi satu kotak di tabel Per pekan / Semua hari: satu baris satu kode, urutannya sama dengan tab Semua dan PDF
 * (kelas: mapel, guru, ruang; guru: kelas, mapel, ruang; ruang: kelas, mapel, guru).
 */
function isiSel(mode: ModeP, it: ItemP): string {
  const guru = it.guru.map((g) => g.kode).join('/');
  const baris: [string, 'judul' | 'biasa' | 'ruang'][] =
    mode === 'rombel' ? [[it.mapel.kode, 'judul'], [guru, 'biasa'], [it.ruang, 'ruang']]
    : mode === 'guru' ? [[it.rombel, 'judul'], [it.mapel.kode, 'biasa'], [it.ruang, 'ruang']]
    : [[it.rombel, 'judul'], [it.mapel.kode, 'biasa'], [guru, 'biasa']];
  const kelas = { judul: 'font-bold', biasa: 'text-[9.5px] text-slate-600', ruang: 'font-mono text-[9.5px] font-semibold text-slate-700' };
  return baris.filter(([t]) => t).map(([t, j]) => `<div class="truncate ${kelas[j]}">${esc(t)}</div>`).join('');
}

/** Posisi (= nomor jam di poster) tiap pelajaran pada satu hari; pembiasaan ikut dihitung sehingga hari tanpa pembiasaan mulai di posisi 1. */
const posisiJam = (h: HariP): ((nomor: number) => number) => {
  const peta = new Map(h.kolom.flatMap((c) => (c.tipe === 'kbm' && c.nomor !== null ? [[c.nomor, Number(c.label)] as const] : [])));
  return (nomor) => peta.get(nomor) ?? nomor;
};

/** Posisi terakhir yang terisi pada hari mana pun. */
const posisiAkhir = (hari: HariP[]): number =>
  Math.max(0, ...hari.flatMap((h) => h.elemen.map((e) => (e.jenis === 'blok' || e.jenis === 'kosong' ? posisiJam(h)(e.b) : e.jenis === 'nonKbm' ? Number(e.label) : 0))));

/** Tabel satu pekan untuk satu kelas/guru/ruang. */
/** Kartu penjelasan bila satu pekan tidak punya pelajaran untuk kelas/guru/ruang yang dipilih. */
function infoTanpaJadwal(mode: ModeP, hari: HariP[]): string {
  const subjek = mode === 'rombel' ? 'kelas ini' : mode === 'guru' ? 'guru ini' : 'ruang ini';
  const alasan = [...new Set(hari.filter((h) => h.status !== 'normal' && h.keterangan).map((h) => h.keterangan))];
  const penyebab = alasan.length
    ? `<p class="mt-1">Pekan ini ${alasan.map((a) => `<b>${esc(a)}</b>`).join(', ')}.</p>`
    : `<p class="mt-1">Tidak ada pelajaran yang terjadwal untuk ${subjek} pada pekan ini.</p>`;
  return `<div class="rounded-xl border border-slate-200 bg-slate-50 px-4 py-5 text-center text-sm text-slate-600" role="status"><div class="font-semibold text-tinta">Tidak ada jadwal pekan ini</div>${penyebab}<p class="mt-2 text-xs text-abu">Pilih pekan lain lewat tombol kalender di bagian atas, atau lihat Kalender untuk kegiatan sekolah.</p></div>`;
}

export function tabelPekan(p: Proyek, k: Keadaan, hariIni: string): string {
  const mode = k.tab as ModeP;
  const pk = jadwalPekanTampil(p, k.tanggal, mode, k.id);
  const hari = pk.hari;
  // pekan tanpa satu pun pelajaran: jelaskan alasannya, bukan tabel kosong yang menciut
  if (!hari.some((h) => h.elemen.some((e) => e.jenis === 'blok'))) return infoTanpaJadwal(mode, hari);
  const maks = posisiAkhir(hari);
  const baris = Array.from({ length: maks }, (_, i) => i + 1);

  const atr = (h: HariP, a: number) => `data-aksi="det" data-tgl="${h.tanggal}" data-a="${a}" data-id="${esc(k.id)}"`;
  const LAJUR = 'border border-white bg-slate-50 p-0 text-center align-middle text-[10px] font-bold tabular-nums text-slate-500';
  const kosongSel = '<td class="border border-white border-l-2 border-l-slate-600 bg-stone-200/50"></td>';
  // isi kotak tiap hari; baris ke-i = nomor jam i+1 menurut poster skema hari itu
  const kolom = hari.map((h) => {
    const sel = new Map<number, string>();
    const lewat = new Set<number>();
    if (h.status !== 'normal') {
      if (baris.length) {
        sel.set(0, `<td rowspan="${baris.length}" class="border border-white border-l-2 border-l-slate-600 p-0.5 align-top"><div class="rounded-md border px-0.5 py-2 text-center text-[10px] ${WARNA_STATUS[h.status] ?? ''}">${teksStatus(p, h)}</div></td>`);
        for (let r = 1; r < baris.length; r++) lewat.add(r);
      }
    } else {
      const pos = posisiJam(h);
      h.elemen.forEach((e) => {
        if (e.jenis === 'nonKbm') {
          const r = Number(e.label) - 1;
          if (r >= 0) {
            sel.set(r, `<td class="border border-white border-l-2 border-l-slate-600 bg-slate-200 text-center align-middle text-[10px] text-slate-700" title="${esc(`${e.nama} ${e.mulai}–${e.selesai}`)}"><b>${esc(e.kode)}</b></td>`);
          }
        } else if (e.jenis === 'istirahat') {
          // tidak ada baris sendiri
        } else {
          const r1 = pos(e.a) - 1;
          const r2 = pos(e.b) - 1;
          if (r1 < 0 || r2 < 0) return;
          for (let r = r1 + 1; r <= r2; r++) lewat.add(r);
          if (e.jenis === 'kosong') sel.set(r1, `<td rowspan="${r2 - r1 + 1}" class="border border-white border-l-2 border-l-slate-600 bg-white"></td>`);
          else {
            const w = warnaMapel(e.item[0]?.mapel.kode ?? '');
            const tip = e.item.map((x) => `${x.mapel.nama} · ${x.rombel}${x.guru.length ? ` · ${x.guru.map((g) => g.nama).join(' & ')}` : ''}${x.ruang ? ` · ${x.ruang}` : ''}`).join('\n');
            sel.set(r1, `<td rowspan="${r2 - r1 + 1}" class="cursor-pointer border border-white border-l-2 border-l-slate-600 px-1 py-0.5 align-top text-[10.5px] leading-tight" style="background:${w.bg};border-left:3px solid ${w.garis}" title="${esc(`${tip}\n${e.mulai}–${e.selesai}`)}" ${atr(h, e.a)}>${e.item.map((x, i) => `<div class="${i ? 'mt-1 border-t border-dashed border-slate-400/50 pt-0.5' : ''}">${isiSel(mode, x)}</div>`).join('')}</td>`);
          }
        }
      });
    }
    return { sel, lewat, status: h.status !== 'normal' };
  });

  const kepalaLajur = '<th class="px-0 py-1 text-center text-[9px] font-semibold text-slate-500" style="background:#f1f5f9" title="Jam ke-">No</th>';
  const kepala = kepalaLajur + hari.map((h) => {
    const bg = h.warna ?? '#64748b';
    const penanda = `<div class="text-[9px] font-normal opacity-80">${esc(skemaPendek(h.skema))}</div>${tandaLibur(h)}`;
    return `<th class="px-0.5 py-1 text-center text-white border-l-2 border-l-slate-600 ${h.tanggal === hariIni ? 'outline outline-2 -outline-offset-2 outline-amber-300' : ''}" style="background:${esc(bg)}"><div class="text-xs font-bold">${esc(h.hari.slice(0, 3))}</div><div class="text-[10px] font-normal opacity-90">${esc(tglPendek(h.tanggal))}</div>${penanda}</th>`;
  }).join('');

  const isi = baris.map((nomor, ri) => {
    // baris yang di semua hari hanya berisi pembiasaan dibuat rendah
    const tinggi = hari.every((h) => h.status !== 'normal' || h.elemen.some((e) => e.jenis === 'nonKbm' && Number(e.label) === nomor)) ? 34 : 46;
    const td = kolom.map((c) => {
      const s = c.sel.get(ri);
      if (c.status) return c.lewat.has(ri) ? '' : (s ?? '');
      // isi kotak dilewati bila tertutup rowspan dari baris di atasnya
      return c.lewat.has(ri) ? '' : (s ?? kosongSel);
    }).join('');
    return `<tr style="height:${tinggi}px"><td class="${LAJUR}">${nomor}</td>${td}</tr>`;
  }).join('');

  const ciri = cirikanHari(hari);
  const alasan = [...new Set(hari.filter((h) => h.status !== 'normal').map((h) => h.keterangan).filter(Boolean))];
  const kosongSemua = baris.length === 0 ? `<tr><td colspan="6" class="px-3 py-6 text-center text-sm text-slate-500">Tidak ada KBM pada pekan ini.${alasan.length ? `<div class="mt-1 text-xs">${alasan.map(esc).join(' · ')}</div>` : ''}</td></tr>` : '';
  return `
    <div class="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table class="w-full table-fixed border-collapse"><colgroup><col style="width:4%">${hari.map(() => '<col>').join('')}</colgroup><thead><tr>${kepala}</tr></thead><tbody>${isi}${kosongSemua}</tbody></table></div>
    ${catatanTabel([
      ciri.blok && `Isi kotak dari atas: ${JUDUL_BARIS[mode]}.`,
      baris.length > 0 && 'Angka di lajur kiri = jam ke- menurut poster skema.',
      ciri.paralel && 'Kotak bergaris putus-putus = kelompok paralel (beberapa pelajaran pada jam yang sama).',
      ciri.gabung && 'Jam berurutan dengan guru dan mapel yang sama digabung; istirahat tidak diberi baris.',
      ciri.blok && 'Sentuh kotak untuk detail.',
    ])}`;
}

/** Semua hari satu kelas/guru/ruang dalam satu tabel: baris = hari, kolom = jam pelajaran (pembiasaan di kolom pertama); jam berurutan yang sama digabung. */
export function tabelHariBaris(p: Proyek, k: Keadaan, hariIni: string): string {
  const mode = k.tab as ModeP;
  const hari = jadwalPekanTampil(p, k.tanggal, mode, k.id).hari;
  const maks = posisiAkhir(hari);
  const lajur = Array.from({ length: maks }, (_, i) => i + 1);
  const SEKAT = 'border border-white';
  const kepala = `<th class="${SEKAT} sticky left-0 z-10 bg-slate-100 px-1 py-1 text-left text-[10px] font-semibold text-slate-500">Hari</th>${lajur.map((n) => `<th class="${SEKAT} bg-slate-100 py-1 text-center text-[11px] font-bold tabular-nums text-slate-600">${n}</th>`).join('')}</tr>`;

  const baris = hari.map((h) => {
    const bg = h.warna ?? '#64748b';
    const sekarang = h.tanggal === hariIni;
    const nama = `<th class="${SEKAT} sticky left-0 z-10 px-1.5 py-1 text-left text-white ${sekarang ? 'outline outline-2 -outline-offset-2 outline-amber-300' : ''}" style="background:${esc(bg)}"><div class="text-xs font-bold">${esc(h.hari.slice(0, 3))}</div><div class="text-[10px] font-normal opacity-90">${esc(tglPendek(h.tanggal))}</div><div class="text-[9px] font-semibold opacity-90">${esc(skemaPendek(h.skema))}</div>${tandaLibur(h)}</th>`;
    if (h.status !== 'normal') {
      return `<tr style="height:50px">${nama}<td colspan="${Math.max(1, lajur.length)}" class="${SEKAT} p-0.5"><div class="rounded-md border px-2 py-2.5 text-center text-xs ${WARNA_STATUS[h.status] ?? ''}">${teksStatus(p, h)}</div></td></tr>`;
    }
    const sel = new Map<number, string>();
    const lewat = new Set<number>();
    const pos = posisiJam(h);
    h.elemen.forEach((e) => {
      if (e.jenis === 'nonKbm') {
        const ci = Number(e.label) - 1;
        if (ci >= 0) sel.set(ci, `<td class="${SEKAT} bg-teal-50 text-center align-middle text-[10px] font-bold text-teal-800" title="${esc(`${e.nama} ${e.mulai}–${e.selesai}`)}">${esc(e.kode)}</td>`);
      } else if (e.jenis !== 'istirahat') {
        const c1 = pos(e.a) - 1;
        const c2 = pos(e.b) - 1;
        if (c1 < 0 || c2 < 0) return;
        for (let c = c1 + 1; c <= c2; c++) lewat.add(c);
        if (e.jenis === 'kosong') sel.set(c1, `<td colspan="${c2 - c1 + 1}" class="${SEKAT} bg-white"></td>`);
        else {
          const w = warnaMapel(e.item[0]?.mapel.kode ?? '');
          const tip = e.item.map((x) => `${x.mapel.nama} · ${x.rombel}${x.guru.length ? ` · ${x.guru.map((g) => g.nama).join(' & ')}` : ''}${x.ruang ? ` · ${x.ruang}` : ''}`).join('\n');
          sel.set(c1, `<td colspan="${c2 - c1 + 1}" class="cursor-pointer ${SEKAT} px-1 py-0.5 align-top text-[10.5px] leading-tight" style="background:${w.bg};border-bottom:3px solid ${w.garis}" title="${esc(`${tip}\n${e.mulai}–${e.selesai}`)}" data-aksi="det" data-tgl="${h.tanggal}" data-a="${e.a}" data-id="${esc(k.id)}">${e.item.map((x) => isiSel(mode, x)).join('<div class="my-0.5 border-t border-white/70"></div>')}</td>`);
        }
      }
    });
    const td = lajur.map((_, ci) => (lewat.has(ci) ? '' : (sel.get(ci) ?? `<td class="${SEKAT} bg-stone-200/50"></td>`))).join('');
    return `<tr style="height:50px">${nama}${td}</tr>`;
  }).join('');

  const ciri = cirikanHari(hari);
  const kosongSemua = lajur.length === 0 ? `<tr><td colspan="2" class="px-3 py-6 text-center text-sm text-slate-500">Tidak ada jam pelajaran pada pekan ini.</td></tr>` : '';
  return `
    <div class="overflow-x-auto rounded-xl border border-slate-200 bg-white"><table class="w-full table-fixed border-collapse" style="min-width:${lajur.length ? Math.max(560, 56 + lajur.length * 58) : 0}px"><colgroup><col style="width:56px">${(lajur.length ? lajur : [0]).map(() => '<col>').join('')}</colgroup><thead><tr>${kepala}</thead><tbody>${baris}${kosongSemua}</tbody></table></div>
    ${catatanTabel([
      lajur.length > 0 && 'Baris = hari, kolom = jam ke- menurut poster skema.',
      ciri.blok && `Isi kotak dari atas: ${JUDUL_BARIS[mode]}.`,
      ciri.gabung && 'Jam berurutan dengan guru dan mapel yang sama digabung; istirahat tidak diberi kolom.',
      ciri.blok && 'Sentuh kotak untuk detail.',
    ])}`;
}

// ------------------------------------------------------------------ tab Semua: matriks semua kelas/guru/ruang

/** Kolom jam (pembiasaan dan pelajaran) satu hari, tanpa kolom istirahat. */
function kolomJam(h: HariP): HariP['kolom'][number][] {
  return h.kolom.filter((c) => c.tipe !== 'istirahat');
}

const JUDUL_BARIS: Record<ModeP, string> = {
  rombel: 'kode mapel, kode guru, kode ruang',
  guru: 'kelas, kode mapel, kode ruang',
  ruang: 'kelas, kode mapel, kode guru',
};

/** Ringkas kelas + JP: JP sama untuk semua kelas ditulis sekali, JP berbeda ditulis per kelas. */
function teksKelasJp(p: Proyek, kelas: JpKelas): string {
  const urut = [...kelas].sort(([a], [b]) => a.localeCompare(b, 'id', { numeric: true }));
  const jp = new Set(urut.map(([, v]) => v));
  const total = urut.reduce((a, [, v]) => a + v, 0);
  const sama = jp.size === 1;
  const daftar = urut.map(([r, v]) => lencana(r, sama ? '' : ` <span class="rounded bg-slate-100 px-1 text-[10px] text-slate-600">${v}</span>`, gayaKelas(p, r))).join('');
  const ringkas = sama ? `${[...jp][0]} JP/kelas${urut.length > 1 ? ` (${total} JP)` : ''}` : `${total} JP (angka di lencana = JP kelas itu)`;
  return `<div class="mt-0.5 flex flex-wrap gap-1">${daftar}</div><div class="mt-0.5 text-slate-500">${ringkas}</div>`;
}

/** Detail pengampu satu mapel (guru dan kelasnya) atau satu guru (mapel dan kelasnya). */
function detailKode(p: Proyek, pg: Pengampu, jenis: 'm' | 'g', kode: string): string {
  const namaGuru = (c: string) => p.master.guru.find((g) => g.kode === c)?.nama ?? c;
  const namaMapel = (c: string) => p.master.mapel.find((m) => m.kode === c)?.nama ?? c;
  const sumber = (jenis === 'm' ? pg.mapel : pg.guru).get(kode);
  if (!sumber?.size) return '<div class="text-slate-500">Tidak ada jadwal pada pekan ini.</div>';
  const baris = [...sumber].sort(([a], [b]) => a.localeCompare(b, 'id', { numeric: true })).map(([lain, kelas]) =>
    `<div class="py-[3px]"><span class="font-semibold text-slate-700">${jenis === 'm' ? `${esc(namaGuru(lain))} <span class="font-mono text-[10px] text-slate-400">${esc(lain)}</span>` : `${esc(lain)} <span class="font-normal text-slate-600">${esc(namaMapel(lain))}</span>`}</span><div class="text-slate-600">${teksKelasJp(p, kelas)}</div></div>`).join('');
  const total = [...sumber.values()].reduce((a, kelas) => a + [...kelas.values()].reduce((x, y) => x + y, 0), 0);
  const nKelas = new Set([...sumber.values()].flatMap((kelas) => [...kelas.keys()])).size;
  return `<div class="mb-0.5 text-[10.5px] text-slate-500">${nKelas} kelas${jenis === 'g' ? ` · ${total} JP pada pekan ini` : ''}</div>${baris}`;
}

/**
 * Bagian Mapel atau Guru di keterangan: tombol buka-tutup (bawaan tertutup), dikelompokkan Normatif / Adaptif / Kejuruan; menyentuh sebuah
 * nama membuka detail pengampunya (guru dan kelas untuk mapel, mapel dan kelas untuk guru) di bawah baris itu.
 */
function bagianKode(p: Proyek, k: Keadaan, jenis: 'm' | 'g', daftar: Map<string, string>): string {
  if (!daftar.size) return '';
  const buka = jenis === 'm' ? !!k.ketMapel : !!k.ketGuru;
  const judul = jenis === 'm' ? 'Mapel' : 'Guru';
  const tombol = tombolLipat(`${judul} <span class="font-normal text-slate-500">(${daftar.size})</span>`, buka, `data-aksi="ketToggle" data-v="${jenis}"`);
  if (!buka) return `<div class="mt-2 rounded-xl border border-slate-200 bg-white px-3 py-1">${tombol}</div>`;
  const pg = pengampuPekan(p, k.tanggal);
  const grup = new Map<GrupKode, [string, string][]>();
  for (const [kode, nama] of daftar) {
    for (const g of jenis === 'm' ? [grupMapel(p, kode)] : grupGuru(p, pg, kode)) grup.set(g, [...(grup.get(g) ?? []), [kode, nama]]);
  }
  const terbuka = new Set(k.ketDetail ?? []);
  const baris = urutanGrup(p, [...grup.keys()]).map((g) => {
    const xs = (grup.get(g) as [string, string][]).sort((a, b) => (jenis === 'm' ? a[0].localeCompare(b[0], 'id', { numeric: true }) : a[1].localeCompare(b[1], 'id')));
    const rows = xs.map(([kode, nama]) => {
      const id = `${jenis}:${kode}`;
      const o = terbuka.has(id);
      return `<div class="border-t border-slate-100"><button type="button" data-aksi="ketDetail" data-v="${esc(id)}" aria-expanded="${o}" class="flex min-h-9 w-full items-center gap-2 py-0.5 text-left text-xs"><span class="${jenis === 'm' ? 'w-14' : 'w-12'} shrink-0 whitespace-nowrap text-[13px] font-bold text-slate-800">${esc(kode)}</span><span class="min-w-0 text-[13px] text-slate-600 ${o ? 'font-semibold text-slate-800' : ''}">${esc(nama)}</span><span class="ml-auto inline-flex shrink-0">${panahBuka(o, false)}</span></button>${o ? `<div class="mb-1 rounded-lg bg-slate-50 px-2 py-1 text-[11px]">${detailKode(p, pg, jenis, kode)}</div>` : ''}</div>`;
    }).join('');
    return `<div class="mt-1.5"><div class="text-[10.5px] font-bold uppercase tracking-wide text-navy-600">${g} <span class="font-normal normal-case text-slate-400">(${xs.length})</span></div><div>${rows}</div></div>`;
  }).join('');
  return `<div class="mt-2 rounded-xl border border-slate-200 bg-white px-3 pb-3 pt-1">${tombol}${baris}<div class="mt-1.5 text-[10px] text-slate-400">Sentuh nama untuk melihat pengampu dan kelasnya (JP menurut pekan yang tampil).</div></div>`;
}

/** Penanda jenis ruang (huruf kecil berwarna) di keterangan; jenis diambil dari Master Data yang diterbitkan. */
function chipTanda(t: TandaRuang): string {
  return `<span class="ml-1 inline-block rounded px-[3px] align-[1px] text-[9px] font-bold leading-[13px]" style="background:${t.bg};color:${t.fg}" title="${esc(t.nama)}">${esc(t.huruf)}</span>`;
}

/**
 * Penjelasan kode yang benar-benar tampil pada tabel: alasan kelas tidak belajar, kegiatan non-KBM (mis. P1), mapel, guru, ruang.
 * Nama dan jenis ruang diambil dari Master Data yang diterbitkan, jadi ikut berubah setelah admin menekan Terapkan.
 * `ruangSelalu` = tampilkan daftar ruang di semua mode (tab Semua).
 */
function legendaKode(p: Proyek, k: Keadaan, m: { baris: { hari: HariP[] }[] }, tampil: number[], mode: ModeP): string {
  const { atas, ruang } = bagianLegenda(p, k, m, tampil, mode);
  return atas + kartuLegenda(ruang);
}

function kartuLegenda(isi: string): string {
  return isi ? `<div class="mt-2 rounded-xl border border-slate-200 bg-white px-3 pb-2.5 pt-1">${isi}</div>` : '';
}

/** Keterangan dalam dua bagian: `atas` = kartu-kartu jadi (alasan dan non-KBM, Mapel, Guru) dan `ruang` = isi kartu Ruang; tab Semua menaruh denah di antaranya. */
function bagianLegenda(p: Proyek, k: Keadaan, m: { baris: { hari: HariP[] }[] }, tampil: number[], mode: ModeP, ruangSelalu = false): { atas: string; ruang: string } {
  const alasan = new Map<string, string>();
  const nonKbm = new Map<string, string>();
  const mapel = new Map<string, string>();
  const guru = new Map<string, string>();
  const ruang = new Map<string, string>();
  for (const b of m.baris) {
    for (const i of tampil) {
      const h = b.hari[i] as HariP;
      if (h.status === 'tidakAktif' && h.alasan) alasan.set(h.alasan.kode, h.alasan.nama);
      if (h.status !== 'normal') continue;
      for (const e of h.elemen) {
        if (e.jenis === 'nonKbm') nonKbm.set(e.kode, e.nama);
        if (e.jenis !== 'blok') continue;
        for (const it of e.item) {
          mapel.set(it.mapel.kode, it.mapel.nama);
          for (const g of it.guru) guru.set(g.kode, g.nama);
          if (it.ruang) ruang.set(it.ruang, it.ruangNama && it.ruangNama !== it.ruang ? it.ruangNama : '');
        }
      }
    }
  }
  const petaRuang = petaRuangKode(p.master.ruang);
  const urut = (mp: Map<string, string>) => [...mp.entries()].sort((x, y) => x[0].localeCompare(y[0], 'id', { numeric: true }));
  const tabel = (xs: [string, string][], chip?: (k: string) => string) =>
    `<table class="w-full text-[11px]"><tbody>${xs.map(([k, n]) => `<tr class="border-t border-slate-100"><td class="w-16 whitespace-nowrap py-[1px] pr-2 align-top font-bold text-slate-800">${chip ? chip(k) : esc(k)}</td><td class="py-[1px] align-top text-slate-600">${esc(n)}</td></tr>`).join('')}</tbody></table>`;
  const bagian = (judul: string, mp: Map<string, string>, chip?: (k: string) => string, catatan = '') => {
    if (!mp.size) return '';
    const xs = urut(mp);
    const isi = xs.length > 10 ? `<div class="grid gap-x-6 sm:grid-cols-2">${tabel(xs.slice(0, Math.ceil(xs.length / 2)), chip)}${tabel(xs.slice(Math.ceil(xs.length / 2)), chip)}</div>` : tabel(xs, chip);
    return `<div class="mt-2"><div class="mb-0.5 text-[11px] font-semibold text-slate-600">${judul}</div>${isi}${catatan}</div>`;
  };
  const chipAlasan = (k: string) => {
    const w = warnaAlasan(k);
    return `<span class="rounded px-1 font-bold" style="background:${w.bg};color:${w.fg}">${esc(k)}</span>`;
  };
  const chipNonKbm = (k: string) => `<span class="rounded bg-slate-200 px-1 font-bold text-slate-700">${esc(k)}</span>`;
  const jenisAda = new Set<Ruang['jenis']>();
  for (const k of ruang.keys()) {
    const r = petaRuang.get(k.trim().toUpperCase());
    if (r) jenisAda.add(satuJenis(r.jenis));
  }
  const chipRuang = (k: string) => {
    const r = petaRuang.get(k.trim().toUpperCase());
    return r ? `${esc(k)}${chipTanda(TANDA_JENIS_RUANG[r.jenis])}` : esc(k);
  };
  const kunci = URUT_JENIS_RUANG.filter((j) => jenisAda.has(j)).map((j) => `<span class="whitespace-nowrap">${chipTanda(TANDA_JENIS_RUANG[j])} ${esc(TANDA_JENIS_RUANG[j].nama)}</span>`).join('');
  const tampilRuang = ruangSelalu || mode === 'rombel' || mode === 'guru';
  const htmlRuang = tampilRuang ? bagian('Ruang', ruang, chipRuang, kunci ? `<div class="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10.5px] text-slate-500">${kunci}</div>` : '') : '';
  const atas =
    kartuLegenda(bagian('Kelas tidak ada KBM di sekolah', alasan, chipAlasan) + bagian('Kegiatan di luar jam pelajaran', nonKbm, chipNonKbm)) +
    bagianKode(p, k, 'm', mapel) +
    (mode === 'rombel' || mode === 'ruang' ? bagianKode(p, k, 'g', guru) : '');
  return { atas, ruang: htmlRuang };
}

/** Kalimat penjelasan di bawah tabel, hanya yang sesuai keadaan tampilan itu. */
function catatanTabel(kalimat: (string | false | undefined)[]): string {
  const isi = kalimat.filter((x): x is string => !!x).join(' ');
  return isi ? `<p class="mt-2 text-[11px] leading-relaxed text-slate-500">${isi}</p>` : '';
}

/** Ringkasan isi beberapa hari: ada kotak paralel, ada jam yang digabung, ada kotak pelajaran. */
function cirikanHari(hari: HariP[]): { paralel: boolean; gabung: boolean; blok: boolean } {
  let paralel = false;
  let gabung = false;
  let blok = false;
  for (const h of hari) {
    if (h.status !== 'normal') continue;
    for (const e of h.elemen) {
      if (e.jenis !== 'blok') continue;
      blok = true;
      if (e.item.length > 1) paralel = true;
      if (e.b > e.a) gabung = true;
    }
  }
  return { paralel, gabung, blok };
}

/** Matriks semua kelas/guru/ruang x semua hari. */
export function tabelSemua(p: Proyek, k: Keadaan, hariIni: string, lebar: number): string {
  const mode = k.baris;
  const m = matriksTampil(p, k.tanggal, mode);
  const tampil = m.hari.map((_, i) => i).filter((i) => k.hariSemua < 0 || i === k.hariSemua);
  const lebarLabel = mode === 'rombel' ? 50 : 40;
  const bobot = (h: HariP) => (h.status === 'normal' ? kolomJam(h).length : 1.5);
  const jumlahBobot = tampil.reduce((a, i) => a + bobot(m.hari[i] as HariP), 0);
  // lebar isi halaman (kontainer 6xl = 1152 px dikurangi bantalan kiri-kanan); kolom diisi sampai penuh bila hanya satu hari dipilih
  const lebarIsi = Math.min(lebar, 1152) - (lebar >= 640 ? 48 : 32) - 2;
  const pas = (lebarIsi - lebarLabel) / Math.max(1, jumlahBobot);
  const dasar = mode === 'rombel' ? 28 : 30;
  const jepit = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
  const satuHari = k.hariSemua >= 0;
  const w = k.zoom === 'peta' ? jepit(pas, 3, satuHari ? 140 : 44) : k.zoom === 'sedang' ? (satuHari ? jepit(pas, dasar, 140) : dasar) : satuHari ? jepit(pas, dasar + 8, 160) : dasar * 1.5;
  const lebar1 = w >= 60;
  const tinggi = k.zoom === 'peta' ? 9 : k.zoom === 'sedang' ? (lebar1 ? 38 : 31) : lebar1 ? 46 : 40;
  // tiap kotak memuat 3 baris kode (mapel / guru / ruang), jadi huruf dibatasi oleh tinggi kotak
  const huruf = Math.min(w >= 60 ? 12 : w >= 40 ? 11 : w >= 30 ? 10 : w >= 22 ? 9 : 8, Math.floor((tinggi - 3) / 3));
  const bacaTeks = w >= 15 && tinggi >= 20;

  // kolom per hari
  const grupHari = tampil.map((i) => {
    const h = m.hari[i] as HariP;
    if (h.status !== 'normal') return { i, h, lebar: [w * 1.5], jumlah: 1 };
    const kj = kolomJam(h);
    return { i, h, lebar: kj.map(() => w), jumlah: kj.length };
  });
  let total = lebarLabel + grupHari.reduce((a, g) => a + g.lebar.reduce((x, y) => x + y, 0), 0);
  // pekan libur/kosong hanya punya sedikit kolom: lebarkan kolom hari agar tabel tetap penuh sampai tepi kanan
  const penuh = grupHari.length > 0 && total < lebarIsi;
  if (penuh) {
    const skala = (lebarIsi - lebarLabel) / (total - lebarLabel);
    for (const g of grupHari) g.lebar = g.lebar.map((x) => x * skala);
    total = lebarIsi;
  }
  // tabel penuh memakai persen agar pas dengan wadahnya (mis. saat ada bilah gulir); tabel yang melebihi layar memakai px
  const ukur = (x: number): string => (penuh ? `${((x / total) * 100).toFixed(3)}%` : `${x.toFixed(1)}px`);
  // garis padat tegas di batas antar hari (awal tiap hari, termasuk sisi kanan terakhir)
  const batasHari: number[] = [];
  let xAwal = lebarLabel;
  for (const g of grupHari) {
    batasHari.push(xAwal);
    xAwal += g.lebar.reduce((a, b) => a + b, 0);
  }
  const hurufBatas = [...batasHari, total].map((x) => `<div class="pointer-events-none absolute bottom-0 top-0 border-l-2 border-solid" style="left:calc(${ukur(x)} - 1px);z-index:6;border-color:rgb(51,65,85)"></div>`).join('');
  const cols = `<col style="width:${lebarLabel}px">${grupHari.flatMap((g) => g.lebar.map((x) => `<col style="width:${ukur(x)}">`)).join('')}`;

  const kepala1 = grupHari.map((g) => `<th colspan="${g.jumlah}" class="sticky top-0 z-20 border-r border-white px-0.5 text-center text-white ${g.h.tanggal === hariIni ? 'outline outline-2 -outline-offset-2 outline-amber-300' : ''}" style="height:20px;background:${esc(g.h.warna ?? '#64748b')}"><span class="text-[10px] font-bold">${esc(g.h.hari.slice(0, 3))} ${Number(g.h.tanggal.slice(8))}</span>${tandaLibur(g.h, 'ml-1')}${g.h.status === 'normal' && !g.h.libur && w * g.jumlah > 90 ? `<span class="ml-1 text-[9px] opacity-80">${esc(skemaPendek(g.h.skema))}</span>` : ''}</th>`).join('');
  const kepala2 = grupHari.flatMap((g) => (g.h.status === 'normal'
    ? kolomJam(g.h).map((c) => `<th class="sticky z-20 border-r border-slate-200 bg-slate-100 p-0 text-center text-[8px] font-semibold text-slate-500" style="top:20px;height:15px">${w >= 9 ? esc(c.label) : ''}</th>`)
    : [`<th class="sticky z-20 border-r border-slate-200 bg-slate-100 p-0 text-center text-[8px] text-slate-500" style="top:20px;height:15px" title="${esc(g.h.keterangan)}">${w >= 15 ? (g.h.status === 'libur' ? 'libur' : '–') : ''}</th>`])).join('');

  let grupLalu = '';
  const isi = m.baris.map((b) => {
    const pisah = b.grup && grupLalu && b.grup !== grupLalu ? 'border-t-2 border-t-slate-400' : '';
    grupLalu = b.grup || grupLalu;
    const sel = grupHari.map((g) => {
      const h = b.hari[g.i] as HariP;
      const bar = barHari(h);
      if (bar) return `<td colspan="${g.jumlah}" class="overflow-hidden whitespace-nowrap border-b border-r border-white text-center font-bold" style="height:${tinggi}px;background:${bar.bg};color:${bar.fg};font-size:${Math.min(huruf, 10)}px" title="${esc(h.keterangan)}">${bacaTeks ? esc(bar.teks) : ''}</td>`;
      // hari umum normal tetapi baris ini tidak (mis. ruang yang tidak dipakai saat kegiatan di sekolah): satu sel selebar hari
      if (h.status !== 'normal') return `<td colspan="${g.jumlah}" class="border-b border-r border-slate-200 bg-slate-100" style="height:${tinggi}px" title="${esc(h.keterangan)}"></td>`;
      return h.elemen.map((e) => {
        if (e.jenis === 'istirahat') return '';
        if (e.jenis === 'nonKbm') return `<td class="border-b border-r border-slate-200 bg-slate-200 text-center text-slate-600" style="height:${tinggi}px;font-size:${huruf - 1}px" title="${esc(e.nama)}">${bacaTeks ? esc(e.kode) : ''}</td>`;
        if (e.jenis === 'kosong') return `<td colspan="${e.jp}" class="border-b border-r border-slate-200 bg-white" style="height:${tinggi}px"></td>`;
        const x = e.item[0] as ItemP;
        const c = warnaMapel(x.mapel.kode);
        const teks = barisKotak(mode, x, e.item.length > 1).map((t, n) => `<span class="block overflow-hidden tracking-tighter ${n === 0 ? 'font-bold' : 'font-medium'}">${namaKelas(p, t, t, true)}</span>`).join('');
        const tip = e.item.map((y) => `${y.rombel} · ${y.mapel.nama}${y.guru.length ? ` · ${y.guru.map((gg) => gg.nama).join(' & ')}` : ''}${y.ruang ? ` · ${y.ruang}` : ''}`).join('\n');
        return `<td colspan="${e.jp}" class="cursor-pointer overflow-hidden whitespace-nowrap border-b border-r border-white text-center" style="height:${tinggi}px;background:${c.bg};border-left:2px solid ${c.garis};font-size:${huruf}px;line-height:1.05" title="${esc(tip)}" data-aksi="det" data-id="${esc(b.id)}" data-tgl="${g.h.tanggal}" data-a="${e.a}">${bacaTeks ? teks : ''}</td>`;
      }).join('');
    }).join('');
    const wk = mode === 'rombel' ? warnaUntukKelas(p, b.id) : undefined;
    return `<tr><th class="sticky left-0 z-10 overflow-hidden whitespace-nowrap border-b border-r border-slate-200 bg-slate-50 px-1 text-left text-[9px] font-bold text-slate-700 ${pisah}" style="height:${tinggi}px${wk ? `;${cssWarnaKelas(wk)}` : ''}" title="${esc(b.label)}">${esc(b.label)}</th>${sel}</tr>`;
  }).join('');

  // tanpa paragraf petunjuk di bawah tabel (permintaan Benny): keterangan kode dan daftar Mapel/Guru langsung di bawah tabel, baru denah
  const ciri = cirikanHari(m.baris.flatMap((b) => tampil.map((i) => b.hari[i] as HariP)));
  const legenda = bagianLegenda(p, k, m, tampil, mode, true);
  const paralel = ciri.paralel ? '<p class="mt-2 text-[11px] text-slate-500">Tanda + = ada kelompok paralel.</p>' : '';
  // hari ini terbuka lebih dulu: tabel digulir agar kolom hari ini tepat di sebelah kolom nama (bila pekan yang tampil memuat hari ini)
  const iHariIni = grupHari.findIndex((g) => g.h.tanggal === hariIni);
  const awalHariIni = iHariIni >= 0 ? Math.max(0, Math.round((batasHari[iHariIni] ?? lebarLabel) - lebarLabel)) : 0;
  const lebarTabel = penuh ? '100%' : `${total.toFixed(0)}px`;
  return `<div id="matriks" data-awal="${awalHariIni}" data-kunci="${esc(`${k.tab}|${k.id}|${k.baris}|${k.tanggal}|${k.zoom}`)}" class="pk-matriks overflow-auto rounded-xl border border-slate-200 bg-white"><div class="relative" style="width:${lebarTabel}"><table class="border-separate border-spacing-0" style="table-layout:fixed;width:${lebarTabel}"><colgroup>${cols}</colgroup>
    <thead><tr><th rowspan="2" class="sticky left-0 top-0 z-30 border-b border-r border-slate-200 bg-slate-100 text-[9px] font-semibold text-slate-500" style="height:35px">${NAMA_MODE[mode]}</th>${kepala1}</tr><tr>${kepala2}</tr></thead><tbody>${isi}</tbody></table>${hurufBatas}</div></div>
    <div class="lg:grid lg:grid-cols-[minmax(0,40rem)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-4">
    <div class="min-w-0 lg:col-start-2 lg:row-start-1">${paralel}${legenda.atas}${mode === 'ruang' ? '' : blokWaliSemua(p, !!k.ketWali)}</div>
    <div class="sticky top-0 z-20 mt-2 bg-kertas lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:top-2"><div class="border border-slate-200 bg-white px-2 py-2 lg:rounded-xl ${legenda.ruang ? 'rounded-t-xl border-b-slate-100 lg:border-b-slate-200' : 'rounded-xl'}">${denahSemat(denahEfektif(p))}</div></div>
    <div class="min-w-0 [--atas:calc(30vh+17px)] lg:col-start-2 lg:row-start-2 lg:[--atas:0px] ${legenda.ruang ? '[&>div]:mt-0 [&>div]:rounded-t-none [&>div]:border-t-0 lg:[&>div]:mt-2 lg:[&>div]:rounded-t-xl lg:[&>div]:border-t' : ''}">${kartuLegenda(legenda.ruang)}</div>
    </div>
    ${m.baris.length === 0 ? '<p class="mt-2 text-sm text-slate-500">Tidak ada data pada pekan ini.</p>' : ''}`;
}

// ------------------------------------------------------------------ rincian (lembar bawah)

/** Isi lembar rincian satu kotak jadwal. */
export function htmlRincian(p: Proyek, mode: ModeP, id: string, tanggal: string, a: number): string {
  const h = jadwalHariTampil(p, tanggal, mode, id);
  const e = h.elemen.find((x) => (x.jenis === 'blok' || x.jenis === 'kosong') && a >= x.a && a <= x.b);
  const nama = daftarEntitasP(p, mode).find((x) => x.id === id)?.label ?? '';
  const judul = `${esc(nama)} · ${esc(h.hari)}, ${esc(tglPanjang(tanggal))}`;
  let isi = '<p class="text-sm text-slate-500">Tidak ada data.</p>';
  if (e && e.jenis === 'blok') {
    isi = `<div class="mb-2 text-sm text-slate-600"><b>${esc(e.mulai)}–${esc(e.selesai)}</b> · ${esc(rentangJam(e.dari, e.sampai))} · ${e.jp} JP</div>` + e.item.map((it) => `<div class="mb-2 rounded-xl border border-slate-200 p-3">
      <div class="text-base font-bold">${esc(it.mapel.nama)} <span class="text-xs font-semibold text-slate-400">${esc(it.mapel.kode)}</span></div>
      <dl class="mt-1 grid grid-cols-[4.5rem_1fr] gap-y-0.5 text-sm"><dt class="text-slate-500">Kelas</dt><dd>${namaKelas(p, it.rombel)}</dd><dt class="text-slate-500">Guru</dt><dd>${it.guru.length ? it.guru.map((g) => `${esc(g.nama)} <span class="text-slate-400">(${esc(g.kode)})</span>`).join('<br>') : '-'}</dd><dt class="text-slate-500">Ruang</dt><dd>${it.ruang ? `<b>${esc(it.ruang)}</b>${it.ruangNama && it.ruangNama !== it.ruang ? ` · ${esc(it.ruangNama)}` : ''}` : 'belum ditentukan'}</dd></dl></div>`).join('');
  }
  return `<div class="fixed inset-0 z-40 bg-black/30" data-aksi="tutupRincian"></div>
    <div class="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-3xl rounded-t-2xl bg-white p-4 pb-6 shadow-2xl" role="dialog" aria-label="Rincian jadwal">
      <div class="mb-2 flex items-start gap-2"><div class="flex-1 text-sm font-semibold text-slate-700">${judul}</div><button class="h-8 w-8 shrink-0 rounded-full bg-slate-100 text-slate-600" data-aksi="tutupRincian" aria-label="Tutup">✕</button></div>${isi}</div>`;
}

// ------------------------------------------------------------------ tanya jadwal

const IKON_TANYA = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';

const WARNA_JAWAB: Record<Jawaban['status'], string> = { ada: 'border-emerald-200 bg-emerald-50', kosong: 'border-slate-200 bg-slate-50', info: 'border-blue-200 bg-blue-50' };

const chipContoh = (kecil: boolean): string => CONTOH_TANYA.map((c) => `<button type="button" data-tanya-contoh="${esc(c)}" class="rounded-full border border-garis bg-white ${kecil ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'} font-medium text-tinta hover:bg-slate-50">${esc(c)}</button>`).join('');

const sesiTanya = (x: Sesi): string =>
  `<li class="grid grid-cols-[3.75rem_1fr] gap-2.5 py-1.5"><div class="tabular-nums leading-tight"><div class="text-[13px] font-bold text-tinta">${esc(x.mulai)}</div><div class="text-[11px] text-abu">${esc(x.selesai)}</div><div class="mt-0.5 text-[10px] text-abu">${esc(x.jam)}</div></div><div class="min-w-0 space-y-1 border-l-2 border-navy-700/20 pl-2.5">${x.tanda ? `<div class="text-[10px] font-bold uppercase tracking-wide text-abu">${esc(x.tanda)}</div>` : ''}${x.isi
    .map((y) => `<div class="flex items-start gap-2"><div class="min-w-0 flex-1"><div class="text-[13px] font-semibold leading-snug text-tinta">${esc(y.judul)}</div>${y.rinci ? `<div class="text-xs leading-snug text-abu">${esc(y.rinci)}</div>` : ''}</div>${y.ruang ? `<span class="shrink-0 text-[11px]">${lencana(y.ruang)}</span>` : ''}</div>`)
    .join('')}</div></li>`;

function hariTanya(h: HariJawab): string {
  const kepala = h.nama ? `<div class="flex items-baseline justify-between gap-2"><h4 class="shrink-0 text-[13px] font-bold text-tinta">${esc(h.nama)}</h4>${h.ket ? `<span class="text-right text-xs text-abu">${esc(h.ket)}</span>` : h.jp ? `<span class="text-[11px] font-semibold text-abu">${h.jp} JP</span>` : ''}</div>` : '';
  return `<div class="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">${kepala}${h.sesi.length ? `<ul class="divide-y divide-slate-100">${h.sesi.map(sesiTanya).join('')}</ul>` : ''}</div>`;
}

/** Keterangan kecil di atas, lalu isinya sebagai kartu per hari atau daftar berjudul. */
function isiTanya(j: Jawaban, p?: Proyek): string {
  const bertata = !!(j.hari?.length || j.butir?.length);
  const catatan = j.baris.length ? `<div class="mt-1 space-y-0.5 ${bertata ? 'text-xs text-abu' : 'text-[13px] text-tinta'} leading-snug">${j.baris.map((b) => `<p>${esc(b)}</p>`).join('')}</div>` : '';
  const hari = j.hari?.length ? `<div class="mt-2 space-y-1.5">${j.hari.map(hariTanya).join('')}</div>` : '';
  const butir = j.butir?.length ? `<ul class="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white px-2.5">${j.butir.map((b) => `<li class="py-1.5"><div class="whitespace-pre-line text-[13px] font-semibold leading-snug text-tinta">${esc(b.judul)}</div>${b.rinci ? `<div class="text-xs leading-snug text-abu">${p && b.kelas ? namaKelas(p, b.rinci, b.kelas) : esc(b.rinci)}</div>` : ''}</li>`).join('')}</ul>` : '';
  return catatan + hari + butir;
}

/** Isi area hasil: saran bila belum ada hasil; bila ada hasil, saran tetap tersedia di bawahnya. */
export function htmlIsiTanya(hasil: HasilTanya | null, p?: Proyek): string {
  const kartu = (j: Jawaban, i: number) => `<section class="rounded-xl border ${WARNA_JAWAB[j.status]} p-3"><h3 class="text-sm font-bold text-tinta">${esc(j.judul)}</h3>${isiTanya(j, p)}${j.lencana?.length ? daftarLencana(j.lencana, 'mt-2 text-xs') : ''}${j.tautan ? `<button type="button" data-tanya-buka="${i}" class="pk-btn mt-2 !h-8 !px-3 text-xs">${esc(j.tautan.label)} →</button>` : ''}</section>`;
  const saran = `<div class="mt-3"><p class="mb-1.5 text-xs text-abu">${hasil ? 'Coba pertanyaan lain:' : 'Contoh pertanyaan (ketuk untuk mencoba):'}</p><div class="flex flex-wrap gap-1.5">${chipContoh(!!hasil)}</div></div>`;
  if (!hasil) return `<p class="text-sm text-abu">Tanyakan dengan kalimat biasa, misalnya jadwal kelas, jadwal guru, jam guru atau ruang yang kosong, atau kegiatan sekolah.</p>${saran}`;
  if (!hasil.jawaban.length) return `<p class="text-sm text-tinta">Belum bisa memahami pertanyaan itu. Sebutkan kelas (mis. <b>XI TE 2</b>), nama atau kode guru, atau ruang, dan bila perlu waktunya (hari ini, besok, Senin, pekan ini, jam ke-3, pukul 09.30).</p>${saran}`;
  return `${hasil.dipahami ? `<p class="mb-2 text-xs text-abu">Dipahami sebagai: <b>${esc(hasil.dipahami)}</b></p>` : ''}<div class="space-y-2">${hasil.jawaban.map(kartu).join('')}</div>${saran}`;
}

export function htmlTanya(teks: string, hasil: HasilTanya | null): string {
  return `<div class="pk-jendela pk-tanya fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" data-tanya-latar>
    <div class="flex max-h-[88vh] w-full max-w-xl flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl" role="dialog" aria-label="Tanya jadwal">
      <div class="flex items-center gap-2 border-b border-garis px-4 py-3"><h2 class="flex-1 text-base font-bold text-tinta">Tanya jadwal</h2><button type="button" data-tanya-tutup class="pk-btn !h-8 !px-3 text-xs">${denganIkon('tutup', 'Tutup', 13)}</button></div>
      <form data-tanya-form class="flex gap-2 px-4 pt-3"><input id="tanyaIsi" type="search" autocomplete="off" value="${esc(teks)}" placeholder="mis. jadwal XI TE 2 besok" class="pk-isian min-w-0 flex-1 py-2.5" aria-label="Pertanyaan"><button type="submit" class="pk-btn !bg-navy-700 !text-white">Cari</button></form>
      <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3" id="tanyaHasil">${htmlIsiTanya(hasil)}</div></div></div>`;
}

// ------------------------------------------------------------------ halaman

export function gambarHalaman(t: Terbit, keadaan: Keadaan, hariIni: string, lebar = 390): string {
  // tab Semua selalu baris kelas, apa pun jenis baris yang tersisa dari tab Guru/Ruang
  const k: Keadaan = keadaan.tab === 'semua' ? { ...keadaan, baris: 'rombel' } : keadaan;
  const p = t.proyek;
  const n = p.polaReguler.length;
  // "Semua kelas" / "Semua guru" / "Semua ruang" = pilihan di jendela pilih tab Guru/Ruang (id '*'): tampil sebagai tabel semua × semua hari
  const semuaKhusus = (k.tab === 'rombel' || k.tab === 'guru' || k.tab === 'ruang') && k.id === '*';
  const semua = k.tab === 'semua' || semuaKhusus;
  const kalender = k.tab === 'kalender';
  const kEf: Keadaan = semuaKhusus ? { ...k, baris: k.tab as ModeP } : k;
  const mode = (semua || kalender ? kEf.baris : k.tab) as ModeP;
  const entitas = daftarEntitasP(p, mode);
  const labelDipilih = semuaKhusus ? `Semua ${NAMA_MODE[mode].toLowerCase()}` : entitas.find((e) => e.id === k.id)?.label ?? `Pilih ${NAMA_MODE[mode].toLowerCase()}`;
  const senin = seninPekan(k.tanggal, n);
  const rentangPekan = `Pekan ${tglPendek(senin)} – ${tglPendek(tambahHari(senin, n - 1))}`;
  const chipHari = (pilihHari: boolean) => Array.from({ length: n }, (_, i) => {
    const tgl = tambahHari(senin, i);
    const aktif = pilihHari ? k.hariSemua === i : !k.semuaHari && tgl === k.tanggal;
    const aksi = pilihHari ? `data-aksi="hariSemua" data-i="${i}"` : `data-aksi="hari" data-tgl="${tgl}"`;
    return `<button ${aksi} aria-pressed="${aktif}" class="pk-chip ${tgl === hariIni ? 'hariini' : ''}"><div class="text-[11px] font-semibold">${esc(NAMA_HARI[i]?.slice(0, 3) ?? '')}</div><div class="text-sm font-bold tabular-nums">${Number(tgl.slice(8))}</div></button>`;
  }).join('');
  const diperbarui = t.diterapkan ? new Date(t.diterapkan).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' }) : '';
  const seg = (aksi: string, atr: string, aktif: boolean, label: string) => `<button data-aksi="${aksi}" ${atr} aria-pressed="${aktif}">${label}</button>`;
  const segTab = (v: Tab, label: string) => `<button role="tab" data-aksi="tab" data-tab="${v}" aria-selected="${k.tab === v}" class="pk-tab">${label}</button>`;
  const segTata = (v: 'hari' | 'pekan', label: string) => seg('tata', `data-tata="${v}"`, k.tata === v, denganIkon(v === 'hari' ? 'hariIni' : 'kalender', label, 14));
  const panah = (aksi: string, simbol: string, label: string) => `<button data-aksi="${aksi}" class="pk-nav" aria-label="${label}">${simbol}</button>`;
  const awal = bacaAwal();
  const jadiAwal = halamanBerbintang(awal, k);
  const namaAwal = kalender ? 'kalender' : semua ? `semua ${NAMA_MODE[mode].toLowerCase()}` : `${NAMA_MODE[mode]} ini`;
  // Bintang = tampilan awal. Menyala: sentuh untuk melepas. Mati: sentuh membuka jendela pilih peran, yang lalu menyalakannya.
  const IKON_NAV = 'inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/10'
  const tombolBintang = `<button data-aksi="bintang" aria-pressed="${jadiAwal}" class="${IKON_NAV} ${jadiAwal ? 'text-kuning' : 'text-white/75'}" aria-label="${jadiAwal ? 'Tampilan awal aktif, sentuh untuk melepas' : 'Atur tampilan awal: pilih peran'}" title="${jadiAwal ? `Tampilan awal aktif (${esc(namaAwal)}). Sentuh untuk melepas.` : 'Atur tampilan awal: pilih peran'}"><svg viewBox="0 0 24 24" width="19" height="19" fill="${jadiAwal ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1L3.2 9.6l6.1-.8z"/></svg></button>`;
  // Pekan selalu pekan berjalan. Ikon kalender kecil (opsional) untuk melompat ke tanggal lain; bila sedang di pekan lain muncul tautan kembali.
  const pekanLain = seninPekan(k.tanggal, n) !== seninPekan(hariKerjaTerdekat(hariIni, n), n);
  const tombolKal = `<label class="${IKON_NAV} relative cursor-pointer ${pekanLain ? 'bg-white/15 text-kuning' : 'text-white/75'}" title="Lihat pekan atau tanggal lain" aria-label="Pilih tanggal">${IKON_TGL}<input id="tgl" type="date" value="${k.tanggal}" class="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label="Pilih tanggal"></label>`;
  const kembaliPekan = pekanLain ? `<button data-aksi="hariIni" class="inline-flex min-h-10 max-w-full items-stretch overflow-hidden rounded-full border border-garis bg-white text-xs font-semibold text-navy-700 shadow-sm"><span class="flex min-w-0 items-center py-1 pl-3 pr-2.5">${esc(rentangPekan)}</span><span class="flex shrink-0 items-center rounded-full bg-kuning px-3 font-bold text-navy-900">${denganIkon('pekanIni', 'Kembali ke pekan ini', 14)}</span></button>` : '';
  // tab Kalender: tombol bagikan menempati tempat ikon tanggal (kalender punya pemilih bulan sendiri)
  const tombolBagi = `<button data-aksi="kaldikBuka" class="${IKON_NAV} text-white/75" aria-haspopup="dialog" aria-label="Unduh atau bagikan kalender pendidikan" title="Unduh atau bagikan kalender pendidikan"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.4 10.7l7.2-4.4M8.4 13.3l7.2 4.4"/></svg></button>`;
  // HP: tab dipindah ke bilah bawah; di kepala halaman tinggal ikon pilih pekan dan bintang
  const pekanHp = `<label class="relative inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-white/30 ${pekanLain ? 'bg-white/15 text-kuning' : 'bg-white/5 text-white'}" title="Lihat pekan atau tanggal lain">${IKON_TGL}<input id="tglHp" type="date" value="${k.tanggal}" class="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label="Pilih tanggal"></label>`;
  const bintangHp = tombolBintang.replace(IKON_NAV, `${IKON_NAV} !h-10 !w-10 border border-white/30 bg-white/5`);
  const kepalaHp = `<div class="flex shrink-0 items-center gap-1.5 sm:hidden">${kalender ? '' : pekanHp}${bintangHp}</div>`;
  const navTab = `<nav class="hidden bg-navy-800 sm:block"><div class="mx-auto flex ${LEBAR_ISI} items-center px-2 sm:px-6"><div class="flex min-w-0 flex-1 overflow-x-auto" role="tablist" aria-label="Tampilan jadwal">${segTab('semua', 'Semua')}${segTab('rombel', 'Kelas')}${segTab('guru', 'Guru')}${segTab('ruang', 'Ruang')}${segTab('kalender', 'Kalender')}</div><div class="flex shrink-0 items-center gap-0.5 pl-1">${kalender ? tombolBagi : tombolKal}${tombolBintang}</div></div></nav>`;
  const judulTgl = k.tata === 'hari' && !k.semuaHari ? `${NAMA_HARI[hariPekan(k.tanggal)] ?? ''}, ${tglPanjang(k.tanggal)}` : rentangPekan;
  const barisPilih = `<div class="flex items-center gap-1.5">${semuaKhusus ? '' : panah('sebelumnya', '‹', `${NAMA_MODE[mode]} sebelumnya`)}<button type="button" id="pilih" data-aksi="pemilihBuka" class="pk-isian flex min-w-0 flex-1 items-center gap-2 py-2.5 text-left" aria-haspopup="dialog" aria-label="Pilih ${NAMA_MODE[mode]} (sekarang: ${esc(labelDipilih)})"><span class="min-w-0 flex-1 truncate font-semibold">${esc(labelDipilih)}</span><span class="shrink-0 text-xs text-abu" aria-hidden="true">Ganti ▾</span></button>${semuaKhusus ? '' : panah('berikutnya', '›', `${NAMA_MODE[mode]} berikutnya`)}</div>`;
  const kontrol = kalender || k.tab === 'semua'
    ? ''
    : semuaKhusus
    ? barisPilih
    : `${barisPilih}
       <div class="flex flex-wrap items-center gap-2">
         <button data-aksi="hariIni" class="pk-btn">${denganIkon('hariIni', 'Hari ini', 15)}</button>
         <div class="pk-seg">${segTata('hari', 'Per hari')}${segTata('pekan', 'Per pekan')}</div></div>
       ${k.tata === 'hari' ? `<div class="flex gap-1.5"><button data-aksi="semuaHari" aria-pressed="${!!k.semuaHari}" class="pk-chip !flex-none px-3 text-xs font-semibold leading-tight">Semua<br>hari</button>${chipHari(false)}</div>` : ''}
       <div class="text-center text-xs font-semibold text-abu">${esc(judulTgl)}</div>`;

  // pekan tanpa jadwal: kartu ringkas menggantikan tabel kosong (berlaku juga untuk tabel semua)
  const sasaranPekan = { mode: semua ? (kEf.baris as ModeP) : mode, id: semua ? '*' : k.id };
  const kosong = !kalender && pekanKosong(p, k.tanggal, sasaranPekan);
  const bagiKaldikHp = `<button type="button" data-aksi="kaldikBuka" class="pk-btn !border-navy-700 !text-navy-700 sm:hidden" aria-haspopup="dialog" aria-label="Unduh atau bagikan kalender pendidikan">${IKON_BAGIKAN_BILAH}Bagikan kalender</button>`;
  const isi = kosong ? kartuPekanKosong(p, k.tanggal, sasaranPekan) : kalender ? gambarKalender(p, k.bulan ?? (k.kalTgl ?? k.tanggal).slice(0, 7), k.kalTgl ?? k.tanggal, hariIni, !!k.kalTahun, bagiKaldikHp) : semua ? tabelSemua(p, kEf, hariIni, lebar) : k.tata === 'hari' ? (k.semuaHari ? tabelHariBaris(p, k, hariIni) : tampilanHari(p, k, hariIni)) : tabelPekan(p, k, hariIni);
  const kodeRuangDipilih = p.master.ruang.find((r) => r.id === k.id)?.kode;
  // denah: selalu terlipat di bawah pada tab satu kelas/guru/ruang; tabel semua menempelkannya sendiri, kecuali saat pekan kosong
  const lipatDenah = `<section class="mt-2"><div class="rounded-xl border border-slate-200 bg-white px-3 py-1 ${k.denah ? 'sticky top-0 z-30' : ''}">${tombolLipat('Denah dan ruang per gedung', !!k.denah, 'data-aksi="denahTukar"')}</div>${k.denah ? `<div class="mt-1">${denahHtml(p.master.ruang, kodeRuangDipilih, true, true, 'sticky top-[3.25rem] z-20 bg-kertas pb-2', denahEfektif(p))}</div>` : ''}</section>`;
  // "Sekarang / Berikutnya": hanya di halaman yang dibintangi (satu kelas atau guru), saat yang dilihat pekan berjalan.
  // Tanpa bintang, atau bintang pada tampilan semua, halaman tetap seperti biasa.
  const pakaiKini = jadiAwal && !kosong && !semua && !pekanLain && (k.tab === 'rombel' || k.tab === 'guru');
  const jamKini = new Date();
  const stripKini = pakaiKini ? `<div id="kini">${htmlSekarang(p, mode, k.id, hariIni, jamKini.getHours() * 60 + jamKini.getMinutes())}</div>` : '';
  const bagikanKelas = !semua && k.tab === 'rombel' ? `<div class="mt-3">${tombolBagikanKelas(entitas.find((e) => e.id === k.id)?.label ?? '')}</div>` : '';
  // wali kelas & guru wali: ada di semua tab kecuali Ruang dan Kalender; tabel semua membawanya sendiri (lihat tabelSemua)
  const blokDenah = kalender
    ? ''
    : !semua
    ? `${legendaEntitas(p, k, mode, n)}${lipatDenah}`
    : kosong
    ? `${lipatDenah}${sasaranPekan.mode === 'ruang' ? '' : blokWaliSemua(p, !!k.ketWali)}`
    : '';
  // kartu libur: libur umum hari ini; libur khusus tingkat (mis. semester) mengikuti pekan yang tampil
  const akhirPekanTampil = tambahHari(senin, 6);
  // saat pekan kosong kartunya sendiri sudah menyebut libur; "Hari ini libur" tetap tampil bila yang dilihat pekan lain
  const infoLibur = kalender
    ? ''
    : kosong
    ? (hariIni >= senin && hariIni <= akhirPekanTampil ? '' : kartuLiburSemua(p, hariIni))
    : kartuLiburSemua(p, hariIni) + (semua
      ? (mode === 'rombel' ? infoLiburTingkat(p, senin, akhirPekanTampil, hariIni) : '')
      : mode === 'rombel' ? kartuLiburKelas(p, k.id, senin, akhirPekanTampil, hariIni) : '');
  const ident = identitasEfektif(p);
  const adaFeedback = alamatFeedbackSah(p.identitas?.umpanBalik);
  const petunjukIos = `<div class="mb-3 flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2.5 text-sm text-blue-900" role="note"><div class="flex-1"><b>Pasang di iPhone/iPad:</b> buka halaman ini di Safari, ketuk ikon <b>Bagikan</b> (kotak dengan panah ke atas), lalu pilih <b>Tambahkan ke Layar Utama</b>.</div><button data-aksi="pasangTutup" class="pk-btn !h-8 !px-2.5 text-xs">Tutup</button></div>`;
  const tombolKepala = 'inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/30 bg-white/5 px-3 text-[13px] font-semibold text-white hover:bg-white/15';
  return `<header class="border-b-[3px] border-navy-600 bg-navy-900 text-white">
      <div class="mx-auto flex ${LEBAR_ISI} items-center gap-3 px-4 py-3 sm:px-6">
        ${logoHtml(ident, 'publik')}
        <div class="min-w-0 flex-1"><div class="truncate text-[10px] font-bold tracking-[0.14em] text-kuning">${namaSekolahKapital(ident)}</div><div class="truncate text-base font-bold leading-tight tracking-tight sm:text-lg">${esc(ident.aplikasi)}</div></div>
        ${k.pasang ? `<button data-aksi="pasang" class="${tombolKepala} max-sm:!hidden" aria-label="Pasang aplikasi" title="Pasang aplikasi di perangkat ini">${IKON_PASANG}<span class="hidden sm:inline">Pasang</span></button>` : ''}
        <button data-aksi="tanyaBuka" class="${tombolKepala} max-sm:!hidden w-10 justify-center !px-0" aria-label="Tanya jadwal" title="Tanya jadwal">${IKON_TANYA}</button>
        <a href="#/panduan" class="${tombolKepala} max-sm:!hidden w-10 justify-center !px-0" aria-label="Panduan dan tanya-jawab" title="Panduan dan tanya-jawab">${IKON_PANDUAN}</a>
        ${kalender ? '' : `<button data-aksi="cetakBuka" class="${tombolKepala} max-sm:!hidden w-10 justify-center !px-0" aria-label="Cetak atau bagikan jadwal" title="Cetak atau bagikan jadwal">${IKON_CETAK}</button>`}${kepalaHp}</div></header>
    ${navTab}
    ${kontrol ? `<div class="border-b border-garis bg-white"><div class="mx-auto ${LEBAR_ISI} space-y-2 px-4 py-3 sm:px-6">${kontrol}</div></div>` : ''}
    <main class="mx-auto ${LEBAR_ISI} px-4 py-4 sm:px-6">${k.pasang === 'ios' && k.petunjukPasang ? petunjukIos : ''}${kembaliPekan && !kalender ? `<div class="mb-2 flex justify-end">${kembaliPekan}</div>` : ''}${infoLibur}${stripKini}${kalender || kosong ? '' : skemaBarHtml(p, k.tanggal)}${isi}${bagikanKelas}${blokDenah}</main>
    <footer class="mx-auto ${LEBAR_ISI} space-y-1 px-4 pb-8 max-sm:pb-28 pt-2 text-center text-[11px] text-abu sm:px-6">${diperbarui ? `<div>Jadwal diperbarui ${esc(diperbarui)} WIB</div>` : ''}<div>Versi ${esc(versiAplikasi)}<span class="max-sm:hidden"> · <a class="underline" href="#/panduan">Panduan</a> · ${adaFeedback ? `<a class="underline" href="#/feedback?dari=${k.tab}">Feedback</a> · ` : ''}<a class="underline" href="./api/">API</a> · <a class="underline" href="#/admin">Admin</a></span></div><div class="text-[10px]">TIM Kurikulum SMK Negeri Bansari</div></footer>
    ${bilahBawahHtml({ tab: k.tab, ...(k.menu ? { menu: k.menu } : {}), pasang: !!k.pasang, feedback: adaFeedback, diperbarui, versi: versiAplikasi })}
    <div id="rincian"></div><div id="dialogCetak"></div>${kalender && k.kaldikBuka ? jendelaKaldik(p, hariIni, k.kalKertas ?? 'A4', k.kalVersi ?? 'app', bisaBagikanBerkas()) : ''}`;
}

const denahCache = new Map<string, Uint8Array>();
/** Gambar denah untuk lampiran cetak; gagal dimuat = cetak tanpa denah (tidak menggagalkan PDF). */
async function muatDenah(ambil: typeof fetch, berkas: string): Promise<Uint8Array | undefined> {
  const ada = denahCache.get(berkas);
  if (ada) return ada;
  for (const alamat of [berkas, cadanganDenah(berkas)]) {
    if (!alamat) continue;
    try {
      const r = await ambil(alamat);
      if (!r.ok) continue;
      const isi = new Uint8Array(await r.arrayBuffer());
      denahCache.set(berkas, isi);
      return isi;
    } catch {
      /* coba alamat berikutnya */
    }
  }
  return undefined;
}

/** Mengambil dan membaca data terbit. */
export async function muatTerbit(ambil: typeof fetch = fetch, alamat = './terbit/jadwal.json'): Promise<{ ok: true; terbit: Terbit } | { ok: false; galat: string }> {
  try {
    const r = await ambil(alamat, { cache: 'no-cache' });
    if (r.status === 404) return { ok: false, galat: 'Jadwal belum diterbitkan.' };
    if (!r.ok) return { ok: false, galat: `Jadwal tidak bisa dimuat (kode ${r.status}).` };
    return bacaTerbit(await r.text());
  } catch {
    return { ok: false, galat: 'Jadwal tidak bisa dimuat. Periksa koneksi internet, lalu muat ulang halaman.' };
  }
}

export async function mulaiPublik(akar: HTMLElement, ambil: typeof fetch = fetch): Promise<void> {
  akar.innerHTML = '<div class="grid min-h-screen place-items-center text-sm text-slate-500">Memuat jadwal…</div>';
  const h = await muatTerbit(ambil);
  if (!h.ok) {
    akar.innerHTML = `<div class="mx-auto max-w-md px-4 py-16 text-center"><div class="text-lg font-bold">${esc(document.title)}</div><p class="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">${esc(h.galat)}</p><p class="mt-6 text-[11px] text-slate-500"><a class="underline" href="#/admin">Admin</a></p></div>`;
    return;
  }
  const t = h.terbit;
  const p = t.proyek;
  terapkanKeDokumen(identitasEfektif(p));
  const n = p.polaReguler.length;
  const hariIni = isoLokal(new Date());
  const pilih = bacaPilihan();
  const k: Keadaan = {
    tab: pilih.tab ?? 'semua',
    baris: pilih.baris ?? 'rombel',
    id: pilih.id ?? '',
    tanggal: pilih.tanggal ?? hariKerjaTerdekat(hariIni, n),
    tata: pilih.tata ?? 'hari',
    zoom: pilih.zoom ?? 'sedang',
    semuaHari: true,
    hariSemua: -1,
    ...(pilih.bulan ? { bulan: pilih.bulan } : {}),
    ...(pilih.kalTgl ? { kalTgl: pilih.kalTgl } : {}),
  };
  // tab Semua kini hanya kelas; tampilan lama "semua guru/ruang" di tab Semua pindah ke pilihan Semua di tab Guru/Ruang
  if (k.tab === 'semua' && k.baris !== 'rombel') {
    k.tab = k.baris;
    k.id = '*';
  }
  if (k.tab === 'semua') k.baris = 'rombel';
  const modeAktif = (): ModeP => (k.tab === 'semua' || k.tab === 'kalender' ? k.baris : k.tab);
  const rapikan = () => {
    // jenis baris sisa tampilan guru/ruang tidak boleh terbawa ke tab Semua (dulu bintang di tab Semua jadi "Semua guru")
    if (k.tab === 'semua') k.baris = 'rombel';
    const daftar = daftarEntitasP(p, modeAktif());
    const semuaPilihan = k.id === '*' && (k.tab === 'rombel' || k.tab === 'guru' || k.tab === 'ruang');
    if (!semuaPilihan && !daftar.some((e) => e.id === k.id)) k.id = k.tab === 'rombel' || k.tab === 'guru' || k.tab === 'ruang' ? '*' : (daftar[0]?.id ?? '');
    if (k.tab !== 'semua' && k.tab !== 'kalender' && k.tata === 'hari' && hariPekan(k.tanggal) >= n) k.tanggal = hariKerjaTerdekat(k.tanggal, n);
  };
  let kunciMatriks = '';
  const gambar = () => {
    rapikan();
    const matriks = document.getElementById('matriks');
    const kiri = matriks?.scrollLeft ?? 0;
    const atas = matriks?.scrollTop ?? 0;
    const yHalaman = window.scrollY;
    const cara = pratinjau ? undefined : caraPasang();
    if (cara) k.pasang = cara;
    else delete k.pasang;
    akar.innerHTML = gambarHalaman(t, k, hariIni, window.innerWidth);
    const baru = document.getElementById('matriks');
    if (baru) {
      // tampilan baru (tab/pilihan/pekan berganti) dimulai dari hari ini; gambar ulang biasa mempertahankan posisi gulir
      const baruDibuka = baru.dataset.kunci !== kunciMatriks;
      kunciMatriks = baru.dataset.kunci ?? '';
      baru.scrollLeft = baruDibuka ? Number(baru.dataset.awal ?? 0) : kiri;
      baru.scrollTop = baruDibuka ? 0 : atas;
    }
    window.scrollTo(0, yHalaman);
    simpanPilihan(k);
  };
  const geser = (arah: 1 | -1) => {
    const daftar = daftarEntitasP(p, modeAktif());
    if (!daftar.length || k.id === '*') return;
    const i = daftar.findIndex((e) => e.id === k.id);
    k.id = (daftar[(i + arah + daftar.length) % daftar.length] as { id: string }).id;
  };
  const langkah = (arah: 1 | -1) => {
    k.tanggal = k.tab !== 'semua' && k.tab !== 'kalender' && k.tata === 'hari' && !k.semuaHari ? langkahHari(k.tanggal, arah, n) : tambahHari(k.tanggal, 7 * arah);
  };

  // unduhan kaldik di tab Kalender: PDF dibuka di pratinjau dalam aplikasi (bisa dibagikan dan diunduh)
  let urlKaldik = '';
  let kaldikSibuk = false;
  const bukaKaldik = async (asli: boolean): Promise<void> => {
    if (kaldikSibuk) return;
    kaldikSibuk = true;
    const tahun = tahunAjaranProyek(p, hariIni);
    const pesan = (s: string) => {
      const el = document.getElementById('kaldikPesan');
      if (el) el.textContent = s;
    };
    pesan('');
    const pulihkan = tombolSibuk(document.querySelector<HTMLButtonElement>('[data-aksi="kaldikLihat"]'), 'Menyiapkan berkas…');
    try {
      // beri kesempatan layar menggambar animasi sebelum perhitungan
      await new Promise((r) => setTimeout(r, 30));
      const nama = `kaldik-${tahun.replace('/', '-')}`;
      let blob: Blob;
      let berkas: string;
      if (asli) {
        const rujukan = kaldikTahun(p, tahun)?.asli;
        const isi = rujukan ? await ambilKaldik(rujukan.berkas, ambil) : null;
        if (!rujukan || !isi) throw new Error('Kaldik asli tidak bisa diambil. Periksa koneksi internet.');
        blob = isi;
        berkas = `${nama}-asli.${rujukan.berkas.split('.').pop()}`;
      } else {
        const logo = await logoUntukPdf(identitasEfektif(p).logo);
        const diperbarui = t.diterapkan ? new Date(t.diterapkan).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' }) : '';
        const kertas = k.kalKertas ?? 'A4';
        blob = new Blob([buatPdfKaldik(p, { tahun, kertas, diperbarui, ...(logo ? { logo } : {}) })], { type: 'application/pdf' });
        berkas = `${nama}-${kertas}.pdf`;
      }
      if (urlKaldik) URL.revokeObjectURL(urlKaldik);
      urlKaldik = URL.createObjectURL(blob);
      bukaPratinjauPdf({ blob, url: urlKaldik, berkas });
    } catch (e) {
      pesan(e instanceof Error ? e.message : String(e));
    } finally {
      pulihkan();
      kaldikSibuk = false;
    }
  };

  let cetak: KeadaanCetak | null = null;
  const gambarDialog = () => {
    const el = document.getElementById('dialogCetak');
    if (el && cetak) el.innerHTML = htmlDialogCetak(cetak, { p, pekan: tglPendek(seninPekan(k.tanggal, p.polaReguler.length)), peringatan: peringatanCetak(p, cetak, k.tanggal), bisaBagikan: bisaBagikanBerkas() });
  };
  const tutupDialog = () => {
    const el = document.getElementById('dialogCetak');
    if (el) el.innerHTML = '';
  };

  // Tanya jadwal: lapisan tersendiri di luar akar agar isian tidak terhapus saat halaman digambar ulang
  let tanyaTeks = '';
  let tanyaHasil: HasilTanya | null = null;
  const lapisTanya = document.createElement('div');
  document.body.appendChild(lapisTanya);
  const gambarTanya = (fokus = false) => {
    lapisTanya.innerHTML = htmlTanya(tanyaTeks, tanyaHasil);
    if (fokus) document.getElementById('tanyaIsi')?.focus();
  };
  const tutupTanya = () => {
    lapisTanya.innerHTML = '';
    tanyaTeks = '';
    tanyaHasil = null;
  };
  const bukaTanya = () => {
    // selalu mulai bersih: isian kosong dan saran tampil, bukan hasil pencarian sebelumnya
    tanyaTeks = '';
    tanyaHasil = null;
    gambarTanya(true);
  };
  const perbaruiHasil = () => {
    const el = document.getElementById('tanyaHasil');
    if (el) el.innerHTML = htmlIsiTanya(tanyaHasil, p);
  };
  const jalankanTanya = (teks: string) => {
    tanyaTeks = teks;
    tanyaHasil = teks.trim() ? tanya(p, teks, kiniJakarta()) : null;
    // di HP papan ketik ditutup setelah mencari, agar hasilnya langsung terlihat penuh
    gambarTanya(!window.matchMedia('(max-width: 639px)').matches);
  };
  lapisTanya.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    if (el.hasAttribute('data-tanya-latar') || el.closest('[data-tanya-tutup]')) return tutupTanya();
    const contoh = el.closest<HTMLElement>('[data-tanya-contoh]');
    if (contoh) return jalankanTanya(contoh.dataset.tanyaContoh ?? '');
    const buka = el.closest<HTMLElement>('[data-tanya-buka]');
    const taut = buka ? tanyaHasil?.jawaban[Number(buka.dataset.tanyaBuka)]?.tautan : undefined;
    if (!taut) return;
    k.tab = taut.tab;
    if (taut.tab === 'kalender') {
      k.bulan = taut.tanggal.slice(0, 7);
      k.kalTgl = taut.tanggal;
    } else {
      k.id = taut.id ?? '';
      k.tanggal = hariKerjaTerdekat(taut.tanggal, n);
    }
    k.semuaHari = false;
    tutupTanya();
    gambar();
    window.scrollTo(0, 0);
  });
  // mengosongkan isian (tombol ×, hapus semua) mengembalikan saran
  lapisTanya.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.id !== 'tanyaIsi') return;
    tanyaTeks = el.value;
    if (!el.value.trim() && tanyaHasil) {
      tanyaHasil = null;
      perbaruiHasil();
    }
  });
  lapisTanya.addEventListener('submit', (e) => {
    e.preventDefault();
    jalankanTanya((document.getElementById('tanyaIsi') as HTMLInputElement | null)?.value ?? '');
  });

  // Pemilih kelas/guru/ruang: jendela kartu, lapisan sendiri agar isian pencarian tidak hilang
  const lapisPemilih = document.createElement('div');
  document.body.appendChild(lapisPemilih);
  let pemilih: KeadaanPemilih | null = null;
  /** jendela pilih banyak kelas di dalam dialog Cetak */
  let pemilihKelas = false;
  const gambarPemilih = (fokusCari = false) => {
    const gulir = lapisPemilih.querySelector<HTMLElement>('#pcIsi')?.scrollTop ?? 0;
    lapisPemilih.innerHTML = pemilihKelas && cetak ? htmlPemilihKelasCetak(p, cetak.kelas) : pemilih ? htmlPemilih(p, pemilih, pemilih.untuk === 'cetak' ? (pemilih.mode === 'guru' ? cetak?.guru : cetak?.ruang) ?? '' : k.id) : '';
    if (pemilihKelas) {
      const isi = lapisPemilih.querySelector<HTMLElement>('#pcIsi');
      if (isi) isi.scrollTop = gulir;
    } else if (pemilih) {
      // fokus ke kartu yang aktif (papan ketik); di ponsel tidak memunculkan papan ketik
      const el = fokusCari ? document.getElementById('pemilihCari') : lapisPemilih.querySelector<HTMLElement>('[data-pemilih-id][aria-pressed="true"]') ?? lapisPemilih.querySelector<HTMLElement>('[data-pemilih-id]');
      el?.focus({ preventScroll: false });
      el?.scrollIntoView?.({ block: 'nearest' });
    }
  };
  const tutupPemilih = () => {
    const dariCetak = pemilihKelas || pemilih?.untuk === 'cetak';
    pemilih = null;
    pemilihKelas = false;
    gambarPemilih();
    if (dariCetak) gambarDialog();
    else document.getElementById('pilih')?.focus();
  };
  // Jendela pilih ditutup hanya lewat tombol ✕ / Selesai (atau Esc di papan ketik), bukan dengan menyentuh di luar jendela.
  lapisPemilih.addEventListener('click', (e) => {
    if (!pemilih && !pemilihKelas) return;
    const t = e.target as HTMLElement;
    if (t.closest('[data-pemilih-tutup]')) return tutupPemilih();
    if (pemilihKelas && cetak) {
      const kartuKelas = t.closest<HTMLElement>('[data-pc-id]');
      const grup = t.closest<HTMLElement>('[data-pc-grup]');
      if (kartuKelas) {
        const id = kartuKelas.dataset.pcId as string;
        cetak.kelas = cetak.kelas.includes(id) ? cetak.kelas.filter((x) => x !== id) : [...cetak.kelas, id];
      } else if (grup) cetak.kelas = ubahKelompokKelas(p, cetak.kelas, grup.dataset.pcGrup as string);
      else return;
      cetak.status = 'pilih';
      delete cetak.url;
      gambarPemilih();
      return;
    }
    if (!pemilih) return;
    const kartu = t.closest<HTMLElement>('[data-pemilih-id]');
    if (kartu) {
      const id = kartu.dataset.pemilihId as string;
      if (pemilih.untuk === 'cetak' && cetak) {
        if (pemilih.mode === 'guru') cetak.guru = id;
        else cetak.ruang = id;
        cetak.status = 'pilih';
        delete cetak.url;
        pemilih = null;
        gambarPemilih();
        gambarDialog();
        return;
      }
      k.id = id;
      pemilih = null;
      gambarPemilih();
      gambar();
      document.getElementById('pilih')?.focus();
      return;
    }
    const huruf = t.closest<HTMLElement>('[data-pemilih-huruf]');
    if (huruf) {
      pemilih = { ...pemilih, huruf: huruf.dataset.pemilihHuruf ?? '' };
      gambarPemilih();
    }
  });
  lapisPemilih.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.id !== 'pemilihCari' || !pemilih) return;
    pemilih.cari = el.value;
    const daftar = document.getElementById('pemilihDaftar');
    if (daftar) daftar.innerHTML = daftarGuruPemilih(p, k.id, pemilih.cari, pemilih.huruf, guruTerpakai(p), !pemilih.untuk);
  });

  // Modal sambutan (pilih peran): lapisan sendiri agar isian pencarian tidak hilang saat halaman digambar ulang
  const lapisSambut = document.createElement('div');
  document.body.appendChild(lapisSambut);
  let sambut: KeadaanSambutan | null = null;
  let sambutOtomatis = false;
  const gambarSambutan = () => {
    lapisSambut.innerHTML = sambut ? htmlSambutan(p, sambut, sambutOtomatis) : '';
  };
  const bukaSambutan = (otomatis: boolean) => {
    sambut = {};
    sambutOtomatis = otomatis;
    gambarSambutan();
  };
  const tutupSambutan = (nanti: boolean) => {
    if (!sambut) return;
    if (nanti && sambutOtomatis) simpanSambutan({ ...bacaSambutan(), ingatkan: tambahHari(hariIni, JEDA_HARI_SAMBUTAN) });
    sambut = null;
    gambarSambutan();
  };
  /** Sebutan halaman yang sedang tampil untuk jendela bintang. */
  const namaHalaman = (): string => {
    if (k.tab === 'kalender') return 'Kalender';
    if (k.tab === 'semua') return `Semua ${k.baris === 'rombel' ? 'kelas' : k.baris}`;
    const mode = k.tab as ModeP;
    const sebutan = mode === 'rombel' ? 'kelas' : mode;
    if (k.id === '*') return `Semua ${sebutan}`;
    const label = daftarEntitasP(p, mode).find((x) => x.id === k.id)?.label ?? '';
    return mode === 'guru' ? label : `${sebutan === 'kelas' ? 'Kelas' : 'Ruang'} ${label}`;
  };
  lapisSambut.addEventListener('click', (e) => {
    if (!sambut) return;
    const t = e.target as HTMLElement;
    // menutup tanpa memilih (sentuh di luar jendela, Esc) tidak dicatat: jendela muncul lagi saat halaman dibuka berikutnya
    if (t.hasAttribute('data-sambut-latar')) return tutupSambutan(false);
    const el = t.closest<HTMLElement>('[data-sambut]');
    if (!el) return;
    const d = el.dataset;
    switch (d.sambut) {
      case 'peran': sambut = { ...sambut, peran: d.peran as Peran }; break;
      case 'kembali': sambut = sambut.ini ? { ini: sambut.ini } : {}; break;
      case 'batal': return tutupSambutan(false);
      case 'lepas':
        simpanAwal(undefined);
        // dilepas: modal sambutan baru mengingatkan lagi setelah masa tunda, bukan saat itu juga
        simpanSambutan({ ...bacaSambutan(), ingatkan: tambahHari(hariIni, JEDA_HARI_SAMBUTAN) });
        tutupSambutan(false);
        gambar();
        return;
      case 'ini':
        if (k.tab === 'semua') simpanAwal({ tab: 'semua', id: '', baris: k.baris, tata: 'pekan', zoom: k.zoom });
        else simpanAwal({ tab: k.tab, id: k.id, tata: k.tata, zoom: k.zoom });
        tutupSambutan(false);
        gambar();
        return;
      case 'jurusan': sambut = { ...sambut, jurusan: d.nilai as string }; break;
      case 'tingkat': sambut = { ...sambut, tingkat: d.nilai as string }; break;
      case 'ruangTukar': sambut = { ...sambut, pilihRuang: !sambut.pilihRuang }; break;
      case 'nanti': return tutupSambutan(true);
      case 'pilih': {
        if (d.tab === 'kalender') {
          simpanAwal({ tab: 'kalender', id: '', tata: 'pekan', zoom: k.zoom });
          k.tab = 'kalender';
          k.bulan = (k.kalTgl ?? k.tanggal).slice(0, 7);
        } else if (d.tab === 'semua') {
          const baris = d.baris as ModeP;
          if (baris === 'rombel') {
            simpanAwal({ tab: 'semua', id: '', baris, tata: 'pekan', zoom: k.zoom });
            k.tab = 'semua';
            k.baris = baris;
            k.hariSemua = -1;
          } else {
            // semua guru / semua ruang = pilihan Semua di tab Guru / Ruang
            simpanAwal({ tab: baris, id: '*', tata: k.tata, zoom: k.zoom });
            k.tab = baris;
            k.id = '*';
            k.hariSemua = -1;
            k.semuaHari = true;
          }
        } else {
          const tab = d.tab as 'rombel' | 'guru' | 'ruang';
          simpanAwal({ tab, id: d.id as string, tata: k.tata, zoom: k.zoom });
          k.tab = tab;
          k.id = d.id as string;
          k.semuaHari = true;
        }
        k.tanggal = hariKerjaTerdekat(hariIni, n);
        sambut = null;
        gambarSambutan();
        gambar();
        window.scrollTo(0, 0);
        return;
      }
      default: return;
    }
    gambarSambutan();
    if (sambut?.peran === 'guru') document.getElementById('sambutCari')?.focus();
  });
  lapisSambut.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.id !== 'sambutCari' || !sambut) return;
    sambut.cari = el.value;
    const q = el.value.trim().toLowerCase();
    const daftar = document.getElementById('sambutDaftar');
    if (daftar) daftar.innerHTML = daftarGuru(daftarEntitasP(p, 'guru').filter((g) => !q || g.label.toLowerCase().includes(q)));
  });

  const tutupMenu = () => {
    delete k.menu;
    document.getElementById('menuBawah')?.remove();
    akar.querySelectorAll('.pk-bawah [aria-expanded="true"]').forEach((x) => x.setAttribute('aria-expanded', 'false'));
  };
  /** Pindah halaman dari menu: entri penjaga tombol Kembali dibuang dulu agar tidak membatalkan perpindahan. */
  const pergi = (ke: string) => {
    if ((history.state as { lapis?: number } | null)?.lapis) {
      window.addEventListener('popstate', () => setTimeout(() => location.assign(ke)), { once: true });
      history.back();
    } else location.assign(ke);
  };
  akar.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-aksi]');
    if (!el) return;
    const d = el.dataset;
    const sheet = document.getElementById('rincian');
    // menu bilah bawah tertutup begitu salah satu isinya dipilih
    if (d.aksi === 'menuJadwal' || d.aksi === 'menuLain') {
      const pilihan: MenuBawah = d.aksi === 'menuJadwal' ? 'jadwal' : 'lain';
      if (k.menu === pilihan) delete k.menu;
      else k.menu = pilihan;
      gambar();
      return;
    }
    if (k.menu) tutupMenu();
    switch (d.aksi) {
      case 'menuTutup':
        return;
      case 'tanyaContoh':
        jalankanTanya(d.teks ?? '');
        return;
      case 'pergi':
        pergi(d.ke ?? '#/');
        return;
      case 'det': {
        const mode = modeAktif();
        if (sheet) sheet.innerHTML = htmlRincian(p, mode, d.id as string, d.tgl as string, Number(d.a));
        return;
      }
      case 'tanyaBuka':
        bukaTanya();
        return;
      case 'tutupRincian':
        if (sheet) sheet.innerHTML = '';
        return;
      case 'tab': {
        const ganti = k.tab !== d.tab;
        k.tab = d.tab as Tab;
        k.semuaHari = true;
        if (ganti && k.tab !== 'semua' && k.tab !== 'kalender') k.id = '';
        if (k.tab === 'kalender') k.bulan = (k.kalTgl ?? k.tanggal).slice(0, 7);
        gambar();
        // tab Kelas/Guru/Ruang langsung membuka jendela pilih (juga saat tab yang sama disentuh lagi)
        if (k.tab === 'rombel' || k.tab === 'guru' || k.tab === 'ruang') {
          pemilih = { mode: k.tab, cari: '', huruf: '' };
          gambarPemilih();
        }
        return;
      }
      case 'kalPilih': k.kalTgl = d.tgl as string; break;
      case 'kalMode': k.kalTahun = d.mode === 'tahun'; break;
      case 'kaldikBuka': k.kaldikBuka = true; break;
      case 'kaldikTutup': delete k.kaldikBuka; break;
      case 'kaldikKertas': k.kalKertas = d.nilai as UkuranKertas; break;
      case 'kaldikPilih': k.kalVersi = d.nilai as VersiKaldik; break;
      case 'kaldikLihat':
        void bukaKaldik(d.versi === 'asli');
        return;
      case 'kalBulan':
        k.bulan = d.bulan as string;
        k.kalTgl = d.tgl ?? `${d.bulan}-01`;
        break;
      case 'kalKeJadwal':
        k.tab = 'semua';
        k.hariSemua = -1;
        k.tanggal = hariKerjaTerdekat(d.tgl as string, n);
        gambar();
        window.scrollTo(0, 0);
        return;
      case 'kalLihatHari':
        // tab Semua tidak lagi punya pilihan hari: tampil seluruh pekan yang memuat tanggal itu
        k.tab = 'semua';
        k.tanggal = hariKerjaTerdekat(d.tgl as string, n);
        k.hariSemua = -1;
        gambar();
        window.scrollTo(0, 0);
        return;
      case 'cetakBuka': {
        cetak = keadaanCetakAwal(p, k.tab, k.baris, k.id, cetak);
        // pekan yang dibuka memakai skema khusus: pilihan skema mengikutinya, supaya tidak salah bagikan skema reguler
        if (skemaKhususPekan(p, k.tanggal)) cetak.skema = 'pekan';
        gambarDialog();
        return;
      }
      case 'cetakTutup':
        tutupDialog();
        return;
      case 'cetakPilih': {
        if (!cetak) return;
        if (d.kunci === 'sasaran') cetak.sasaran = d.nilai as KeadaanCetak['sasaran'];
        else if (d.kunci === 'baris') cetak.baris = d.nilai as ModeP;
        else if (d.kunci === 'semuaSatu') {
          const pakaiGuru = cetak.sasaran === 'guru';
          const sekarang = pakaiGuru ? cetak.guru : cetak.ruang;
          const baru = d.nilai === '*' ? '*' : sekarang && sekarang !== '*' ? sekarang : (daftarEntitasP(p, cetak.sasaran === 'guru' ? 'guru' : 'ruang').find((e) => e.id === (k.tab === cetak?.sasaran ? k.id : ''))?.id ?? '');
          if (pakaiGuru) cetak.guru = baru;
          else cetak.ruang = baru;
          // "Satu guru/ruang" tanpa pilihan: langsung buka jendela pilih
          if (d.nilai === 'satu' && !baru) {
            cetak.status = 'pilih';
            gambarDialog();
            pemilih = { mode: pakaiGuru ? 'guru' : 'ruang', cari: '', huruf: '', untuk: 'cetak' };
            gambarPemilih();
            return;
          }
        } else if (d.kunci === 'gaya') cetak.gaya = d.nilai as Gaya;
        else if (d.kunci === 'kertas') cetak.kertas = d.nilai as UkuranKertas;
        else if (d.kunci === 'skema') cetak.skema = d.nilai as 'reguler' | 'pekan';
        else if (d.kunci === 'tidakAktif') cetak.tidakAktif = d.nilai === 'ya';
        else if (d.kunci === 'lampiranRekap') cetak.lampiranRekap = d.nilai === 'ya';
        else if (d.kunci === 'lampiranKode') cetak.lampiranKode = d.nilai === 'ya';
        cetak.status = 'pilih';
        delete cetak.url;
        gambarDialog();
        return;
      }
      case 'cetakLompat':
        if (!cetak) return;
        k.tanggal = d.tgl as string;
        cetak.status = 'pilih';
        delete cetak.url;
        gambar();
        gambarDialog();
        return;
      case 'bagikanKelas': {
        const kode = daftarEntitasP(p, 'rombel').find((e) => e.id === k.id)?.label ?? '';
        const label = el.querySelector<HTMLElement>('[data-label]');
        void bagikanTautan(`Jadwal kelas ${kode} · ${identitasEfektif(p).aplikasi}`, tautanKelas(location.href, k.id)).then((pesan) => {
          if (pesan && label) label.textContent = pesan;
        });
        return;
      }
      case 'cetakPratinjau':
        if (cetak?.blob && cetak.url) bukaPratinjauPdf({ blob: cetak.blob, url: cetak.url, berkas: cetak.berkas ?? 'jadwal.pdf' });
        return;
      case 'cetakKelasGrup':
        if (!cetak) return;
        cetak.kelas = ubahKelompokKelas(p, cetak.kelas, d.nilai as string);
        cetak.status = 'pilih';
        delete cetak.url;
        gambarDialog();
        return;
      case 'cetakKelasBuka':
        pemilihKelas = true;
        gambarPemilih();
        return;
      case 'cetakGuruBuka':
      case 'cetakRuangBuka':
        pemilih = { mode: d.aksi === 'cetakGuruBuka' ? 'guru' : 'ruang', cari: '', huruf: '', untuk: 'cetak' };
        gambarPemilih();
        return;
      case 'cetakBuat': {
        if (!cetak) return;
        cetak.status = 'membuat';
        gambarDialog();
        const pilihan = { ...cetak };
        // beri kesempatan layar menampilkan "Membuat PDF…" sebelum perhitungan
        setTimeout(async () => {
          if (!cetak) return;
          const denah = pilihan.lampiranKode !== false ? await muatDenah(ambil, denahEfektif(p).berkas) : undefined;
          const logo = await logoUntukPdf(identitasEfektif(p).logo);
          if (!cetak) return;
          try {
            const rencana = rencanaCetak(p, pilihan);
            if ('galat' in rencana) throw new Error(rencana.galat);
            const mode = rencana.mode;
            const diperbarui = t.diterapkan ? new Date(t.diterapkan).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' }) : '';
            const byte = buatPdf(p, { mode, lingkup: rencana.lingkup, id: rencana.id, ...(rencana.ids ? { ids: rencana.ids } : {}), tanggal: k.tanggal, hariIni, skema: pilihan.skema ?? 'reguler', gaya: pilihan.gaya, kertas: pilihan.kertas, sertakanTidakAktif: !!pilihan.tidakAktif, lampiranRekap: rencana.lingkup !== 'rekap' && pilihan.lampiranRekap !== false, lampiranKode: pilihan.lampiranKode !== false, diperbarui, ...(denah ? { denah } : {}), ...(logo ? { logo } : {}) });
            if (cetak.url) URL.revokeObjectURL(cetak.url);
            const blob = new Blob([byte], { type: 'application/pdf' });
            cetak = { ...cetak, status: 'selesai', blob, url: URL.createObjectURL(blob), berkas: namaBerkas(rencana.lingkup, mode, !!rencana.ids), halaman: (new TextDecoder('latin1').decode(byte).match(/\/Type \/Page /g) ?? []).length };
            // pratinjau langsung terbuka: Bagikan dan Unduh ada di sana
            if (document.getElementById('dialogCetak')?.innerHTML) bukaPratinjauPdf({ blob, url: cetak.url as string, berkas: cetak.berkas as string });
          } catch (err) {
            cetak = { ...cetak, status: 'galat', galat: err instanceof Error ? err.message : String(err) };
          }
          gambarDialog();
        }, 30);
        return;
      }
      case 'pasang':
        // petunjuk iPhone/iPad tampil di atas isi halaman
        if (k.pasang !== 'prompt') window.scrollTo(0, 0);
        if (k.pasang === 'prompt') {
          void jalankanPasang().then(() => gambar());
          return;
        }
        k.petunjukPasang = !k.petunjukPasang;
        break;
      case 'pasangTutup': delete k.petunjukPasang; break;
      case 'bintang': {
        if (halamanBerbintang(bacaAwal(), k)) {
          sambut = { hapus: namaHalaman() };
          gambarSambutan();
          return;
        }
        sambut = { ini: namaHalaman() };
        sambutOtomatis = false;
        gambarSambutan();
        return;
      }
      case 'pemilihBuka':
        pemilih = { mode: modeAktif(), cari: '', huruf: '' };
        gambarPemilih();
        return;
      case 'peranBuka': {
        bukaSambutan(false);
        return;
      }
      case 'denahTukar':
      case 'ketToggle': {
        if (d.aksi === 'denahTukar') k.denah = !k.denah;
        else if (d.v === 'm') k.ketMapel = !k.ketMapel;
        else if (d.v === 'w') k.ketWali = !k.ketWali;
        else k.ketGuru = !k.ketGuru;
        // bilah yang ditutup dari posisi menempel tetap berada di tempat jari menyentuhnya
        const sebelum = el.getBoundingClientRect().top;
        gambar();
        const baru = akar.querySelector(d.v ? `[data-aksi="${d.aksi}"][data-v="${d.v}"]` : `[data-aksi="${d.aksi}"]`);
        if (baru) window.scrollBy(0, baru.getBoundingClientRect().top - sebelum);
        return;
      }
      case 'ketDetail': {
        const s = new Set(k.ketDetail ?? []);
        if (s.has(d.v ?? '')) s.delete(d.v ?? '');
        else s.add(d.v ?? '');
        k.ketDetail = [...s];
        break;
      }
      case 'skemaBuka': bukaPenampil(posterSkemaUrl(p, k.tanggal), 'Skema jam pelajaran'); return;
      case 'denahBuka': {
        // alamat yang sedang tampil dipakai, supaya cadangan dari repo ikut terbawa
        const tampil = el.querySelector('img')?.getAttribute('src');
        bukaPenampil(tampil || denahEfektif(p).berkas, 'Denah sekolah');
        return;
      }
      case 'baris': k.baris = d.mode as ModeP; break;
      case 'zoom': k.zoom = d.zoom as Zoom; break;
      case 'tata': k.tata = d.tata as 'hari' | 'pekan'; break;
      case 'hari': k.tanggal = d.tgl as string; k.semuaHari = false; break;
      case 'semuaHari': k.semuaHari = true; break;
      case 'hariSemua': k.hariSemua = Number(d.i); break;
      case 'lompatPekan': k.tanggal = d.tgl as string; break;
      case 'hariIni': k.tanggal = hariKerjaTerdekat(hariIni, n); break;
      case 'maju': langkah(1); break;
      case 'mundur': langkah(-1); break;
      case 'berikutnya': geser(1); break;
      case 'sebelumnya': geser(-1); break;
      default: return;
    }
    gambar();
  });
  akar.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement;
    if ((el.id === 'tgl' || el.id === 'tglHp') && /^\d{4}-\d{2}-\d{2}$/.test(el.value)) k.tanggal = el.value;
    else return;
    gambar();
  });
  let lebarTerakhir = window.innerWidth;
  let penunda: ReturnType<typeof setTimeout> | undefined;
  window.addEventListener('resize', () => {
    // hanya bila lebar berubah (bilah alamat ponsel mengubah tinggi saat menggulir); ditunda agar tidak menggambar tiap piksel
    if (window.innerWidth === lebarTerakhir) return;
    clearTimeout(penunda);
    penunda = setTimeout(() => {
      lebarTerakhir = window.innerWidth;
      gambar();
    }, 150);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      // pratinjau PDF ditutup lebih dulu; dialog Cetak di bawahnya tetap terbuka
      if (pratinjauPdfTerbuka()) return tutupPratinjauPdf();
      const sheet = document.getElementById('rincian');
      if (sheet) sheet.innerHTML = '';
      if (k.kaldikBuka) {
        delete k.kaldikBuka;
        gambar();
      }
      tutupMenu();
      tutupDialog();
      tutupTanya();
      tutupSambutan(false);
      if (pemilih || pemilihKelas) tutupPemilih();
    }
  });
  // Kembali (back) di HP menutup jendela yang terbuka, bukan keluar dari aplikasi
  const penjaga = pasangRiwayatLapis(
    () =>
      !!document.getElementById('penampilGambar') ||
      pratinjauPdfTerbuka() ||
      !!lapisPemilih.innerHTML.trim() ||
      !!lapisSambut.innerHTML.trim() ||
      !!lapisTanya.innerHTML.trim() ||
      !!document.getElementById('rincian')?.innerHTML.trim() ||
      !!document.getElementById('dialogCetak')?.innerHTML.trim() ||
      !!document.getElementById('kaldikLapis') ||
      !!document.getElementById('menuBawah'),
    () => {
      const viewer = document.querySelector<HTMLElement>('#penampilGambar [data-pg="tutup"]');
      if (viewer) return viewer.click();
      if (pratinjauPdfTerbuka()) return tutupPratinjauPdf();
      if (pemilih || pemilihKelas) return tutupPemilih();
      if (lapisSambut.innerHTML.trim()) return tutupSambutan(false);
      if (lapisTanya.innerHTML.trim()) return tutupTanya();
      const sheet = document.getElementById('rincian');
      if (sheet?.innerHTML.trim()) {
        sheet.innerHTML = '';
        return;
      }
      if (k.kaldikBuka) {
        delete k.kaldikBuka;
        gambar();
        return;
      }
      if (document.getElementById('menuBawah')) return tutupMenu();
      tutupDialog();
    },
    () => simpanPilihan(k),
  );
  window.setInterval(penjaga.selaras, 150);
  // strip "Sekarang / Berikutnya" disegarkan sendiri tanpa menggambar ulang halaman
  window.setInterval(() => {
    const el = document.getElementById('kini');
    if (!el || (k.tab !== 'rombel' && k.tab !== 'guru')) return; // #kini hanya ada di halaman berbintang
    const kini = new Date();
    el.innerHTML = htmlSekarang(p, k.tab, k.id, isoLokal(kini), kini.getHours() * 60 + kini.getMinutes());
  }, 30_000);
  pasangPapanKetik();
  saatPasangBerubah(gambar);
  gambar();
  if (!pratinjau && perluSambutan(bacaSambutan(), !!bacaAwal(), hariIni)) bukaSambutan(true);
}
