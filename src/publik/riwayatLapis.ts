/**
 * Tombol/gestur Kembali di HP menutup jendela yang sedang terbuka (penampil zoom, jendela pilih, Cetak, Tanya, sambutan),
 * bukan keluar dari aplikasi. Selama ada jendela terbuka, satu entri riwayat penjaga didorong; Kembali membuang entri itu
 * lalu `tutupTeratas` menutup jendela paling atas. Bila jendela ditutup lewat tombolnya, entri penjaga ikut dibuang.
 */
export interface PenjagaRiwayat {
  /** panggil berkala / setelah perubahan; menyelaraskan entri riwayat dengan ada-tidaknya jendela terbuka */
  selaras(): void;
  lepas(): void;
}

export function pasangRiwayatLapis(adaLapis: () => boolean, tutupTeratas: () => void, sesudahRiwayat: () => void = () => {}): PenjagaRiwayat {
  let didorong = false;
  let menunggu = false; // history.back() kita sendiri belum selesai
  const selaras = (): void => {
    if (menunggu) return;
    const buka = adaLapis();
    if (buka && !didorong) {
      history.pushState({ ...(history.state ?? {}), lapis: 1 }, '', location.href);
      didorong = true;
    } else if (!buka && didorong) {
      didorong = false;
      menunggu = true;
      history.back();
    }
  };
  const saatPop = (): void => {
    if (menunggu) {
      menunggu = false;
      sesudahRiwayat();
      return;
    }
    if (!didorong) return;
    didorong = false; // entri penjaga sudah dibuang oleh Kembali
    tutupTeratas();
    sesudahRiwayat();
    selaras(); // masih ada jendela lain di bawahnya: pasang penjaga lagi
  };
  window.addEventListener('popstate', saatPop);
  return { selaras, lepas: () => window.removeEventListener('popstate', saatPop) };
}
