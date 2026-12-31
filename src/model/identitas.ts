// Identitas aplikasi: nama sekolah, nama aplikasi, logo, dan favicon. Disimpan di `Proyek.identitas` (jadi ikut Terapkan dan Sinkron);
// yang kosong memakai bawaan. Modul ini tanpa DOM sehingga bisa diuji; pengubahan ukuran gambar ada di `ui/unggahGambar.ts`.

import { bersihkanKaldik, type KaldikTahun } from './kaldik';
import { alamatFeedbackSah } from './umpanBalik';
import { bersihkanWarnaKelas, type WarnaKelas } from './warnaKelas';

export interface Identitas {
  sekolah?: string;
  aplikasi?: string;
  /** Data URL gambar (png, jpeg, atau svg). */
  logo?: string;
  favicon?: string;
  /** Denah unggahan; kosong = denah bawaan aplikasi. Gambarnya berkas tersendiri di repo, di sini hanya rujukannya. */
  denah?: DenahUnggahan;
  /** Kalender pendidikan per tahun ajaran (berkas asli dan hari efektif). */
  kaldik?: KaldikTahun[];
  /** Warna kolom nama kelas pada tabel semua kelas dan PDF rekap. */
  warnaKelas?: WarnaKelas;
  /** Alamat penerima Feedback (Aplikasi web Apps Script); kosong = tombol Feedback tidak tampil. */
  umpanBalik?: string;
}

export interface DenahUnggahan {
  /** `berkas/denah-<sidik>.jpg`: di repo berada di `data/terbit/`, di situs di akar aplikasi. */
  berkas: string;
  lebar: number;
  tinggi: number;
}

const POLA_BERKAS_DENAH = /^berkas\/denah-[0-9a-f]{12}\.jpg$/;

export function denahSah(x: unknown): x is DenahUnggahan {
  const d = x as DenahUnggahan | null;
  const sisi = (n: unknown) => Number.isInteger(n) && (n as number) > 0 && (n as number) <= 20000;
  return !!d && typeof d === 'object' && typeof d.berkas === 'string' && POLA_BERKAS_DENAH.test(d.berkas) && sisi(d.lebar) && sisi(d.tinggi);
}

export const SEKOLAH_BAWAAN = 'SMK Negeri Bansari';
export const APLIKASI_BAWAAN = 'Jadwal Pelajaran';

/** Warna logo bawaan (tiga batang jadwal): kuning, sian, navy. */
const BATANG = ['#f5b21a', '#157f6e', '#09264c'] as const;

