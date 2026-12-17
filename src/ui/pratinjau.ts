// Tab Jadwal Berlangsung = pratinjau halaman publik dari draf. Halaman publik yang sama dimuat di dalam bingkai (`?pratinjau#/`)
// dan membaca berkas terbit yang dibangun dari draf dengan fungsi yang sama dengan Terapkan (bangunTerbit). Bingkai disimpan di
// luar akar admin agar tidak dimuat ulang setiap admin menggambar ulang; dimuat ulang hanya bila isi draf berubah.

import { bangunTerbit } from '../terbit/format';
import type { Proyek } from '../model/tipe';
import { PARAM_PRATINJAU, daftarkanSumberPratinjau } from '../publik/pratinjau';
import { isiTanpaWaktu, isiTerakhirDiterapkan, serialTerbit, tombolTerapkanCepat } from './terapkan';
import { waktuDrafDiubah, waktuWib } from './waktuDraf';

/** Jam saja (HP), mis. "13.45". */
const jamWib = (iso: string): string => new Date(iso).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });
import { esc } from './util';
import { bacaSinkron } from '../io/simpan';
import { bacaBerkasAdmin } from '../sinkron/format';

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
  /** data admin yang tercatat pada sinkron terakhir di perangkat ini (serial stabil); null = belum pernah sinkron */
  sinkron: string | null;
}

const st: StatusPratinjau = { lebar: 'pc', isi: '', isiBaru: '', tayang: undefined, memuatTayang: false, waktuTayang: '', sinkron: null };
let wadah: HTMLElement | null = null;
let bingkai: HTMLIFrameElement | null = null;

/** Isi berkas terbit dari draf, persis seperti yang akan ditulis Terapkan (waktu penerapan dikosongkan). */
export function isiPratinjau(p: Proyek): string {
  return serialTerbit({ ...bangunTerbit(p), diterapkan: '' });
}

/** Serial JSON dengan urutan kunci tetap, agar dua data yang sama isinya selalu menghasilkan teks yang sama. */
export function stabil(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(stabil).join(',')}]`;
  if (x && typeof x === 'object') {
    const o = x as Record<string, unknown>;
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stabil(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(x) ?? 'null';
}

/** Data di perangkat ini identik dengan yang tercatat pada sinkron terakhir dengan GitHub (belum ada gubahan sejak itu). */
export function samaDenganSinkron(p: Proyek): boolean {
  return st.sinkron !== null && stabil(p) === st.sinkron;
}

/** Status perbandingan draf dengan halaman publik yang tayang. */
export function statusTayang(): 'sama' | 'beda' | 'belum' | 'memuat' {
  if (st.tayang === undefined) return 'memuat';
  if (st.tayang === null) return 'belum';
  return st.tayang === isiTanpaWaktu(st.isiBaru) ? 'sama' : 'beda';
}

async function muatSinkron(): Promise<void> {
  try {
    const m = await bacaSinkron();
    const b = m ? bacaBerkasAdmin(m.isi) : null;
    st.sinkron = b && b.ok ? stabil(b.berkas.proyek) : null;
  } catch {
    st.sinkron = null;
  }
}

async function muatTayang(gambar: () => void): Promise<void> {
  if (st.memuatTayang) return;
  st.memuatTayang = true;
  await muatSinkron();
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
  const menunggu = s === 'beda' && isiTerakhirDiterapkan() === isiTanpaWaktu(st.isiBaru);
  const terkini = s === 'beda' && !menunggu && samaDenganSinkron(p);
  const lencana = s === 'sama'
    ? `<span class="lencana shrink-0 bg-emerald-100 text-emerald-800" title="${esc(tayang)}">Sudah diterapkan</span>`
    : terkini
    ? '<span class="lencana shrink-0 bg-emerald-100 text-emerald-800" title="Data di perangkat ini sama dengan yang tersimpan di GitHub dan belum ada gubahan. Bila halaman publik ingin diperbarui, buka tab Terapkan.">Terkini</span>'
    : menunggu
    ? '<span class="lencana shrink-0 bg-sky-100 text-sky-800" title="Sudah dikirim ke repo; situs memperbarui diri setelah deploy selesai (biasanya 1 sampai 2 menit). Tekan Muat ulang untuk memeriksa lagi.">Menunggu tayang…</span>'
    : s === 'beda'
    ? `<span class="lencana shrink-0 bg-amber-100 text-amber-900" title="${esc(tayang || 'Draf berbeda dari halaman publik yang tayang')}">Belum diterapkan</span>`
    : s === 'belum'
    ? '<span class="lencana shrink-0 bg-slate-100 text-slate-600">Publik belum terbaca</span>'
    : '<span class="lencana shrink-0 bg-slate-100 text-slate-500">Memeriksa…</span>';
  const seg = (v: LebarPratinjau, label: string) => `<button data-aksi="pratinjauLebar" data-v="${v}" aria-pressed="${st.lebar === v}">${label}</button>`;
  // satu baris di PC dan HP: di HP label "Perubahan terakhir", Muat ulang, dan Buka publik diringkas jadi ikon/jam saja
  return `<div class="mb-2 flex flex-nowrap items-center gap-1.5 text-sm sm:gap-2">
    ${diubah ? `<span class="shrink-0 text-slate-600" title="Perubahan terakhir pada draf"><span class="hidden sm:inline">Perubahan terakhir <b>${esc(waktuWib(diubah))}</b></span><b class="sm:hidden">${esc(jamWib(diubah))}</b></span>` : ''}${lencana}${s === 'sama' || terkini ? '' : tombolTerapkanCepat()}
    <span class="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2"><span class="hidden sm:inline-flex"><span class="pk-seg">${seg('pc', 'PC')}${seg('hp', 'HP')}</span></span>
    <button class="tombol !px-2 !py-0.5 !text-xs" data-aksi="pratinjauMuatUlang" title="Muat ulang pratinjau" aria-label="Muat ulang pratinjau">⟳<span class="hidden sm:inline"> Muat ulang</span></button>
    <a class="tombol !px-2 !py-0.5 !text-xs" href="#/" target="_blank" rel="noopener" title="Buka halaman publik yang tayang di tab baru" aria-label="Buka halaman publik">↗<span class="hidden sm:inline"> Buka publik</span></a></span></div>`;
}

function buatWadah(akar: HTMLElement): HTMLElement {
  const w = document.createElement('div');
  w.id = 'pratinjauPublik';
  w.className = 'mx-auto max-w-[1600px] px-4 pb-24 sm:pb-6';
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
