// Pratinjau PDF di dalam aplikasi (layar penuh) dengan tombol Bagikan dan Unduh.
// Peramban HP tidak andal menampilkan PDF di dalam halaman, jadi halaman PDF digambar ke kanvas dengan pdf.js
// (dimuat hanya saat pratinjau dibuka). Sentuh sebuah halaman untuk memperbesar lewat penampil gambar.

import { esc } from '../ui/util';
import { denganIkon } from '../ui/ikon';
import { bukaPenampil } from './penampilGambar';
import { putaran } from './putaran';

export interface BahanPratinjau {
  blob: Blob;
  url: string;
  berkas: string;
}

const IKON_BAGIKAN =
  '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4"/></svg>';

const jenisBerkas = (nama: string): string => (/\.png$/i.test(nama) ? 'image/png' : /\.jpe?g$/i.test(nama) ? 'image/jpeg' : 'application/pdf');

/** Berkas yang bisa dibagikan lewat menu "Bagikan" perangkat, atau undefined bila peramban tidak mendukungnya. */
export function berkasUntukDibagikan(b: BahanPratinjau, nav: Partial<Navigator> | undefined = globalThis.navigator): File | undefined {
  if (!nav?.share || !nav.canShare || typeof File === 'undefined') return undefined;
  const f = new File([b.blob], b.berkas, { type: jenisBerkas(b.berkas) });
  return nav.canShare({ files: [f] }) ? f : undefined;
}

/** Apakah perangkat ini bisa membagikan berkas; dipakai untuk judul jendela sebelum berkasnya dibuat. */
export const bisaBagikanBerkas = (nav?: Partial<Navigator>): boolean => !!berkasUntukDibagikan({ blob: new Blob(['%PDF']), url: '', berkas: 'contoh.pdf' }, nav ?? globalThis.navigator);

export function htmlPratinjauPdf(berkas: string, bisaBagikan: boolean): string {
  const tombol = 'flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold';
  return `<div class="flex items-center gap-2 bg-navy-900 px-3 py-2 text-white">
      <button type="button" data-pr="tutup" aria-label="Tutup pratinjau" class="h-10 w-10 shrink-0 rounded-lg border border-white/30 text-lg">✕</button>
      <div class="min-w-0 flex-1"><div class="text-sm font-bold">${jenisBerkas(berkas) === 'application/pdf' ? 'Pratinjau PDF' : 'Pratinjau'}</div><div class="truncate text-[11px] text-white/70">${esc(berkas)}</div></div></div>
    <div data-pr="isi" class="flex-1 space-y-3 overflow-auto bg-slate-300 p-3"><p data-pr="muat" class="flex items-center justify-center gap-2 py-10 text-sm text-slate-700">${putaran('h-5 w-5')}Memuat pratinjau…</p></div>
    <div class="border-t border-slate-200 bg-white px-3 pt-2" style="padding-bottom:calc(.5rem + env(safe-area-inset-bottom))">
      <p class="mb-2 text-center text-[11px] text-slate-500">Sentuh halaman untuk memperbesar.${bisaBagikan ? '' : ' Peramban ini tidak bisa membagikan berkas: unduh, lalu kirim dari folder Unduhan.'}</p>
      <div class="flex gap-2">
        ${bisaBagikan ? `<button type="button" data-pr="bagikan" class="${tombol} bg-navy-800 text-white">${IKON_BAGIKAN}<span>Bagikan</span></button>` : ''}
        <button type="button" data-pr="unduh" class="${tombol} ${bisaBagikan ? 'border border-slate-300 bg-white text-slate-700' : 'bg-navy-800 text-white'}">${denganIkon('unduh', 'Unduh', 17)}</button></div></div>`;
}

export const pratinjauPdfTerbuka = (): boolean => typeof document !== 'undefined' && !!document.getElementById('pratinjauPdf');

export function tutupPratinjauPdf(): void {
  document.getElementById('pratinjauPdf')?.dispatchEvent(new Event('tutup'));
}

