// Perender Panduan dan Tanya-jawab: dipakai tab Panduan di admin dan halaman `#/panduan` di publik.
// Pencarian dan pilihan tab hanya menggambar ulang bagian hasil, sehingga kolom cari tidak kehilangan fokus.

import { BAB, KATEGORI, type BabPanduan, type KategoriTanya, type Pembaca, type Tanya } from './isi';
import { PERILAKU_TETAP_PENYUSUN } from '../mesin/preferensi';
import { PERILAKU_BAWAAN_RUANG } from '../model/perilakuTetap';
import { bukaPenampil } from '../publik/penampilGambar';
import { pasangRiwayatLapis } from '../publik/riwayatLapis';

export type TabPanduan = 'panduan' | 'tanya';
export type SaringPembaca = 'semua' | Pembaca;

export interface KeadaanPanduan {
  tab: TabPanduan;
  cari: string;
  pembaca: SaringPembaca;
}

/** Keadaan bersama (satu per halaman); bertahan saat admin menggambar ulang. */
export const keadaanPanduan: KeadaanPanduan = { tab: 'panduan', cari: '', pembaca: 'umum' };
/** Tab Panduan di admin punya keadaan sendiri agar halaman publik tetap terbuka sebagai pengunjung. */
export const keadaanPanduanAdmin: KeadaanPanduan = { tab: 'panduan', cari: '', pembaca: 'admin' };

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

const daftarHtml = (xs: string[]): string => xs.map((x) => `- ${x}`).join('\n');

/** Isi jawaban dengan penanda yang diganti daftar ketentuan tetap dari kode (satu sumber). */
function isiJawaban(j: string): string {
  return j.replace('@@PENYUSUN@@', daftarHtml(PERILAKU_TETAP_PENYUSUN)).replace('@@RUANG@@', daftarHtml(PERILAKU_BAWAAN_RUANG));
}

/** Format baris: **tebal**, `kode`, [[Menu › Sub]]. Masukan sudah di-escape. */
function sebaris(s: string): string {
  return s
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/`([^`]+)`/g, '<code class="rounded bg-slate-100 px-1 text-[0.85em]">$1</code>')
    .replace(/\[\[(.+?)\]\]/g, '<span class="whitespace-nowrap rounded-md border border-navy-600/20 bg-navy-600/5 px-1.5 py-px text-[0.85em] font-semibold text-navy-700">$1</span>');
}

/** Baris gambar: `![keterangan](berkas)`; berkas ada di public/panduan/. */
export const BARIS_GAMBAR = /^!\[([^\]]*)\]\(([\w-]+\.(?:jpg|png|svg))\)$/;

/** Satu gambar berketerangan; tangkapan layar PC (admin-*) selebar isi, yang lain selebar layar ponsel. */
function gambarHtml(baris: string): string {
  const [, ket = '', berkas = ''] = BARIS_GAMBAR.exec(baris) ?? [];
  const lebar = berkas.startsWith('pg-') ? 'w-full max-w-[19rem]' : berkas.startsWith('admin-') ? 'w-full max-w-2xl' : berkas.endsWith('.svg') ? 'w-full max-w-xs' : 'w-[calc(50%-0.375rem)] max-w-[13rem]';
  return `<figure class="${lebar}"><button type="button" data-pd-gambar="./panduan/${berkas}" data-pd-ket="${esc(ket)}" class="block w-full cursor-zoom-in overflow-hidden rounded-lg border border-garis bg-white" aria-label="Perbesar gambar: ${esc(ket)}"><img src="./panduan/${berkas}" alt="${esc(ket)}" loading="lazy" class="block h-auto w-full"></button><figcaption class="mt-1 text-xs text-abu">${esc(ket)}</figcaption></figure>`;
}

/** Teks format ringan menjadi HTML aman (paragraf, butir, langkah bernomor, gambar). */
export function formatTeks(teks: string): string {
  const keluar: string[] = [];
  for (const blok of teks.trim().split(/\n\s*\n/)) {
    const baris = blok.split('\n').map((b) => b.trim()).filter(Boolean);
    let i = 0;
    while (i < baris.length) {
      const b = baris[i] as string;
      if (BARIS_GAMBAR.test(b)) {
        const item: string[] = [];
        while (i < baris.length && BARIS_GAMBAR.test(baris[i] as string)) item.push(gambarHtml(baris[i++] as string));
        keluar.push(`<div class="my-3 flex flex-wrap items-start gap-3">${item.join('')}</div>`);
      } else if (b.startsWith('- ')) {
        const item: string[] = [];
        while (i < baris.length && (baris[i] as string).startsWith('- ')) item.push((baris[i++] as string).slice(2));
        keluar.push(`<ul class="my-2 list-disc space-y-1 pl-5">${item.map((x) => `<li>${sebaris(esc(x))}</li>`).join('')}</ul>`);
      } else if (/^\d+\. /.test(b)) {
        const item: string[] = [];
        while (i < baris.length && /^\d+\. /.test(baris[i] as string)) item.push((baris[i++] as string).replace(/^\d+\. /, ''));
        keluar.push(`<ol class="my-2 list-decimal space-y-1 pl-5">${item.map((x) => `<li>${sebaris(esc(x))}</li>`).join('')}</ol>`);
      } else {
        const para: string[] = [];
        while (i < baris.length && !(baris[i] as string).startsWith('- ') && !/^\d+\. /.test(baris[i] as string) && !BARIS_GAMBAR.test(baris[i] as string)) para.push(baris[i++] as string);
        keluar.push(`<p class="my-2">${sebaris(esc(para.join(' ')))}</p>`);
      }
    }
  }
  return keluar.join('');
}

/** Huruf kecil tanpa tanda, untuk pencarian. */
export function normal(s: string): string {
  return s.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').toLocaleLowerCase('id-ID').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[*`[\]]/g, '');
}

