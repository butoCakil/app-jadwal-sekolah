// Tab Feedback di admin: daftar kritik dan saran yang masuk, serta setelan penerima (Google Apps Script).
// Kunci admin hanya disimpan di peramban ini; tidak masuk draf, tidak ikut Terapkan/Sinkron.

import skrip from '../../tools/feedback/Kode.gs?raw';
import type { Konteks } from './konteks';
import { esc } from './util';
import { simpanIdentitas } from '../model/identitas';
import { JENIS_FEEDBACK, alamatFeedbackSah, bersihkanDaftar, panggilFeedback, type ButirFeedback, type StatusFeedback } from '../model/umpanBalik';

const KUNCI = 'app-jadwal-feedback-kunci';
type Saring = 'semua' | 'baru' | 'selesai' | (typeof JENIS_FEEDBACK)[number];

interface Keadaan {
  daftar: ButirFeedback[] | null;
  saring: Saring;
  sibuk: boolean;
  galat: string;
  setelan: boolean;
  alamat?: string;
  kunci: string;
  /** `id:ke` → data URL; '' = sedang dimuat */
  gambar: Record<string, string>;
  besar?: string;
  hapus?: string;
}

const bacaKunci = (): string => {
  try { return localStorage.getItem(KUNCI) ?? ''; } catch { return ''; }
};
const st: Keadaan = { daftar: null, saring: 'semua', sibuk: false, galat: '', setelan: false, kunci: bacaKunci(), gambar: {} };

const alamatDari = (ctx: Konteks): string => ctx.p.identitas?.umpanBalik ?? '';
export const jumlahBaru = (): number => st.daftar?.filter((b) => b.status === 'baru').length ?? 0;

const WARNA_JENIS: Record<string, string> = { 'Kritik & Saran': 'bg-emerald-100 text-emerald-800', Komentar: 'bg-indigo-100 text-indigo-800', 'Laporkan Masalah': 'bg-amber-100 text-amber-900' };
const waktuWib = (iso: string): string => {
  const t = new Date(iso);
  return Number.isNaN(t.getTime()) ? iso : `${t.toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })} WIB`;
};

/** Dipanggil sekali saat admin dibuka, supaya jumlah feedback baru tampil di tab. */
export const muatFeedbackAwal = (ctx: Konteks): void => void muat(ctx);

async function muat(ctx: Konteks): Promise<void> {
  const alamat = alamatDari(ctx);
  if (!alamat || !st.kunci || st.sibuk) return;
  st.sibuk = true;
  st.galat = '';
  ctx.gambar();
  const h = await panggilFeedback<{ daftar: unknown }>(alamat, { aksi: 'daftar', kunci: st.kunci });
  st.sibuk = false;
  if (h.ok) {
    st.daftar = bersihkanDaftar(h.daftar);
    st.setelan = false;
  } else st.galat = h.pesan;
  ctx.gambar();
  if (h.ok) void muatGambar(ctx);
}

/** Gambar dimuat satu per satu setelah daftar tampil. */
async function muatGambar(ctx: Konteks): Promise<void> {
  for (const b of st.daftar ?? [])
    for (let ke = 0; ke < b.gambar; ke++) {
      const k = `${b.id}:${ke}`;
      if (st.gambar[k] !== undefined) continue;
      st.gambar[k] = '';
      const h = await panggilFeedback<{ data: string }>(alamatDari(ctx), { aksi: 'gambar', kunci: st.kunci, id: b.id, ke });
      if (h.ok && /^[A-Za-z0-9+/]+={0,2}$/.test(h.data)) {
        st.gambar[k] = `data:image/jpeg;base64,${h.data}`;
        const el = document.querySelector<HTMLElement>(`[data-ub-gambar="${CSS.escape(k)}"]`);
        if (el) el.innerHTML = `<img src="${st.gambar[k]}" alt="Screenshot" class="h-full w-full object-cover">`;
      } else delete st.gambar[k];
    }
}

