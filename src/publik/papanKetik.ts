// Papan ketik HP menutupi bagian bawah layar tanpa mengubah tinggi halaman. Tinggi area yang benar-benar terlihat dibaca dari
// visualViewport dan dipasang sebagai variabel CSS, sehingga jendela (.pk-jendela) naik ke atas papan ketik.

export function ukuranTampak(tinggiHalaman: number, tampak: { height: number; offsetTop: number }): { geser: number; papan: number; tinggi: number } {
  const geser = Math.max(0, Math.round(tampak.offsetTop));
  const tinggi = Math.round(tampak.height);
  return { geser, tinggi, papan: Math.max(0, Math.round(tinggiHalaman) - tinggi - geser) };
}

export function pasangPapanKetik(): void {
  const vv = window.visualViewport;
  if (!vv) return;
  const atur = () => {
    const akar = document.documentElement;
    // saat halaman dicubit-perbesar, visualViewport juga mengecil: itu bukan papan ketik
    if (vv.scale > 1.01) {
      for (const n of ['--geser', '--papan', '--tampak']) akar.style.removeProperty(n);
      return;
    }
    const u = ukuranTampak(window.innerHeight, vv);
    akar.style.setProperty('--geser', `${u.geser}px`);
    akar.style.setProperty('--papan', `${u.papan}px`);
    akar.style.setProperty('--tampak', `${u.tinggi}px`);
  };
  vv.addEventListener('resize', atur);
  vv.addEventListener('scroll', atur);
  atur();
}
