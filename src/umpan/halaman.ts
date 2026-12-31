// Halaman Feedback publik (`#/feedback`): form ringkas kritik, saran, dan masalah tampilan. Tidak memuat kode admin.

import { bacaTerbit } from '../terbit/format';
import { identitasEfektif, type IdentitasEfektif } from '../model/identitas';
import { logoHtml, namaSekolahKapital, terapkanKeDokumen } from '../ui/identitasHtml';
import { versiAplikasi } from '../versi';
import {
  BATAS_BASE64, BATAS_GAMBAR, BATAS_NAMA, BATAS_PESAN, HALAMAN_ASAL, JENIS_FEEDBACK,
  alamatFeedbackSah, versiKirim, catatKirim, panggilFeedback, periksaFeedback, ringkasPerangkat, sisaKirim, type JenisFeedback,
} from '../model/umpanBalik';
import { ikonJenis } from './ikon';

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const CATATAN = 'app-jadwal-feedback-kirim';

export interface KeadaanForm {
  /** undefined = masih memuat; '' = belum diaktifkan */
  alamat?: string;
  jenis: JenisFeedback;
  pesan: string;
  nama: string;
  situs: string;
  gambar: string[];
  galat: string;
  sibuk: boolean;
  terkirim: boolean;
}

export const formAwal = (): KeadaanForm => ({ jenis: 'Kritik & Saran', pesan: '', nama: '', situs: '', gambar: [], galat: '', sibuk: false, terkirim: false });

export function formHtml(k: KeadaanForm): string {
  const kartu = 'rounded-xl border border-garis bg-white p-4 sm:p-5';
  if (k.alamat === undefined) return `<div class="${kartu} text-center text-sm text-abu" role="status">Memuat…</div>`;
  if (!k.alamat) return `<div class="${kartu} text-center text-sm text-abu">Feedback belum diaktifkan. Sampaikan kritik dan saran langsung ke TIM Kurikulum.</div>`;
  if (k.terkirim)
    return `<div class="${kartu} space-y-3 text-center" role="status"><div class="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-2xl text-emerald-700">✓</div><h2 class="text-lg font-bold">Terima kasih</h2><p class="text-sm text-abu">Feedback Anda sudah diterima.</p>
      <div class="flex justify-center gap-2"><button type="button" class="tombol" data-fb="lagi">Kirim lagi</button><a class="tombol-utama" href="#/">Kembali ke jadwal</a></div></div>`;
  const jenis = JENIS_FEEDBACK.map((j) => `<button type="button" class="pk-chip flex flex-col items-center justify-start gap-1 !py-2.5 text-xs font-semibold leading-tight" data-fb="jenis" data-jenis="${esc(j)}" aria-pressed="${k.jenis === j}">${ikonJenis(j)}<span>${esc(j)}</span></button>`).join('');
  const lampiran = k.gambar.map((g, i) => `<div class="relative"><img src="data:image/jpeg;base64,${g}" alt="Lampiran ${i + 1}" class="h-24 w-24 rounded-lg border border-garis object-cover"><button type="button" data-fb="buang" data-ke="${i}" class="absolute -right-2 -top-2 h-7 w-7 rounded-full bg-navy-800 text-xs text-white shadow" aria-label="Hapus lampiran ${i + 1}">✕</button></div>`).join('');
  return `<form id="formFeedback" class="${kartu} space-y-4" novalidate>
    <div><h1 class="text-lg font-bold leading-tight">Feedback (Umpan Balik)</h1><p class="text-xs text-abu">Bantu kami memperbaiki aplikasi jadwal.</p></div>
    <div class="flex gap-1.5" role="group" aria-label="Jenis">${jenis}</div>
    <label class="block text-sm font-semibold">Pesan
      <textarea data-fb="pesan" rows="5" maxlength="${BATAS_PESAN}" class="pk-isian mt-1 block w-full !font-normal" placeholder="Tulis di sini…">${esc(k.pesan)}</textarea></label>
    <div><div class="text-sm font-semibold">Screenshot <span class="font-normal text-abu">(opsional, maksimal ${BATAS_GAMBAR})</span></div>
      <div class="mt-2 flex flex-wrap items-center gap-3">${lampiran}${k.gambar.length < BATAS_GAMBAR ? '<label class="grid h-24 w-24 cursor-pointer place-items-center rounded-lg border-2 border-dashed border-garis text-center text-xs font-semibold text-navy-600 hover:bg-kertas"><span><span class="block text-2xl leading-none">＋</span>Tambah</span><input type="file" accept="image/*" multiple class="sr-only" data-fb="berkas"></label>' : ''}</div></div>
    <label class="block text-sm font-semibold">Nama atau kontak <span class="font-normal text-abu">(opsional)</span>
      <input data-fb="nama" maxlength="${BATAS_NAMA}" class="pk-isian mt-1 block w-full !font-normal" value="${esc(k.nama)}" autocomplete="off"></label>
    <div class="absolute -left-[9999px]" aria-hidden="true"><label>Situs web<input data-fb="situs" tabindex="-1" autocomplete="off" value="${esc(k.situs)}"></label></div>
    ${k.galat ? `<div class="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">${esc(k.galat)}</div>` : ''}
    <button type="submit" class="tombol-utama w-full !py-3" ${k.sibuk ? 'disabled' : ''}>${k.sibuk ? 'Mengirim…' : 'Kirim'}</button>
    <p class="text-center text-[11px] leading-relaxed text-abu">Hanya pengelola jadwal yang bisa membacanya. Versi aplikasi dan jenis perangkat ikut terkirim. Jangan lampirkan data pribadi orang lain.</p>
  </form>`;
}

