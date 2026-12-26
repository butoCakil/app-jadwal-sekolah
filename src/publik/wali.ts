import type { Guru, Proyek, Rombel } from '../model/tipe';
import { guruWaliRombel, peranWali, waliKelasRombel } from '../model/wali';
import { esc } from '../ui/util';
import { BILAH_TEMPEL, panahBuka } from './panah';
import { daftarLencana } from './lencana';

const adaWali = (p: Proyek) => p.master.rombel.some((r) => r.waliKelasId || r.guruWaliIds?.length);

/** Peran wali seorang guru (selain pada rombel `kecuali`): satu baris per peran, kelasnya sebagai lencana. */
function peranLain(p: Proyek, g: Guru, kecuali?: string): string {
  const { waliDi, guruWaliDi } = peranWali(p, g.id);
  const baris = ([['Wali kelas', waliDi], ['Guru wali', guruWaliDi]] as const)
    .map(([peran, rs]) => [peran, rs.filter((r) => r.id !== kecuali).map((r) => r.kode)] as const)
    .filter(([, kode]) => kode.length)
    .map(([peran, kode]) => `<div class="flex items-start gap-2 py-0.5"><span class="w-[4.8rem] shrink-0 pt-0.5">${kecuali ? 'juga ' : ''}${kecuali ? peran.toLowerCase() : peran}</span>${daftarLencana(kode, '!mt-0 min-w-0 flex-1')}</div>`);
  return baris.length ? `<div class="text-[11px] text-slate-500">${baris.join('')}</div>` : '';
}

/** Tab Semua: bagian buka-tutup (bawaan tertutup) berisi wali kelas dan guru wali tiap kelas. */
export function blokWaliSemua(p: Proyek, buka: boolean): string {
  if (!adaWali(p)) return '';
  const tombol = `<button type="button" data-aksi="ketToggle" data-v="w" aria-expanded="${buka}" class="${buka ? BILAH_TEMPEL : ''} flex min-h-10 w-full items-center gap-2 text-left text-sm font-bold text-slate-800">${panahBuka(buka)}Wali kelas &amp; guru wali<span class="ml-auto text-xs font-normal text-slate-500">${buka ? 'sembunyikan' : 'tampilkan'}</span></button>`;
  if (!buka) return `<div class="mt-2 rounded-xl border border-slate-200 bg-white px-3 py-1">${tombol}</div>`;
  const kartu = p.master.rombel.map((r) => `<div class="overflow-hidden rounded-lg border border-slate-200"><div class="bg-slate-100 px-2.5 py-1 text-[13px] font-bold text-navy-800">${esc(r.kode)}</div>${daftarWali(p, r)}</div>`).join('');
  return `<div class="mt-2 rounded-xl border border-slate-200 bg-white px-3 pb-3 pt-1">${tombol}<div class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] items-start gap-2">${kartu}</div></div>`;
}

/** Daftar wali satu kelas: judul peran kecil, lalu satu baris selebar kartu untuk satu nama. */
function daftarWali(p: Proyek, r: Rombel, keterangan: (g: Guru) => string = () => ''): string {
  const judul = (t: string) => `<div class="text-[10px] font-bold uppercase tracking-wide text-navy-600">${t}</div>`;
  const nama = (g: Guru, tebal = false) => `<div class="text-[13px] leading-6 ${tebal ? 'font-bold' : ''} text-slate-800">${esc(g.nama)}</div>${keterangan(g)}`;
  const wk = waliKelasRombel(p, r);
  const gw = guruWaliRombel(p, r);
  const utama = `<div class="px-2.5 py-1">${judul('Wali kelas')}${wk ? nama(wk, true) : '<div class="text-[13px] leading-6 text-slate-400">belum diisi</div>'}</div>`;
  return utama + (gw.length ? `<div class="border-t border-slate-100 px-2.5 py-1">${judul('Guru wali')}${gw.map((g) => nama(g)).join('')}</div>` : '');
}

/** Tab Kelas: wali kelas dan guru wali kelas itu, dengan peran lain masing-masing guru. */
export function blokWaliKelas(p: Proyek, rombelId: string): string {
  const r = p.master.rombel.find((x) => x.id === rombelId);
  if (!r || (!r.waliKelasId && !r.guruWaliIds?.length)) return '';
  return `<section class="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white" aria-label="Wali kelas dan guru wali ${esc(r.kode)}">${daftarWali(p, r, (g) => peranLain(p, g, r.id))}</section>`;
}

/** Tab Guru: peran wali guru itu (kosong bila tidak punya). */
export function blokWaliGuru(p: Proyek, guruId: string): string {
  const g = p.master.guru.find((x) => x.id === guruId);
  if (!g) return '';
  const h = peranLain(p, g);
  return h ? `<section class="mt-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5"><div class="text-[10.5px] font-bold uppercase tracking-wide text-navy-600">Wali</div>${h.replace('text-[11px] text-slate-500', 'text-[13px] text-slate-700')}</section>` : '';
}
