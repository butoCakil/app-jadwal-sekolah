// Jendela pemilih kelas/guru/ruang (pengganti daftar tarik-turun): kartu berkelompok yang dipilih sekali sentuh.
// Kelas per tingkat, ruang per jenis (dengan penanda jenis dari Master Data), guru dengan saringan huruf awal dan pencarian.

import { namaKelas } from '../ui/namaKelas';
import { denganIkon } from '../ui/ikon';
import type { Proyek } from '../model/tipe';
import { ruangDijadwalkan } from '../model/ruang';
import { esc } from '../ui/util';
import { kelompokRuangHtml } from '../ui/kelompokRuang';
import { daftarEntitasP, type ModeP } from './tampil';

export interface KeadaanPemilih {
  mode: ModeP;
  /** teks pencarian (guru) */
  cari: string;
  /** huruf awal nama guru yang disaring; kosong = semua */
  huruf: string;
  /** 'cetak' = pilihan masuk ke dialog Cetak (bukan mengganti tampilan halaman) */
  untuk?: 'cetak';
}

const NAMA: Record<ModeP, string> = { rombel: 'kelas', guru: 'guru', ruang: 'ruang' };
const URUT_TINGKAT = ['X', 'XI', 'XII'];

const kartu = (id: string, aktif: boolean, isi: string, label: string, lebar = ''): string =>
  `<button type="button" data-pemilih-id="${esc(id)}" aria-pressed="${aktif}" aria-label="${esc(label)}" class="${lebar} min-w-0 rounded-lg border px-2 py-2 text-center text-sm font-semibold transition ${aktif ? 'border-navy-700 bg-navy-700 text-white shadow' : 'border-slate-200 bg-white text-tinta hover:border-navy-600 hover:bg-blue-50'}">${isi}</button>`;
/** Satu baris berlabel di kiri (jurusan / gedung) dengan kartu berjajar ke samping. */
const baris = (label: string, judulLabel: string, isi: string): string =>
  `<div class="flex items-start gap-2 py-0.5"><div class="w-10 shrink-0 pt-2 text-right text-[11px] font-bold text-abu" title="${esc(judulLabel)}">${esc(label)}</div><div class="flex min-w-0 flex-1 flex-wrap gap-1.5">${isi}</div></div>`;
const judul = (t: string, ekor = ''): string => `<div class="mb-1.5 mt-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-abu first:mt-0">${t}${ekor}</div>`;

/** Isi daftar guru sesuai pencarian dan huruf awal (dipakai juga saat mengetik, tanpa menggambar ulang jendela). */
export function daftarGuruPemilih(p: Proyek, idAktif: string, cari: string, huruf: string, pakai: Set<string>, denganSemua = false): string {
  const q = cari.trim().toLowerCase();
  const guru = p.master.guru
    .filter((g) => pakai.has(g.id))
    .filter((g) => !huruf || g.nama.trim().toUpperCase().startsWith(huruf))
    .filter((g) => !q || g.nama.toLowerCase().includes(q) || g.kode.toLowerCase().includes(q))
    .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  if (!guru.length) return '<p class="py-6 text-center text-sm text-abu">Tidak ada guru yang cocok.</p>';
  // "Semua guru" = kartu pertama (tanpa pencarian/huruf): tabel semua guru x semua hari pekan ini
  const semua = denganSemua && !q && !huruf ? kartu('*', idAktif === '*', `<span class="block text-[13px]">Semua guru</span><span class="block truncate text-[11px] font-normal ${idAktif === '*' ? 'text-white/85' : 'text-abu'}">Semua hari pekan ini</span>`, 'Semua guru') : '';
  return `<div class="grid grid-cols-2 gap-1.5 sm:grid-cols-3">${semua}${guru
    .map((g) => kartu(g.id, g.id === idAktif, `<span class="block font-mono text-[13px]">${esc(g.kode)}</span><span class="block truncate text-[11px] font-normal ${g.id === idAktif ? 'text-white/85' : 'text-abu'}">${esc(g.nama)}</span>`, `${g.nama} (${g.kode})`, '!text-left'))
    .join('')}</div>`;
}

/** Guru yang punya jam tatap muka (sama dengan daftar pada halaman). */
export function guruTerpakai(p: Proyek): Set<string> {
  return new Set(p.beban.filter((b) => !b.nonTatapMuka).flatMap((b) => [b.guruId, ...b.timGuruIds]));
}

