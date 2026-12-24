// Kartu informasi libur di halaman publik. Sumbernya agenda kalender akademik berjenis libur:
// libur untuk semua kelas (nasional, cuti bersama) dan libur khusus tingkat (mis. libur semester X dan XI).
// Hanya tampilan: perhitungan KBM tetap di model/kalender.

import { dalamRentang, liburUmum } from '../model/kalender';
import type { Kegiatan, Proyek } from '../model/tipe';
import { NAMA_HARI } from '../model/tipe';
import { esc, tambahHari } from '../ui/util';

const BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const namaHari = (iso: string): string => NAMA_HARI[(new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7] ?? 'Minggu';
const tgl = (iso: string): string => `${Number(iso.slice(8))} ${BULAN_PENDEK[Number(iso.slice(5, 7)) - 1] ?? ''}`;
const rentang = (mulai: string, selesai: string): string => (mulai === selesai ? tgl(mulai) : `${tgl(mulai)} – ${tgl(selesai)}`);
const hariTgl = (iso: string): string => `${namaHari(iso)}, ${tgl(iso)}`;

export interface LiburHari {
  nama: string[];
  mulai: string;
  selesai: string;
}

const liburSemuaPada = (p: Proyek, t: string): Kegiatan[] => p.kalender.filter((k) => liburUmum(k) && dalamRentang(t, k.mulai, k.selesai));

/** Libur semua siswa dan guru pada `hariIni`, diperluas ke hari libur umum yang bersambung sebelum dan sesudahnya. */
export function liburSemua(p: Proyek, hariIni: string): LiburHari | undefined {
  if (!liburSemuaPada(p, hariIni).length) return undefined;
  let mulai = hariIni;
  let selesai = hariIni;
  for (let i = 0; i < 60 && liburSemuaPada(p, tambahHari(mulai, -1)).length; i++) mulai = tambahHari(mulai, -1);
  for (let i = 0; i < 60 && liburSemuaPada(p, tambahHari(selesai, 1)).length; i++) selesai = tambahHari(selesai, 1);
  const nama = new Set<string>();
  for (let t = mulai; t <= selesai; t = tambahHari(t, 1)) for (const k of liburSemuaPada(p, t)) nama.add(k.nama);
  return { nama: [...nama], mulai, selesai };
}

const tingkatSasaran = (k: Kegiatan): string[] => (k.untuk ?? '').split(',').map((x) => x.trim().toUpperCase()).filter(Boolean);

/** Libur khusus tingkat (bukan untuk semua) yang beririsan dengan rentang tanggal; `tingkat` menyaring ke satu tingkat. */
export function liburTingkat(p: Proyek, dari: string, sampai: string, tingkat?: string): (Kegiatan & { tingkat: string[] })[] {
  return p.kalender
    .filter((k) => k.agenda && k.jenis === 'libur' && !k.tetapMasuk && !liburUmum(k) && k.mulai <= sampai && k.selesai >= dari)
    .map((k) => ({ ...k, tingkat: tingkatSasaran(k).filter((x): boolean => x === 'X' || x === 'XI' || x === 'XII') }))
    .filter((k) => k.tingkat.length && (!tingkat || k.tingkat.includes(tingkat)))
    .sort((a, b) => a.mulai.localeCompare(b.mulai));
}

const IKON_LIBUR = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M9.5 13l5 5M14.5 13l-5 5"/></svg>';

// Warna: dasar putih dan navy mengikuti tema; merah hanya penanda libur, kuning penanda libur per tingkat.
const RAGAM = {
  umum: { garis: 'border-l-red-600', ikon: 'bg-red-600 text-white', label: 'text-red-700' },
  tingkat: { garis: 'border-l-kuning', ikon: 'bg-navy-900 text-kuning', label: 'text-navy-600' },
};

const kartu = (ragam: keyof typeof RAGAM, label: string, judul: string, keterangan: string): string =>
  `<section class="mb-3 flex items-start gap-3 rounded-xl border border-garis border-l-4 ${RAGAM[ragam].garis} bg-white px-3 py-3 shadow-sm" role="note">
    <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${RAGAM[ragam].ikon}">${IKON_LIBUR}</span>
    <div class="min-w-0 flex-1"><div class="text-[11px] font-bold uppercase tracking-wide ${RAGAM[ragam].label}">${esc(label)}</div>
      <div class="text-base font-bold leading-snug text-navy-900">${esc(judul)}</div><div class="mt-0.5 text-xs text-abu">${esc(keterangan)}</div></div></section>`;

/** Kartu libur hari ini untuk semua siswa dan guru; kosong bila hari ini bukan libur umum. */
export function kartuLiburSemua(p: Proyek, hariIni: string): string {
  const l = liburSemua(p, hariIni);
  if (!l) return '';
  const waktu = l.mulai === l.selesai ? hariTgl(l.mulai) : `${hariTgl(l.mulai)} sampai ${hariTgl(l.selesai)}`;
  return kartu('umum', 'Hari ini libur', l.nama.join(' · '), `${waktu} · siswa dan guru libur`);
}

/** Kartu libur khusus tingkat untuk halaman satu kelas, pada pekan yang sedang tampil. */
export function kartuLiburKelas(p: Proyek, rombelId: string, dari: string, sampai: string, hariIni: string): string {
  const r = p.master.rombel.find((x) => x.id === rombelId);
  if (!r) return '';
  return liburTingkat(p, dari, sampai, r.tingkat)
    .map((k) => kartu('tingkat', dalamRentang(hariIni, k.mulai, k.selesai) ? `Kelas ${r.kode} sedang libur` : `Libur kelas ${r.kode}`, k.nama, `${rentang(k.mulai, k.selesai)} · kelas ${k.tingkat.join(' dan ')}`))
    .join('');
}

/** Satu baris kecil di tabel semua kelas: tingkat mana yang sedang libur (mis. libur semester). */
export function infoLiburTingkat(p: Proyek, dari: string, sampai: string, hariIni: string): string {
  return liburTingkat(p, dari, sampai)
    .map((k) => `<p class="mb-2 flex items-center gap-2 rounded-lg border border-garis border-l-4 border-l-kuning bg-white px-3 py-1.5 text-xs text-navy-900" role="note"><i class="inline-block h-2 w-2 shrink-0 rounded-full bg-red-600"></i><span>Kelas ${esc(k.tingkat.join(' dan '))} ${dalamRentang(hariIni, k.mulai, k.selesai) ? 'sedang libur' : 'libur'}: <b>${esc(k.nama)}</b>, ${esc(rentang(k.mulai, k.selesai))}</span></p>`)
    .join('');
}