/** Favicon bawaan: kotak navy bulat dengan tiga batang jadwal (sama dengan logo bawaan). */
export const FAVICON_BAWAAN = `data:image/svg+xml;base64,${btoa(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#fff"/><rect x="11" y="36" width="12" height="18" rx="3" fill="${BATANG[0]}"/><rect x="26" y="26" width="12" height="28" rx="3" fill="${BATANG[1]}"/><rect x="41" y="12" width="12" height="42" rx="3" fill="${BATANG[2]}"/></svg>`,
)}`;

export const BATAS_PANJANG_NAMA = 80;
/** Batas ukuran data URL (karakter) yang diterima dari data; logo hasil olahan jauh di bawahnya. */
export const BATAS_DATA_URL = 600_000;

const POLA_DATA_URL = /^data:image\/(png|jpeg|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/;

/** Hanya data URL gambar yang bentuknya jelas dan tidak terlalu besar yang dipakai (mencegah isian aneh masuk ke atribut HTML). */
export function dataUrlGambarSah(s: unknown): s is string {
  return typeof s === 'string' && s.length <= BATAS_DATA_URL && POLA_DATA_URL.test(s);
}

export interface IdentitasEfektif {
  sekolah: string;
  aplikasi: string;
  /** null = pakai logo bawaan */
  logo: string | null;
  favicon: string;
  /** apakah ada yang diubah dari bawaan */
  logoKhusus: boolean;
  faviconKhusus: boolean;
}

const bersih = (s: unknown, bawaan: string): string => {
  const t = typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, BATAS_PANJANG_NAMA) : '';
  return t || bawaan;
};

/** Identitas yang dipakai tampilan: isian admin bila sah, selain itu bawaan. */
export function identitasEfektif(p: { identitas?: Identitas } | null | undefined): IdentitasEfektif {
  const i = p?.identitas;
  const logo = dataUrlGambarSah(i?.logo) ? i.logo : null;
  const favicon = dataUrlGambarSah(i?.favicon) ? i.favicon : null;
  return {
    sekolah: bersih(i?.sekolah, SEKOLAH_BAWAAN),
    aplikasi: bersih(i?.aplikasi, APLIKASI_BAWAAN),
    logo,
    favicon: favicon ?? FAVICON_BAWAAN,
    logoKhusus: logo !== null,
    faviconKhusus: favicon !== null,
  };
}

/** Berkas manifest aplikasi (PWA) menurut identitas; `dasar` = alamat mutlak folder aplikasi (berakhiran /). Ikon bawaan tetap disertakan agar memenuhi syarat pemasangan. */
export function buatManifest(i: IdentitasEfektif, dasar: string): Record<string, unknown> {
  const jenis = i.logo ? /^data:(image\/[a-z+]+);/.exec(i.logo)?.[1] : undefined;
  const bawaan = [
    { src: `${dasar}ikon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
    { src: `${dasar}ikon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
  ];
  return {
    name: `${i.aplikasi} · ${i.sekolah}`.slice(0, 120),
    short_name: i.aplikasi.slice(0, 16),
    description: 'Jadwal pelajaran per kelas, guru, dan ruang.',
    start_url: dasar,
    scope: dasar,
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#09264c',
    lang: 'id',
    icons: i.logo && jenis ? [{ src: i.logo, sizes: jenis === 'image/svg+xml' ? 'any' : '192x192', type: jenis, purpose: 'any' }, ...bawaan] : bawaan,
  };
}

/** Judul tab peramban. */
export const judulHalaman = (i: IdentitasEfektif): string => `${i.aplikasi} · ${i.sekolah}`;

/** Menyaring Identitas dari data luar (berkas terbit, GitHub, impor): hanya bidang dikenal dan sah yang dipertahankan; kosong = undefined. */
export function bersihkanIdentitas(x: unknown): Identitas | undefined {
  if (!x || typeof x !== 'object') return undefined;
  const o = x as Record<string, unknown>;
  const h: Identitas = {};
  const nama = (v: unknown) => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim().slice(0, BATAS_PANJANG_NAMA) : undefined);
  const s = nama(o.sekolah);
  const a = nama(o.aplikasi);
  if (s) h.sekolah = s;
  if (a) h.aplikasi = a;
  if (dataUrlGambarSah(o.logo)) h.logo = o.logo;
  if (dataUrlGambarSah(o.favicon)) h.favicon = o.favicon;
  if (denahSah(o.denah)) h.denah = { berkas: o.denah.berkas, lebar: o.denah.lebar, tinggi: o.denah.tinggi };
  const kaldik = bersihkanKaldik(o.kaldik);
  if (kaldik) h.kaldik = kaldik;
  const warnaKelas = bersihkanWarnaKelas(o.warnaKelas);
  if (warnaKelas) h.warnaKelas = warnaKelas;
  if (alamatFeedbackSah(o.umpanBalik)) h.umpanBalik = o.umpanBalik;
  return Object.keys(h).length ? h : undefined;
}

/**
 * Memeriksa dan membersihkan SVG unggahan. Gambar SVG yang dipakai lewat <img> tidak menjalankan skrip, tetapi berkas yang memuat skrip,
 * penanganan peristiwa, objek asing, atau rujukan keluar ditolak supaya tidak ikut tersimpan di repo publik.
 */
export function saringSvg(teks: string): { ok: true; svg: string } | { ok: false; pesan: string } {
  const t = teks.replace(/^﻿/, '').trim();
  if (t.length > 300_000) return { ok: false, pesan: 'Berkas SVG terlalu besar (maksimal 300 KB).' };
  if (!/<svg[\s>]/i.test(t)) return { ok: false, pesan: 'Berkas ini bukan SVG yang sah.' };
  if (/<\s*(script|foreignObject|iframe|object|embed|audio|video)\b/i.test(t) || /\son[a-z]+\s*=/i.test(t) || /javascript:/i.test(t)) {
    return { ok: false, pesan: 'SVG ditolak karena memuat skrip atau elemen yang tidak aman. Ekspor ulang tanpa skrip.' };
  }
  if (/(href|src)\s*=\s*["']\s*(https?:)?\/\//i.test(t) || /url\(\s*["']?\s*(https?:)?\/\//i.test(t) || /@import/i.test(t)) {
    return { ok: false, pesan: 'SVG ditolak karena merujuk berkas di luar. Sertakan gambar di dalam berkas atau ekspor ulang.' };
  }
  const svg = t.includes('xmlns=') ? t : t.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  return { ok: true, svg };
}

/** Teks UTF-8 menjadi base64 (aman untuk karakter non-ASCII). */
export function base64Teks(teks: string): string {
  let biner = '';
  for (const b of new TextEncoder().encode(teks)) biner += String.fromCharCode(b);
  return btoa(biner);
}

export const dataUrlSvg = (svg: string): string => `data:image/svg+xml;base64,${base64Teks(svg)}`;

/** Mengubah identitas tersimpan; bidang kosong dibuang (kembali bawaan), dan identitas tanpa isi dihapus. */
export function simpanIdentitas(p: { identitas?: Identitas }, ubah: (i: Identitas) => void): void {
  const i: Identitas = { ...(p.identitas ?? {}) };
  ubah(i);
  for (const kunci of Object.keys(i) as (keyof Identitas)[]) if (!i[kunci]) delete i[kunci];
  if (Object.keys(i).length) p.identitas = i;
  else delete p.identitas;
}

/** Memeriksa bentuk nama yang diketik admin. */
export function periksaNama(s: string): string | null {
  const t = s.trim();
  if (!t) return 'Nama tidak boleh kosong.';
  if (t.length > BATAS_PANJANG_NAMA) return `Nama terlalu panjang (maksimal ${BATAS_PANJANG_NAMA} karakter).`;
  return null;
}

/** Identitas berlaku untuk seluruh aplikasi, bukan satu dataset: saat dataset atau data bawaan dimuat, identitas yang sedang dipakai dipertahankan. */
export function pertahankanIdentitas<T extends { identitas?: Identitas }>(baru: T, lama: { identitas?: Identitas }): T {
  if (lama.identitas) baru.identitas = structuredClone(lama.identitas);
  else delete baru.identitas;
  return baru;
}
