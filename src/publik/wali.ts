import type { Guru, Proyek, Rombel } from '../model/tipe';
import { guruWaliRombel, peranWali, waliKelasRombel } from '../model/wali';
import { esc } from '../ui/util';
import { panahBuka } from './panah';

const kodeSemua = (rs: Rombel[]) => rs.map((r) => esc(r.kode)).join(', ');
const adaWali = (p: Proyek) => p.master.rombel.some((r) => r.waliKelasId || r.guruWaliIds?.length);

/** Peran lain seorang guru (selain pada rombel `kecuali`), untuk keterangan kecil di bawah namanya. */
function peranLain(p: Proyek, g: Guru, kecuali?: string): string {
  const { waliDi, guruWaliDi } = peranWali(p, g.id);
  const w = waliDi.filter((r) => r.id !== kecuali);
  const gw = guruWaliDi.filter((r) => r.id !== kecuali);
  const bagian = [w.length && `wali kelas ${kodeSemua(w)}`, gw.length && `guru wali ${kodeSemua(gw)}`].filter(Boolean);
  return bagian.length ? `<div class="text-[10.5px] text-slate-500">${kecuali ? 'juga ' : ''}${bagian.join('; ')}</div>` : '';
}

/** Tab Semua: bagian buka-tutup (bawaan tertutup) berisi wali kelas dan guru wali tiap kelas. */
export function blokWaliSemua(p: Proyek, buka: boolean): string {
  if (!adaWali(p)) return '';
  const tombol = `<button type="button" data-aksi="ketToggle" data-v="w" aria-expanded="${buka}" class="flex min-h-10 w-full items-center gap-2 text-left text-sm font-bold text-slate-800">${panahBuka(buka)}Wali kelas &amp; guru wali<span class="ml-auto text-xs font-normal text-slate-500">${buka ? 'sembunyikan' : 'tampilkan'}</span></button>`;
  if (!buka) return `<div class="mt-2 rounded-xl border border-slate-200 bg-white px-3 py-1">${tombol}</div>`;
  const baris = p.master.rombel.map((r) => {
    const wk = waliKelasRombel(p, r);
    const gw = guruWaliRombel(p, r);
    return `<div class="border-t border-slate-100 py-1.5 text-xs"><div class="flex items-baseline gap-2"><span class="w-14 shrink-0 text-[13px] font-bold text-slate-800">${esc(r.kode)}</span><span class="min-w-0 text-slate-700"><span class="text-slate-500">Wali kelas:</span> ${wk ? `<b>${esc(wk.nama)}</b>` : '<span class="text-slate-400">belum diisi</span>'}</span></div>${gw.length ? `<div class="ml-16 text-slate-600"><span class="text-slate-500">Guru wali:</span> ${gw.map((g) => esc(g.nama)).join('; ')}</div>` : ''}</div>`;
  }).join('');
  return `<div class="mt-2 rounded-xl border border-slate-200 bg-white px-3 pb-2 pt-1">${tombol}${baris}</div>`;
}

/** Tab Kelas: wali kelas dan guru wali kelas itu, dengan peran lain masing-masing guru. */
export function blokWaliKelas(p: Proyek, rombelId: string): string {
  const r = p.master.rombel.find((x) => x.id === rombelId);
  if (!r || (!r.waliKelasId && !r.guruWaliIds?.length)) return '';
  const wk = waliKelasRombel(p, r);
  const gw = guruWaliRombel(p, r);
  const kartu = (judul: string, g: Guru) => `<div class="py-1"><div class="text-[10.5px] font-bold uppercase tracking-wide text-navy-600">${judul}</div><div class="text-sm font-semibold text-slate-800">${esc(g.nama)}</div>${peranLain(p, g, r.id)}</div>`;
  return `<section class="mt-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5" aria-label="Wali kelas dan guru wali ${esc(r.kode)}">${wk ? kartu('Wali kelas', wk) : ''}${gw.map((g) => kartu('Guru wali', g)).join('')}</section>`;
}

/** Tab Guru: peran wali guru itu (kosong bila tidak punya). */
export function blokWaliGuru(p: Proyek, guruId: string): string {
  const g = p.master.guru.find((x) => x.id === guruId);
  if (!g) return '';
  const h = peranLain(p, g);
  return h ? `<section class="mt-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5"><div class="text-[10.5px] font-bold uppercase tracking-wide text-navy-600">Wali</div>${h.replace('text-[10.5px] text-slate-500', 'text-sm text-slate-800')}</section>` : '';
}
