// Daftar pendek (kelas, ruang, guru) sebagai lencana terpisah, bukan teks berkoma yang mudah terbaca menyatu.

import { esc } from '../ui/util';

const KELAS_LENCANA = 'inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-1.5 py-px font-semibold text-navy-800';

/** `ekor` = HTML kecil di dalam lencana (mis. jumlah JP). */
export const lencana = (teks: string, ekor = '', gaya = ''): string => `<span class="${KELAS_LENCANA}" ${gaya ? `style="${gaya}"` : ''}>${esc(teks)}${ekor}</span>`;

export const daftarLencana = (isi: string[], kelas = '', gaya: (teks: string) => string = () => ''): string => `<div class="mt-0.5 flex flex-wrap gap-1 ${kelas}">${isi.map((x) => lencana(x, '', gaya(x))).join('')}</div>`;
