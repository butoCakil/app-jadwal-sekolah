/** Ikon garis kecil (gaya Lucide) sebagai SVG satu warna mengikuti teks; dipakai di tombol admin dan publik. */
const BENTUK = {
  kalender: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  kiri: '<path d="m14.5 6-6 6 6 6"/>',
  kanan: '<path d="m9.5 6 6 6-6 6"/>',
  pekanIni: '<path d="M3.5 12a8.5 8.5 0 1 0 2.9-6.4M3.5 4v4.8h4.8"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/>',
  sampah: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12.5a1.5 1.5 0 0 0 1.5 1.4h7a1.5 1.5 0 0 0 1.5-1.4L18 7M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7"/>',
  cetak: '<path d="M7 9V3.5h10V9M7 17H5a1.5 1.5 0 0 1-1.5-1.5v-5A1.5 1.5 0 0 1 5 9h14a1.5 1.5 0 0 1 1.5 1.5v5A1.5 1.5 0 0 1 19 17h-2"/><rect x="7" y="14" width="10" height="6.5" rx="1"/>',
  centang: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  tutup: '<path d="M6 6l12 12M18 6 6 18"/>',
  unduh: '<path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14"/>',
  hariIni: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="12" cy="15" r="1.6" fill="currentColor"/>',
  kelas: '<path d="M3 9.5 12 5l9 4.5-9 4.5z"/><path d="M7 12v4.2c0 1 2.2 2.3 5 2.3s5-1.3 5-2.3V12"/>',
  guru: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6"/>',
  ruang: '<path d="M4 20.5V6.5A1.5 1.5 0 0 1 5.5 5h13A1.5 1.5 0 0 1 20 6.5v14M2.5 20.5h19M9 9h2M13 9h2M9 13h2M13 13h2"/>',
  semua: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.2"/>',
  paksa: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>',
  geser: '<path d="M4 12h16M8 8l-4 4 4 4M16 8l4 4-4 4"/>',
} as const;

export type NamaIkon = keyof typeof BENTUK;

export function ikon(nama: NamaIkon, ukuran = 16, kelas = ''): string {
  return `<svg viewBox="0 0 24 24" width="${ukuran}" height="${ukuran}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="shrink-0 ${kelas}">${BENTUK[nama]}</svg>`;
}

/** Isi tombol: ikon di kiri, label di kanan (label boleh kosong untuk tombol ikon saja). */
export function denganIkon(nama: NamaIkon, label: string, ukuran = 16, kelasIkon = ''): string {
  return `<span class="inline-flex items-center gap-1.5">${ikon(nama, ukuran, kelasIkon)}${label ? `<span>${label}</span>` : ''}</span>`;
}