export function htmlPemilih(p: Proyek, s: KeadaanPemilih, idAktif: string): string {
  let isi = '';
  if (s.mode === 'rombel') {
    // per tingkat; satu baris satu jurusan
    isi = URUT_TINGKAT.map((t) => {
      const rombel = p.master.rombel.filter((r) => r.tingkat === t);
      if (!rombel.length) return '';
      const jurusan = [...new Set(rombel.map((r) => r.jurusan))].sort((a, b) => a.localeCompare(b));
      return `${judul(`Kelas ${t}`)}${jurusan
        .map((j) => baris(j, `Jurusan ${j}`, rombel.filter((r) => r.jurusan === j).sort((a, b) => a.nomor - b.nomor).map((r) => kartu(r.id, r.id === idAktif, namaKelas(p, `${r.jurusan} ${r.nomor}`, r.id), r.kode, 'w-[4.6rem]')).join('')))
        .join('')}`;
    }).join('');
  } else if (s.mode === 'ruang') {
    // per jenis; di dalamnya per kategori Master Data (mis. Lab AT, Lab TE) bila lebih dari satu; satu baris satu gedung
    const ruang = p.master.ruang.filter(ruangDijadwalkan);
    isi = kelompokRuangHtml(ruang, (r) => kartu(r.id, r.id === idAktif, `<span class="block font-mono text-[13px]">${esc(r.kode)}</span><span class="block truncate text-[10px] font-normal ${r.id === idAktif ? 'text-white/85' : 'text-abu'}">${esc(r.nama)}</span>`, `${r.kode} ${r.nama}`, 'w-[5.6rem]'));
  } else {
    const pakai = guruTerpakai(p);
    const awal = [...new Set(p.master.guru.filter((g) => pakai.has(g.id)).map((g) => g.nama.trim().charAt(0).toUpperCase()).filter(Boolean))].sort();
    const chip = (h: string, label: string) => `<button type="button" data-pemilih-huruf="${h}" aria-pressed="${s.huruf === h}" class="h-8 min-w-8 rounded-md px-2 text-xs font-bold ${s.huruf === h ? 'bg-navy-700 text-white' : 'bg-slate-100 text-tinta hover:bg-slate-200'}">${label}</button>`;
    isi = `<input id="pemilihCari" type="search" autocomplete="off" value="${esc(s.cari)}" placeholder="Cari nama atau kode guru" class="pk-isian w-full py-2.5" aria-label="Cari guru">
      <div class="mt-2 flex flex-wrap gap-1">${chip('', 'Semua')}${awal.map((h) => chip(h, h)).join('')}</div>
      <div id="pemilihDaftar" class="mt-2">${daftarGuruPemilih(p, idAktif, s.cari, s.huruf, pakai, !s.untuk)}</div>`;
  }
  // sengaja tanpa penutup di latar: jendela ini hanya ditutup lewat tombol ✕ (atau setelah memilih)
  // "Semua guru" / "Semua ruang": tabel semua x semua hari (dulu di tab Semua); tidak ditawarkan saat memilih untuk dicetak (Cetak punya pilihan sendiri)
  if (s.mode !== 'guru' && !s.untuk) {
    isi = `<button type="button" data-pemilih-id="*" aria-pressed="${idAktif === '*'}" class="mb-3 flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left transition ${idAktif === '*' ? 'border-navy-700 bg-navy-700 text-white shadow' : 'border-slate-200 bg-white text-tinta hover:border-navy-600 hover:bg-blue-50'}"><span class="flex-1"><span class="block text-sm font-bold">Semua ${NAMA[s.mode]}</span><span class="block text-[11px] font-normal ${idAktif === '*' ? 'text-white/85' : 'text-abu'}">Tabel semua ${NAMA[s.mode]} dan semua hari pekan ini</span></span><span aria-hidden="true" class="text-lg">›</span></button>${isi}`;
  }
  return `<div class="pk-jendela fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" data-pemilih-latar>
    <div class="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl" role="dialog" aria-modal="true" aria-label="Pilih ${NAMA[s.mode]}">
      <div class="flex items-center gap-2 border-b border-garis px-4 py-3"><h2 class="flex-1 text-base font-bold text-tinta">Pilih ${NAMA[s.mode]}</h2><button type="button" data-pemilih-tutup class="h-8 w-8 rounded-full bg-slate-100 text-slate-600" aria-label="Tutup">✕</button></div>
      <div class="overflow-y-auto px-4 py-3">${isi}</div></div></div>`;
}

/** Kelompok cepat untuk memilih kelas: per tingkat dan per jurusan. */
export function kelompokKelas(p: Proyek): { kunci: string; label: string; ids: string[] }[] {
  const aktif = daftarEntitasP(p, 'rombel').map((e) => e.id);
  const ada = new Set(aktif);
  const rombel = p.master.rombel.filter((r) => ada.has(r.id));
  const tingkat = URUT_TINGKAT.filter((t) => rombel.some((r) => r.tingkat === t)).map((t) => ({ kunci: `t:${t}`, label: t, ids: rombel.filter((r) => r.tingkat === t).map((r) => r.id) }));
  const jurusan = [...new Set(rombel.map((r) => r.jurusan))].sort((a, b) => a.localeCompare(b)).map((j) => ({ kunci: `j:${j}`, label: j, ids: rombel.filter((r) => r.jurusan === j).map((r) => r.id) }));
  return [...tingkat, ...jurusan];
}

