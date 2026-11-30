// HTML logo untuk kepala halaman (publik dan admin) dan penerapan identitas ke dokumen (judul tab, favicon). Logo bawaan = tiga batang jadwal.

import { esc } from './util';
import { APLIKASI_BAWAAN, SEKOLAH_BAWAAN, type IdentitasEfektif, buatManifest, identitasEfektif, judulHalaman } from '../model/identitas';

/** Kotak logo di kepala halaman. `ukuran` hanya mengatur kelas ukuran; logo bawaan digambar dengan tiga batang CSS. */
export function logoHtml(i: IdentitasEfektif, ukuran: 'publik' | 'admin'): string {
  const kotak = ukuran === 'publik' ? 'h-10 w-10' : 'h-9 w-9 sm:h-10 sm:w-10';
  if (i.logo) {
    return `<span class="grid ${kotak} shrink-0 place-items-center overflow-hidden rounded-lg bg-white p-1"><img src="${i.logo}" alt="Logo ${esc(i.sekolah)}" class="max-h-full max-w-full object-contain" draggable="false"></span>`;
  }
  return ukuran === 'publik'
    ? `<div class="flex h-10 w-10 shrink-0 items-end justify-center gap-[3px] rounded-lg bg-white pb-[9px]" aria-hidden="true"><i class="block h-[10px] w-[5px] rounded-sm bg-[#f5b21a]"></i><i class="block h-[15px] w-[5px] rounded-sm bg-sian"></i><i class="block h-[21px] w-[5px] rounded-sm bg-navy-800"></i></div>`
    : `<div class="flex h-9 w-9 shrink-0 items-end justify-center gap-[3px] rounded-lg bg-white pb-2 sm:h-10 sm:w-10 sm:pb-[9px]" aria-hidden="true"><i class="block h-[9px] w-[5px] rounded-sm bg-[#f5b21a]"></i><i class="block h-[14px] w-[5px] rounded-sm bg-sian"></i><i class="block h-[19px] w-[5px] rounded-sm bg-navy-800"></i></div>`;
}

/** Nama sekolah kecil huruf kapital di atas nama aplikasi. */
export const namaSekolahKapital = (i: IdentitasEfektif): string => esc(i.sekolah.toLocaleUpperCase('id-ID'));

const KUNCI_CACHE = 'identitasTerakhir';

let manifestBlob: string | undefined;
/** Nama dan ikon aplikasi terpasang mengikuti identitas: manifest dibuat di tempat bila ada yang diubah dari bawaan (manifest statis memuat yang bawaan). */
function pasangManifest(i: IdentitasEfektif): void {
  const tautan = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (!tautan || typeof Blob === 'undefined') return;
  const berubah = i.logoKhusus || i.sekolah !== SEKOLAH_BAWAAN || i.aplikasi !== APLIKASI_BAWAAN;
  if (!berubah) return;
  try {
    const dasar = new URL('./', location.href).href;
    const baru = URL.createObjectURL(new Blob([JSON.stringify(buatManifest(i, dasar))], { type: 'application/manifest+json' }));
    tautan.href = baru;
    if (manifestBlob) URL.revokeObjectURL(manifestBlob);
    manifestBlob = baru;
  } catch {
    /* manifest statis tetap dipakai */
  }
}

/** Memasang judul tab dan favicon; identitas terakhir diingat supaya kunjungan berikutnya langsung benar sebelum data dimuat. */
export function terapkanKeDokumen(i: IdentitasEfektif): void {
  document.title = judulHalaman(i);
  let tautan = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!tautan) {
    tautan = document.createElement('link');
    tautan.rel = 'icon';
    document.head.appendChild(tautan);
  }
  tautan.removeAttribute('type');
  tautan.href = i.favicon;
  pasangManifest(i);
  try {
    localStorage.setItem(KUNCI_CACHE, JSON.stringify({ sekolah: i.sekolah, aplikasi: i.aplikasi, favicon: i.faviconKhusus ? i.favicon : null }));
  } catch {
    // penyimpanan penuh atau dinonaktifkan: tidak penting
  }
}

/** Dipakai saat halaman baru dibuka (sebelum data dimuat): memakai identitas yang terakhir terlihat. */
export function terapkanIdentitasTersimpan(): void {
  try {
    const mentah = localStorage.getItem(KUNCI_CACHE);
    if (!mentah) return;
    const o = JSON.parse(mentah) as { sekolah?: string; aplikasi?: string; favicon?: string | null };
    const tmp: { identitas: { sekolah?: string; aplikasi?: string; favicon?: string } } = { identitas: {} };
    if (o.sekolah) tmp.identitas.sekolah = o.sekolah;
    if (o.aplikasi) tmp.identitas.aplikasi = o.aplikasi;
    if (o.favicon) tmp.identitas.favicon = o.favicon;
    terapkanKeDokumen(identitasEfektif(tmp));
  } catch {
    // diabaikan
  }
}