function setelanHtml(ctx: Konteks): string {
  const alamat = st.alamat ?? alamatDari(ctx);
  return `<div class="rounded-xl border border-slate-200 bg-white p-4">
    <h3 class="font-bold">Setelan penerima Feedback</h3>
    <p class="mt-1 text-sm text-slate-600">Kiriman disimpan di Google Sheet dan Drive milik akun Google yang memasang skrip. Pasang sekali saja.</p>
    <ol class="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-700">
      <li>Masuk ke akun Google penerima, buka <b>script.google.com</b>, lalu <b>Proyek baru</b>.</li>
      <li>Tekan <b>Salin skrip</b> di bawah, hapus isi Kode.gs, tempel, lalu simpan.</li>
      <li>Pilih fungsi <b>siapkan</b>, tekan <b>Jalankan</b>, beri izin. Salin <b>KUNCI ADMIN</b> dari log.</li>
      <li><b>Terapkan › Deployment baru › Aplikasi web</b>. Jalankan sebagai <b>Saya</b>, akses <b>Siapa saja</b>. Salin alamat yang berakhiran <b>/exec</b>.</li>
      <li>Isi dua kolom di bawah dan tekan <b>Simpan setelan</b>. Lalu buka <b>Terapkan</b> agar tombol Feedback muncul di halaman publik.</li>
    </ol>
    <button class="tombol mt-3" data-aksi="ubSalin">Salin skrip</button>
    <div class="mt-3 grid gap-3">
      <label class="text-sm font-semibold">Alamat Aplikasi web<input class="isian mt-1 block w-full font-normal" data-aksi="ubAlamat" value="${esc(alamat)}" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off"></label>
      <label class="text-sm font-semibold">Kunci admin<input type="password" class="isian mt-1 block w-full font-normal" data-aksi="ubKunci" value="${esc(st.kunci)}" autocomplete="off"></label>
    </div>
    <p class="mt-1 text-xs text-slate-500">Alamat ikut draf dan Terapkan. Kunci admin hanya tersimpan di peramban ini; isi lagi di perangkat lain.</p>
    <div class="mt-3 flex flex-wrap gap-2"><button class="tombol-utama" data-aksi="ubSimpan">Simpan setelan</button>${alamatDari(ctx) ? '<button class="tombol" data-aksi="ubNonaktif">Nonaktifkan Feedback</button>' : ''}${st.kunci ? '<button class="tombol" data-aksi="ubLupa">Lupakan kunci di peramban ini</button>' : ''}</div>
  </div>`;
}

