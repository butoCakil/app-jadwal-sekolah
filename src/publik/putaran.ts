// Animasi berputar untuk tombol dan layar yang sedang bekerja.

export const putaran = (kelas = 'h-4 w-4'): string => `<span aria-hidden="true" class="inline-block shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent ${kelas}"></span>`;

/** Menandai tombol sedang bekerja; fungsi yang dikembalikan memulihkannya. */
export function tombolSibuk(el: HTMLButtonElement | null, teks: string): () => void {
  if (!el) return () => {};
  const isi = el.innerHTML;
  el.disabled = true;
  el.setAttribute('aria-busy', 'true');
  el.innerHTML = `<span class="inline-flex items-center justify-center gap-2">${putaran()}<span>${teks}</span></span>`;
  return () => {
    el.disabled = false;
    el.removeAttribute('aria-busy');
    el.innerHTML = isi;
  };
}
