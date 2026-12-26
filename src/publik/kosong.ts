// Tampilan pekan tanpa jadwal di halaman publik: kartu ringkas pengganti tabel kosong.
// Dua ragam: ada agenda libur pada pekan itu (nama + rentang), atau belum ada jadwal tanpa peristiwa libur.

import { hariPekan, liburUmum } from '../model/kalender';
import type { Proyek } from '../model/tipe';
import { NAMA_HARI } from '../model/tipe';
import { denganIkon } from '../ui/ikon';
import { esc, seninPekan, tambahHari } from '../ui/util';
import { liburTingkat } from './libur';
import { jadwalPekanP, matriksP, tanpaLibur, type HariP, type ModeP } from './tampil';

const BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const tgl = (iso: string): string => `${Number(iso.slice(8))} ${BULAN_PENDEK[Number(iso.slice(5, 7)) - 1] ?? ''}`;
const rentang = (a: string, b: string): string => (a === b ? tgl(a) : `${tgl(a)} – ${tgl(b)}`);

/** Yang sedang ditampilkan: satu kelas/guru/ruang, atau semuanya (id '*'). */
export interface Sasaran {
  mode: ModeP;
  id: string;
}

const barisPekan = (p: Proyek, tanggal: string, s: Sasaran): HariP[][] =>
  s.id === '*' ? matriksP(p, tanggal, s.mode).baris.map((b) => b.hari) : [jadwalPekanP(p, tanggal, s.mode, s.id).hari];

const hariSekolah = (h: HariP): boolean => h.status === 'normal' || h.status === 'diSekolah' || h.status === 'tidakAktif';

/**
 * Kosong = tidak ada satu pun pelajaran maupun kegiatan di sekolah. Pada tabel semua, status "tidak belajar di sekolah"
 * (PKL, PJJ) tetap informatif sehingga tabelnya dipertahankan.
 */
export function pekanKosong(p: Proyek, tanggal: string, s: Sasaran): boolean {
  const informatif = (h: HariP): boolean =>
    h.status === 'diSekolah' || h.elemen.some((e) => e.jenis === 'blok') || (s.id === '*' && h.status === 'tidakAktif');
  const asli = barisPekan(p, tanggal, s).flat();
  if (asli.some(informatif)) return false;
  // pekan yang masih punya hari sekolah tetap menampilkan jadwal utuhnya (hari libur hanya ditandai); libur sepekan penuh = kartu libur
  return !(asli.some(hariSekolah) && barisPekan(tanpaLibur(p), tanggal, s).some((hari) => hari.some(informatif)));
}

/** Hari berpelajaran pertama pada pekan-pekan sesudah (arah 1) atau sebelum (arah -1) `tanggal`; dicari paling jauh setahun. */
export function hariBerjadwalTerdekat(p: Proyek, tanggal: string, s: Sasaran, arah: 1 | -1): string | undefined {
  const senin = seninPekan(tanggal, p.polaReguler.length);
  for (let i = 1; i <= 53; i++) {
    const baris = barisPekan(p, tambahHari(senin, 7 * i * arah), s);
    const ada = baris.flatMap((hari) => hari.filter((h) => h.elemen.some((e) => e.jenis === 'blok')).map((h) => h.tanggal)).sort();
    const pilih = arah === 1 ? ada[0] : ada[ada.length - 1];
    if (pilih) return pilih;
  }
  return undefined;
}

interface Peristiwa {
  nama: string;
  mulai: string;
  selesai: string;
  siapa: string;
}

/** Agenda libur yang beririsan dengan pekan itu dan berlaku bagi sasaran (libur per tingkat disaring untuk satu kelas). */
function liburPekan(p: Proyek, senin: string, s: Sasaran): Peristiwa[] {
  const akhir = tambahHari(senin, 6);
  const umum = p.kalender
    .filter((k) => liburUmum(k) && k.mulai <= akhir && k.selesai >= senin)
    .map((k) => ({ nama: k.nama, mulai: k.mulai, selesai: k.selesai, siapa: 'semua siswa dan guru' }));
  const tingkat = s.mode === 'rombel'
    ? liburTingkat(p, senin, akhir, p.master.rombel.find((r) => r.id === s.id)?.tingkat).map((k) => ({ nama: k.nama, mulai: k.mulai, selesai: k.selesai, siapa: `kelas ${k.tingkat.join(' dan ')}` }))
    : [];
  return [...tingkat, ...umum].sort((a, b) => a.mulai.localeCompare(b.mulai));
}

