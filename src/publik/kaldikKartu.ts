// Tab Kalender publik: jendela unduh/bagikan kalender pendidikan (versi aplikasi dan asli), dibuka dari tombol Bagikan di bilah tab.

import { kaldikTahun, tahunAjaranProyek } from '../model/kaldik';
import type { Proyek } from '../model/tipe';
import { esc } from '../ui/util';
import { tombolBerkas } from './pratinjauPdf';
import type { UkuranKertas } from './pdf/umum';

export function jendelaKaldik(p: Proyek, hariIni: string, kertas: UkuranKertas, bisaBagikan = false): string {
  const tahun = tahunAjaranProyek(p, hariIni);
  const asli = kaldikTahun(p, tahun)?.asli;
  const seg = (['A4', 'F4'] as const).map((u) => `<button data-aksi="kaldikKertas" data-nilai="${u}" aria-pressed="${kertas === u}">${u}</button>`).join('');
  const tombol = (versi: 'kaldikVersi' | 'kaldikAsli') =>
    tombolBerkas(`data-aksi="${versi}" data-cara="bagikan"`, `data-aksi="${versi}" data-cara="buka"`, (kelas, isi) => `<button type="button" data-aksi="${versi}" data-cara="unduh" class="${kelas}">${isi}</button>`, bisaBagikan);
  const kartu = (judul: string, ket: string, isi: string) => `<div class="mt-3 rounded-xl border border-slate-200 p-3"><h3 class="text-sm font-bold text-slate-800">${judul}</h3><p class="mb-2 mt-0.5 text-xs text-slate-500">${ket}</p>${isi}</div>`;
  const namaDialog = bisaBagikan ? 'Bagikan atau unduh kalender' : 'Unduh kalender';
  return `<div id="kaldikLapis" class="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
    <button type="button" data-aksi="kaldikTutup" class="absolute inset-0 cursor-default bg-black/40" tabindex="-1" aria-label="Tutup"></button>
    <section class="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-4 shadow-xl sm:rounded-2xl" role="dialog" aria-modal="true" aria-label="${namaDialog}">
    <div class="flex items-start gap-3"><div class="min-w-0 flex-1"><h2 class="text-base font-bold text-slate-700">${namaDialog}</h2><p class="text-xs text-slate-500">Kalender pendidikan ${esc(tahun)}</p></div><button type="button" data-aksi="kaldikTutup" class="pk-btn !h-8 !px-3 text-xs">Tutup</button></div>
    ${kartu('Versi aplikasi', 'Dibuat dari daftar kegiatan terbaru, satu lembar mendatar.', `<div class="mb-2 flex items-center gap-2 text-xs text-slate-500"><span>Kertas</span><div class="pk-seg">${seg}</div></div>${tombol('kaldikVersi')}`)}
    ${asli ? kartu('Versi asli', 'Berkas dari sekolah.', tombol('kaldikAsli')) : ''}
    <p id="kaldikPesan" class="mt-1 text-xs text-red-700" role="status"></p></section></div>`;
}