/** Mengecilkan gambar di peramban menjadi JPEG base64 di bawah batas. */
async function kecilkan(f: File): Promise<string> {
  const bmp = await createImageBitmap(f);
  for (const [sisi, mutu] of [[1600, 0.82], [1400, 0.72], [1100, 0.65], [800, 0.55]] as const) {
    const skala = Math.min(1, sisi / Math.max(bmp.width, bmp.height));
    const kanvas = document.createElement('canvas');
    kanvas.width = Math.max(1, Math.round(bmp.width * skala));
    kanvas.height = Math.max(1, Math.round(bmp.height * skala));
    const c = kanvas.getContext('2d')!;
    c.fillStyle = '#fff';
    c.fillRect(0, 0, kanvas.width, kanvas.height);
    c.drawImage(bmp, 0, 0, kanvas.width, kanvas.height);
    const b64 = kanvas.toDataURL('image/jpeg', mutu).split(',')[1] ?? '';
    if (b64 && b64.length <= BATAS_BASE64) return b64;
  }
  throw new Error('terlalu besar');
}

export async function mulaiFeedback(akar: HTMLElement): Promise<void> {
  const st = formAwal();
  let ident: IdentitasEfektif = identitasEfektif(null);
  const dari = HALAMAN_ASAL[new URLSearchParams(location.hash.split('?')[1] ?? '').get('dari') ?? ''] ?? '';

  const gambar = () => {
    const tombol = 'inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/30 bg-white/5 px-3 text-[13px] font-semibold text-white hover:bg-white/15';
    akar.innerHTML = `<header class="border-b-[3px] border-navy-600 bg-navy-900 text-white">
        <div class="mx-auto flex max-w-xl items-center gap-3 px-4 py-3 sm:px-6">${logoHtml(ident, 'publik')}
          <div class="min-w-0 flex-1"><div class="truncate text-[10px] font-bold tracking-[0.14em] text-kuning">${namaSekolahKapital(ident)}</div><div class="truncate text-base font-bold leading-tight tracking-tight sm:text-lg">${esc(ident.aplikasi)}</div></div>
          <a href="#/" class="${tombol}">← Jadwal</a></div></header>
      <main class="mx-auto max-w-xl px-4 py-5 sm:px-6">${formHtml(st)}</main>`;
  };

  const tambahGambar = async (daftar: File[]) => {
    st.galat = '';
    for (const f of daftar.slice(0, BATAS_GAMBAR - st.gambar.length)) {
      try {
        st.gambar.push(await kecilkan(f));
      } catch {
        st.galat = 'Gambar tidak bisa dibaca. Gunakan JPG atau PNG.';
      }
    }
    gambar();
  };

  akar.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    const k = el.dataset.fb;
    if (k === 'pesan' || k === 'nama' || k === 'situs') st[k] = el.value;
  });
  akar.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.dataset.fb === 'berkas' && el.files?.length) void tambahGambar([...el.files]);
  });
  akar.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('button[data-fb]');
    if (!el) return;
    if (el.dataset.fb === 'jenis') st.jenis = el.dataset.jenis as JenisFeedback;
    else if (el.dataset.fb === 'buang') st.gambar.splice(Number(el.dataset.ke), 1);
    else if (el.dataset.fb === 'lagi') Object.assign(st, formAwal(), { alamat: st.alamat, nama: st.nama });
    gambar();
  });
  akar.addEventListener('submit', (e) => {
    e.preventDefault();
    if (st.sibuk || !st.alamat) return;
    const isian = { jenis: st.jenis, pesan: st.pesan.trim(), nama: st.nama.trim(), gambar: st.gambar, halaman: dari, versi: versiKirim(versiAplikasi), perangkat: ringkasPerangkat(navigator.userAgent, window.innerWidth, window.innerHeight), situs: st.situs };
    const hari = new Date().toDateString();
    let catatan: string | null = null;
    try { catatan = localStorage.getItem(CATATAN); } catch { /* penyimpanan diblokir */ }
    st.galat = periksaFeedback(isian) ?? (sisaKirim(catatan, hari) ? '' : 'Batas kirim hari ini dari perangkat ini sudah tercapai. Coba lagi besok.');
    if (st.galat) return gambar();
    st.sibuk = true;
    gambar();
    void panggilFeedback(st.alamat, { aksi: 'kirim', ...isian }).then((h) => {
      st.sibuk = false;
      if (h.ok) {
        st.terkirim = true;
        try { localStorage.setItem(CATATAN, catatKirim(catatan, hari)); } catch { /* abaikan */ }
      } else st.galat = h.pesan;
      gambar();
    });
  });

  gambar();
  try {
    const r = await fetch('./terbit/jadwal.json', { cache: 'no-cache' });
    const h = r.ok ? bacaTerbit(await r.text()) : undefined;
    if (h?.ok) {
      ident = identitasEfektif(h.terbit.proyek);
      terapkanKeDokumen(ident);
      const a = h.terbit.proyek.identitas?.umpanBalik;
      st.alamat = alamatFeedbackSah(a) ? a : '';
    } else st.alamat = '';
  } catch {
    st.alamat = '';
    st.galat = 'Tidak ada jaringan.';
  }
  gambar();
}