const IKON_KALENDER_KOSONG =
  '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M9 15h6"/></svg>';

export function kartuPekanKosong(p: Proyek, tanggal: string, s: Sasaran): string {
  const n = p.polaReguler.length;
  const senin = seninPekan(tanggal, n);
  const libur = liburPekan(p, senin, s);
  const hari = barisPekan(p, tanggal, s).flat();
  const alasan = [...new Set(hari.filter((h) => h.status === 'tidakAktif' || h.status === 'diluarSemester').map((h) => h.keterangan).filter(Boolean))];
  // "Libur" hanya bila tidak ada hari sekolah sama sekali pada pekan itu (satu tanggal merah bukan berarti sepekan libur)
  const judul = libur.length && !hari.some(hariSekolah) ? 'Libur' : alasan.length ? 'Tidak ada jadwal pekan ini' : 'Belum ada jadwal pekan ini';
  const daftarLibur = libur.length
    ? `<ul class="mt-3 divide-y divide-garis border-y border-garis text-left">${libur.map((l) => `<li class="py-2"><div class="text-sm font-semibold text-navy-900">${esc(l.nama)}</div><div class="text-xs text-abu">${esc(rentang(l.mulai, l.selesai))} · ${esc(l.siapa)}</div></li>`).join('')}</ul>`
    : '';
  const sebab = judul !== 'Libur' ? `<p class="mt-1 text-sm text-slate-600">${alasan.length ? esc(alasan.join(' · ')) : 'Jadwal untuk pekan ini belum diisi.'}</p>` : '';
  const isi = sebab + daftarLibur;
  const depan = hariBerjadwalTerdekat(p, tanggal, s, 1);
  const tujuan = depan ?? hariBerjadwalTerdekat(p, tanggal, s, -1);
  const lompat = tujuan
    ? `<p class="mt-3 text-sm text-slate-700">${depan ? 'Pelajaran berikutnya mulai' : 'Jadwal terakhir'} <b>${esc(NAMA_HARI[hariPekan(tujuan)] ?? '')}, ${esc(tgl(tujuan))} ${esc(tujuan.slice(0, 4))}</b></p>
       <button type="button" data-aksi="lompatPekan" data-tgl="${tujuan}" class="mt-2 inline-flex min-h-10 items-center rounded-xl bg-navy-800 px-4 text-sm font-semibold text-white">${denganIkon('kalender', 'Lihat jadwal pekan itu', 15)}</button>`
    : '';
  // di layar lebar kartu dibagi dua (permintaan Benny): judul di kiri, rincian di kanan; di HP tetap satu kartu
  const belah = 'lg:flex lg:flex-col lg:justify-center lg:rounded-2xl lg:border lg:border-garis lg:bg-white lg:px-6 lg:py-5 lg:shadow-sm';
  return `<section class="mx-auto max-w-md rounded-2xl border border-garis bg-white px-4 py-5 text-center shadow-sm lg:grid lg:max-w-none lg:grid-cols-2 lg:gap-4 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none" role="status">
    <div class="${belah} lg:items-center">
    <span class="mx-auto flex h-14 w-14 items-center justify-center rounded-full ${judul === 'Libur' ? 'bg-navy-900 text-kuning' : 'bg-slate-100 text-slate-500'}">${IKON_KALENDER_KOSONG}</span>
    <div class="mt-3 text-[11px] font-bold uppercase tracking-wide text-abu">Pekan ${esc(rentang(senin, tambahHari(senin, n - 1)))}</div>
    <h2 class="text-lg font-bold text-navy-900">${judul}</h2></div>
    <div class="${belah} lg:[&>*:first-child]:mt-0 lg:[&>button]:self-center lg:[&>ul]:border-t-0">${isi}${lompat}</div></section>`;
}
