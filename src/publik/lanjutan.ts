// Pelengkap halaman publik: strip "Sekarang / Berikutnya", tautan jadwal satu kelas, dan peringatan cetak pekan kosong.

import type { Proyek } from '../model/tipe';
import { NAMA_HARI } from '../model/tipe';
import { hariPekan } from '../model/kalender';
import { denganIkon } from '../ui/ikon';
import { esc, tambahHari } from '../ui/util';
import type { KeadaanCetak } from './dialogCetak';
import { hariBerjadwalTerdekat, pekanKosong, type Sasaran } from './kosong';
import { daftarEntitasP, jadwalHariP, type ElemenHari, type HariP, type ModeP } from './tampil';

type Blok = Extract<ElemenHari, { jenis: 'blok' }>;

const menit = (jam: string): number => {
  const [j, m] = jam.split(/[.:]/).map(Number) as [number, number];
  return j * 60 + m;
};
const BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const tgl = (iso: string): string => `${Number(iso.slice(8))} ${BULAN_PENDEK[Number(iso.slice(5, 7)) - 1] ?? ''}`;

export interface SekarangBerikut {
  /** pelajaran yang sedang berjalan, atau nama istirahat/pembiasaan di tengah hari belajar */
  sekarang?: { blok: Blok } | { jeda: string; mulai: string; selesai: string };
  berikut?: { tanggal: string; blok: Blok };
}

const blokHari = (h: HariP): Blok[] => (h.status === 'normal' ? h.elemen.filter((e): e is Blok => e.jenis === 'blok') : []);

/** Keadaan pada `hariIni` pukul `kini` (menit sejak 00.00); pelajaran berikutnya dicari sampai dua pekan ke depan. */
export function sekarangBerikut(p: Proyek, mode: ModeP, id: string, hariIni: string, kini: number): SekarangBerikut {
  const h = jadwalHariP(p, hariIni, mode, id);
  const blok = blokHari(h);
  const berjalan = (e: { mulai: string; selesai: string }) => kini >= menit(e.mulai) && kini < menit(e.selesai);
  const hasil: SekarangBerikut = {};
  const b = blok.find(berjalan);
  const terakhir = blok[blok.length - 1];
  if (b) hasil.sekarang = { blok: b };
  else if (terakhir && kini < menit(terakhir.selesai)) {
    for (const e of h.elemen) if ((e.jenis === 'istirahat' || e.jenis === 'nonKbm') && berjalan(e)) hasil.sekarang = { jeda: e.nama, mulai: e.mulai, selesai: e.selesai };
  }
  const nanti = blok.find((e) => menit(e.mulai) > kini);
  if (nanti) hasil.berikut = { tanggal: hariIni, blok: nanti };
  for (let i = 1; !hasil.berikut && i <= 14; i++) {
    const tanggal = tambahHari(hariIni, i);
    const pertama = blokHari(jadwalHariP(p, tanggal, mode, id))[0];
    if (pertama) hasil.berikut = { tanggal, blok: pertama };
  }
  return hasil;
}

function isiBlok(mode: ModeP, e: Blok): string {
  return e.item
    .map((it) => {
      const judul = mode === 'rombel' ? it.mapel.nama : `${it.rombel} · ${it.mapel.nama}`;
      const rinci = [mode === 'rombel' ? it.guru.map((g) => g.nama).join(' & ') : '', it.ruang ? `Ruang ${it.ruang}` : ''].filter(Boolean).join(' · ');
      return `<div class="font-semibold leading-snug text-navy-900">${esc(judul)}</div>${rinci ? `<div class="text-xs text-abu">${esc(rinci)}</div>` : ''}`;
    })
    .join('');
}

const waktuBlok = (e: Blok): string => `jam ${e.dari === e.sampai ? e.dari : `${e.dari}–${e.sampai}`} · ${e.mulai}–${e.selesai}`;

