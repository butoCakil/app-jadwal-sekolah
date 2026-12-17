import './style.css';
import { awasiVersi } from './versi';
import { terapkanIdentitasTersimpan } from './ui/identitasHtml';
import { awasiPasang, daftarkanSw } from './publik/pasang';
import { PARAM_PRATINJAU, ambilPratinjau } from './publik/pratinjau';

// Halaman publik di alamat utama; admin di `#/admin`; panduan di `#/panduan`. Pindah antar ketiganya memuat ulang halaman.
// `?pratinjau` = halaman publik yang dimuat admin di dalam bingkai (tab Jadwal Berlangsung) dengan data draf, bukan data terbit.
const pratinjau = new URLSearchParams(location.search).has(PARAM_PRATINJAU) && window.parent !== window;
const jenisHalaman = (): 'admin' | 'panduan' | 'publik' => (location.hash.startsWith('#/admin') ? 'admin' : location.hash.startsWith('#/panduan') ? 'panduan' : 'publik');
const halaman = pratinjau ? 'publik' : jenisHalaman();
terapkanIdentitasTersimpan();
const akar = document.getElementById('app') as HTMLElement;
if (pratinjau) {
  // tautan antarhalaman (Panduan, Admin, API) dibuka di tab baru, bukan di dalam bingkai pratinjau
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href]');
    if (!a || a.target) return;
    e.preventDefault();
    window.open(a.href, '_blank', 'noopener');
  });
  void import('./publik/halaman').then((m) => {
    m.aturPratinjau();
    return m.mulaiPublik(akar, ambilPratinjau);
  });
} else {
  window.addEventListener('hashchange', () => {
    if (jenisHalaman() !== halaman) location.reload();
  });
  if (halaman === 'admin') void import('./ui/app').then((m) => m.mulaiApp(akar));
  else if (halaman === 'panduan') void import('./panduan/halaman').then((m) => m.mulaiPanduan(akar));
  else void import('./publik/halaman').then((m) => m.mulaiPublik(akar));
  awasiVersi();
  awasiPasang();
  daftarkanSw();
}
