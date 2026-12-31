// Halaman Panduan publik (`#/panduan`): tidak memuat kode admin maupun kode jadwal publik.

import { bacaTerbit } from '../terbit/format';
import { identitasEfektif, type IdentitasEfektif } from '../model/identitas';
import { logoHtml, namaSekolahKapital, terapkanKeDokumen } from '../ui/identitasHtml';
import { alamatFeedbackSah } from '../model/umpanBalik';
import { IKON_FEEDBACK } from '../umpan/ikon';
import { keadaanPanduan, panduanHtml, pasangPanduan } from './tampil';

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

/** Membaca ?cari=…&tab=tanya dari alamat. */
function bacaAlamat(): void {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const cari = q.get('cari');
  if (cari) keadaanPanduan.cari = cari;
  if (q.get('tab') === 'tanya') keadaanPanduan.tab = 'tanya';
  const pembaca = q.get('untuk');
  if (pembaca === 'umum' || pembaca === 'admin') keadaanPanduan.pembaca = pembaca;
}

function gambar(akar: HTMLElement, ident: IdentitasEfektif, adaFeedback = false): void {
  const tombol = 'inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/30 bg-white/5 px-3 text-[13px] font-semibold text-white hover:bg-white/15';
  akar.innerHTML = `<header class="border-b-[3px] border-navy-600 bg-navy-900 text-white">
      <div class="mx-auto flex max-w-4xl items-center gap-3 px-4 py-3 sm:px-6">${logoHtml(ident, 'publik')}
        <div class="min-w-0 flex-1"><div class="truncate text-[10px] font-bold tracking-[0.14em] text-kuning">${namaSekolahKapital(ident)}</div><div class="truncate text-base font-bold leading-tight tracking-tight sm:text-lg">${esc(ident.aplikasi)}</div></div>
        ${adaFeedback ? `<a href="#/feedback?dari=panduan" class="${tombol}" aria-label="Feedback (Umpan Balik)" title="Feedback (Umpan Balik)">${IKON_FEEDBACK}<span class="max-sm:hidden">Feedback</span></a>` : ''}<a href="#/" class="${tombol}">← Jadwal</a></div></header>
    <main class="mx-auto max-w-4xl px-4 py-5 sm:px-6">${panduanHtml()}</main>
    <footer class="mx-auto max-w-4xl px-4 pb-8 pt-2 text-center text-[11px] text-abu sm:px-6"><a class="underline" href="#/">Jadwal</a> · <a class="underline" href="#/admin">Admin</a></footer>`;
}

export async function mulaiPanduan(akar: HTMLElement): Promise<void> {
  bacaAlamat();
  let ident = identitasEfektif(null);
  gambar(akar, ident);
  pasangPanduan(akar);
  // identitas (nama sekolah, logo) dari data terbit; bila gagal dimuat, bawaan tetap dipakai
  try {
    const r = await fetch('./terbit/jadwal.json', { cache: 'no-cache' });
    if (r.ok) {
      const h = bacaTerbit(await r.text());
      if (h.ok) {
        ident = identitasEfektif(h.terbit.proyek);
        terapkanKeDokumen(ident);
        const isian = akar.querySelector<HTMLInputElement>('[data-pd-cari]');
        const fokus = document.activeElement === isian;
        gambar(akar, ident, alamatFeedbackSah(h.terbit.proyek.identitas?.umpanBalik));
        if (fokus) akar.querySelector<HTMLInputElement>('[data-pd-cari]')?.focus();
      }
    }
  } catch {
    /* tanpa jaringan: identitas bawaan */
  }
}
