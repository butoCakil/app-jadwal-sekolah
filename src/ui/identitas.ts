// Master Data > Identitas: nama sekolah, nama aplikasi, logo, dan favicon. Tersimpan di `Proyek.identitas` (ikut Terapkan dan Sinkron).

import { APLIKASI_BAWAAN, SEKOLAH_BAWAAN, identitasEfektif, periksaNama, type Identitas } from '../model/identitas';
import type { Konteks } from './konteks';
import { logoHtml, namaSekolahKapital } from './identitasHtml';
import { siapkanGambar } from './unggahGambar';
import { esc } from './util';

type Bidang = 'sekolah' | 'aplikasi' | 'logo' | 'favicon';

const simpanIdentitas = (p: { identitas?: Identitas }, ubah: (i: Identitas) => void) => {
  const i: Identitas = { ...(p.identitas ?? {}) };
  ubah(i);
  for (const kunci of Object.keys(i) as Bidang[]) if (!i[kunci]) delete i[kunci];
  if (Object.keys(i).length) p.identitas = i;
  else delete p.identitas;
};

export function renderIdentitas(k: Konteks): string {
  const i = identitasEfektif(k.p);
  const berubah = !!k.p.identitas;
  const ada = k.p.identitas ?? {};
  const pratinjau = `<div class="overflow-hidden rounded-xl border border-garis"><div class="flex items-center gap-3 border-b-[3px] border-navy-600 bg-navy-900 px-4 py-3 text-white">${logoHtml(i, 'publik')}
      <div class="min-w-0"><div class="truncate text-[10px] font-bold tracking-[0.14em] text-kuning">${namaSekolahKapital(i)}</div><div class="truncate text-base font-bold leading-tight">${esc(i.aplikasi)}</div></div></div>
    <div class="flex items-center gap-2 bg-slate-200 px-3 py-1.5"><div class="flex min-w-0 max-w-[260px] items-center gap-2 rounded-t-lg bg-white px-3 py-1.5 text-xs"><img src="${i.favicon}" alt="" class="h-4 w-4 shrink-0 object-contain"><span class="truncate">${esc(`${i.aplikasi} · ${i.sekolah}`)}</span></div></div></div>`;
  const tombolFile = (f: 'logo' | 'favicon', label: string) => `<label class="tombol cursor-pointer">${label}<input type="file" class="hidden" accept="image/png,image/jpeg,image/svg+xml,.png,.jpg,.jpeg,.svg" data-aksi="idFile" data-f="${f}"></label>`;
  return `<div class="space-y-4">
    <section class="kartu p-3"><h3 class="text-base font-semibold">Identitas aplikasi</h3>
      <div class="mt-1 text-xs text-slate-500">Dipakai di kepala halaman publik dan admin, judul tab peramban, dan PDF cetak. Ikut terbit lewat tombol Terapkan dan ikut Sinkron. Kosongkan isian untuk memakai bawaan.</div>
      <div class="mt-3">${pratinjau}</div></section>
    <section class="kartu p-3"><h3 class="text-base font-semibold">Nama</h3>
      <div class="mt-2 grid gap-3 sm:grid-cols-2">
        <label class="text-xs font-semibold text-slate-600">Nama sekolah<input class="isian mt-1 block w-full font-normal" maxlength="80" data-aksi="idNama" data-f="sekolah" value="${esc(ada.sekolah ?? '')}" placeholder="${esc(SEKOLAH_BAWAAN)}"></label>
        <label class="text-xs font-semibold text-slate-600">Nama aplikasi<input class="isian mt-1 block w-full font-normal" maxlength="80" data-aksi="idNama" data-f="aplikasi" value="${esc(ada.aplikasi ?? '')}" placeholder="${esc(APLIKASI_BAWAAN)}"></label></div></section>
    <div class="grid gap-4 md:grid-cols-2">
      <section class="kartu p-3"><h3 class="text-base font-semibold">Logo</h3>
        <div class="mt-2 flex items-center gap-3"><div class="grid h-24 w-24 shrink-0 place-items-center rounded-xl border border-garis bg-slate-100 p-2"><div class="rounded-lg bg-navy-900 p-1.5">${logoHtml(i, 'publik')}</div></div>
          <div class="text-xs text-slate-500">${i.logoKhusus ? 'Logo unggahan.' : 'Logo bawaan (tiga batang jadwal).'}<br>PNG, JPG, atau SVG. Disarankan persegi dengan latar transparan; PNG/JPG dikecilkan otomatis (sisi terpanjang 256 px).</div></div>
        <div class="mt-3 flex flex-wrap gap-2">${tombolFile('logo', i.logoKhusus ? 'Ganti logo…' : 'Unggah logo…')}<button class="tombol disabled:opacity-40" data-aksi="idReset" data-f="logo" ${i.logoKhusus ? '' : 'disabled'}>Kembalikan logo bawaan</button></div></section>
      <section class="kartu p-3"><h3 class="text-base font-semibold">Favicon</h3>
        <div class="mt-2 flex items-center gap-3"><div class="flex h-24 w-24 shrink-0 items-center justify-center gap-2 rounded-xl border border-garis bg-slate-100"><img src="${i.favicon}" alt="Favicon" class="h-8 w-8 object-contain"><img src="${i.favicon}" alt="" class="h-4 w-4 object-contain"></div>
          <div class="text-xs text-slate-500">${i.faviconKhusus ? 'Favicon unggahan.' : 'Favicon bawaan (sama dengan logo bawaan).'}<br>Ikon kecil di tab peramban. PNG/JPG diubah menjadi 64×64 px; SVG dipakai apa adanya.</div></div>
        <div class="mt-3 flex flex-wrap gap-2">${tombolFile('favicon', i.faviconKhusus ? 'Ganti favicon…' : 'Unggah favicon…')}<button class="tombol disabled:opacity-40" data-aksi="idReset" data-f="favicon" ${i.faviconKhusus ? '' : 'disabled'}>Kembalikan favicon bawaan</button></div></section></div>
    <section class="kartu flex flex-wrap items-center gap-3 p-3"><button class="tombol disabled:opacity-40" data-aksi="idReset" data-f="semua" ${berubah ? '' : 'disabled'}>Kembalikan semua ke bawaan</button>
      <span class="text-xs text-slate-500">Nama, logo, dan favicon kembali ke bawaan. Bisa diurungkan dengan Ctrl+Z. Setelah mengubah, tekan Terapkan agar halaman publik ikut berubah.</span></section></div>`;
}

