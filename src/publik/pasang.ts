// Pemasangan aplikasi (PWA) dari halaman publik. Tombol hanya muncul bila aplikasi belum terpasang dan peramban bisa memasangnya:
// Chrome/Edge/Android lewat `beforeinstallprompt`, iPhone/iPad (Safari) lewat petunjuk "Tambahkan ke Layar Utama".

interface PeristiwaPasang extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type CaraPasang = 'prompt' | 'ios' | undefined;

let tunda: PeristiwaPasang | undefined;
let terpasang = false;

/** Sedang berjalan sebagai aplikasi terpasang (bukan di tab peramban). */
export function sudahTerpasang(): boolean {
  if (terpasang) return true;
  try {
    return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  } catch {
    return false;
  }
}

/** iPhone/iPad (termasuk iPadOS yang menyamar sebagai Mac). */
export function perangkatIos(ua = navigator.userAgent, titikSentuh = navigator.maxTouchPoints): boolean {
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && titikSentuh > 1);
}

/** Cara memasang yang tersedia sekarang; undefined = jangan tampilkan tombol. */
export function caraPasang(): CaraPasang {
  if (sudahTerpasang()) return undefined;
  if (tunda) return 'prompt';
  return perangkatIos() ? 'ios' : undefined;
}

let saatBerubah: (() => void) | undefined;
/** Didaftarkan halaman publik: dipanggil bila status pemasangan berubah (tombol perlu digambar ulang). */
export function saatPasangBerubah(fn: () => void): void {
  saatBerubah = fn;
}

/** Mulai mendengarkan peristiwa pemasangan; dipanggil sedini mungkin dari main.ts karena `beforeinstallprompt` bisa datang sebelum halaman selesai digambar. */
export function awasiPasang(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    tunda = e as PeristiwaPasang;
    saatBerubah?.();
  });
  window.addEventListener('appinstalled', () => {
    terpasang = true;
    tunda = undefined;
    saatBerubah?.();
  });
}

/** Menampilkan dialog pemasangan bawaan peramban. Mengembalikan true bila pengunjung memilih memasang. */
export async function jalankanPasang(): Promise<boolean> {
  if (!tunda) return false;
  const e = tunda;
  tunda = undefined; // peristiwa hanya bisa dipakai sekali
  try {
    await e.prompt();
    return (await e.userChoice).outcome === 'accepted';
  } catch {
    return false;
  }
}

/** Mendaftarkan service worker (hanya pada hasil build); gagal tidak mengganggu halaman. */
export function daftarkanSw(): void {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  if (import.meta.env.DEV) return;
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}
