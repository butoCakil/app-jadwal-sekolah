// Bagian tampilan jadwal yang dipakai bersama halaman web dan cetak PDF.

import type { HariP, ItemP, ModeP } from './tampil';

const WARNA_ALASAN: Record<string, { bg: string; fg: string }> = {
  PKL: { bg: '#e0f2fe', fg: '#075985' },
  UKK: { bg: '#ede9fe', fg: '#5b21b6' },
  ASAS: { bg: '#ffedd5', fg: '#9a3412' },
  ASAJ: { bg: '#fce7f3', fg: '#9d174d' },
  TKA: { bg: '#dcfce7', fg: '#166534' },
};

/** Warna latar dan huruf untuk alasan kelas tidak belajar di sekolah (PKL, UKK, ...). */
export function warnaAlasan(kode: string): { bg: string; fg: string } {
  return WARNA_ALASAN[kode] ?? { bg: '#fef3c7', fg: '#92400e' };
}

/** Warna bar kegiatan di sekolah tanpa pelajaran (classmeet, rapor): berbeda dari warna alasan tidak di sekolah. */
export const WARNA_DI_SEKOLAH = { bg: '#ccfbf1', fg: '#115e59' };

/**
 * Bar selebar hari untuk kelas yang tidak belajar di sekolah (kode alasan, mis. PKL) atau yang mengikuti kegiatan di sekolah
 * (nama kegiatan · ruang kelas, atau · kelas yang menempati ruang). undefined = hari ini tidak digambar sebagai bar.
 */
export function barHari(h: HariP): { teks: string; bg: string; fg: string } | undefined {
  if (h.status === 'tidakAktif' && h.alasan) return { teks: h.alasan.kode, ...warnaAlasan(h.alasan.kode) };
  if (h.status !== 'diSekolah' || !h.kegiatan) return undefined;
  const nama = h.kegiatan.nama;
  if (h.kelas) return h.kelas.length ? { teks: `${nama} · ${h.kelas.join(', ')}`, ...WARNA_DI_SEKOLAH } : undefined;
  return { teks: h.ruang ? `${nama} · ${h.ruang}` : nama, ...WARNA_DI_SEKOLAH };
}

/** Tiga baris teks pada satu kotak jadwal, sesuai mode tabel. */
export function barisKotak(mode: ModeP, x: ItemP, paralel: boolean): string[] {
  const rombel = x.rombel.replace(/\s+/g, '');
  const guru = x.guru.map((g) => g.kode).join('/');
  const mapel = x.mapel.kode + (paralel ? '+' : '');
  if (mode === 'rombel') return [mapel, guru, x.ruang];
  if (mode === 'guru') return [rombel, mapel, x.ruang];
  return [rombel, mapel, guru];
}
