// Modal sambutan: pengunjung memilih peran (Siswa, Guru, Lainnya) agar halaman langsung membuka jadwalnya.
// Pilihan disimpan sebagai "tampilan awal" (bintang) di perangkat itu; "Nanti saja" menunda pengingat.

import { namaKelas } from '../ui/namaKelas';
import type { Proyek, Ruang } from '../model/tipe';
import { esc } from '../ui/util';
import { panahBuka } from './panah';
import { daftarEntitasP, type ModeP } from './tampil';
import { ruangDijadwalkan } from '../model/ruang';
import { kelompokRuangHtml } from '../ui/kelompokRuang';

const KUNCI = 'jadwal-publik-sambutan';
/** Jeda (hari) sebelum modal muncul lagi setelah "Nanti saja". Tercantum di modal dan di Panduan. */
export const JEDA_HARI_SAMBUTAN = 1;

export interface CatatanSambutan {
  /** tanggal (YYYY-MM-DD) paling awal modal boleh muncul lagi */
  ingatkan?: string;
}

export function bacaSambutan(): CatatanSambutan {
  try {
    const c = JSON.parse(localStorage.getItem(KUNCI) ?? '{}') as CatatanSambutan;
    // catatan lama "tidakLagi" (tautan Jangan tampilkan lagi, sudah dihapus) sengaja diabaikan
    return typeof c.ingatkan === 'string' ? { ingatkan: c.ingatkan } : {};
  } catch {
    return {};
  }
}

export function simpanSambutan(c: CatatanSambutan): void {
  try {
    localStorage.setItem(KUNCI, JSON.stringify(c));
  } catch {
    /* abaikan */
  }
}

/**
 * Modal tampil otomatis bila belum ada tampilan awal dan masa tunda "Nanti saja" sudah lewat.
 * Menutup jendela tanpa memilih (sentuh di luar, Esc) tidak menunda: jendela muncul lagi saat halaman dibuka berikutnya.
 */
export function perluSambutan(c: CatatanSambutan, adaAwal: boolean, hariIni: string): boolean {
  if (adaAwal) return false;
  return !c.ingatkan || c.ingatkan <= hariIni;
}

export type Peran = 'siswa' | 'guru' | 'lainnya';

export interface KeadaanSambutan {
  peran?: Peran;
  jurusan?: string;
  tingkat?: string;
  cari?: string;
  /** Lainnya › Ruang tertentu */
  pilihRuang?: boolean;
  /** dibuka lewat bintang kosong: nama halaman yang sedang tampil, ditawarkan paling atas */
  ini?: string;
  /** dibuka lewat bintang menyala: konfirmasi melepas bintang halaman ini */
  hapus?: string;
}

/** Hasil pilihan: tab Kelas/Guru/Ruang dengan id, atau tab Semua dengan jenis baris. */
export type PilihanAwal = { tab: 'rombel' | 'guru' | 'ruang'; id: string } | { tab: 'semua'; baris: ModeP };

const TINGKAT = ['X', 'XI', 'XII'];
const KARTU = 'flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left hover:border-navy-600 hover:bg-blue-50';
const CHIP = 'rounded-full border px-3 py-1.5 text-sm font-semibold';
const chip = (aktif: boolean) => `${CHIP} ${aktif ? 'border-navy-700 bg-navy-700 text-white' : 'border-slate-300 bg-white text-tinta hover:bg-slate-50'}`;

const IKON: Record<Peran, string> = {
  siswa: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 9 9-5 9 5-9 5-9-5Z"/><path d="M7 11.5V16c0 1.2 2.2 2.5 5 2.5s5-1.3 5-2.5v-4.5"/><path d="M21 9v5"/></svg>',
  guru: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="7" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M15 4h6v7h-4"/></svg>',
  lainnya: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></svg>',
};

