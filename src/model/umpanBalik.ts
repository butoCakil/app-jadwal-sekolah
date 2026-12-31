// Feedback (kritik, saran, masalah tampilan): aturan isian dan komunikasi dengan penerima Google Apps Script
// (`tools/feedback/Kode.gs`). Tanpa DOM sehingga bisa diuji.

export const JENIS_FEEDBACK = ['Kritik & Saran', 'Komentar', 'Laporkan Masalah'] as const;
export type JenisFeedback = (typeof JENIS_FEEDBACK)[number];
export type StatusFeedback = 'baru' | 'dibaca' | 'selesai';

export const BATAS_PESAN = 2000;
export const MIN_PESAN = 5;
export const BATAS_NAMA = 80;
export const BATAS_GAMBAR = 2;
/** Panjang base64 satu gambar; sama dengan batas di Kode.gs. */
export const BATAS_BASE64 = 800_000;
/** Batas kirim per perangkat per hari. */
export const BATAS_PER_HARI = 5;

const POLA_ALAMAT = /^https:\/\/script\.google\.com\/(a\/macros\/[a-z0-9.-]+\/s|macros\/s|a\/[a-z0-9.-]+\/macros\/s)\/[A-Za-z0-9_-]{20,}\/exec$/;

/** Hanya alamat Aplikasi web Apps Script (berakhiran /exec) yang diterima. */
export const alamatFeedbackSah = (x: unknown): x is string => typeof x === 'string' && x.length < 300 && POLA_ALAMAT.test(x);

export interface IsianFeedback {
  jenis: JenisFeedback;
  pesan: string;
  nama: string;
  /** JPEG dalam base64, tanpa awalan data: */
  gambar: string[];
  halaman: string;
  versi: string;
  perangkat: string;
  /** kolom jebakan: orang tidak melihatnya, robot mengisinya */
  situs: string;
}

export function periksaFeedback(i: IsianFeedback): string | null {
  if (i.pesan.trim().length < MIN_PESAN) return `Tulis pesan minimal ${MIN_PESAN} huruf.`;
  if (i.pesan.length > BATAS_PESAN) return `Pesan terlalu panjang (maksimal ${BATAS_PESAN} huruf).`;
  if (i.gambar.length > BATAS_GAMBAR) return `Maksimal ${BATAS_GAMBAR} gambar.`;
  return null;
}

export interface ButirFeedback {
  id: string;
  waktu: string;
  jenis: string;
  pesan: string;
  nama: string;
  halaman: string;
  versi: string;
  perangkat: string;
  /** jumlah gambar */
  gambar: number;
  status: StatusFeedback;
}

export type Jawaban<T = object> = ({ ok: true } & T) | { ok: false; pesan: string };

/** Mengirim permintaan ke penerima. Isi dikirim sebagai teks biasa supaya tidak memicu preflight CORS. */
export async function panggilFeedback<T = object>(alamat: string, isi: object, ambil: typeof fetch = fetch): Promise<Jawaban<T>> {
  if (!alamatFeedbackSah(alamat)) return { ok: false, pesan: 'Alamat penerima feedback belum benar.' };
  try {
    const r = await ambil(alamat, { method: 'POST', body: JSON.stringify(isi), credentials: 'omit', redirect: 'follow', referrerPolicy: 'no-referrer' });
    if (!r.ok) return { ok: false, pesan: `Penerima feedback menjawab ${r.status}.` };
    const o = (await r.json()) as Jawaban<T>;
    return o && typeof o.ok === 'boolean' ? o : { ok: false, pesan: 'Jawaban penerima tidak dikenali.' };
  } catch {
    return { ok: false, pesan: 'Tidak bisa menghubungi penerima feedback. Periksa jaringan, lalu coba lagi.' };
  }
}

/** Versi dikirim berawalan "v" agar Google Sheets tidak membacanya sebagai tanggal (juga oleh skrip penerima lama). */
export const versiKirim = (versi: string): string => `v${versi}`;

/**
 * Versi dari penerima kembali ke bentuk angka. Kiriman lama tanpa "v" sempat dibaca Sheets sebagai tanggal
 * ("1.3.0" = 1 Maret 2000) dan tiba sebagai waktu UTC; tanggal setempatnya disusun ulang menjadi hari.bulan.tahun.
 */
export function rapikanVersi(x: string): string {
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})/.exec(x);
  if (!m) return x.replace(/^v(?=\d)/, '');
  // tambah 12 jam: tengah malam zona mana pun (±12 jam dari UTC) jatuh pada tanggal yang benar
  const t = new Date(Date.parse(`${m[1]}Z`) + 12 * 3600_000);
  return Number.isNaN(t.getTime()) ? '' : `${t.getUTCDate()}.${t.getUTCMonth() + 1}.${t.getUTCFullYear() % 100}`;
}

/** Kategori sebelum 1.3.2 ditampilkan sebagai kategori sekarang; isi Sheet tidak diubah. */
const JENIS_LAMA: Record<string, JenisFeedback> = { Kritik: 'Kritik & Saran', Saran: 'Kritik & Saran', 'Masalah tampilan': 'Laporkan Masalah' };
export const rapikanJenis = (x: string): string => JENIS_LAMA[x] ?? x;

/** Menyaring daftar dari penerima: hanya bentuk yang dikenal. */
export function bersihkanDaftar(x: unknown): ButirFeedback[] {
  if (!Array.isArray(x)) return [];
  const t = (v: unknown, n = 200) => (typeof v === 'string' ? v.replace(/^'(?=[=+\-@])/, '').slice(0, n) : '');
  return x.flatMap((v) => {
    const o = v as Record<string, unknown> | null;
    if (!o || typeof o.id !== 'string') return [];
    const status: StatusFeedback = o.status === 'dibaca' || o.status === 'selesai' ? o.status : 'baru';
    const n = Number(o.gambar);
    return [{ id: t(o.id, 40), waktu: t(o.waktu, 40), jenis: rapikanJenis(t(o.jenis, 30)), pesan: t(o.pesan, BATAS_PESAN), nama: t(o.nama, BATAS_NAMA), halaman: t(o.halaman, 60), versi: rapikanVersi(t(o.versi, 40)), perangkat: t(o.perangkat, 120), gambar: Number.isInteger(n) ? Math.min(Math.max(n, 0), BATAS_GAMBAR) : 0, status }];
  });
}

/** Ringkasan perangkat dari user agent, mis. "Android · Chrome · 390×844". */
export function ringkasPerangkat(ua: string, lebar: number, tinggi: number): string {
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Lainnya';
  const peramban = /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Lainnya';
  return `${os} · ${peramban} · ${lebar}×${tinggi}`;
}

/** Nama halaman asal dari parameter `dari` pada alamat form. */
export const HALAMAN_ASAL: Record<string, string> = { semua: 'Semua kelas', rombel: 'Jadwal kelas', guru: 'Jadwal guru', ruang: 'Jadwal ruang', kalender: 'Kalender', panduan: 'Panduan' };

/** Sisa kirim hari ini dari catatan perangkat (`tanggal:jumlah`). */
export function sisaKirim(catatan: string | null, hari: string): number {
  const [t, n] = (catatan ?? '').split(':');
  return t === hari ? Math.max(0, BATAS_PER_HARI - (Number(n) || 0)) : BATAS_PER_HARI;
}
export const catatKirim = (catatan: string | null, hari: string): string => `${hari}:${BATAS_PER_HARI - sisaKirim(catatan, hari) + 1}`;
