/** Panah buka-tutup: ikon SVG proporsional. `besar` (judul bagian) memakai kotak tipis; baris daftar hanya ikon. Area sentuh diberikan oleh tombol pembungkusnya (tinggi baris 36-40px). */
export function panahBuka(buka: boolean, besar = true): string {
  const kotak = besar ? `h-6 w-6 rounded-md ${buka ? 'bg-sky-100 text-navy-700' : 'bg-slate-100 text-slate-600'}` : `h-5 w-5 ${buka ? 'text-navy-700' : 'text-slate-500'}`;
  return `<span aria-hidden="true" class="inline-flex ${kotak} shrink-0 items-center justify-center"><svg viewBox="0 0 20 20" class="h-4 w-4 transition-transform ${buka ? 'rotate-90' : ''}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4l6 6-6 6"/></svg></span>`;
}

/**
 * Satu gaya untuk semua judul buka-tutup di halaman publik (Mapel, Guru, Wali kelas, Denah): huruf, ukuran, tulisan "tampilkan", dan panah.
 * `judul` sudah berupa HTML; `atribut` = data-aksi dan sejenisnya.
 */
export function tombolLipat(judul: string, buka: boolean, atribut: string): string {
  return `<button type="button" ${atribut} aria-expanded="${buka}" class="${buka ? BILAH_TEMPEL : ''} flex min-h-10 w-full items-center gap-2 text-left text-sm font-bold text-slate-800">${judul}<span class="ml-auto text-xs font-normal text-slate-500">${buka ? 'sembunyikan' : 'tampilkan'}</span>${panahBuka(buka)}</button>`;
}

/** Tombol-pil "Perbesar" berikon kaca pembesar: petunjuk bahwa gambar bisa dibuka layar penuh (zoom dan geser). `kelas` = penempatan. */
export function pilPerbesar(kelas = ''): string {
  return `<span class="${kelas} inline-flex items-center gap-1.5 rounded-full bg-navy-800 px-3 py-1 text-[11px] font-semibold text-white shadow-sm ring-1 ring-white/30 transition group-hover:bg-navy-600"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M10.5 7.5v6M7.5 10.5h6"/></svg>Perbesar</span>`;
}

/** Kelas untuk judul bagian yang sedang terbuka: menempel di atas layar selagi isinya digulir (--atas = tinggi denah yang juga menempel). */
export const BILAH_TEMPEL = 'sticky top-[var(--atas,0px)] z-10 bg-white';
