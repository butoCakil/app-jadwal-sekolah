// Jendela "Skema jam pelajaran" di halaman publik: poster skema (mis. skema 11, 10, 9) dibuat dari data skema dan skema mingguan yang
// berlaku, jadi ikut berubah bila admin mengubah jam. Tanpa DOM sehingga bisa diuji.

import type { PolaMinggu, Proyek, Skema } from '../model/tipe';
import { NAMA_HARI } from '../model/tipe';
import { hitungSkema, jumlahJamTampil } from '../model/skema';
import { polaUntukTanggal } from '../model/kalender';
import { esc, seninPekan } from '../ui/util';
import { identitasEfektif } from '../model/identitas';
import { namaSekolahKapital } from '../ui/identitasHtml';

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

function kartuHtml(k: KartuSkema): string {
  const { skema } = k;
  const warna = /^#[0-9a-fA-F]{6}$/.test(skema.warna) ? skema.warna : '#475569';
  const jam = jumlahJamTampil(skema);
  const baris = hitungSkema(skema)
    .map((b) => {
      const waktu = `${menit(b.mulai)}–${menit(b.selesai)}`;
      const istirahat = b.baris.tipe === 'istirahat';
      const nonKbm = b.baris.tipe === 'nonKbm';
      const bulat = istirahat
        ? `<span class="grid h-[22px] w-[22px] place-items-center rounded-full bg-[#8a5a00] text-[10px] font-bold text-white">${esc(b.label)}</span>`
        : `<span class="grid h-[22px] w-[22px] place-items-center rounded-full text-[11px] font-bold text-white" style="background:${warna}">${esc(b.label)}</span>`;
      const latar = istirahat ? 'background:#fdf1c8;color:#6e4c00' : nonKbm ? `background:color-mix(in srgb, ${warna} 14%, white)` : '';
      return `<tr class="border-t border-garis" style="${latar}"><td class="w-9 py-1.5 pl-3 pr-1">${bulat}</td><td class="py-1.5 pr-2 text-[13px] ${istirahat || nonKbm ? 'font-semibold' : ''}">${esc(b.baris.kegiatan)}</td><td class="whitespace-nowrap py-1.5 pr-2 text-[13px] font-semibold tabular-nums">${waktu}</td><td class="whitespace-nowrap py-1.5 pr-3 text-right text-xs tabular-nums text-abu" style="${istirahat ? 'color:#6e4c00' : ''}">${b.baris.durasi} menit</td></tr>`;
    })
    .join('');
  return `<article class="overflow-hidden rounded-xl border border-garis bg-white shadow-sm">
    <div class="px-4 pb-3 pt-3 text-white" style="background:${warna}"><div class="text-xl font-extrabold tracking-tight">Skema ${jam} <span class="text-base font-semibold opacity-90">Jam/Hari</span></div>
      <div class="mt-1.5 inline-block rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold">Berlaku pada hari: ${esc(namaHariBerlaku(k.hari))}</div></div>
    <table class="w-full"><thead class="sr-only"><tr><th>Jam ke</th><th>Kegiatan</th><th>Waktu</th><th>Durasi</th></tr></thead><tbody>${baris}</tbody></table></article>`;
}

/** Isi jendela skema jam. `mode`: skema reguler atau skema pada pekan yang sedang dilihat (hanya bila berbeda dari reguler). */
export function skemaJamHtml(p: Proyek, tanggal: string, mode: 'reguler' | 'pekan'): string {
  const reguler = p.polaReguler;
  const pekan = polaPekan(p, tanggal);
  const beda = pekan.join('|') !== reguler.join('|');
  const pakai = mode === 'pekan' && beda ? pekan : reguler;
  const aktif = mode === 'pekan' && beda ? 'pekan' : 'reguler';
  const kartu = kartuSkema(p, pakai);
  const seg = `<div class="pk-seg">${['reguler', 'pekan']
    .filter((m) => m === 'reguler' || beda)
    .map((m) => `<button data-aksi="skemaMode" data-mode="${m}" aria-pressed="${aktif === m}">${m === 'reguler' ? 'Skema reguler' : 'Pekan yang dilihat'}</button>`)
    .join('')}</div>`;
  const ket = aktif === 'pekan' ? 'Skema yang dipakai pada pekan yang sedang dilihat (pekan ini berbeda dari skema reguler karena ada kegiatan).' : 'Pembagian jam pelajaran sehari-hari.';
  return `<div class="fixed inset-0 z-[60] bg-navy-950/60" data-aksi="skemaTutup"></div>
    <div role="dialog" aria-modal="true" aria-label="Skema jam pelajaran" class="fixed inset-0 z-[61] flex flex-col overflow-hidden bg-kertas sm:inset-x-6 sm:inset-y-6 sm:mx-auto sm:max-w-5xl sm:rounded-xl sm:shadow-2xl">
      <div class="flex items-center gap-3 border-b-[3px] border-navy-600 bg-navy-900 px-4 py-3 text-white sm:px-5">
        <div class="min-w-0 flex-1"><div class="truncate text-[10px] font-bold tracking-[0.14em] text-kuning">${namaSekolahKapital(identitasEfektif(p))}</div><h2 class="truncate text-base font-bold leading-tight sm:text-lg">Skema Pembagian Jam Pelajaran</h2></div>
        <button data-aksi="skemaTutup" class="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/30 text-lg hover:bg-white/15" aria-label="Tutup">✕</button></div>
      <div class="flex flex-wrap items-center gap-3 border-b border-garis bg-white px-4 py-2.5 sm:px-5">${seg}<span class="text-xs text-abu">${esc(ket)}</span></div>
      <div class="min-h-0 flex-1 overflow-auto p-4 sm:p-5"><div class="grid gap-4 md:grid-cols-3">${kartu.map(kartuHtml).join('')}</div>
        <p class="mt-4 text-[11px] text-abu">Pembiasaan dihitung sebagai jam ke-1 pada skema yang memilikinya. Jam yang tampil di tabel jadwal mengikuti nomor pada skema ini.</p></div></div>`;
}