export function bukaPratinjauPdf(b: BahanPratinjau): void {
  if (typeof document === 'undefined' || pratinjauPdfTerbuka()) return;
  const bagikan = berkasUntukDibagikan(b);
  const akar = document.createElement('div');
  akar.id = 'pratinjauPdf';
  akar.setAttribute('role', 'dialog');
  akar.setAttribute('aria-modal', 'true');
  akar.setAttribute('aria-label', 'Pratinjau PDF');
  akar.style.cssText = 'position:fixed;inset:0;z-index:60;display:flex;flex-direction:column;background:#fff;';
  akar.innerHTML = htmlPratinjauPdf(b.berkas, !!bagikan);
  const awalOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  document.body.appendChild(akar);

  let selesai = false;
  let pengamat: IntersectionObserver | undefined;
  let lepasPdf = (): void => {};
  akar.addEventListener('tutup', () => {
    selesai = true;
    pengamat?.disconnect();
    lepasPdf();
    document.body.style.overflow = awalOverflow;
    akar.remove();
  });
  akar.addEventListener('click', (e) => {
    const aksi = (e.target as HTMLElement).closest<HTMLElement>('[data-pr]')?.dataset.pr;
    if (aksi === 'tutup') tutupPratinjauPdf();
    // dibatalkan pengguna = tidak perlu pesan apa pun
    else if (aksi === 'bagikan' && bagikan) void navigator.share({ files: [bagikan], title: b.berkas }).catch(() => {});
    else if (aksi === 'unduh') {
      const a = document.createElement('a');
      a.href = b.url;
      a.download = b.berkas;
      a.click();
    }
  });

  const isi = akar.querySelector<HTMLElement>('[data-pr="isi"]') as HTMLElement;
  void (async () => {
    // kaldik asli bisa berupa gambar: ditampilkan langsung, sentuh untuk memperbesar
    if (jenisBerkas(b.berkas) !== 'application/pdf') {
      isi.innerHTML = `<button type="button" aria-label="Perbesar gambar" class="mx-auto block w-full max-w-4xl overflow-hidden rounded bg-white shadow"><img src="${esc(b.url)}" alt="${esc(b.berkas)}" class="block w-full"></button>`;
      (isi.firstElementChild as HTMLElement).onclick = () => bukaPenampil(b.url, b.berkas);
      return;
    }
    try {
      const [pdfjs, pekerja] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]);
      pdfjs.GlobalWorkerOptions.workerSrc = pekerja.default;
      // PDF memakai Helvetica tanpa menyertakan hurufnya: pakai pengganti bermetrik sama agar rapi di semua perangkat
      const tugas = pdfjs.getDocument({ data: new Uint8Array(await b.blob.arrayBuffer()), standardFontDataUrl: new URL('./pdfjs-fonts/', document.baseURI).href, useSystemFonts: false });
      lepasPdf = () => void tugas.destroy();
      const pdf = await tugas.promise;
      if (selesai) return;

      const gambar = async (no: number, lebarPiksel: number): Promise<HTMLCanvasElement> => {
        const hal = await pdf.getPage(no);
        const pandang = hal.getViewport({ scale: lebarPiksel / hal.getViewport({ scale: 1 }).width });
        const kanvas = document.createElement('canvas');
        kanvas.width = Math.round(pandang.width);
        kanvas.height = Math.round(pandang.height);
        await hal.render({ canvas: kanvas, viewport: pandang }).promise;
        return kanvas;
      };
      const pertama = (await pdf.getPage(1)).getViewport({ scale: 1 });
      isi.innerHTML = Array.from({ length: pdf.numPages }, (_, i) => `<button type="button" data-hal="${i + 1}" aria-label="Perbesar halaman ${i + 1}" class="mx-auto flex w-full max-w-4xl items-center justify-center overflow-hidden rounded bg-white text-slate-400 shadow" style="aspect-ratio:${pertama.width}/${pertama.height}">${putaran('h-6 w-6')}</button>`).join('');
      // hanya halaman yang dekat layar yang digambar; yang jauh dilepas agar puluhan halaman tidak memenuhi memori HP
      const tampak = new Set<Element>();
      pengamat = new IntersectionObserver((daftar) => {
        for (const d of daftar) {
          const kotak = d.target as HTMLElement;
          if (!d.isIntersecting) {
            tampak.delete(kotak);
            kotak.replaceChildren();
            continue;
          }
          tampak.add(kotak);
          const lebar = Math.min(2000, Math.round(kotak.clientWidth * Math.min(window.devicePixelRatio || 1, 3)));
          void gambar(Number(kotak.dataset.hal), lebar).then((k) => {
            if (selesai || !tampak.has(kotak)) return;
            k.style.cssText = 'display:block;width:100%;height:100%;';
            kotak.replaceChildren(k);
          }).catch(() => {});
        }
      }, { root: isi, rootMargin: '600px 0px' });
      for (const kotak of isi.querySelectorAll<HTMLElement>('[data-hal]')) {
        pengamat.observe(kotak);
        kotak.onclick = () => void gambar(Number(kotak.dataset.hal), 3000).then((k) => {
          if (!selesai) bukaPenampil(k.toDataURL('image/png'), `Halaman ${kotak.dataset.hal} dari ${pdf.numPages}`);
        });
      }
    } catch {
      if (!selesai) isi.innerHTML = '<p class="py-10 text-center text-sm text-slate-700">Pratinjau tidak bisa ditampilkan di perangkat ini. Berkas tetap bisa diunduh.</p>';
    }
  })();
  (akar.querySelector('[data-pr="tutup"]') as HTMLElement).focus();
}