const cocok = (teks: string, kata: string[]): boolean => {
  const n = normal(teks);
  return kata.every((k) => n.includes(k));
};

const kataCari = (cari: string): string[] => normal(cari).split(/\s+/).filter((k) => k.length > 1);

const bolehPembaca = (x: Pembaca, s: SaringPembaca): boolean => s === 'semua' || x === s;

/** Menandai kata yang dicari pada teks polos (sudah di-escape). */
function sorot(teksEsc: string, kata: string[]): string {
  if (!kata.length) return teksEsc;
  const pola = new RegExp(`(${kata.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
  return teksEsc.replace(pola, '<mark class="rounded bg-kuning/40 px-0.5 text-inherit">$1</mark>');
}

export interface HasilCari {
  bab: BabPanduan[];
  tanya: { kategori: KategoriTanya; butir: Tanya }[];
}

/** Bab dan pertanyaan yang cocok dengan kata cari dan saringan pembaca (murni, diuji). */
export function cariPanduan(cari: string, pembaca: SaringPembaca = 'semua'): HasilCari {
  const kata = kataCari(cari);
  const bab = BAB.filter((b) => bolehPembaca(b.pembaca, pembaca) && (!kata.length || cocok(`${b.judul} ${b.ringkas} ${b.isi}`, kata)));
  const tanya = KATEGORI.filter((k) => bolehPembaca(k.pembaca, pembaca)).flatMap((k) =>
    k.butir.filter((t) => !kata.length || cocok(`${k.judul} ${t.t} ${isiJawaban(t.j)}`, kata)).map((butir) => ({ kategori: k, butir })),
  );
  return { bab, tanya };
}

export const jumlahPertanyaan = (): number => KATEGORI.reduce((n, k) => n + k.butir.length, 0);

const LENCANA: Record<Pembaca, string> = {
  umum: '<span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">Semua pengguna</span>',
  admin: '<span class="rounded-full bg-navy-600/10 px-2 py-0.5 text-[10px] font-bold text-navy-700">Admin</span>',
};

function babHtml(b: BabPanduan, buka: boolean, kata: string[]): string {
  return `<details class="pd-kartu group" id="pd-${b.id}" ${buka ? 'open' : ''}>
    <summary class="flex cursor-pointer list-none items-start gap-3 p-4"><span class="mt-0.5 text-navy-600 transition group-open:rotate-90" aria-hidden="true">▸</span><span class="min-w-0 flex-1"><span class="block font-bold text-tinta">${sorot(esc(b.judul), kata)}</span><span class="mt-0.5 block text-sm text-abu">${sorot(esc(b.ringkas), kata)}</span></span>${LENCANA[b.pembaca]}</summary>
    <div class="border-t border-garis px-4 pb-4 pl-10 text-sm leading-relaxed text-slate-700">${formatTeks(b.isi)}</div></details>`;
}

function tanyaHtml(t: Tanya, buka: boolean, kata: string[]): string {
  return `<details class="group border-b border-garis last:border-b-0" ${buka ? 'open' : ''}>
    <summary class="flex cursor-pointer list-none items-start gap-2 px-4 py-3 text-sm font-semibold text-tinta hover:bg-kertas"><span class="mt-px text-navy-600 transition group-open:rotate-90" aria-hidden="true">▸</span><span class="flex-1">${sorot(esc(t.t), kata)}</span></summary>
    <div class="px-4 pb-3 pl-9 text-sm leading-relaxed text-slate-700">${formatTeks(isiJawaban(t.j))}</div></details>`;
}

function kategoriHtml(k: KategoriTanya, butir: Tanya[], buka: boolean, kata: string[]): string {
  return `<section class="pd-kartu" id="pdk-${k.id}"><div class="flex items-center gap-2 border-b border-garis px-4 py-2.5"><h3 class="flex-1 text-sm font-bold text-navy-800">${esc(k.judul)} <span class="font-normal text-abu">(${butir.length})</span></h3>${LENCANA[k.pembaca]}</div>${butir.map((t) => tanyaHtml(t, buka, kata)).join('')}</section>`;
}

/** Kartu pengunjung: selalu terbuka, gambar dulu lalu butir singkat, supaya terbaca sekilas. */
function kartuUmumHtml(b: BabPanduan, n: number): string {
  const baris = b.isi.split('\n');
  const gambar = baris.filter((x) => BARIS_GAMBAR.test(x.trim())).join('\n');
  const teks = baris.filter((x) => !BARIS_GAMBAR.test(x.trim())).join('\n');
  return `<section class="pd-kartu p-4" id="pd-${b.id}">
    <div class="flex items-start gap-3"><span class="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-navy-800 text-[13px] font-bold text-white">${n}</span><div class="min-w-0"><h2 class="font-bold leading-snug text-tinta">${esc(b.judul)}</h2><p class="text-sm text-abu">${esc(b.ringkas)}</p></div></div>
    <div class="text-sm leading-relaxed text-slate-700 sm:flex sm:items-start sm:gap-5"><div class="shrink-0 sm:w-[19rem] [&_figure]:mx-auto [&_figcaption]:sr-only">${formatTeks(gambar)}</div><div class="min-w-0 flex-1">${formatTeks(teks)}</div></div></section>`;
}

/** Daftar isi sekilas untuk pengunjung. */
function panduanUmumHtml(bab: BabPanduan[]): string {
  const daftar = `<nav class="mb-3 flex flex-wrap gap-1.5" aria-label="Daftar isi">${bab.map((b, i) => `<button type="button" data-pd-loncat="pd-${b.id}" class="rounded-full border border-garis bg-white px-2.5 py-1 text-xs font-semibold text-tinta hover:bg-kertas"><span class="text-navy-600">${i + 1}</span> ${esc(b.judul)}</button>`).join('')}</nav>`;
  return `${daftar}<div class="space-y-3">${bab.map((b, i) => kartuUmumHtml(b, i + 1)).join('')}</div>`;
}

/** Bagian hasil (berubah saat mengetik atau memilih tab). */
export function hasilPanduanHtml(st: KeadaanPanduan): string {
  const kata = kataCari(st.cari);
  const h = cariPanduan(st.cari, st.pembaca);
  if (kata.length) {
    if (!h.bab.length && !h.tanya.length) return `<div class="pd-kartu p-6 text-center text-sm text-abu">Tidak ada yang cocok dengan "<b>${esc(st.cari)}</b>". Coba kata lain, mis. "ruang", "PIN", "cetak", "kegiatan".</div>`;
    const perKat = new Map<KategoriTanya, Tanya[]>();
    for (const x of h.tanya) perKat.set(x.kategori, [...(perKat.get(x.kategori) ?? []), x.butir]);
    return `${h.tanya.length ? `<h2 class="mb-2 text-xs font-bold uppercase tracking-wider text-abu">Tanya-jawab (${h.tanya.length})</h2><div class="space-y-3">${[...perKat].map(([k, b]) => kategoriHtml(k, b, h.tanya.length <= 6, kata)).join('')}</div>` : ''}
      ${h.bab.length ? `<h2 class="mb-2 mt-5 text-xs font-bold uppercase tracking-wider text-abu">Panduan (${h.bab.length})</h2><div class="space-y-3">${h.bab.map((b) => babHtml(b, false, kata)).join('')}</div>` : ''}`;
  }
  if (st.tab === 'panduan' && st.pembaca === 'umum') return panduanUmumHtml(h.bab);
  if (st.tab === 'panduan') return `<div class="space-y-3">${h.bab.map((b, i) => babHtml(b, i === 0, [])).join('')}</div>`;
  const kat = KATEGORI.filter((k) => bolehPembaca(k.pembaca, st.pembaca));
  const daftarIsi = `<nav class="mb-4 flex flex-wrap gap-1.5" aria-label="Kategori">${kat.map((k) => `<button type="button" data-pd-loncat="pdk-${k.id}" class="rounded-full border border-garis bg-white px-2.5 py-1 text-xs font-semibold text-tinta hover:bg-kertas">${esc(k.judul)} <span class="text-abu">${k.butir.length}</span></button>`).join('')}</nav>`;
  return `${daftarIsi}<div class="space-y-3">${kat.map((k) => kategoriHtml(k, k.butir, false, [])).join('')}</div>`;
}

const tombolSeg = (aktif: boolean, attr: string, label: string): string => `<button ${attr} aria-pressed="${aktif}">${label}</button>`;

/** Bilah alat (cari, tab, pembaca). */
function bilahHtml(st: KeadaanPanduan): string {
  return `<div class="flex flex-wrap items-center gap-2">
    <label class="relative min-w-0 flex-1 basis-64"><span class="sr-only">Cari di panduan</span>
      <input type="search" data-pd-cari value="${esc(st.cari)}" placeholder="${st.pembaca === 'admin' ? 'Cari: mis. ruang utama, lupa PIN, Terapkan…' : 'Cari: mis. kelas, guru, cetak PDF…'}" class="pk-isian w-full !pl-9 !font-normal" autocomplete="off">
      <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-abu" aria-hidden="true">⌕</span></label>
    <div class="pk-seg" data-pd-seg="tab">${tombolSeg(st.tab === 'panduan', 'data-pd-tab="panduan"', `Panduan <span class="opacity-70">${cariPanduan('', st.pembaca).bab.length}</span>`)}${tombolSeg(st.tab === 'tanya', 'data-pd-tab="tanya"', `Tanya-jawab <span class="opacity-70">${cariPanduan('', st.pembaca).tanya.length}</span>`)}</div>
    <div class="pk-seg" data-pd-seg="pembaca">${tombolSeg(st.pembaca === 'umum', 'data-pd-pembaca="umum"', 'Pengunjung')}${tombolSeg(st.pembaca === 'admin', 'data-pd-pembaca="admin"', 'Admin')}</div>
  </div>`;
}

const pengantar = (p: SaringPembaca): string => (p === 'admin' ? 'Cara mengatur dan menerbitkan jadwal.' : 'Lihat gambarnya, ikuti nomornya.');

/** Seluruh isi Panduan (tanpa kepala halaman). */
export function panduanHtml(st: KeadaanPanduan = keadaanPanduan): string {
  return `<div data-pd-akar class="space-y-4">
    <div><h1 class="text-xl font-bold text-tinta">Panduan &amp; Tanya-jawab</h1><p class="mt-1 text-sm text-abu" data-pd-pengantar>${pengantar(st.pembaca)}</p></div>
    ${bilahHtml(st)}
    <div id="pdHasil">${hasilPanduanHtml(st)}</div></div>`;
}

function segarkan(akar: HTMLElement, st: KeadaanPanduan): void {
  const hasil = akar.querySelector<HTMLElement>('#pdHasil');
  if (hasil) hasil.innerHTML = hasilPanduanHtml(st);
  const jumlah = cariPanduan('', st.pembaca);
  for (const [tab, n] of [['panduan', jumlah.bab.length], ['tanya', jumlah.tanya.length]] as const) {
    const el = akar.querySelector(`[data-pd-tab="${tab}"] span`);
    if (el) el.textContent = String(n);
  }
  const kalimat = akar.querySelector('[data-pd-pengantar]');
  if (kalimat) kalimat.textContent = pengantar(st.pembaca);
  akar.querySelectorAll<HTMLElement>('[data-pd-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pdTab === st.tab && !st.cari.trim())));
  akar.querySelectorAll<HTMLElement>('[data-pd-pembaca]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pdPembaca === st.pembaca)));
}

/** Gambar diperbesar layar penuh; tombol/gestur Kembali di HP menutup gambar, bukan meninggalkan Panduan. */
function perbesarGambar(sumber: string, judul: string): void {
  const ada = (): boolean => !!document.getElementById('penampilGambar');
  bukaPenampil(sumber, judul);
  let pantau: ReturnType<typeof setInterval> | undefined;
  const selesai = (): void => {
    if (ada()) return;
    clearInterval(pantau);
    penjaga.selaras(); // ditutup lewat ✕ atau Esc: entri penjaga dibuang
    setTimeout(penjaga.lepas, 500);
  };
  const penjaga = pasangRiwayatLapis(ada, () => document.querySelector<HTMLElement>('#penampilGambar [data-pg="tutup"]')?.click(), selesai);
  penjaga.selaras();
  pantau = setInterval(selesai, 150);
}

/** Memasang pendengar sekali pada akar halaman (delegasi), sehingga tetap bekerja setelah admin menggambar ulang. */
export function pasangPanduan(akar: HTMLElement, st: KeadaanPanduan = keadaanPanduan, saatBerubah?: () => void): void {
  akar.addEventListener('input', (e) => {
    const el = e.target as HTMLElement;
    if (!(el instanceof HTMLInputElement) || !el.matches('[data-pd-cari]')) return;
    st.cari = el.value;
    const wadah = el.closest<HTMLElement>('[data-pd-akar]');
    if (wadah) segarkan(wadah, st);
    saatBerubah?.();
  });
  akar.addEventListener('click', (e) => {
    const gambar = (e.target as HTMLElement).closest<HTMLElement>('[data-pd-gambar]');
    if (gambar) {
      perbesarGambar(gambar.dataset.pdGambar as string, gambar.dataset.pdKet ?? '');
      return;
    }
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-pd-tab],[data-pd-pembaca],[data-pd-loncat]');
    const wadah = el?.closest<HTMLElement>('[data-pd-akar]');
    if (!el || !wadah) return;
    if (el.dataset.pdLoncat) {
      e.preventDefault();
      document.getElementById(el.dataset.pdLoncat)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (el.dataset.pdTab) {
      st.tab = el.dataset.pdTab as TabPanduan;
      st.cari = '';
      const isian = wadah.querySelector<HTMLInputElement>('[data-pd-cari]');
      if (isian) isian.value = '';
    }
    if (el.dataset.pdPembaca) st.pembaca = el.dataset.pdPembaca as SaringPembaca;
    segarkan(wadah, st);
    saatBerubah?.();
  });
}
