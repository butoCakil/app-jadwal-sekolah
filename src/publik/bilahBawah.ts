// Navigasi bawah untuk HP (lebar < 640px): Semua, Jadwal (pilih Kelas/Guru/Ruang), tombol tengah (cari + menu lain),
// Kalender, dan Bagikan. Di layar lebar bilah tab dan tombol di kepala halaman tetap dipakai. Tanpa DOM sehingga bisa diuji.

import { esc } from '../ui/util';
import { CONTOH_TANYA } from './tanya';

/** Jendela kecil yang sedang terbuka dari bilah bawah: pilihan Jadwal atau menu tengah. */
export type MenuBawah = 'jadwal' | 'lain';

export interface KeadaanBilah {
  /** tab halaman yang sedang tampil */
  tab: 'semua' | 'kalender' | 'rombel' | 'guru' | 'ruang';
  menu?: MenuBawah;
  /** tombol Pasang hanya tampil bila pemasangan tersedia */
  pasang: boolean;
  diperbarui: string;
  versi: string;
}

const ikon = (isi: string, ukuran = 22) => `<svg viewBox="0 0 24 24" width="${ukuran}" height="${ukuran}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${isi}</svg>`;

const IKON = {
  semua: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  jadwal: '<rect x="3.5" y="4" width="17" height="16" rx="2.5"/><path d="M3.5 9.5h17M9 9.5V20M15 9.5V20"/>',
  tengah: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><circle cx="16.3" cy="16.3" r="3.6"/><path d="m19 19 2.5 2.5"/>',
  kalender: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  bagikan: '<circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.4 10.7l7.2-4.4M8.4 13.3l7.2 4.4"/>',
  kelas: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.5 2.7-5.5 6-5.5s6 2 6 5.5M16 5.5a3 3 0 0 1 0 5.6M18 14.8c2 .7 3 2.5 3 5.2"/>',
  guru: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-4 3-6 7-6s7 2 7 6"/>',
  ruang: '<path d="M5 21V4h11v17M3 21h18M12.5 12.5h.01"/>',
  cari: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  denah: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14"/>',
  jam: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  panduan: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.6M12 17h.01"/>',
  pasang: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19h14"/>',
  api: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>',
  admin: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
};

export const IKON_BAGIKAN_BILAH = ikon(IKON.bagikan, 16);

function tombolBilah(atribut: string, gambar: string, label: string, aktif: boolean): string {
  return `<button type="button" ${atribut} class="flex min-w-0 flex-1 flex-col items-center gap-0.5 text-[11px] font-semibold ${aktif ? 'text-navy-800' : 'text-abu'}"><span class="grid h-7 w-[3.25rem] place-items-center rounded-full ${aktif ? 'bg-blue-100' : ''}">${ikon(gambar)}</span>${label}</button>`;
}

function bilah(k: KeadaanBilah): string {
  const jadwal = k.tab === 'rombel' || k.tab === 'guru' || k.tab === 'ruang';
  const tengah = `<div class="flex flex-1 justify-center"><button type="button" data-aksi="menuLain" aria-haspopup="dialog" aria-expanded="${k.menu === 'lain'}" aria-label="Cari dan menu lainnya" class="-mt-7 grid h-[3.9rem] w-[3.9rem] place-items-center rounded-full border-4 border-white bg-kuning text-navy-900 shadow-lg">${ikon(IKON.tengah, 28)}</button></div>`;
  return `<nav aria-label="Menu bawah" class="pk-bawah fixed inset-x-0 bottom-0 z-30 flex border-t border-garis bg-white px-1 pt-1.5 sm:hidden">
    ${tombolBilah(`data-aksi="tab" data-tab="semua" aria-current="${k.tab === 'semua'}"`, IKON.semua, 'Semua', k.tab === 'semua')}
    ${tombolBilah(`data-aksi="menuJadwal" aria-haspopup="true" aria-expanded="${k.menu === 'jadwal'}"`, IKON.jadwal, 'Jadwal', jadwal || k.menu === 'jadwal')}
    ${tengah}
    ${tombolBilah(`data-aksi="tab" data-tab="kalender" aria-current="${k.tab === 'kalender'}"`, IKON.kalender, 'Kalender', k.tab === 'kalender')}
    ${tombolBilah(`data-aksi="${k.tab === 'kalender' ? 'kaldikBuka' : 'cetakBuka'}" aria-haspopup="dialog" aria-label="${k.tab === 'kalender' ? 'Bagikan atau unduh kalender' : 'Cetak atau bagikan jadwal'}"`, IKON.bagikan, 'Bagikan', false)}
  </nav>`;
}

