// Jendela "Skema jam pelajaran" di halaman publik: poster skema (mis. skema 11, 10, 9) dibuat dari data skema dan skema mingguan yang
// berlaku, jadi ikut berubah bila admin mengubah jam. Tanpa DOM sehingga bisa diuji.

import type { PolaMinggu, Proyek, Skema } from '../model/tipe';
import { NAMA_HARI } from '../model/tipe';
import { hitungSkema, jumlahJamTampil } from '../model/skema';
import { polaUntukTanggal } from '../model/kalender';
import { identitasEfektif } from '../model/identitas';
import { esc, seninPekan } from '../ui/util';
import { kodeNonKbm } from './tampil';
import { panahBuka } from './panah';

/** Menyusun daftar hari: "Senin & Kamis", "Selasa & Rabu", "Senin–Rabu" bila berurutan tiga hari atau lebih. */
export function namaHariBerlaku(hari: number[]): string {
  const n = (i: number) => NAMA_HARI[i] ?? `Hari ${i + 1}`;
  const u = [...new Set(hari)].sort((a, b) => a - b);
  if (u.length === 0) return '';
  if (u.length === 1) return n(u[0] as number);
  const berurutan = u.every((x, i) => i === 0 || x === (u[i - 1] as number) + 1);
  if (berurutan && u.length >= 3) return `${n(u[0] as number)}–${n(u[u.length - 1] as number)}`;
  return `${u.slice(0, -1).map(n).join(', ')} & ${n(u[u.length - 1] as number)}`;
}

export interface KartuSkema {
  skema: Skema;
  /** hari kerja (0 = Senin) tempat skema ini berlaku pada pola */
  hari: number[];
}

/** Skema yang dipakai pola, dari yang terpanjang (11) ke terpendek, beserta hari berlakunya. */
export function kartuSkema(p: Proyek, pola: PolaMinggu): KartuSkema[] {
  const peta = new Map<string, number[]>();
  pola.forEach((id, i) => peta.set(id, [...(peta.get(id) ?? []), i]));
  return [...peta.entries()]
    .flatMap(([id, hari]) => {
      const skema = p.skema.find((s) => s.id === id);
      return skema ? [{ skema, hari }] : [];
    })
    .sort((a, b) => jumlahJamTampil(b.skema) - jumlahJamTampil(a.skema) || (a.hari[0] as number) - (b.hari[0] as number));
}

/** Pola pekan yang memuat tanggal itu. */
export function polaPekan(p: Proyek, tanggal: string): PolaMinggu {
  return polaUntukTanggal(seninPekan(tanggal, p.polaReguler.length), p).pola;
}

const menit = (x: string) => x.replace(':', '.');

/** Kartu satu hari pada poster: judul hari + pil skema, lalu baris jam ke-, waktu, durasi (palet navy dan emas). */
function kartuHariHtml(nama: string, skema: Skema): string {
  const baris = hitungSkema(skema)
    .map((b) => {
      const waktu = `${menit(b.mulai)}–${menit(b.selesai)}`;
      const istirahat = b.baris.tipe === 'istirahat';
      const nonKbm = b.baris.tipe === 'nonKbm';
      const latar = istirahat ? '#fefce8' : nonKbm ? 'rgba(238,244,251,.6)' : '#ffffff';
      const lencana = istirahat ? 'background:#facc15;color:#0c2854;font-weight:800' : nonKbm ? 'background:#0e7490;color:#fff;font-weight:800' : 'background:#0c2854;color:#fff;font-weight:700';
      // pembiasaan tampil sebagai "P1" berwarna lain supaya jelas bukan jam pelajaran
      const nomor = nonKbm ? kodeNonKbm(b.baris.kegiatan) : b.label;
      // jam pelajaran biasa tidak diberi nama kegiatan; hanya pembiasaan dan istirahat
      const kegiatan = istirahat || nonKbm ? esc(b.baris.kegiatan) : '';
      const warnaKeg = istirahat ? '#78350f;font-weight:600' : '#13376e;font-weight:500';
      return `<tr class="border-b border-slate-100 last:border-b-0" style="background:${latar}"><td class="py-1.5 pl-2.5 pr-1 align-middle"><div class="flex items-center gap-1.5 whitespace-nowrap"><span class="inline-flex h-5 shrink-0 items-center justify-center rounded-md text-[10px] ${nomor.length > 1 ? 'min-w-5 px-1' : 'w-5'}" style="${lencana}">${esc(nomor)}</span>${kegiatan ? `<span class="skema-ket whitespace-nowrap text-[9.5px] leading-tight" style="color:${warnaKeg}" title="${kegiatan}">${kegiatan}</span>` : ''}</div></td><td class="whitespace-nowrap px-0.5 py-1.5 text-center font-mono text-[10px] font-bold text-[#0c2854]">${waktu}</td><td class="whitespace-nowrap py-1.5 pl-0.5 pr-2.5 text-right text-[10px]" style="color:${istirahat ? '#78350f;font-weight:600' : '#64748b'}">${b.baris.durasi} mnt</td></tr>`;
    })
    .join('');
  return `<article class="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
    <div class="flex items-center justify-between gap-1.5 border-b px-3.5 py-2.5" style="background:#eef4fb;border-color:#dae7f7"><h3 class="text-sm font-extrabold leading-none tracking-tight text-[#0c2854]">${esc(nama)}</h3>
      <span class="inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-[10px] font-bold" style="background:#0c2854;color:#facc15">Skema ${jumlahJamTampil(skema)} JP</span></div>
    <table class="w-full border-collapse">
      <thead><tr class="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wider text-slate-500"><th class="whitespace-nowrap py-1.5 pl-2.5 pr-1 text-left">Jam ke-</th><th class="whitespace-nowrap px-1 py-1.5 text-center">Waktu</th><th class="whitespace-nowrap py-1.5 pl-1 pr-2.5 text-right">Durasi</th></tr></thead>
      <tbody>${baris}</tbody></table></article>`;
}

