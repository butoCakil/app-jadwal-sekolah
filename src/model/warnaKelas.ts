// Warna kolom nama kelas pada tabel semua kelas (halaman publik dan PDF rekap). Diatur di Master Data > Rombel: dikelompokkan menurut
// tingkat atau jurusan, dengan tiga gaya. Disimpan di `Proyek.identitas.warnaKelas` (ikut Terapkan dan Sinkron). Kosong = tanpa warna.

import type { Proyek, Rombel } from './tipe';

export const DASAR_WARNA = ['tingkat', 'jurusan'] as const;
export const GAYA_WARNA = ['penuh', 'gradasi', 'palet'] as const;
export const NAMA_GAYA: Record<GayaWarnaKelas, string> = { penuh: 'Penuh', gradasi: 'Gradasi', palet: 'Palet (garis warna)' };
export type DasarWarnaKelas = (typeof DASAR_WARNA)[number];
export type GayaWarnaKelas = (typeof GAYA_WARNA)[number];

export interface WarnaKelas {
  menurut: DasarWarnaKelas;
  gaya: GayaWarnaKelas;
  /** kunci = tingkat (X, XI, XII) atau jurusan; kelompok tanpa isian memakai warna bawaan */
  warna?: Record<string, string>;
  /** dimatikan sementara: setelannya tetap diingat */
  mati?: boolean;
}

const BAWAAN = ['#1d4ed8', '#0f766e', '#b45309', '#9d174d', '#6d28d9', '#475569'];
const POLA_WARNA = /^#[0-9a-f]{6}$/i;

export function bersihkanWarnaKelas(x: unknown): WarnaKelas | undefined {
  const o = x as Partial<WarnaKelas> | null;
  if (!o || typeof o !== 'object' || !DASAR_WARNA.includes(o.menurut as DasarWarnaKelas) || !GAYA_WARNA.includes(o.gaya as GayaWarnaKelas)) return undefined;
  const warna = Object.fromEntries(Object.entries(o.warna ?? {}).filter(([k, v]) => k.length <= 20 && typeof v === 'string' && POLA_WARNA.test(v)).map(([k, v]) => [k, v.toLowerCase()]));
  return { menurut: o.menurut as DasarWarnaKelas, gaya: o.gaya as GayaWarnaKelas, ...(Object.keys(warna).length ? { warna } : {}), ...(o.mati === true ? { mati: true } : {}) };
}

/** Kelompok yang ada di Master Data menurut dasar warna, beserta warna yang berlaku. */
export function kelompokWarna(p: Proyek, w: Pick<WarnaKelas, 'menurut' | 'warna'>): [string, string][] {
  const urutTingkat = ['X', 'XI', 'XII'];
  const nama = [...new Set(p.master.rombel.map((r) => r[w.menurut]))].sort((a, b) => (w.menurut === 'tingkat' ? urutTingkat.indexOf(a) - urutTingkat.indexOf(b) : a.localeCompare(b)));
  return nama.map((n, i) => [n, w.warna?.[n] ?? (BAWAAN[i % BAWAAN.length] as string)]);
}

/** Campuran warna dengan putih; `bagian` = porsi warna asli (0..1). */
export function campurPutih(warna: string, bagian: number): string {
  const n = parseInt(warna.slice(1), 16);
  return `#${[16, 8, 0].map((g) => Math.round(255 - (255 - ((n >> g) & 255)) * bagian).toString(16).padStart(2, '0')).join('')}`;
}

/** Teks putih di atas warna gelap, navy di atas warna terang. */
export function warnaTeks(warna: string): string {
  const n = parseInt(warna.slice(1), 16);
  const terang = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return terang > 150 ? '#0f172a' : '#ffffff';
}

export interface GayaSel {
  gaya: GayaWarnaKelas;
  warna: string;
}

/** Warna satu kelas, atau undefined bila fitur mati. */
export function warnaUntukKelas(p: Proyek, rombel: Rombel | string): GayaSel | undefined {
  const w = p.identitas?.warnaKelas;
  const r = typeof rombel === 'string' ? p.master.rombel.find((x) => x.id === rombel) : rombel;
  if (!w || w.mati || !r) return undefined;
  const warna = kelompokWarna(p, w).find(([n]) => n === r[w.menurut])?.[1];
  return warna ? { gaya: w.gaya, warna } : undefined;
}

/** Pilihan cepat di pemilih warna. */
export const WARNA_PILIHAN = [
  '#dc2626', '#ea580c', '#f59e0b', '#facc15', '#84cc16', '#16a34a',
  '#0f766e', '#06b6d4', '#0ea5e9', '#2563eb', '#1d4ed8', '#4f46e5',
  '#7c3aed', '#c026d3', '#db2777', '#9d174d', '#78350f', '#475569',
];

/** #rrggbb menjadi [rona 0..360, saturasi 0..100, terang 0..100] (HSL). */
export function keHsl(warna: string): [number, number, number] {
  const n = parseInt(warna.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((x) => x / 255) as [number, number, number];
  const maks = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (maks + min) / 2;
  const d = maks - min;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  const h = !d ? 0 : maks === r ? ((g - b) / d + 6) % 6 : maks === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [Math.round(h * 60), Math.round(s * 100), Math.round(l * 100)];
}

export function dariHsl(h: number, s: number, l: number): string {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const kanal = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0');
  };
  return `#${kanal(0)}${kanal(8)}${kanal(4)}`;
}

/** Gaya CSS sel nama kelas. */
export function cssWarnaKelas(s: GayaSel): string {
  if (s.gaya === 'penuh') return `background:${s.warna};color:${warnaTeks(s.warna)}`;
  if (s.gaya === 'gradasi') return `background:linear-gradient(90deg,${campurPutih(s.warna, 0.12)},${campurPutih(s.warna, 0.55)});color:#0f172a`;
  return `box-shadow:inset 5px 0 0 ${s.warna};padding-left:8px`;
}
