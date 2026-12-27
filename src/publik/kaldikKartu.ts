// Tab Kalender publik: jendela unduh/bagikan kalender pendidikan (versi aplikasi dan asli), dibuka dari tombol Bagikan (bilah tab; di HP di halaman Kalender dan bilah bawah).

import { kaldikTahun, tahunAjaranProyek } from '../model/kaldik';
import type { Proyek } from '../model/tipe';
import { esc } from '../ui/util';
import type { UkuranKertas } from './pdf/umum';

export type VersiKaldik = 'app' | 'asli';

export function jendelaKaldik(p: Proyek, hariIni: string, kertas: UkuranKertas, versi: VersiKaldik = 'app', bisaBagikan = false): string {
  const tahun = tahunAjaranProyek(p, hariIni);
  const adaAsli = !!kaldikTahun(p, tahun)?.asli;
  const pakai: VersiKaldik = adaAsli ? versi : 'app';
  const seg = (aksi: string, daftar: [string, string][], aktif: string) => `<div class="pk-seg">${daftar.map(([nilai, label]) => `<button data-aksi="${aksi}" data-nilai="${nilai}" aria-pressed="${aktif === nilai}">${label}</button>`).join('')}</div>`;
  const baris = (label: string, isi: string) => `<div class="mt-3 flex items-center gap-3"><span class="w-12 shrink-0 text-xs font-semibold text-slate-500">${label}</span>${isi}</div>`;
  const judul = bisaBagikan ? 'Bagikan atau unduh kalender' : 'Unduh kalender';
  return `<div id="kaldikLapis" class="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
    <button type="button" data-aksi="kaldikTutup" class="absolute inset-0 cursor-default bg-black/40" tabindex="-1" aria-label="Tutup"></button>
    <section class="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-4 shadow-xl sm:rounded-2xl" role="dialog" aria-modal="true" aria-label="${judul}">
    <div class="flex items-start gap-3"><div class="min-w-0 flex-1"><h2 class="text-base font-bold text-slate-700">${judul}</h2><p class="text-xs text-slate-500">Kalender pendidikan ${esc(tahun)}</p></div><button type="button" data-aksi="kaldikTutup" class="pk-btn !h-8 !px-3 text-xs">Tutup</button></div>
    ${adaAsli ? baris('Versi', seg('kaldikPilih', [['app', 'Aplikasi'], ['asli', 'Asli']], pakai)) : ''}
    ${pakai === 'app' ? baris('Kertas', seg('kaldikKertas', [['A4', 'A4'], ['F4', 'F4']], kertas)) : ''}
    <p class="mt-2 text-xs text-slate-500">${pakai === 'app' ? 'Dibuat dari daftar kegiatan terbaru, satu lembar mendatar.' : 'Berkas asli dari sekolah.'}</p>
    <button type="button" data-aksi="kaldikLihat" data-versi="${pakai}" class="mt-3 flex min-h-12 w-full items-center justify-center rounded-xl bg-navy-800 px-3 text-sm font-semibold text-white">Lihat pratinjau</button>
    <p class="mt-1.5 text-center text-[11px] text-slate-500">${bisaBagikan ? 'Bagikan dan Unduh ada di halaman pratinjau.' : 'Unduh ada di halaman pratinjau.'}</p>
    <p id="kaldikPesan" class="mt-1 text-xs text-red-700" role="status"></p></section></div>`;
}