function menuJadwal(k: KeadaanBilah): string {
  const pilihan = (tab: 'rombel' | 'guru' | 'ruang', gambar: string, label: string) =>
    `<button type="button" data-aksi="tab" data-tab="${tab}" class="flex flex-1 flex-col items-center gap-1.5 rounded-xl border px-1 py-3 text-xs font-semibold ${k.tab === tab ? 'border-navy-800 bg-navy-800 text-white' : 'border-garis bg-white text-tinta'}">${ikon(gambar)}${label}</button>`;
  return `<div id="menuBawah" class="sm:hidden"><button type="button" data-aksi="menuTutup" class="fixed inset-0 z-[25] cursor-default bg-black/40" aria-label="Tutup"></button>
    <div class="pk-atas-bilah fixed left-3 z-[35] flex w-[16.5rem] gap-2 rounded-2xl bg-white p-2 shadow-2xl" role="dialog" aria-label="Pilih jadwal">${pilihan('rombel', IKON.kelas, 'Kelas')}${pilihan('guru', IKON.guru, 'Guru')}${pilihan('ruang', IKON.ruang, 'Ruang')}</div></div>`;
}

function menuLain(k: KeadaanBilah): string {
  const KOTAK = 'flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-xl border border-garis bg-white px-1 py-3 text-xs font-semibold text-tinta';
  const kotak = (atribut: string, gambar: string, label: string) => `<button type="button" ${atribut} class="${KOTAK}"><span class="text-navy-600">${ikon(gambar)}</span>${label}</button>`;
  const pergi = (ke: string, gambar: string, label: string) => kotak(`data-aksi="pergi" data-ke="${ke}"`, gambar, label);
  const kategori = (judul: string, isi: string) => `<div class="min-w-0"><div class="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-abu">${judul}</div><div class="flex gap-2">${isi}</div></div>`;
  return `<div id="menuBawah" class="sm:hidden"><button type="button" data-aksi="menuTutup" class="fixed inset-0 z-40 cursor-default bg-black/40" aria-label="Tutup"></button>
    <div class="pk-lembar fixed inset-x-0 bottom-0 z-[45] max-h-[88vh] space-y-3 overflow-y-auto rounded-t-2xl bg-white px-3.5 pt-3 shadow-2xl" role="dialog" aria-modal="true" aria-label="Cari dan menu lainnya">
      <div class="flex items-center gap-2"><form data-cari-bawah class="flex min-w-0 flex-1 gap-2"><input id="cariBawah" type="search" autocomplete="off" enterkeyhint="search" placeholder="Cari kelas, guru, ruang, atau tanya…" class="pk-isian min-w-0 flex-1 py-2.5" aria-label="Cari atau tanya jadwal"><button type="submit" class="pk-nav" aria-label="Cari">${ikon(IKON.cari, 18)}</button></form><button type="button" data-aksi="menuTutup" class="h-8 w-8 shrink-0 rounded-full bg-slate-100 text-slate-600" aria-label="Tutup">✕</button></div>
      <div class="flex flex-wrap gap-1.5">${CONTOH_TANYA.slice(0, 4).map((c) => `<button type="button" data-aksi="tanyaContoh" data-teks="${esc(c)}" class="rounded-full border border-garis bg-white px-2.5 py-1 text-[11px] font-medium text-tinta">${esc(c)}</button>`).join('')}</div>
      ${kategori('Sekolah', kotak('data-aksi="denahBuka"', IKON.denah, 'Denah') + kotak('data-aksi="skemaBuka"', IKON.jam, 'Skema jam'))}
      ${kategori('Bantuan', pergi('#/panduan', IKON.panduan, 'Panduan') + (k.pasang ? kotak('data-aksi="pasang"', IKON.pasang, 'Pasang aplikasi') : ''))}
      ${kategori('Lanjutan', pergi('./api/', IKON.api, 'API') + pergi('#/admin', IKON.admin, 'Admin'))}
      <div class="text-center text-[11px] leading-relaxed text-abu">${k.diperbarui ? `Jadwal diperbarui ${esc(k.diperbarui)} WIB · ` : ''}Versi ${esc(k.versi)}<br>TIM Kurikulum SMK Negeri Bansari</div>
    </div></div>`;
}

export function bilahBawahHtml(k: KeadaanBilah): string {
  return `${bilah(k)}${k.menu === 'jadwal' ? menuJadwal(k) : k.menu === 'lain' ? menuLain(k) : ''}`;
}