const svg = (d: string) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
/** Ikon kartu di langkah "Tampilan lain". */
const IKON_LAIN = {
  kelas: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14.5h18M9 4v16"/>'),
  guru: svg('<circle cx="9" cy="8" r="3"/><path d="M3.5 19c0-3 2.5-5.5 5.5-5.5s5.5 2.5 5.5 5.5"/><circle cx="17" cy="9" r="2.3"/><path d="M16 13.6c2.6.2 4.5 2.4 4.5 5"/>'),
  ruang: svg('<path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-5h6v5M9 10h.01M15 10h.01"/>'),
  kalender: svg('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  satuRuang: svg('<path d="M4 21h16"/><path d="M6 21V4h9l3 2v15"/><circle cx="13.5" cy="12.5" r=".6" fill="currentColor"/>'),
};

const tombolPilih = (atr: string, label: string, kelas = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-tinta hover:border-navy-600 hover:bg-blue-50') => `<button type="button" data-sambut="pilih" ${atr} class="${kelas}">${label}</button>`;

/** Isi modal sambutan sesuai langkah. */
export function htmlSambutan(p: Proyek, s: KeadaanSambutan, otomatis: boolean): string {
  if (s.hapus !== undefined) return htmlHapusBintang(s.hapus);
  let isi = '';
  if (!s.peran) {
    const kartu = (peran: Peran, judul: string, sub: string) => `<button type="button" data-sambut="peran" data-peran="${peran}" class="${KARTU}"><span class="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-blue-50 text-navy-700">${IKON[peran]}</span><span class="min-w-0 flex-1"><span class="block text-[15px] font-bold text-tinta">${judul}</span><span class="block text-xs text-abu">${sub}</span></span><span class="text-slate-400" aria-hidden="true">›</span></button>`;
    const ini = s.ini
      ? `<button type="button" data-sambut="ini" class="flex w-full items-center gap-3 rounded-xl bg-navy-800 px-4 py-3 text-left text-white"><span class="text-xl text-kuning" aria-hidden="true">★</span><span class="min-w-0 flex-1"><span class="block text-[15px] font-bold">Pilih halaman ini</span><span class="block truncate text-xs text-white/80">${esc(s.ini)}</span></span></button>
      <div class="my-3 flex items-center gap-2 text-xs font-semibold text-abu"><span class="h-px flex-1 bg-garis"></span>atau pilih halaman lain<span class="h-px flex-1 bg-garis"></span></div>`
      : '<p class="text-sm text-slate-600">Pilih peran Anda. Jadwal yang Anda pilih langsung tampil setiap kali halaman ini dibuka di perangkat ini.</p>';
    isi = `${ini}
      <div class="${s.ini ? '' : 'mt-3 '}space-y-2">${kartu('siswa', 'Siswa', 'Pilih jurusan, tingkat, lalu kelas Anda')}${kartu('guru', 'Guru', 'Cari nama atau kode Anda')}${kartu('lainnya', 'Lainnya', 'Semua kelas, guru, atau ruang, satu ruang, dan kalender')}</div>`;
  } else if (s.peran === 'siswa') {
    const rombel = p.master.rombel;
    const jurusan = [...new Set(rombel.map((r) => r.jurusan))].sort((a, b) => a.localeCompare(b));
    const tingkat = TINGKAT.filter((t) => rombel.some((r) => r.tingkat === t && (!s.jurusan || r.jurusan === s.jurusan)));
    const kelas = s.jurusan && s.tingkat ? rombel.filter((r) => r.jurusan === s.jurusan && r.tingkat === s.tingkat).sort((a, b) => a.nomor - b.nomor) : [];
    isi = `<div class="text-xs font-semibold text-abu">1. Jurusan</div><div class="mt-1 flex flex-wrap gap-1.5">${jurusan.map((j) => `<button type="button" data-sambut="jurusan" data-nilai="${esc(j)}" aria-pressed="${s.jurusan === j}" class="${chip(s.jurusan === j)}">${esc(j)}</button>`).join('')}</div>
      <div class="mt-3 text-xs font-semibold text-abu">2. Tingkat</div><div class="mt-1 flex flex-wrap gap-1.5">${tingkat.map((t) => `<button type="button" data-sambut="tingkat" data-nilai="${t}" aria-pressed="${s.tingkat === t}" class="${chip(s.tingkat === t)}">Kelas ${t}</button>`).join('')}</div>
      <div class="mt-3 text-xs font-semibold text-abu">3. Kelas</div>
      ${kelas.length ? `<div class="mt-1 flex flex-wrap gap-2">${kelas.map((r) => tombolPilih(`data-tab="rombel" data-id="${esc(r.id)}"`, namaKelas(p, r.kode))).join('')}</div>` : `<p class="mt-1 text-sm text-abu">${s.jurusan && s.tingkat ? 'Tidak ada kelas untuk pilihan itu.' : 'Pilih jurusan dan tingkat dulu.'}</p>`}`;
  } else if (s.peran === 'guru') {
    const q = (s.cari ?? '').trim().toLowerCase();
    const semua = daftarEntitasP(p, 'guru');
    const cocok = q ? semua.filter((g) => g.label.toLowerCase().includes(q)) : semua;
    isi = `<input id="sambutCari" type="search" autocomplete="off" value="${esc(s.cari ?? '')}" placeholder="Ketik nama atau kode, mis. Benny atau BEN" class="pk-isian w-full py-2.5" aria-label="Cari nama guru">
      <div id="sambutDaftar" class="mt-2">${daftarGuru(cocok)}</div>`;
  } else {
    // Tampilan lain: empat kartu seragam (ikon, judul, keterangan, panah); "Pilih satu ruang" membuka daftar ruang per gedung di bawahnya
    const ruang = p.master.ruang.filter(ruangDijadwalkan);
    const isiKartu = (ikon: string, judulK: string, sub: string, ekor: string) => `<span class="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-blue-50 text-navy-700">${ikon}</span><span class="min-w-0 flex-1"><span class="block text-[15px] font-bold text-tinta">${judulK}</span><span class="block text-xs text-abu">${sub}</span></span>${ekor}`;
    const ekorPanah = '<span class="text-slate-400" aria-hidden="true">›</span>';
    const kartuSemua = (baris: ModeP, ikon: string, judulK: string, sub: string) => tombolPilih(`data-tab="semua" data-baris="${baris}"`, isiKartu(ikon, judulK, sub, ekorPanah), KARTU);
    const kartuRuang = (r: Ruang) => tombolPilih(`data-tab="ruang" data-id="${esc(r.id)}"`, `<span class="block font-mono text-[13px]">${esc(r.kode)}</span><span class="block truncate text-[10px] font-normal text-abu">${esc(r.nama)}</span>`, 'w-[5.6rem] min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-2 text-center text-sm font-semibold text-tinta hover:border-navy-600 hover:bg-blue-50');
    isi = `<div class="space-y-2">${kartuSemua('rombel', IKON_LAIN.kelas, 'Semua kelas', 'Tabel jadwal semua kelas pekan ini')}${kartuSemua('guru', IKON_LAIN.guru, 'Semua guru', 'Tabel jadwal semua guru pekan ini')}${kartuSemua('ruang', IKON_LAIN.ruang, 'Semua ruang', 'Tabel pemakaian semua ruang pekan ini')}
      <button type="button" data-sambut="ruangTukar" aria-expanded="${!!s.pilihRuang}" class="${KARTU}${s.pilihRuang ? ' !border-navy-600 !bg-blue-50' : ''}">${isiKartu(IKON_LAIN.satuRuang, 'Pilih satu ruang', 'Jadwal satu ruang saja, mis. lab atau bengkel', panahBuka(!!s.pilihRuang))}</button>
      ${tombolPilih('data-tab="kalender"', isiKartu(IKON_LAIN.kalender, 'Kalender', 'Kalender akademik dan agenda sekolah', ekorPanah), KARTU)}</div>
      ${s.pilihRuang ? `<div class="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">${ruang.length ? kelompokRuangHtml(ruang, kartuRuang) : '<p class="text-sm text-abu">Belum ada ruang yang dijadwalkan.</p>'}</div>` : ''}`;
  }
  const judul = !s.peran ? (s.ini ? 'Halaman bintang' : 'Selamat datang') : s.peran === 'siswa' ? 'Saya siswa' : s.peran === 'guru' ? 'Saya guru' : 'Tampilan lain';
  const kembali = s.peran ? '<button type="button" data-sambut="kembali" class="pk-btn !h-8 !px-3 text-xs">‹ Kembali</button>' : '';
  const tunda = JEDA_HARI_SAMBUTAN === 1 ? 'besok' : `${JEDA_HARI_SAMBUTAN} hari lagi`;
  const kaki = `<div class="border-t border-garis px-4 py-3">
      <div class="flex items-center gap-3"><button type="button" data-sambut="${s.ini ? 'batal' : 'nanti'}" class="pk-btn !h-9 !px-4 text-sm">${s.ini ? 'Batal' : 'Nanti saja'}</button></div>
      <p class="mt-2 text-[11px] leading-snug text-abu">${otomatis ? `Bila dilewati, pengingat ini muncul lagi ${tunda}. ` : ''}Bisa diubah kapan saja lewat ikon bintang <b>☆</b> di bagian atas halaman.</p></div>`;
  return `<div class="pk-jendela fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" data-sambut-latar>
    <div class="flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl" role="dialog" aria-modal="true" aria-label="Pilih peran">
      <div class="flex items-center gap-2 border-b border-garis px-4 py-3">${kembali}<h2 class="flex-1 text-base font-bold text-tinta">${judul}</h2></div>
      <div class="overflow-y-auto px-4 py-3">${isi}</div>${kaki}</div></div>`;
}

/** Konfirmasi melepas bintang, supaya tidak terlepas hanya karena tersentuh. */
function htmlHapusBintang(nama: string): string {
  return `<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-6" data-sambut-latar>
    <div class="w-full max-w-sm rounded-2xl bg-white p-4 shadow-xl" role="alertdialog" aria-modal="true" aria-label="Hapus bintang">
      <h2 class="text-base font-bold text-tinta">Hapus bintang?</h2>
      <p class="mt-1 text-sm text-slate-600"><b>${esc(nama)}</b> tidak lagi terbuka otomatis saat halaman jadwal dibuka.</p>
      <div class="mt-4 flex gap-2"><button type="button" data-sambut="batal" class="pk-btn !h-11 flex-1 !justify-center">Batal</button><button type="button" data-sambut="lepas" class="h-11 flex-1 rounded-lg bg-red-700 text-sm font-semibold text-white">Hapus bintang</button></div></div></div>`;
}

/** Daftar guru hasil pencarian (dibatasi agar ringan di ponsel). */
export function daftarGuru(cocok: { id: string; label: string }[]): string {
  if (!cocok.length) return '<p class="text-sm text-abu">Tidak ada guru dengan nama atau kode itu.</p>';
  const tampil = cocok.slice(0, 40);
  return `<div class="divide-y divide-slate-100 rounded-xl border border-slate-200">${tampil.map((g) => `<button type="button" data-sambut="pilih" data-tab="guru" data-id="${esc(g.id)}" class="block w-full px-3 py-2 text-left text-sm text-tinta hover:bg-blue-50">${esc(g.label)}</button>`).join('')}</div>${cocok.length > tampil.length ? `<p class="mt-1 text-xs text-abu">${cocok.length - tampil.length} guru lain; ketik lebih lengkap untuk menyaring.</p>` : ''}`;
}
