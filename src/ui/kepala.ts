import type { Tab } from './konteks';
import { brankasSesi } from './brankasSesi';
import { esc } from './util';

/**
 * Bilah atas admin: ikon tab, lampu bentrok, tombol Sinkron yang menandai Lokal/Tersambung, serta menu Impor dan Ekspor
 * (masing-masing satu tombol yang memilih JSON atau Excel). Impor Excel tidak lagi menjadi tab di bilah tab; halamannya
 * dibuka dari menu Impor.
 */

const svg = (isi: string, ukuran = 16): string =>
  `<svg width="${ukuran}" height="${ukuran}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${isi}</svg>`;

export const IKON_KEPALA = {
  langsung: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  grid: svg('<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4M8 13h2M14 13h2M8 17h2"/>'),
  inspektur: svg('<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>'),
  master: svg('<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'),
  skema: svg('<path d="M4 6h16M4 12h10M4 18h7"/><circle cx="18" cy="16" r="3.5"/><path d="M18 14.6V16l1 .8"/>'),
  // Impor = berkas dengan panah masuk; Ekspor = ikon bagikan (tiga titik terhubung), supaya tidak dikira unduh/unggah
  impor: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 15h7M12 12l-3 3 3 3"/>'),
  ekspor: svg('<circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="m8.3 10.7 7.4-4.4M8.3 13.3l7.4 4.4"/>'),
  susun: svg('<path d="m4 20 10-10M14 4v2M14 12v2M10 8h2M16 8h2"/><path d="M19 3l.7 1.6L21 5.3l-1.3.7L19 7.6l-.7-1.6L17 5.3l1.3-.7z"/>'),
  terapkan: svg('<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>'),
  panduan: svg('<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.6"/><path d="M12 17h.01"/>', 18),
  feedback: svg('<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>'),
  publik: svg('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  urungkan: svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
  ulangi: svg('<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>'),
  sinkron: svg('<path d="M21 12a9 9 0 0 0-15-6.7L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 15 6.7L21 16"/><path d="M21 21v-5h-5"/>'),
  json: svg('<path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5a2 2 0 0 0 2 2h1M16 3h1a2 2 0 0 1 2 2v5a2 2 0 0 0 2 2 2 2 0 0 0-2 2v5a2 2 0 0 1-2 2h-1"/>'),
  excel: svg('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>'),
  panah: svg('<path d="m6 9 6 6 6-6"/>', 14),
} as const;

/** Tab di bilah tab. `ikonSaja` = hanya ikon (label tetap dibacakan pembaca layar dan muncul sebagai keterangan). */
export const TAB_KEPALA: { id: Tab; label: string; ikon: string; ikonSaja?: boolean }[] = [
  { id: 'langsung', label: 'Jadwal Berlangsung', ikon: IKON_KEPALA.langsung },
  { id: 'grid', label: 'Periode & Jadwal', ikon: IKON_KEPALA.grid },
  { id: 'susun', label: 'Susun Otomatis', ikon: IKON_KEPALA.susun },
  { id: 'inspektur', label: 'Conflict Inspector', ikon: IKON_KEPALA.inspektur },
  { id: 'terapkan', label: 'Terapkan', ikon: IKON_KEPALA.terapkan },
  { id: 'skema', label: 'Skema & Kalender', ikon: IKON_KEPALA.skema },
  { id: 'master', label: 'Master Data', ikon: IKON_KEPALA.master },
  { id: 'feedback', label: 'Feedback', ikon: IKON_KEPALA.feedback },
  { id: 'panduan', label: 'Panduan', ikon: IKON_KEPALA.panduan, ikonSaja: true },
];

export type MenuKepala = '' | 'impor' | 'ekspor';

/** Keadaan sambungan tombol Sinkron: Tersambung (kunci 'repo') = token GitHub terbuka, Terkunci = brankas ada tetapi PIN belum dimasukkan, Lokal = tanpa token. */
export type KeadaanSambung = 'repo' | 'terkunci' | 'lokal' | 'memuat';

export function keadaanSambung(): KeadaanSambung {
  const v = brankasSesi;
  if (!v.dimuat) return 'memuat';
  if (v.terbuka && v.token) return 'repo';
  if (v.brankas && !v.terbuka) return 'terkunci';
  return 'lokal';
}

const SAMBUNG: Record<KeadaanSambung, { titik: string; label: string; judul: string }> = {
  repo: { titik: 'bg-emerald-400', label: 'Tersambung', judul: 'Tersambung ke GitHub (token terbuka). Klik untuk membandingkan dan menyamakan data admin dengan GitHub.' },
  terkunci: { titik: 'bg-amber-400', label: 'Terkunci', judul: 'Lokal: token GitHub tersimpan tetapi terkunci. Klik Sinkron untuk membuka dengan PIN, atau tetap mengambil data dari GitHub.' },
  lokal: { titik: 'bg-slate-400', label: 'Lokal', judul: 'Lokal: tanpa token GitHub, draf hanya di peramban ini. Klik Sinkron tetap bisa mengambil data dari GitHub; mengirim perlu token.' },
  memuat: { titik: 'bg-slate-500', label: '…', judul: 'Bandingkan dan samakan data admin dengan GitHub' },
};

/** Tombol Sinkron: fungsi klik tetap sama (membuka jendela Sinkron); titik warna + label kecil menandai Lokal/Tersambung. */
export function tombolSinkron(): string {
  const s = SAMBUNG[keadaanSambung()];
  return `<button class="tombol inline-flex items-center gap-1.5 !px-2 sm:!px-3" data-aksi="snBuka" data-sambung="${keadaanSambung()}" title="${esc(s.judul)}" aria-label="Sinkron (${esc(s.label)})">${IKON_KEPALA.sinkron}<span class="hidden sm:inline">Sinkron</span><span class="inline-flex items-center gap-1 rounded-full bg-white/10 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide"><span class="h-1.5 w-1.5 rounded-full ${s.titik}"></span>${esc(s.label)}</span></button>`;
}

/** Tombol pembuka menu Impor/Ekspor. */
export function tombolMenu(jenis: Exclude<MenuKepala, ''>, terbuka: boolean): string {
  const label = jenis === 'impor' ? 'Impor' : 'Ekspor';
  const judul = jenis === 'impor' ? 'Impor dari JSON (cadangan/draf) atau Excel (Pembagian Tugas)' : 'Ekspor ke Excel (jadwal pekan acuan) atau JSON (cadangan lengkap)';
  return `<button class="tombol inline-flex items-center gap-1 !px-2 sm:gap-1.5 sm:!px-3" data-aksi="kpMenu" data-menu="${jenis}" data-menu-kepala aria-haspopup="menu" aria-expanded="${terbuka}" aria-label="${label}" title="${esc(judul)}">${IKON_KEPALA[jenis]}<span class="hidden sm:inline">${label}</span><span class="hidden sm:inline">${IKON_KEPALA.panah}</span></button>`;
}

const butirMenu = (aksi: string, ikon: string, judul: string, ket: string, ekstra = ''): string =>
  `<button role="menuitem" class="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left hover:bg-slate-100" data-aksi="${aksi}" ${ekstra}><span class="mt-0.5 text-navy-600">${ikon}</span><span><span class="block text-sm font-semibold text-slate-800">${judul}</span><span class="block text-xs text-slate-500">${ket}</span></span></button>`;

/** Isi menu yang terbuka; posisinya diatur `letakkanMenu` setelah digambar (fixed, agar tidak terpotong baris tombol yang bisa digulir). */
export function renderMenuKepala(menu: MenuKepala): string {
  if (!menu) return '';
  const isi = menu === 'impor'
    ? butirMenu('kpImporJson', IKON_KEPALA.json, 'JSON', 'Cadangan lengkap, berkas admin dari GitHub, atau draf lama') +
      butirMenu('kpImporExcel', IKON_KEPALA.excel, 'Excel', 'Pembagian Tugas (guru, mapel, rombel, beban)')
    : butirMenu('cdExcel', IKON_KEPALA.excel, 'Excel', 'Jadwal pekan acuan: Kelas, Guru, Ruang, Daftar, Beban guru, Kode') +
      butirMenu('cdBuka', IKON_KEPALA.json, 'JSON', 'Cadangan lengkap: draf, dataset, pengaturan asisten');
  return `<div id="menuKepala" role="menu" data-menu-kepala="${menu}" class="fixed z-50 w-72 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl" style="visibility:hidden">${isi}</div>`;
}

/** Menempatkan menu tepat di bawah tombolnya, dijepit di dalam layar. */
export function letakkanMenu(): void {
  const m = document.getElementById('menuKepala');
  if (!m) return;
  const t = document.querySelector<HTMLElement>(`[data-aksi="kpMenu"][data-menu="${m.dataset.menuKepala}"]`);
  if (!t) return;
  const r = t.getBoundingClientRect();
  const lebar = m.offsetWidth;
  const kiri = Math.max(8, Math.min(r.right - lebar, window.innerWidth - lebar - 8));
  m.style.left = `${kiri}px`;
  m.style.top = `${r.bottom + 6}px`;
  m.style.visibility = '';
}

/** Lampu bentrok di baris judul: titik hijau (tanpa bentrok) atau merah dengan jumlah. Klik = Conflict Inspector. */
export function lampuBentrok(n: number): string {
  return n === 0
    ? `<button class="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-400/25" data-aksi="keInspektur" title="Tidak ada bentrok atau pelanggaran aturan" aria-label="0 bentrok"><span class="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_6px_2px_rgba(52,211,153,0.6)]"></span><span>0<span class="hidden sm:inline"> Bentrok</span></span></button>`
    : `<button class="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-red-500/20 px-2 py-0.5 text-xs font-bold text-red-100 hover:bg-red-500/30" data-aksi="keInspektur" title="${n} bentrok. Lihat di Conflict Inspector" aria-label="${n} bentrok"><span class="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500 shadow-[0_0_6px_2px_rgba(239,68,68,0.7)]"></span><span>${n}<span class="hidden sm:inline"> Bentrok</span></span></button>`;
}

/** Tombol ikon saja (Halaman publik, Urungkan, Ulangi). */
export function tombolIkon(isi: { aksi?: string; href?: string; ikon: string; judul: string; mati?: boolean }): string {
  const kelas = 'tombol inline-flex h-[34px] w-[34px] sm:w-[38px] items-center justify-center !px-0 disabled:opacity-40';
  return isi.href
    ? `<a class="${kelas}" href="${isi.href}" title="${esc(isi.judul)}" aria-label="${esc(isi.judul)}">${isi.ikon}</a>`
    : `<button class="${kelas}" data-aksi="${isi.aksi}" ${isi.mati ? 'disabled' : ''} title="${esc(isi.judul)}" aria-label="${esc(isi.judul)}">${isi.ikon}</button>`;
}
