import './style.css';
import { awasiVersi } from './versi';
import { terapkanIdentitasTersimpan } from './ui/identitasHtml';
import { awasiPasang, daftarkanSw } from './publik/pasang';

// Halaman publik di alamat utama; admin di `#/admin`; panduan di `#/panduan`. Pindah antar ketiganya memuat ulang halaman.
const jenisHalaman = (): 'admin' | 'panduan' | 'publik' => (location.hash.startsWith('#/admin') ? 'admin' : location.hash.startsWith('#/panduan') ? 'panduan' : 'publik');
const halaman = jenisHalaman();
terapkanIdentitasTersimpan();
const akar = document.getElementById('app') as HTMLElement;
window.addEventListener('hashchange', () => {
  if (jenisHalaman() !== halaman) location.reload();
});
if (halaman === 'admin') void import('./ui/app').then((m) => m.mulaiApp(akar));
else if (halaman === 'panduan') void import('./panduan/halaman').then((m) => m.mulaiPanduan(akar));
else void import('./publik/halaman').then((m) => m.mulaiPublik(akar));
awasiVersi();
awasiPasang();
daftarkanSw();