function kartu(b: ButirFeedback): string {
  const gambar = Array.from({ length: b.gambar }, (_, ke) => {
    const k = `${b.id}:${ke}`;
    const d = st.gambar[k];
    return `<button class="h-28 w-28 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-400" data-aksi="ubGambar" data-kunci="${esc(k)}" data-ub-gambar="${esc(k)}" aria-label="Perbesar screenshot ${ke + 1}">${d ? `<img src="${d}" alt="Screenshot" class="h-full w-full object-cover">` : 'Memuat…'}</button>`;
  }).join('');
  const tombol = (status: StatusFeedback, label: string) => `<button class="tombol !py-1 text-xs" data-aksi="ubStatus" data-id="${esc(b.id)}" data-status="${status}">${label}</button>`;
  return `<article class="rounded-xl border bg-white p-4 ${b.status === 'baru' ? 'border-sky-400 border-l-4' : 'border-slate-200'} ${b.status === 'selesai' ? 'opacity-70' : ''}">
    <div class="flex flex-wrap items-center gap-2 text-xs"><span class="rounded-full px-2 py-0.5 font-bold ${WARNA_JENIS[b.jenis] ?? 'bg-slate-100 text-slate-700'}">${esc(b.jenis)}</span>${b.status === 'baru' ? '<span class="rounded-full bg-sky-600 px-2 py-0.5 font-bold text-white">Baru</span>' : b.status === 'selesai' ? '<span class="rounded-full bg-slate-200 px-2 py-0.5 font-bold text-slate-700">Selesai</span>' : ''}<span class="ml-auto text-slate-500">${esc(waktuWib(b.waktu))}</span></div>
    <p class="mt-2 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-slate-800">${esc(b.pesan)}</p>
    ${gambar ? `<div class="mt-3 flex flex-wrap gap-2">${gambar}</div>` : ''}
    <div class="mt-3 text-xs text-slate-500">${b.nama ? `<b class="text-slate-700">${esc(b.nama)}</b> · ` : 'Tanpa nama · '}${[b.halaman, b.versi && `versi ${b.versi}`, b.perangkat].filter(Boolean).map((x) => esc(x as string)).join(' · ')}</div>
    <div class="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">${b.status === 'baru' ? tombol('dibaca', 'Tandai dibaca') : tombol('baru', 'Tandai belum dibaca')}${b.status === 'selesai' ? '' : tombol('selesai', 'Selesai')}
      <span class="ml-auto"></span>${st.hapus === b.id ? `<button class="tombol !py-1 text-xs" data-aksi="ubBatalHapus">Batal</button><button class="tombol !border-red-300 !py-1 text-xs !text-red-700" data-aksi="ubHapusYa" data-id="${esc(b.id)}">Ya, hapus permanen dari daftar</button>` : `<button class="tombol !py-1 text-xs" data-aksi="ubHapus" data-id="${esc(b.id)}">Hapus</button>`}</div>
  </article>`;
}

export function renderUmpanBalik(ctx: Konteks): string {
  const alamat = alamatDari(ctx);
  const siap = !!alamat && !!st.kunci;
  const d = st.daftar ?? [];
  const cocok = (s: Saring, b: ButirFeedback) => s === 'semua' || (s === 'baru' || s === 'selesai' ? b.status === s : b.jenis === s);
  const saring = (['semua', 'baru', ...JENIS_FEEDBACK, 'selesai'] as Saring[]).map((s) => `<button class="rounded-full border px-3 py-1 text-sm font-semibold ${st.saring === s ? 'border-navy-800 bg-navy-800 text-white' : 'border-slate-300 bg-white text-slate-700'}" data-aksi="ubSaring" data-saring="${esc(s)}" aria-pressed="${st.saring === s}">${s === 'semua' ? 'Semua' : s === 'baru' ? 'Belum dibaca' : s === 'selesai' ? 'Selesai' : esc(s)} <span class="opacity-70">${d.filter((b) => cocok(s, b)).length}</span></button>`).join('');
  const tampil = d.filter((b) => cocok(st.saring, b));
  return `<div class="mx-auto max-w-3xl space-y-3">
    <div class="flex flex-wrap items-center gap-2"><h2 class="text-xl font-bold">Feedback (Umpan Balik)</h2>${jumlahBaru() ? `<span class="rounded-full bg-sky-600 px-2 py-0.5 text-xs font-bold text-white">${jumlahBaru()} baru</span>` : ''}
      <span class="ml-auto"></span>${siap ? `<button class="tombol" data-aksi="ubMuat" ${st.sibuk ? 'disabled' : ''}>${st.sibuk ? 'Memuat…' : 'Muat ulang'}</button><button class="tombol" data-aksi="ubSetelan" aria-expanded="${st.setelan}">Setelan</button>` : ''}</div>
    ${st.galat ? `<div class="rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">${esc(st.galat)}</div>` : ''}
    ${!siap || st.setelan ? setelanHtml(ctx) : ''}
    ${siap && st.daftar ? `<div class="flex flex-wrap gap-1.5">${saring}</div>${tampil.length ? tampil.map(kartu).join('') : `<div class="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">${d.length ? 'Tidak ada yang cocok dengan saringan ini.' : 'Belum ada feedback yang masuk.'}</div>`}` : ''}
    ${st.besar && st.gambar[st.besar] ? `<button class="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4" data-aksi="ubTutupGambar" aria-label="Tutup gambar"><img src="${st.gambar[st.besar]}" alt="Screenshot" class="max-h-full max-w-full rounded-lg"></button>` : ''}
  </div>`;
}

