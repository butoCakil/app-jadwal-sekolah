// Tab Jadwal Berlangsung = pratinjau halaman publik dari draf. Halaman publik yang sama dimuat di dalam bingkai (`?pratinjau#/`)
// dan membaca berkas terbit yang dibangun dari draf dengan fungsi yang sama dengan Terapkan (bangunTerbit). Bingkai disimpan di
// luar akar admin agar tidak dimuat ulang setiap admin menggambar ulang; dimuat ulang hanya bila isi draf berubah.

import { bangunTerbit } from '../terbit/format';
import type { Proyek } from '../model/tipe';
import { PARAM_PRATINJAU, daftarkanSumberPratinjau } from '../publik/pratinjau';
import { isiTanpaWaktu, serialTerbit } from './terapkan';
import { waktuDrafDiubah, waktuWib } from './waktuDraf';
import { esc } from './util';

export type LebarPratinjau = 'pc' | 'hp';

interface StatusPratinjau {
  lebar: LebarPratinjau;
  /** isi draf yang sedang dimuat bingkai */
  isi: string;
  /** isi draf terbaru (dihitung saat bilah digambar) */
  isiBaru: string;
  /** isi berkas terbit yang tayang (tanpa waktu); null = belum ada/tidak terbaca; undefined = belum diambil */
  tayang: string | null | undefined;
  memuatTayang: boolean;
  /** waktu Terapkan berkas yang tayang (ISO) */
  waktuTayang: string;
}

const st: StatusPratinjau = { lebar: 'pc', isi: '', isiBaru: '', tayang: undefined, memuatTayang: false, waktuTayang: '' };
let wadah: HTMLElement | null = null;
let bingkai: HTMLIFrameElement | null = null;

/** Isi berkas terbit dari draf, persis seperti yang akan ditulis Terapkan (waktu penerapan dikosongkan). */
export function isiPratinjau(p: Proyek): string {
  return serialTerbit({ ...bangunTerbit(p), diterapkan: '' });
}

/** Status perbandingan draf dengan halaman publik yang tayang. */
export function statusTayang(): 'sama' | 'beda' | 'belum' | 'memuat' {
  if (st.tayang === undefined) return 'memuat';
  if (st.tayang === null) return 'belum';
  return st.tayang === isiTanpaWaktu(st.isiBaru) ? 'sama' : 'beda';
}

async function muatTayang(gambar: () => void): Promise<void> {
  if (st.memuatTayang) return;
  st.memuatTayang = true;
  try {
    const r = await fetch(`./terbit/jadwal.json?t=${Date.now()}`, { cache: 'no-store' });
    const teks = r.ok ? await r.text() : null;
    st.tayang = teks === null ? null : isiTanpaWaktu(teks);
    try {
      st.waktuTayang = teks ? String((JSON.parse(teks) as { diterapkan?: unknown }).diterapkan ?? '') : '';
    } catch {
      st.waktuTayang = '';
    }
  } catch {
    st.tayang = null;
  } finally {
    st.memuatTayang = false;
  }
  gambar();
}

/** Dipanggil saat masuk tab Jadwal Berlangsung atau sesudah Terapkan: bandingkan lagi dengan yang tayang. */
export function lupakanTayang(): void {
  st.tayang = undefined;
}

export function aturLebarPratinjau(v: LebarPratinjau): void {
  st.lebar = v;
}

/** Bilah atas pratinjau: kapan draf terakhir diubah dan apakah sudah diterapkan; pilihan lebar. */
export function bilahPratinjau(p: Proyek): string {
  st.isiBaru = isiPratinjau(p);
  const s = statusTayang();
  const diubah = waktuDrafDiubah();
  const tayang = st.waktuTayang ? `Tayang sejak Terapkan ${waktuWib(st.waktuTayang)}` : '';
  const lencana = s === 'sama'
    ? `<span class="lencana bg-emerald-100 text-emerald-800" title="${esc(tayang)}">Sudah diterapkan</span>`
    : s === 'beda'
    ? `<button class="lencana bg-amber-100 text-amber-900 hover:bg-amber-200" data-tab="terapkan" title="Buka tab Terapkan${tayang ? `. ${esc(tayang)}` : ''}">Belum diterapkan</button>`
    : s === 'belum'
    ? '<span class="lencana bg-slate-100 text-slate-600">Halaman publik belum terbaca</span>'
    : '<span class="lencana bg-slate-100 text-slate-500">Memeriksa…</span>';
  const seg = (v: LebarPratinjau, label: string) => `<button data-aksi="pratinjauLebar" data-v="${v}" aria-pressed="${st.lebar === v}">${label}</button>`;
  return `<div class="mb-2 flex flex-wrap items-center gap-2 text-sm">
    ${diubah ? `<span class="text-slate-600">Perubahan terakhir <b>${esc(waktuWib(diubah))}</b></span>` : ''}${lencana}
    <span class="ml-auto flex items-center gap-2"><span class="pk-seg">${seg('pc', 'PC')}${seg('hp', 'HP')}</span>
    <button class="tombol !py-0.5 !text-xs" data-aksi="pratinjauMuatUlang" title="Muat ulang pratinjau">⟳ Muat ulang</button>
    <a class="tombol !py-0.5 !text-xs" href="#/" target="_blank" rel="noopener" title="Buka halaman publik yang tayang di tab baru">Buka publik ↗</a></span></div>`;
}

function buatWadah(akar: HTMLElement): HTMLElement {
  const w = document.createElement('div');
  w.id = 'pratinjauPublik';
  w.className = 'mx-auto max-w-[1600px] px-4 pb-6';
  akar.after(w);
  return w;
}

/**
 * Menampilkan/menyembunyikan bingkai pratinjau sesudah admin digambar. `tampil` = tab Jadwal Berlangsung aktif.
 * Bingkai dimuat ulang hanya bila isi draf berbeda dari yang terakhir dimuat (atau diminta `paksa`).
 */
export function segarkanPratinjau(akar: HTMLElement, tampil: boolean, gambar: () => void, paksa = false): void {
  if (!tampil) {
    if (wadah) wadah.hidden = true;
    return;
  }
  daftarkanSumberPratinjau(() => st.isi);
  const isi = st.isiBaru;
  if (!wadah) wadah = buatWadah(akar);
  wadah.hidden = false;
  if (!bingkai) {
    bingkai = document.createElement('iframe');
    bingkai.title = 'Pratinjau halaman publik';
    bingkai.className = 'block rounded-xl border border-slate-300 bg-white shadow-sm';
    bingkai.style.height = 'max(560px, calc(100vh - 140px))';
    wadah.appendChild(bingkai);
  }
  bingkai.style.width = st.lebar === 'hp' ? '390px' : '100%';
  bingkai.style.margin = st.lebar === 'hp' ? '0 auto' : '0';
  const berubah = isi !== st.isi;
  st.isi = isi;
  if (!bingkai.src) bingkai.src = `./?${PARAM_PRATINJAU}#/`;
  else if (berubah || paksa) bingkai.contentWindow?.location.reload();
  if (st.tayang === undefined) void muatTayang(gambar);
}