/** Menyalakan atau mematikan satu kelompok: bila semua anggotanya sudah terpilih, dilepas; selain itu semuanya dipilih. */
export function ubahKelompokKelas(p: Proyek, pilih: string[], kunci: string): string[] {
  const semuaId = daftarEntitasP(p, 'rombel').map((e) => e.id);
  const ids = kunci === 'semua' ? semuaId : kunci === 'kosong' ? [] : (kelompokKelas(p).find((g) => g.kunci === kunci)?.ids ?? []);
  if (kunci === 'kosong') return [];
  const set = new Set(pilih);
  if (ids.length && ids.every((i) => set.has(i))) ids.forEach((i) => set.delete(i));
  else ids.forEach((i) => set.add(i));
  return semuaId.filter((i) => set.has(i));
}

/** Jendela pilih kelas untuk dicetak: kartu bisa dipilih banyak, ditambah pintasan semua, per tingkat, dan per jurusan. */
export function htmlPemilihKelasCetak(p: Proyek, pilih: string[]): string {
  const set = new Set(pilih);
  const rombel = p.master.rombel;
  const pintas = (kunci: string, label: string, aktif: boolean) =>
    `<button type="button" data-pc-grup="${esc(kunci)}" aria-pressed="${aktif}" class="h-8 min-w-10 rounded-md px-2.5 text-xs font-bold ${aktif ? 'bg-navy-700 text-white' : 'bg-slate-100 text-tinta hover:bg-slate-200'}">${esc(label)}</button>`;
  const grup = kelompokKelas(p);
  const semuaId = daftarEntitasP(p, 'rombel').map((e) => e.id);
  const chips = [pintas('semua', 'Semua', semuaId.length > 0 && semuaId.every((i) => set.has(i))), ...grup.map((g) => pintas(g.kunci, g.kunci.startsWith('t:') ? `Kelas ${g.label}` : g.label, g.ids.every((i) => set.has(i))))].join('');
  const kartuPc = (id: string, aktif: boolean, isi: string, label: string) =>
    `<button type="button" data-pc-id="${esc(id)}" aria-pressed="${aktif}" aria-label="${esc(label)}" class="w-[4.6rem] min-w-0 rounded-lg border px-2 py-2 text-center text-sm font-semibold ${aktif ? 'border-navy-700 bg-navy-700 text-white shadow' : 'border-slate-200 bg-white text-tinta hover:border-navy-600 hover:bg-blue-50'}">${isi}</button>`;
  const ada = new Set(semuaId);
  const isi = URUT_TINGKAT.map((t) => {
    const rb = rombel.filter((r) => r.tingkat === t && ada.has(r.id));
    if (!rb.length) return '';
    const jur = [...new Set(rb.map((r) => r.jurusan))].sort((a, b) => a.localeCompare(b));
    return `${judul(`Kelas ${t}`)}${jur.map((j) => baris(j, `Jurusan ${j}`, rb.filter((r) => r.jurusan === j).sort((a, b) => a.nomor - b.nomor).map((r) => kartuPc(r.id, set.has(r.id), `${esc(r.jurusan)} ${r.nomor}`, r.kode)).join(''))).join('')}`;
  }).join('');
  return `<div class="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 sm:items-center" data-pemilih-latar>
    <div class="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl" role="dialog" aria-modal="true" aria-label="Pilih kelas untuk dicetak">
      <div class="flex items-center gap-2 border-b border-garis px-4 py-3"><h2 class="flex-1 text-base font-bold text-tinta">Pilih kelas <span class="text-sm font-normal text-abu">· ${pilih.length} dipilih</span></h2><button type="button" data-pemilih-tutup class="h-8 w-8 rounded-full bg-slate-100 text-slate-600" aria-label="Tutup">✕</button></div>
      <div class="flex flex-wrap gap-1 border-b border-garis px-4 py-2">${chips}<button type="button" data-pc-grup="kosong" class="h-8 rounded-md px-2.5 text-xs font-bold text-red-700 hover:bg-red-50">Kosongkan</button></div>
      <div class="overflow-y-auto px-4 py-3" id="pcIsi">${isi}</div>
      <div class="border-t border-garis px-4 py-3"><button type="button" data-pemilih-tutup class="w-full rounded-xl bg-navy-800 px-4 py-3 text-base font-bold text-white">${denganIkon('centang', 'Selesai', 18)}</button></div></div></div>`;
}