/** Poster "Skema Pembagian Jam Jadwal Pelajaran": spanduk navy beraksen emas dan satu kartu per hari kerja, dibuat dari skema pada pola. */
export function posterSkemaHtml(p: Proyek, pola: PolaMinggu): string {
  const kartu = pola.flatMap((id, i) => {
    const skema = p.skema.find((x) => x.id === id);
    return skema ? [kartuHariHtml(NAMA_HARI[i] ?? `Hari ${i + 1}`, skema)] : [];
  });
  const rentang = `${NAMA_HARI[0] ?? ''}–${NAMA_HARI[Math.max(0, pola.length - 1)] ?? ''}`;
  const spanduk = `<div class="flex items-center justify-between rounded-xl border px-5 py-4 shadow-sm" style="background:#0c2854;border-color:#13376e">
    <div><div class="flex items-center gap-2"><span class="inline-block h-0.5 w-5 rounded-full" style="background:#facc15"></span><p class="text-[10.5px] font-bold uppercase tracking-[0.18em]" style="color:#facc15">${esc(identitasEfektif(p).sekolah)}</p></div>
      <h2 class="mt-1 text-base font-extrabold leading-tight tracking-tight text-white sm:text-xl">SKEMA PEMBAGIAN JAM <span style="color:#facc15">JADWAL PELAJARAN</span></h2></div>
    <div class="hidden items-center gap-2 rounded-lg border px-3 py-1.5 text-[11px] font-semibold text-slate-200 sm:flex" style="background:rgba(19,55,110,.8);border-color:#1d498c"><span class="h-1.5 w-1.5 rounded-full" style="background:#facc15"></span><span>${esc(rentang)}</span><span style="opacity:.5">•</span><span>Waktu Otomatis</span></div></div>`;
  return `<div class="space-y-3">${spanduk}<div class="skema-baris" style="--n:${Math.max(1, kartu.length)}">${kartu.join('')}</div></div>`;
}

/** Isi panel skema jam. `mode`: skema reguler atau skema pada pekan yang sedang dilihat (hanya bila berbeda dari reguler). */
export function skemaJamHtml(p: Proyek, tanggal: string, mode: 'reguler' | 'pekan'): string {
  const reguler = p.polaReguler;
  const pekan = polaPekan(p, tanggal);
  const beda = pekan.join('|') !== reguler.join('|');
  const pakai = mode === 'pekan' && beda ? pekan : reguler;
  const aktif = mode === 'pekan' && beda ? 'pekan' : 'reguler';
  const seg = `<div class="pk-seg">${['reguler', 'pekan']
    .filter((m) => m === 'reguler' || beda)
    .map((m) => `<button data-aksi="skemaMode" data-mode="${m}" aria-pressed="${aktif === m}">${m === 'reguler' ? 'Skema reguler' : 'Pekan yang dilihat'}</button>`)
    .join('')}</div>`;
  const ket = aktif === 'pekan' ? 'Skema yang dipakai pada pekan yang sedang dilihat (pekan ini berbeda dari skema reguler karena ada kegiatan).' : 'Pembagian jam pelajaran sehari-hari.';
  return `<div class="mb-3 flex flex-wrap items-center gap-3">${seg}<span class="text-xs text-abu">${esc(ket)}</span></div>
    ${posterSkemaHtml(p, pakai)}
    <p class="mt-3 text-[11px] text-abu">Pembiasaan dihitung sebagai jam ke-1 pada skema yang memilikinya. Jam yang tampil di tabel jadwal mengikuti nomor pada skema ini.</p>`;
}

/** Bilah "Skema jam" di atas tabel: satu baris yang bisa dibuka-tutup (▾/▴); terbuka = kartu skema tampil di tempat, bukan jendela. */
export function skemaBarHtml(p: Proyek, tanggal: string, mode: 'reguler' | 'pekan' | undefined): string {
  const buka = mode !== undefined;
  return `<section class="mb-3"><button data-aksi="skemaTukar" class="pk-btn w-full !justify-between" aria-expanded="${buka}"><span>Skema jam pelajaran<span class="hidden font-normal text-abu sm:inline"> · nomor jam ke-1, 2, 3 … dan waktunya</span></span>${panahBuka(buka)}</button>${buka ? `<div class="mt-2 rounded-xl border border-garis bg-white p-3 sm:p-4">${skemaJamHtml(p, tanggal, mode)}</div>` : ''}</section>`;
}