export function klikIdentitas(k: Konteks, el: HTMLElement): boolean {
  if (el.dataset.aksi !== 'idReset') return false;
  const f = el.dataset.f as Bidang | 'semua';
  k.ubah((p) => {
    if (f === 'semua') delete p.identitas;
    else simpanIdentitas(p, (i) => delete i[f]);
  });
  k.lapor(f === 'semua' ? 'Identitas dikembalikan ke bawaan.' : `${f === 'logo' ? 'Logo' : 'Favicon'} dikembalikan ke bawaan.`);
  return true;
}

export function ubahIdentitas(k: Konteks, el: HTMLInputElement): boolean {
  const aksi = el.dataset.aksi;
  if (aksi === 'idNama') {
    const f = el.dataset.f as 'sekolah' | 'aplikasi';
    const nilai = el.value.replace(/\s+/g, ' ').trim();
    if (nilai) {
      const salah = periksaNama(nilai);
      if (salah) {
        k.lapor(salah);
        k.gambar();
        return true;
      }
    }
    if ((k.p.identitas?.[f] ?? '') === nilai) return true;
    k.ubah((p) => simpanIdentitas(p, (i) => (i[f] = nilai || undefined)));
    return true;
  }
  if (aksi === 'idFile') {
    const f = el.dataset.f as 'logo' | 'favicon';
    const berkas = el.files?.[0];
    if (!berkas) return true;
    void siapkanGambar(berkas, f).then((h) => {
      el.value = '';
      if (!h.ok) {
        k.lapor(h.pesan);
        k.gambar();
        return;
      }
      k.ubah((p) => simpanIdentitas(p, (i) => (i[f] = h.dataUrl)));
      k.lapor(`${f === 'logo' ? 'Logo' : 'Favicon'} diganti: ${h.info}. Tekan Terapkan agar halaman publik ikut berubah.`);
    });
    return true;
  }
  return false;
}
