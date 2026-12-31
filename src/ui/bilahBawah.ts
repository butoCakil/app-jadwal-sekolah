import type { Tab } from './konteks';
import { TAB_KEPALA } from './kepala';

/** Tab yang selalu tampil di bilah bawah HP; sisanya ada di lembar "Lainnya". Urutan mengikuti TAB_KEPALA. */
const UTAMA: Tab[] = ['langsung', 'grid', 'susun', 'terapkan'];
const SINGKAT: Partial<Record<Tab, string>> = { langsung: 'Berlangsung', grid: 'Periode', susun: 'Susun', terapkan: 'Terapkan' };

const IKON_LAINNYA =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="19" cy="12" r="1.3" fill="currentColor"/></svg>';

/**
 * Pola standar HP: bilah tab di bawah layar (hanya < sm). Empat tab utama + "Lainnya" yang membuka lembar berisi tab sisanya
 * (Conflict Inspector, Skema & Kalender, Master Data, Feedback, Panduan). Di PC bilah tab atas yang tampil seperti biasa.
 */
export function bilahBawahHp(tabAktif: Tab, diHub: boolean, tabHub: string, lainnyaBuka: boolean): string {
  const aktifDi = (id: Tab) => id === tabAktif || (id === 'grid' && diHub);
  const tombol = (id: Tab) => {
    const t = TAB_KEPALA.find((x) => x.id === id)!;
    const aktif = aktifDi(id);
    return `<button data-tab="${id === 'grid' ? tabHub : id}" aria-current="${aktif ? 'page' : 'false'}" class="flex min-w-0 flex-1 flex-col items-center gap-0.5 px-1 py-1.5 text-[10px] font-semibold ${aktif ? 'text-kuning' : 'text-[#c8d6ea]'}"><span>${t.ikon}</span><span class="max-w-full truncate">${SINGKAT[id] ?? t.label}</span></button>`;
  };
  const sisa = TAB_KEPALA.filter((t) => !UTAMA.includes(t.id));
  const lainnyaAktif = sisa.some((t) => aktifDi(t.id));
  const lembar = lainnyaBuka
    ? `<div class="fixed inset-x-2 bottom-[4.25rem] z-[80] rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xl sm:hidden" role="menu">${sisa
        .map((t) => `<button role="menuitem" data-tab="${t.id}" class="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold ${aktifDi(t.id) ? 'bg-sky-50 text-navy-700' : 'text-slate-700'}"><span class="text-navy-600">${t.ikon}</span><span>${t.id === 'panduan' ? 'Panduan (Help)' : t.label}</span></button>`)
        .join('')}</div>`
    : '';
  return `${lembar}<nav aria-label="Menu admin" class="fixed inset-x-0 bottom-0 z-40 flex border-t border-white/10 bg-navy-800 pb-[env(safe-area-inset-bottom)] sm:hidden">${UTAMA.map(tombol).join('')}<button data-aksi="lainnya" aria-haspopup="menu" aria-expanded="${lainnyaBuka}" class="flex min-w-0 flex-1 flex-col items-center gap-0.5 px-1 py-1.5 text-[10px] font-semibold ${lainnyaAktif || lainnyaBuka ? 'text-kuning' : 'text-[#c8d6ea]'}"><span>${IKON_LAINNYA}</span><span>Lainnya</span></button></nav>`;
}
