import { esc } from './util';

/**
 * Detail teknis kegagalan GitHub (jejak percobaan, HTTP/jenis galat, keadaan jaringan, versi peramban; tanpa token) yang bisa
 * dibuka dan disalin admin untuk dilaporkan. Dipakai modal Sinkron dan tab Terapkan.
 */
export class GalatDenganTeknis extends Error {
  constructor(pesan: string, readonly teknis?: string) {
    super(pesan);
  }
}

export const teknisDari = (e: unknown): string => (e instanceof GalatDenganTeknis ? (e.teknis ?? '') : '');

export function htmlTeknis(teknis: string | undefined): string {
  if (!teknis) return '';
  return `<details class="mt-2 text-xs text-slate-600" data-teknis-kotak><summary class="cursor-pointer select-none font-semibold text-slate-700">Detail teknis (untuk dilaporkan)</summary>
    <textarea readonly rows="7" class="mt-1 w-full rounded border border-slate-300 bg-slate-50 p-2 font-mono text-[11px] leading-snug" aria-label="Detail teknis">${esc(teknis)}</textarea>
    <button type="button" class="tombol mt-1 !h-8 !px-3 !text-xs" data-aksi="salinTeknis">Salin detail teknis</button></details>`;
}

/** Menyalin isi kotak detail teknis terdekat; cadangan: memilih teksnya agar bisa disalin manual. */
export function salinTeknis(el: HTMLElement): void {
  const ta = el.closest('[data-teknis-kotak]')?.querySelector('textarea');
  if (!ta) return;
  const tandai = (teks: string) => {
    el.textContent = teks;
  };
  const manual = () => {
    ta.focus();
    ta.select();
    tandai('Teks sudah dipilih, salin manual');
  };
  if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(ta.value).then(() => tandai('Tersalin'), manual);
  else manual();
}
