// Tab Kalender publik: jendela unduh/bagikan kalender pendidikan (versi aplikasi dan asli), dibuka dari tombol Bagikan di bilah tab.

import { kaldikTahun, tahunAjaranProyek } from '../model/kaldik';
import type { Proyek } from '../model/tipe';
import { denganIkon } from '../ui/ikon';
import { esc } from '../ui/util';
import type { UkuranKertas } from './pdf/umum';

export function jendelaKaldik(p: Proyek, hariIni: string, kertas: UkuranKertas): string {
  const tahun = tahunAjaranProyek(p, hariIni);
  const asli = kaldikTahun(p, tahun)?.asli;
  const seg = (['A4', 'F4'] as const).map((u) => `<button data-aksi="kaldikKertas" data-nilai="${u}" aria-pressed="${kertas === u}">${u}</button>`).join('');
  return `<div id="kaldikLapis" class="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
    <button type="button" data-aksi="kaldikTutup" class="absolute inset-0 cursor-default bg-black/40" tabindex="-1" aria-label="Tutup"></button>
    <section class="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-4 shadow-xl sm:rounded-2xl" role="dialog" aria-modal="true" aria-label="Kalender pendidikan">
    <div class="flex items-start gap-3"><h2 class="min-w-0 flex-1 text-base font-bold text-slate-700">Kalender pendidikan ${esc(tahun)}</h2><button type="button" data-aksi="kaldikTutup" class="pk-btn !h-8 !px-3 text-xs">Tutup</button></div>
    <p class="mt-0.5 text-xs text-slate-500">Versi aplikasi dibuat dari daftar kegiatan terbaru (satu lembar mendatar).${asli ? ' Versi asli = berkas dari sekolah.' : ''}</p>
    <div class="mt-2 flex items-center gap-2 text-xs text-slate-500"><span>Kertas</span><div class="pk-seg">${seg}</div></div>
    <div class="mt-2 flex flex-wrap gap-2"><button type="button" data-aksi="kaldikVersi" class="flex min-h-11 flex-1 items-center justify-center rounded-xl bg-navy-800 px-3 text-sm font-semibold text-white">${denganIkon('unduh', 'Versi aplikasi', 16)}</button>
      ${asli ? `<button type="button" data-aksi="kaldikAsli" class="flex min-h-11 flex-1 items-center justify-center rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700">${denganIkon('unduh', 'Versi asli', 16)}</button>` : ''}</div>
    <p id="kaldikPesan" class="mt-1 text-xs text-red-700" role="status"></p></section></div>`;
}
