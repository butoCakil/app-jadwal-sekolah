/** Panah buka-tutup yang jelas: kotak berwarna, ikon SVG besar. `besar` untuk judul bagian, bukan besar untuk baris daftar. */
export function panahBuka(buka: boolean, besar = true): string {
  const u = besar ? 'h-8 w-8' : 'h-7 w-7';
  return `<span aria-hidden="true" class="inline-flex ${u} shrink-0 items-center justify-center rounded-lg ${buka ? 'bg-sky-100 text-navy-700' : 'bg-slate-100 text-slate-600'}"><svg viewBox="0 0 20 20" class="h-5 w-5 transition-transform ${buka ? 'rotate-90' : ''}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4l6 6-6 6"/></svg></span>`;
}
