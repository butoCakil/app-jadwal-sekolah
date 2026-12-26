// Tab Kalender publik: kartu unduhan kalender pendidikan (versi aplikasi dan asli).

import { kaldikTahun, tahunAjaranProyek } from '../model/kaldik';
import type { Proyek } from '../model/tipe';
import { denganIkon } from '../ui/ikon';
import { esc } from '../ui/util';
import type { UkuranKertas } from './pdf/umum';

export function kartuKaldikPublik(p: Proyek, hariIni: string, kertas: UkuranKertas): string {
  const tahun = tahunAjaranProyek(p, hariIni);
  const asli = kaldikTahun(p, tahun)?.asli;
  const seg = (['A4', 'F4'] as const).map((u) => `<button data-aksi="kaldikKertas" data-nilai="${u}" aria-pressed="${kertas === u}">${u}</button>`).join('');
  return `<section class="mt-5 rounded-2xl border border-slate-200 bg-white p-3"><h2 class="text-sm font-bold text-slate-700">Kalender pendidikan ${esc(tahun)}</h2>
    <p class="mt-0.5 text-xs text-slate-500">Versi aplikasi dibuat dari daftar kegiatan terbaru (satu lembar mendatar).${asli ? ' Versi asli = berkas dari sekolah.' : ''}</p>
    <div class="mt-2 flex items-center gap-2 text-xs text-slate-500"><span>Kertas</span><div class="pk-seg">${seg}</div></div>
    <div class="mt-2 flex flex-wrap gap-2"><button type="button" data-aksi="kaldikVersi" class="flex min-h-11 flex-1 items-center justify-center rounded-xl bg-navy-800 px-3 text-sm font-semibold text-white">${denganIkon('unduh', 'Versi aplikasi', 16)}</button>
      ${asli ? `<button type="button" data-aksi="kaldikAsli" class="flex min-h-11 flex-1 items-center justify-center rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700">${denganIkon('unduh', 'Versi asli', 16)}</button>` : ''}</div>
    <p id="kaldikPesan" class="mt-1 text-xs text-red-700" role="status"></p></section>`;
}
