// Tampilan pekan tanpa jadwal di halaman publik: kartu ringkas pengganti tabel kosong.
// Dua ragam: ada agenda libur pada pekan itu (nama + rentang), atau belum ada jadwal tanpa peristiwa libur.

import { hariPekan, liburUmum } from '../model/kalender';
import type { Kegiatan, Proyek } from '../model/tipe';
import { NAMA_HARI } from '../model/tipe';
import { denganIkon } from '../ui/ikon';
import { esc, seninPekan, tambahHari } from '../ui/util';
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

const tingkatSasaran = (p: Proyek, s: Sasaran): string | undefined => (s.mode === 'rombel' ? p.master.rombel.find((r) => r.id === s.id)?.tingkat : undefined);
const tingkatDari = (k: Kegiatan): string[] => (k.untuk ?? '').split(',').map((x) => x.trim().toUpperCase()).filter((x) => x === 'X' || x === 'XI' || x === 'XII');
const berlakuBagi = (k: Kegiatan, tingkat: string | undefined): boolean => !tingkat || !tingkatDari(k).length || tingkatDari(k).includes(tingkat);
const liburAgenda = (k: Kegiatan): boolean => !!k.agenda && k.jenis === 'libur' && !k.tetapMasuk;

function peristiwa(k: Kegiatan): Peristiwa {
  const tk = tingkatDari(k);
  const siapa = liburUmum(k) ? 'semua siswa dan guru' : tk.length ? `kelas ${tk.join(' dan ')}` : '';
  return { nama: k.nama, mulai: k.mulai, selesai: k.selesai, siapa };
}

/**
 * Masa libur yang memuat pekan itu, lepas dari batas pekan (permintaan Benny): dari tanggal libur pertama sampai terakhir menurut
 * Kalender di sepanjang hari tanpa sekolah yang bersambung, beserta semua peristiwa kalender dalam rentang tersebut.
 */
export function masaLibur(p: Proyek, senin: string, s: Sasaran): { mulai: string; selesai: string; daftar: Peristiwa[] } | undefined {
  const pekan = new Map<string, Set<string>>();
  const adaSekolah = (t: string): boolean => {
    const awal = tambahHari(t, -hariPekan(t));
    let set = pekan.get(awal);
    if (!set) {
      set = new Set(barisPekan(p, awal, s).flat().filter(hariSekolah).map((h) => h.tanggal));
      pekan.set(awal, set);
    }
    return set.has(t);
  };
  let dari = senin;
  let sampai = senin;
  for (let i = 0; i < 90 && !adaSekolah(tambahHari(dari, -1)); i++) dari = tambahHari(dari, -1);
  for (let i = 0; i < 90 && !adaSekolah(tambahHari(sampai, 1)); i++) sampai = tambahHari(sampai, 1);
  const tingkat = tingkatSasaran(p, s);
  const libur = p.kalender.filter((k) => liburAgenda(k) && berlakuBagi(k, tingkat) && k.mulai <= sampai && k.selesai >= dari);
  if (!libur.length) return undefined;
  const mulai = libur.map((k) => k.mulai).sort()[0] as string;
  const selesai = libur.map((k) => k.selesai).sort().reverse()[0] as string;
  const daftar = p.kalender
    .filter((k) => k.mulai <= selesai && k.selesai >= mulai && berlakuBagi(k, tingkat))
    .sort((a, b) => a.mulai.localeCompare(b.mulai) || a.selesai.localeCompare(b.selesai))
    .map(peristiwa);
  return { mulai, selesai, daftar };
}

const IKON_KALENDER_KOSONG =
  '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M9 15h6"/></svg>';

export function kartuPekanKosong(p: Proyek, tanggal: string, s: Sasaran): string {
  const n = p.polaReguler.length;
  const senin = seninPekan(tanggal, n);
  const hari = barisPekan(p, tanggal, s).flat();
  const alasan = [...new Set(hari.filter((h) => h.status === 'tidakAktif' || h.status === 'diluarSemester').map((h) => h.keterangan).filter(Boolean))];
  // "Libur" hanya bila tidak ada hari sekolah sama sekali pada pekan itu (satu tanggal merah bukan berarti sepekan libur)
  const akhir = tambahHari(senin, n - 1);
  const masa = hari.some(hariSekolah) ? undefined : masaLibur(p, senin, s);
  // kelas yang sepekan itu PKL menurut Kalender tidak disebut "libur"
  const tingkat = tingkatSasaran(p, s);
  const pkl = tingkat ? p.kalender.find((k) => k.agenda && k.jenis === 'PKL' && tingkatDari(k).includes(tingkat) && k.mulai <= senin && k.selesai >= akhir) : undefined;
  const judul = pkl ? pkl.nama : masa ? 'Libur' : alasan.length ? 'Tidak ada jadwal pekan ini' : 'Belum ada jadwal pekan ini';
  const daftarLibur = masa
    ? `<ul class="mt-3 divide-y divide-garis border-y border-garis text-left">${masa.daftar.map((l) => `<li class="py-2"><div class="text-sm font-semibold text-navy-900">${esc(l.nama)}</div><div class="text-xs text-abu">${esc([rentang(l.mulai, l.selesai), l.siapa].filter(Boolean).join(' · '))}</div></li>`).join('')}</ul>`
    : '';
  // judul rentang mengikuti masa libur di Kalender, bukan pekan yang sedang tampil
  const masaJudul = pkl ?? masa;
  const keterangan = masaJudul
    ? masaJudul.mulai.slice(0, 4) === masaJudul.selesai.slice(0, 4)
      ? `${rentang(masaJudul.mulai, masaJudul.selesai)} ${masaJudul.selesai.slice(0, 4)}`
      : `${tgl(masaJudul.mulai)} ${masaJudul.mulai.slice(0, 4)} – ${tgl(masaJudul.selesai)} ${masaJudul.selesai.slice(0, 4)}`
    : `Pekan ${rentang(senin, akhir)}`;
  const sebab = !masa && !pkl ? `<p class="mt-1 text-sm text-slate-600">${alasan.length ? esc(alasan.join(' · ')) : 'Jadwal untuk pekan ini belum diisi.'}</p>` : '';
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
    <div class="mt-3 text-[11px] font-bold uppercase tracking-wide text-abu">${esc(keterangan)}</div>
    <h2 class="text-lg font-bold text-navy-900">${judul}</h2></div>
    <div class="${belah} lg:[&>*:first-child]:mt-0 lg:[&>button]:self-center lg:[&>ul]:border-t-0">${isi}${lompat}</div></section>`;
}