export function tutupGambarFeedback(): boolean {
  if (!st.besar) return false;
  st.besar = undefined;
  return true;
}

export function ubahUmpanBalik(_ctx: Konteks, el: HTMLInputElement): boolean {
  if (el.dataset.aksi === 'ubAlamat') st.alamat = el.value.trim();
  else if (el.dataset.aksi === 'ubKunci') st.kunci = el.value.trim();
  else return false;
  return true;
}

async function aksiButir(ctx: Konteks, id: string, status?: StatusFeedback): Promise<void> {
  st.galat = '';
  const h = await panggilFeedback(alamatDari(ctx), { aksi: status ? 'status' : 'hapus', kunci: st.kunci, id, ...(status ? { status } : {}) });
  if (!h.ok) st.galat = h.pesan;
  else if (status) st.daftar = (st.daftar ?? []).map((b) => (b.id === id ? { ...b, status } : b));
  else st.daftar = (st.daftar ?? []).filter((b) => b.id !== id);
  ctx.gambar();
}

export function klikUmpanBalik(ctx: Konteks, el: HTMLElement): boolean {
  const d = el.dataset;
  switch (d.aksi) {
    case 'ubMuat': void muat(ctx); return true;
    case 'ubSetelan': st.setelan = !st.setelan; st.alamat = undefined; break;
    case 'ubSalin': void navigator.clipboard.writeText(skrip).then(() => ctx.lapor('Skrip disalin.'), () => ctx.lapor('Gagal menyalin. Ambil dari tools/feedback/Kode.gs di repo.')); return true;
    case 'ubSimpan': {
      const alamat = st.alamat ?? alamatDari(ctx);
      if (!alamatFeedbackSah(alamat)) { st.galat = 'Alamat harus alamat Aplikasi web Apps Script yang berakhiran /exec.'; break; }
      if (!st.kunci) { st.galat = 'Isi kunci admin.'; break; }
      try { localStorage.setItem(KUNCI, st.kunci); } catch { ctx.lapor('Kunci tidak bisa disimpan di peramban ini.'); }
      st.galat = '';
      st.alamat = undefined;
      if (alamat !== alamatDari(ctx)) ctx.ubah((p) => simpanIdentitas(p, (i) => { i.umpanBalik = alamat; }));
      void muat(ctx);
      return true;
    }
    case 'ubNonaktif':
      st.daftar = null;
      st.alamat = undefined;
      ctx.ubah((p) => simpanIdentitas(p, (i) => { i.umpanBalik = undefined; }));
      ctx.lapor('Feedback dinonaktifkan di draf. Terapkan agar tombolnya hilang dari halaman publik.');
      return true;
    case 'ubLupa':
      try { localStorage.removeItem(KUNCI); } catch { /* abaikan */ }
      st.kunci = '';
      st.daftar = null;
      st.gambar = {};
      break;
    case 'ubSaring': st.saring = d.saring as Saring; break;
    case 'ubGambar': st.besar = d.kunci; break;
    case 'ubTutupGambar': st.besar = undefined; break;
    case 'ubStatus': void aksiButir(ctx, d.id ?? '', d.status as StatusFeedback); return true;
    case 'ubHapus': st.hapus = d.id; break;
    case 'ubBatalHapus': st.hapus = undefined; break;
    case 'ubHapusYa': st.hapus = undefined; void aksiButir(ctx, d.id ?? ''); return true;
    default: return false;
  }
  ctx.gambar();
  return true;
}