export function htmlSekarang(p: Proyek, mode: ModeP, id: string, hariIni: string, kini: number): string {
  const s = sekarangBerikut(p, mode, id, hariIni, kini);
  if (!s.sekarang && !s.berikut) return '';
  const baris = (label: string, waktu: string, isi: string, utama: boolean) =>
    `<div class="flex gap-3 px-3 py-2"><div class="w-[4.6rem] shrink-0 pt-0.5"><span class="inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${utama ? 'bg-navy-800 text-white' : 'bg-slate-100 text-slate-600'}">${label}</span></div><div class="min-w-0 flex-1">${isi}<div class="text-[11px] tabular-nums text-abu">${esc(waktu)}</div></div></div>`;
  const kiniHtml = !s.sekarang
    ? ''
    : 'blok' in s.sekarang
      ? baris('Sekarang', waktuBlok(s.sekarang.blok), isiBlok(mode, s.sekarang.blok), true)
      : baris('Sekarang', `${s.sekarang.mulai}–${s.sekarang.selesai}`, `<div class="font-semibold text-navy-900">${esc(s.sekarang.jeda)}</div>`, true);
  const b = s.berikut;
  const kapan = b && b.tanggal !== hariIni ? `${b.tanggal === tambahHari(hariIni, 1) ? 'Besok' : `${NAMA_HARI[hariPekan(b.tanggal)] ?? ''}, ${tgl(b.tanggal)}`} · ` : '';
  const nanti = b ? baris('Berikutnya', `${kapan}${waktuBlok(b.blok)}`, isiBlok(mode, b.blok), false) : '';
  return `<section class="mb-3 divide-y divide-garis overflow-hidden rounded-xl border border-garis bg-white shadow-sm" aria-label="Sekarang dan berikutnya">${kiniHtml}${nanti}</section>`;
}

/** Alamat yang membuka langsung jadwal satu kelas, tanpa tanggal agar penerima selalu melihat pekan berjalan. */
export const tautanKelas = (dasar: string, id: string): string => `${dasar.split('#')[0]}#/?${new URLSearchParams({ m: 'rombel', b: 'rombel', id }).toString()}`;

const IKON_BAGIKAN =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4"/></svg>';

export const tombolBagikanKelas = (kode: string): string =>
  `<button type="button" data-aksi="bagikanKelas" class="pk-btn w-full !justify-center" aria-live="polite"><span class="inline-flex items-center gap-1.5">${IKON_BAGIKAN}<span data-label>Bagikan jadwal ${esc(kode)}</span></span></button>`;

/** Menu "Bagikan" perangkat; bila tidak ada, tautan disalin. Mengembalikan pesan untuk tombol (kosong = tidak perlu pesan). */
export async function bagikanTautan(judul: string, url: string, nav: Partial<Navigator> = navigator): Promise<string> {
  if (nav.share) {
    try {
      await nav.share({ title: judul, text: judul, url });
      return '';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return '';
    }
  }
  try {
    await nav.clipboard?.writeText(url);
    return nav.clipboard ? 'Tautan disalin' : url;
  } catch {
    return url;
  }
}

/** Peringatan di dialog Cetak bila semua yang akan dicetak tidak punya jadwal pada pekan itu. */
export function peringatanCetak(p: Proyek, c: KeadaanCetak, tanggal: string): string {
  let daftar: Sasaran[];
  if (c.sasaran === 'semua') daftar = [{ mode: c.baris, id: '*' }];
  else if (c.sasaran === 'rombel') {
    const semua = daftarEntitasP(p, 'rombel').length;
    daftar = c.kelas.length >= semua ? [{ mode: 'rombel', id: '*' }] : c.kelas.map((id) => ({ mode: 'rombel', id }));
  } else {
    const id = c.sasaran === 'guru' ? c.guru : c.ruang;
    daftar = id ? [{ mode: c.sasaran, id }] : [];
  }
  const pertama = daftar[0];
  if (!pertama || !daftar.every((s) => pekanKosong(p, tanggal, s))) return '';
  const tujuan = hariBerjadwalTerdekat(p, tanggal, pertama, 1) ?? hariBerjadwalTerdekat(p, tanggal, pertama, -1);
  return `<div class="mt-3 rounded-xl border border-garis border-l-4 border-l-kuning bg-white px-3 py-2.5 text-[13px] text-navy-900" role="alert"><b>Pekan ini tidak ada jadwal.</b> PDF akan berisi tabel kosong.${tujuan ? `<button type="button" data-aksi="cetakLompat" data-tgl="${tujuan}" class="mt-2 flex min-h-10 w-full items-center justify-center rounded-lg bg-navy-800 px-3 text-sm font-semibold text-white">${denganIkon('kalender', `Ganti ke pekan ${esc(tgl(tujuan))}`, 15)}</button>` : ''}</div>`;
}
