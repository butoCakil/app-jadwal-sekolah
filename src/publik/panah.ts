/** Panah buka-tutup: ikon SVG proporsional. `besar` (judul bagian) memakai kotak tipis; baris daftar hanya ikon. Area sentuh diberikan oleh tombol pembungkusnya (tinggi baris 36-40px). */
export function panahBuka(buka: boolean, besar = true): string {
  const kotak = besar ? `h-6 w-6 rounded-md ${buka ? 'bg-sky-100 text-navy-700' : 'bg-slate-100 text-slate-600'}` : `h-5 w-5 ${buka ? 'text-navy-700' : 'text-slate-500'}`;
  return `<span aria-hidden="true" class="inline-flex ${kotak} shrink-0 items-center justify-center"><svg viewBox="0 0 20 20" class="h-4 w-4 transition-transform ${buka ? 'rotate-90' : ''}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4l6 6-6 6"/></svg></span>`;
}
