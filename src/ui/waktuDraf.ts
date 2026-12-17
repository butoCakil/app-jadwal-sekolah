// Waktu perubahan terakhir draf admin di peramban ini (dicatat setiap kali draf disimpan karena diubah).
const KUNCI = 'app-jadwal-draf-diubah';

export function catatDrafDiubah(): void {
  try {
    localStorage.setItem(KUNCI, new Date().toISOString());
  } catch {
    /* penyimpanan peramban tidak tersedia: waktu tidak ditampilkan */
  }
}

/** ISO waktu perubahan terakhir; null bila belum pernah tercatat di peramban ini. */
export function waktuDrafDiubah(): string | null {
  try {
    return localStorage.getItem(KUNCI);
  } catch {
    return null;
  }
}

export const waktuWib = (iso: string): string => `${new Date(iso).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' })} WIB`;
