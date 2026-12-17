// Pratinjau halaman publik dari draf admin. Admin (tab Jadwal Berlangsung) memuat halaman publik yang sama di dalam bingkai
// dengan alamat `?pratinjau#/`; halaman itu mengambil berkas terbit dari admin (data draf yang dibangun persis seperti saat
// Terapkan), bukan dari situs. Jadi yang terlihat di pratinjau = yang akan tampil di publik setelah Terapkan.

export const PARAM_PRATINJAU = 'pratinjau';

/** Nama fungsi di jendela admin yang mengembalikan isi berkas terbit dari draf (JSON). */
export const FUNGSI_PRATINJAU = '__jadwalPratinjau';

type JendelaAdmin = Window & { [FUNGSI_PRATINJAU]?: () => string };

/** Pengganti `fetch` untuk halaman pratinjau: berkas terbit diambil dari draf admin, berkas lain (denah, dst.) dari situs. */
export const ambilPratinjau: typeof fetch = async (alamat, opsi) => {
  const url = typeof alamat === 'string' ? alamat : alamat instanceof URL ? alamat.href : alamat.url;
  if (url.includes('terbit/jadwal.json')) {
    let isi: string | undefined;
    try {
      isi = (window.parent as JendelaAdmin)[FUNGSI_PRATINJAU]?.();
    } catch {
      isi = undefined;
    }
    if (isi === undefined) return new Response('Pratinjau hanya bisa dibuka dari halaman admin.', { status: 503 });
    return new Response(isi, { status: 200, headers: { 'content-type': 'application/json' } });
  }
  return fetch(alamat, opsi);
};

/** Dipasang oleh admin: sumber data pratinjau. */
export function daftarkanSumberPratinjau(fn: () => string): void {
  (window as JendelaAdmin)[FUNGSI_PRATINJAU] = fn;
}
