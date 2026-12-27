import { DENAH_BAWAAN, blokRuang, cadanganDenah, ruangPerBlok, type DenahEfektif } from '../model/denah';
import type { Ruang } from '../model/tipe';
import { esc } from './util';
import { pilPerbesar } from '../publik/panah';

const ALT = 'Denah dan blok gedung sekolah';

/** Atribut sumber gambar denah; unggahan yang belum ikut terbangun di situs diambil langsung dari repo (sekali coba). */
function sumberGambar(d: DenahEfektif): string {
  const c = cadanganDenah(d.berkas);
  return `src="${d.berkas}"${c ? ` data-cadangan="${c}"` : ''}`;
}

// Pengganti atribut onerror (diblokir CSP): galat gambar tidak menggelembung, jadi ditangkap pada fase capture.
if (typeof document !== 'undefined')
  document.addEventListener(
    'error',
    (e) => {
      const g = e.target;
      if (!(g instanceof HTMLImageElement) || !g.dataset.cadangan) return;
      const c = g.dataset.cadangan;
      delete g.dataset.cadangan;
      g.src = c;
    },
    true,
  );

/**
 * Denah sekolah: gambar site plan (dibuka penuh agar bisa diperbesar) dan, bila `daftar`, tabel ruang per gedung dari Master Data.
 * `sorot` = kode ruang yang digarisbawahi beserta gedungnya (mis. ruang yang sedang dilihat).
 * Tab Semua di halaman publik memakai `daftar = false` karena nama ruang sudah ada di keterangan di atasnya.
 */
export function denahHtml(ruang: Ruang[], sorot?: string, penampil = false, daftar = true, tempel = '', denah: DenahEfektif = DENAH_BAWAAN): string {
  const blokSorot = sorot ? blokRuang(sorot) : '';
  const gedung = ruangPerBlok(ruang)
    .map(
      (b) => `<div class="rounded-lg border ${b.blok === blokSorot ? 'border-navy-600 bg-blue-50' : 'border-slate-200 bg-white'} px-2 py-1.5">
        <div class="text-[11px] font-bold text-slate-700">${b.blok === '?' ? 'Lainnya' : `Gedung ${esc(b.blok)}`}</div>
        <ul class="mt-0.5 space-y-0.5">${b.ruang
          .map((r) => `<li class="flex gap-1.5 text-[11px] leading-snug ${r.kode === sorot ? 'font-bold text-navy-600' : 'text-slate-600'}"><span class="w-12 shrink-0 font-mono font-semibold">${esc(r.kode)}</span><span class="min-w-0">${esc(r.nama)}</span></li>`)
          .join('')}</ul></div>`,
    )
    .join('');
  const gambar = `<img ${sumberGambar(denah)} alt="${ALT}" loading="lazy" class="mx-auto block h-auto ${tempel ? 'max-h-[34vh] w-auto max-w-full' : 'w-full lg:max-w-md'}">`;
  const bingkai = penampil
    ? `<button type="button" data-aksi="denahBuka" class="group relative block w-full overflow-hidden rounded-xl border lg:max-w-md border-slate-200 bg-white text-left" title="Buka layar penuh, geser dan zoom" aria-label="Buka denah layar penuh">${gambar}${pilPerbesar('pointer-events-none absolute bottom-2 right-2')}</button>`
    : `<a href="${denah.berkas}" target="_blank" rel="noopener" class="block overflow-hidden rounded-xl border border-slate-200 bg-white lg:max-w-md" title="Buka gambar penuh untuk memperbesar">${gambar}</a>`;
  // penampil: label di atas gambar sudah menjelaskan cara membuka layar penuh
  // menempel: gambar tetap terlihat selagi daftar gedung di bawahnya digulir
  return `${tempel ? `<div class="${tempel}">${bingkai}</div>` : bingkai}${penampil ? '' : '<div class="mt-1 text-[11px] text-slate-500">Sentuh gambar untuk membukanya penuh, lalu perbesar.</div>'}
    ${daftar ? `<div class="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">${gedung}</div>` : ''}`;
}

/**
 * Denah ringkas untuk disematkan di atas keterangan (tab Semua): di layar kecil menempel di atas layar dengan tinggi dibatasi sehingga
 * keterangan bisa dibaca sambil melihat denah; di layar lebar menjadi kolom kiri yang ikut menempel dengan lebar dibatasi.
 * Sentuh gambar membuka penampil layar penuh (geser dan zoom).
 */
export function denahSemat(denah: DenahEfektif = DENAH_BAWAAN): string {
  return `<button type="button" data-aksi="denahBuka" class="group relative block w-full text-left" title="Buka layar penuh, geser dan zoom" aria-label="Denah sekolah: buka layar penuh">
    <img ${sumberGambar(denah)} alt="${ALT}" loading="lazy" class="mx-auto block h-auto max-h-[30vh] w-auto max-w-full lg:max-h-[85vh]">
    ${pilPerbesar('pointer-events-none absolute bottom-1.5 right-1.5')}</button>`;
}
