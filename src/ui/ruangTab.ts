// Tab Ruang: pengaturan ruang per periode (induk maupun kegiatan). Centang = ruang dipakai pelajaran kelas; tanpa centang =
// tidak dipakai (mis. ruang ujian ASAS, ruang bukan kelas), sepanjang hari atau pada jendela hari dan jam tertentu.
// Aturan jurusan × ruang dari Master Data juga bisa disesuaikan di sini, hanya untuk periode ini.

import type { Kegiatan, Proyek, Ruang, Semester } from '../model/tipe';
import { NAMA_HARI } from '../model/tipe';
import { jumlahHariKerja } from '../model/kalender';
import { kategoriRuang, ruangDijadwalkan, urutKategoriRuang } from '../model/ruang';
import { daftarSemester, kegiatanFokus, pastikanSemester, semesterFokus, semesterKegiatan } from '../model/simpul';
import { dilarangMaster, hapusJendela, jumlahPenyesuaian, kembalikanRuang, kunciBerlaku, menimpaInduk, setJurusanRuang, setPakai, sesuaikanRuang, tambahJendela, ubahHariJendela, ubahJendela } from '../model/ruangPeriode';
import { aturanPerKelas } from '../model/aturanKegiatan';
import { PERILAKU_BAWAAN_RUANG, inventarisAturanRuang, uraiPembatas } from '../model/ruangAturan';
import { bebanUntukDiubah, ubahBebanWaris, fokusInduk } from '../model/simpul';
import { abaikanPrioritasEfektif, kembalikanRuangKelas, ruangKelasEfektif, setRuangKelas, setRuangKelasMutlak, usulRuangKelas } from '../model/ruangKelas';
import type { Konteks } from './konteks';
import { kartuAkses, klikAkses, ubahAksesInput } from './aksesRuang';
import { esc } from './util';

const HARI_PENDEK = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

/** Ruang yang dijadwalkan untuk kelas, dikelompokkan per kategori (urutan kemunculan di master). */
function kelompok(p: Proyek): { kategori: string; ruang: Ruang[] }[] {
  const peta = new Map<string, Ruang[]>();
  for (const r of p.master.ruang) {
    if (!ruangDijadwalkan(r)) continue;
    const kat = kategoriRuang(r);
    peta.set(kat, [...(peta.get(kat) ?? []), r]);
  }
  return [...peta].map(([kategori, ruang]) => ({ kategori, ruang })).sort((a, b) => urutKategoriRuang(a.kategori, b.kategori));
}

function ringkasJendela(p: Proyek, entri: { hari?: number[]; mulai?: string; selesai?: string }[]): string {
  const n = jumlahHariKerja(p);
  if (!entri.length) return 'dipakai';
  return entri
    .map((e) => {
      const hari = e.hari?.length && e.hari.length < n ? e.hari.map((h) => HARI_PENDEK[h] ?? '?').join(', ') : 'semua hari';
      const jam = e.mulai && e.selesai ? `${e.mulai}–${e.selesai}` : 'sepanjang hari';
      return `${hari} ${jam}`;
    })
    .join('; ');
}

function barisJendela(p: Proyek, e: { id: string; hari?: number[]; mulai?: string; selesai?: string; catatan?: string }): string {
  const n = jumlahHariKerja(p);
  const hari = e.hari ?? [];
  const chip = Array.from({ length: n }, (_, i) => `<button class="rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${!hari.length || hari.includes(i) ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-500 hover:bg-slate-100'}" data-aksi="ruangHari" data-kunci="${esc(e.id)}" data-hari="${i}" title="${esc(NAMA_HARI[i] ?? '')}">${HARI_PENDEK[i] ?? i}</button>`).join('');
  const setengah = !!e.mulai !== !!e.selesai;
  return `<div class="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-2 py-1 text-xs">
      <span class="whitespace-nowrap text-slate-500">Tidak dipakai</span><span class="flex gap-1">${chip}</span>
      <input type="time" class="isian !w-24 !py-0.5 !text-xs" value="${esc(e.mulai ?? '')}" data-aksi="ruangWaktu" data-f="mulai" data-kunci="${esc(e.id)}" aria-label="Jam mulai">–
      <input type="time" class="isian !w-24 !py-0.5 !text-xs" value="${esc(e.selesai ?? '')}" data-aksi="ruangWaktu" data-f="selesai" data-kunci="${esc(e.id)}" aria-label="Jam selesai">
      ${setengah ? '<span class="font-semibold text-red-600">isi kedua jam (belum berlaku)</span>' : '<span class="text-slate-400">(jam kosong = sepanjang hari)</span>'}
      <button class="tombol !px-2 !py-0 !text-[11px] !text-red-600" data-aksi="ruangJendelaHapus" data-kunci="${esc(e.id)}" title="Hapus jendela ini">Hapus</button></div>`;
}

function barisRuang(p: Proyek, r: Ruang, sem: Semester | undefined, g: Kegiatan | undefined): string {
  const { entri, warisan } = kunciBerlaku(sem, g, r.id);
  const pakai = entri.length === 0;
  const diubah = !!g && menimpaInduk(g, r.id);
  const penanda = diubah
    ? `<span class="lencana bg-amber-100 text-amber-800">diubah dari induk</span><button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="ruangKembali" data-ruang="${esc(r.id)}" title="Ikuti pengaturan induk lagi">Kembalikan</button>`
    : '';
  const isi = pakai
    ? ''
    : warisan
      ? `<div class="mt-1 flex flex-wrap items-center gap-2 pl-6 text-xs text-slate-500">Ikut induk: tidak dipakai (${esc(ringkasJendela(p, entri))}) <button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="ruangSesuai" data-ruang="${esc(r.id)}">Ubah untuk kegiatan ini</button></div>`
      : `<div class="mt-1 grid gap-1 pl-6">${entri.map((e) => barisJendela(p, e)).join('')}
          <div><button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="ruangJendelaTambah" data-ruang="${esc(r.id)}">+ jendela waktu</button></div></div>`;
  return `<div class="rounded-lg border ${pakai ? 'border-slate-200' : 'border-amber-300 bg-amber-50/40'} px-2 py-1.5">
      <div class="flex flex-wrap items-center gap-2"><label class="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm"><input type="checkbox" data-aksi="ruangPakai" data-ruang="${esc(r.id)}" ${pakai ? 'checked' : ''}>
        <span class="font-medium">${esc(r.kode)}</span><span class="truncate text-xs text-slate-500">${esc(r.nama)}</span>${pakai ? '' : '<span class="lencana bg-amber-100 text-amber-800 whitespace-nowrap">tidak dipakai</span>'}</label>${penanda}</div>${isi}</div>`;
}

/** Status jurusan × ruang pada lapisan di bawah periode ini: induk/kegiatan menimpa Master (kegiatan juga menimpa penyesuaian semester). */
function statusBawah(p: Proyek, sem: Semester | undefined, g: Kegiatan | undefined, jur: string, ruangId: string): { dilarang: boolean; sumber: string } {
  if (g) {
    const s = sem?.jurusanRuang?.[jur]?.[ruangId];
    if (s) return { dilarang: s === 'tidak', sumber: 'induk' };
  }
  return { dilarang: dilarangMaster(p, jur, ruangId), sumber: 'Master' };
}

function matriksJurusan(p: Proyek, sem: Semester | undefined, g: Kegiatan | undefined): string {
  const t = g ?? sem;
  const jurusan = [...new Set(p.master.rombel.map((r) => r.jurusan))].sort();
  if (!jurusan.length) return '';
  const grup = kelompok(p);
  const blok = jurusan.map((j) => {
    const milik = t?.jurusanRuang?.[j] ?? {};
    const nMilik = Object.keys(milik).length;
    const nMaster = p.master.ruang.filter((r) => dilarangMaster(p, j, r.id)).length;
    const isi = grup
      .map((kg) => `<div class="mb-2"><div class="mb-1 text-[11px] font-bold tracking-wide text-slate-500">${esc(kg.kategori.toUpperCase())}</div>
        <div class="grid gap-1 sm:grid-cols-2 xl:grid-cols-3">${kg.ruang
          .map((r) => {
            const b = statusBawah(p, sem, g, j, r.id);
            const kini = milik[r.id] ?? '';
            const teksBawah = `ikut ${esc(b.sumber)} (${b.dilarang ? 'tidak boleh' : 'boleh'})`;
            return `<label class="flex items-center justify-between gap-2 rounded-md px-2 py-0.5 text-xs ${kini ? 'bg-amber-50 ring-1 ring-amber-300' : 'bg-slate-50'}"><span class="font-medium">${esc(r.kode)}</span>
              <select class="isian !w-auto !py-0 !text-[11px]" data-aksi="ruangJur" data-jur="${esc(j)}" data-ruang="${esc(r.id)}"><option value="">${teksBawah}</option><option value="boleh" ${kini === 'boleh' ? 'selected' : ''}>boleh</option><option value="tidak" ${kini === 'tidak' ? 'selected' : ''}>tidak boleh</option></select></label>`;
          })
          .join('')}</div></div>`)
      .join('');
    return `<details class="rounded-lg border border-slate-200 px-2 py-1.5" ${nMilik ? 'open' : ''}><summary class="cursor-pointer select-none text-sm font-semibold">Jurusan ${esc(j)}
        <span class="ml-1 text-xs font-normal text-slate-500">Master melarang ${nMaster} ruang${nMilik ? ` · ${nMilik} diubah di periode ini` : ''}</span></summary>
      <div class="mt-2">${nMilik ? `<div class="mb-2"><button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="ruangJurReset" data-jur="${esc(j)}">Kembalikan semua ke ${g ? 'induk/Master' : 'Master'}</button></div>` : ''}${isi}</div></details>`;
  });
  return `<div class="kartu p-4"><div class="text-base font-bold">Ruang menurut jurusan</div>
    <div class="mt-0.5 text-xs text-slate-500">Aturan dari Master Data (mis. jurusan TE tidak memakai ruang tertentu) berlaku di semua periode. Ubah di sini bila periode ini berbeda, misalnya TE boleh memakai ruang itu selama Pemadatan TKA. Perubahan hanya berlaku di periode ini${g ? ' (menimpa induk)' : ' dan kegiatan di dalamnya yang tidak mengubahnya sendiri'}.</div>
    <div class="mt-3 grid gap-2">${blok.join('')}</div></div>`;
}


/** Kartu "Ruang tetap kelas": satu kelas satu ruang sepanjang hari, apa pun mapelnya (mis. XII TE 1 selalu di D1). */
function kartuRuangKelas(k: Konteks, sem: Semester | undefined, g: Kegiatan | undefined): string {
  const p = k.p;
  const { peta, mutlak } = ruangKelasEfektif(sem, g, k.p);
  const t = g ?? sem;
  const ruang = p.master.ruang.filter(ruangDijadwalkan);
  const tdk = k.turunan.rombelTidakAktif;
  const opsiRuang = (pilih: string, kosong: string) => `<option value="">${esc(kosong)}</option>${ruang.map((r) => `<option value="${esc(r.id)}" ${r.id === pilih ? 'selected' : ''}>${esc(r.kode)}${r.nama && r.nama !== r.kode ? ` · ${esc(r.nama)}` : ''}</option>`).join('')}`;
  const baris = p.master.rombel
    .map((r) => {
      const sendiri = g?.ruangKelas && r.id in g.ruangKelas;
      const kini = peta[r.id] ?? '';
      const penanda = g ? (sendiri ? '<span class="lencana bg-amber-100 text-amber-800">diubah dari induk</span>' : kini ? '<span class="text-[11px] text-slate-400">ikut induk</span>' : '') : '';
      const nonaktif = tdk.has(r.id) ? '<span class="text-[11px] text-slate-400">tidak aktif</span>' : '';
      return `<div class="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-2 py-1 text-xs"><span class="w-24 font-semibold">${esc(r.kode)}</span>
        <select class="isian !w-auto !py-0.5 !text-xs" data-aksi="ruangKelas" data-rombel="${esc(r.id)}" aria-label="Ruang tetap ${esc(r.kode)}">${opsiRuang(kini, 'Tidak ditetapkan')}</select>${penanda}${nonaktif}
        ${sendiri ? `<button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="ruangKelasKembali" data-rombel="${esc(r.id)}">Kembali ke induk</button>` : ''}</div>`;
    })
    .join('');
  const n = Object.keys(peta).length;
  return `<div class="kartu p-4"><div class="text-base font-bold">Ruang tetap kelas</div>
    <div class="mt-0.5 text-xs text-slate-500">Satu kelas satu ruang sepanjang hari, apa pun mapelnya (mis. XII TE 1 selalu di D1). Berlaku saat Susun Otomatis${g ? ' dan mengikuti induk sampai diubah di sini' : ''}. Bukan aturan tetap: kosongkan atau ganti kapan saja. Mapel lapangan (mis. PJOK) tetap di lapangan.</div>
    <div class="mt-2 flex flex-wrap items-center gap-2 text-xs"><span class="lencana ${n ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}">${n} kelas punya ruang tetap</span>
      <label class="flex items-center gap-1.5"><input type="checkbox" data-aksi="ruangKelasMutlak" ${mutlak ? 'checked' : ''}> Ruang tetap mengalahkan ruang prioritas mapel / aturan guru</label>
      <button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="ruangKelasUsul" title="Isi dari jadwal yang tampil: ruang non-teori yang paling sering dipakai tiap kelas">Isi dari jadwal sekarang</button>
      ${n ? '<button class="tombol !px-2 !py-0 !text-[11px] !text-red-600" data-aksi="ruangKelasKosong">Kosongkan semua</button>' : ''}</div>
    <div class="mt-1 text-[11px] text-slate-500">${mutlak ? 'Aktif: aturan seperti “Pak Adin harus di B3” dilepas untuk kelas yang punya ruang tetap.' : 'Mati: mapel yang terikat ruang prioritas tetap di ruangnya; ruang tetap hanya untuk mapel lain.'}</div>
    <div class="mt-2 grid gap-1.5 lg:grid-cols-2">${t ? baris : ''}</div></div>`;
}

let kelasInspektur = '';
const NAMA_SUMBER: Record<string, string> = { akses: 'bg-violet-100 text-violet-800', prioritas: 'bg-sky-100 text-sky-800', bebanLarang: 'bg-red-100 text-red-800', aturanJurusan: 'bg-red-100 text-red-800', aturanKelas: 'bg-red-100 text-red-800', daftarPutih: 'bg-amber-100 text-amber-800', jenisMapel: 'bg-slate-100 text-slate-700', ruangTetap: 'bg-emerald-100 text-emerald-800' };

/** Kartu "Semua pengaturan ruang": inventaris tiap mekanisme, jumlahnya, dan menu untuk mengubahnya. */
export function kartuInventaris(p: Proyek, sem: Semester | undefined, g: Kegiatan | undefined): string {
  const baris = inventarisAturanRuang(p, sem, g);
  const aktif = baris.filter((b) => b.jumlah > 0).length;
  return `<details class="kartu p-4"><summary class="cursor-pointer text-base font-bold">Semua pengaturan ruang <span class="text-xs font-normal text-slate-500">${aktif} dari ${baris.length} terisi · klik untuk melihat dan cara mengubahnya</span></summary>
    <div class="mt-2 text-xs text-slate-500">Tidak ada pengaturan ruang lain di luar daftar ini. Urutan kekuatan: Akses ruang mengalahkan pengaturan lama di bawahnya.</div>
    <div class="mt-2 grid gap-1.5">${baris.map((b) => `<div class="rounded-lg ${b.jumlah ? 'bg-slate-50' : 'bg-white'} px-2 py-1.5 text-xs"><div class="flex flex-wrap items-center gap-2"><span class="lencana ${b.jumlah ? 'bg-sky-100 text-sky-800' : 'bg-slate-100 text-slate-500'}">${b.jumlah}</span><b>${esc(b.nama)}</b></div>${b.rinci ? `<div class="mt-0.5 text-slate-600">${esc(b.rinci)}</div>` : ''}<div class="mt-0.5 text-slate-500">Ubah: ${esc(b.cara)}</div></div>`).join('')}</div>
    <div class="mt-3 text-xs font-semibold text-slate-700">Perilaku tetap sistem</div><ul class="mt-1 list-disc pl-5 text-xs text-slate-600">${PERILAKU_BAWAAN_RUANG.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>`;
}

/** Kartu "Aturan ruang yang berlaku": semua pembatas ruang per kelas dan mapel, dengan cara mengubahnya. Tidak ada aturan yang tersembunyi. */
function kartuAturanRuang(k: Konteks, sem: Semester | undefined, g: Kegiatan | undefined): string {
  const p = k.p;
  const beban = k.turunan.beban.filter((b) => !b.nonTatapMuka);
  const nPrio = beban.filter((b) => b.ruangPrioritas.length > 0).length;
  const lepas = abaikanPrioritasEfektif(sem, g);
  const rombel = p.master.rombel.filter((r) => !k.turunan.rombelTidakAktif.has(r.id));
  if (!rombel.some((r) => r.id === kelasInspektur)) kelasInspektur = rombel[0]?.id ?? '';
  const aturanKelas = (g?.aturan ?? []).filter((a) => a.jenis === 'ruangTerlarang' && aturanPerKelas(a));
  const baris = beban
    .filter((b) => b.rombelId === kelasInspektur)
    .sort((a, b) => (p.master.mapel.find((m) => m.id === a.mapelId)?.kode ?? '').localeCompare(p.master.mapel.find((m) => m.id === b.mapelId)?.kode ?? ''))
    .map((b) => {
      const mk = p.master.mapel.find((m) => m.id === b.mapelId)?.kode ?? '?';
      const gk = p.master.guru.find((x) => x.id === b.guruId)?.kode ?? '?';
      const chips = uraiPembatas(p, g, sem, b)
        .map((x) => {
          const ruang = x.ruang.length > 12 ? `${x.ruang.slice(0, 12).join(', ')} … (${x.ruang.length} ruang)` : x.ruang.join(', ');
          const aksi = x.aturanId
            ? g && !(g.aturan ?? []).some((a) => a.id === x.aturanId)
              ? `<button class="tombol !px-1.5 !py-0 !text-[11px]" data-aksi="ruangAturanAbaikan" data-id="${esc(x.aturanId)}">Abaikan di kegiatan ini</button>`
              : g
                ? `<button class="tombol !px-1.5 !py-0 !text-[11px] !text-red-600" data-aksi="ruangAturanHapus" data-id="${esc(x.aturanId)}">Hapus aturan</button>`
                : '<span class="text-[11px] text-slate-400">ubah di Master Data &gt; Aturan</span>'
            : '';
          return `<div class="flex flex-wrap items-center gap-1.5"><span class="lencana ${NAMA_SUMBER[x.sumber] ?? ''}">${esc(x.teks)}</span>${ruang ? `<b>${esc(ruang)}</b>` : ''}${x.asal ? `<span class="text-[11px] text-slate-400">(${esc(x.asal)})</span>` : ''}${aksi}</div>`;
        })
        .join('');
      const lepasBtn = b.ruangPrioritas.length ? `<button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="ruangLepasPrio" data-id="${esc(b.id)}">Lepas ruang prioritas</button>` : '';
      return `<div class="rounded-lg bg-slate-50 px-2 py-1.5 text-xs"><div class="flex flex-wrap items-center gap-2"><b>${esc(mk)}</b><span class="text-slate-500">${esc(gk)} · ${b.jp} JP</span>${lepasBtn}</div><div class="mt-1 grid gap-1">${chips}</div></div>`;
    })
    .join('');
  const adaSemua = beban.filter((b) => b.rombelId === kelasInspektur && b.ruangPrioritas.length).length;
  return `<div class="kartu p-4"><div class="text-base font-bold">Aturan ruang yang berlaku</div>
    <div class="mt-0.5 text-xs text-slate-500">Semua yang membatasi ruang pada periode ini, termasuk yang berasal dari jadwal aSc. Pilih kelas untuk melihat tiap mapelnya, lalu lepas atau ubah.</div>
    <label class="mt-2 flex items-start gap-2 text-sm"><input type="checkbox" data-aksi="ruangAbaikanPrio" ${lepas ? 'checked' : ''}><span><b>Abaikan ruang prioritas semua beban pada periode ini</b><br><span class="text-xs text-slate-500">${nPrio} dari ${beban.length} beban punya ruang prioritas (mis. PSRT di D1, PMM di B3; berasal dari jadwal aSc). Bila dicentang, ruang ditentukan jenis ruang mapel, larangan jurusan, dan ruang tetap kelas. ${g ? 'Sakelar ini hanya untuk kegiatan ini.' : 'Tidak mengubah kegiatan yang sudah berjalan: tiap kegiatan punya sakelar sendiri.'}</span></span></label>
    ${nPrio ? `<div class="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-600">Ingin benar-benar mengosongkan daftarnya? <button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="ruangLepasPrioSemua" data-konfirmasi="1">Kosongkan ruang prioritas ${nPrio} beban${g ? ' kegiatan ini' : ' induk ini'}</button><span>Kegiatan lain tidak berubah. Bisa diurungkan dengan Urungkan.</span></div>` : ''}
    ${aturanKelas.length ? `<div class="mt-2 flex items-center gap-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">Kegiatan ini punya ${aturanKelas.length} aturan "ruang terlarang" per kelas (biasanya dari asisten AI). <button class="tombol !px-2 !py-0 !text-[11px] !text-red-600" data-aksi="ruangAturanKelasHapus">Hapus semuanya</button></div>` : ''}
    <div class="mt-3 flex flex-wrap items-center gap-2 text-sm"><label class="font-medium">Kelas</label><select class="isian !w-auto !py-0.5" data-aksi="ruangInspektur">${rombel.map((r) => `<option value="${esc(r.id)}" ${r.id === kelasInspektur ? 'selected' : ''}>${esc(r.kode)}</option>`).join('')}</select>
      ${adaSemua ? `<button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="ruangLepasPrioKelas">Lepas semua ruang prioritas kelas ini (${adaSemua})</button>` : ''}</div>
    <div class="mt-2 grid gap-1.5 lg:grid-cols-2">${baris || '<div class="text-xs text-slate-400">Kelas ini tidak punya beban pada periode ini.</div>'}</div></div>`;
}

/** Isi tab Ruang untuk kegiatan `g` atau semester `sem` (induk). */
export function ruangTab(k: Konteks, g: Kegiatan | undefined, sem: Semester | undefined): string {
  const p = k.p;
  const grup = kelompok(p);
  const t = g ?? sem;
  const semua = grup.flatMap((x) => x.ruang);
  const tidak = semua.filter((r) => kunciBerlaku(sem, g, r.id).entri.length > 0).length;
  const diubah = g ? semua.filter((r) => menimpaInduk(g, r.id)).length : 0;
  const nJur = jumlahPenyesuaian(t);
  const ringkas = `<span class="lencana bg-slate-100 text-slate-700">${semua.length - tidak} ruang dipakai pelajaran</span> <span class="lencana ${tidak ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'}">${tidak} tidak dipakai</span>${diubah ? ` <span class="lencana bg-amber-100 text-amber-800">${diubah} diubah dari induk</span>` : ''}${nJur ? ` <span class="lencana bg-amber-100 text-amber-800">${nJur} aturan jurusan diubah</span>` : ''}`;
  const daftar = grup
    .map((kg) => {
      const dipakai = kg.ruang.filter((r) => kunciBerlaku(sem, g, r.id).entri.length === 0).length;
      return `<details class="rounded-lg border border-slate-200" open><summary class="flex cursor-pointer select-none flex-wrap items-center gap-2 px-2 py-1.5 text-sm font-semibold">${esc(kg.kategori)}
          <span class="text-xs font-normal text-slate-500">${dipakai} dari ${kg.ruang.length} dipakai</span>
          <span class="ml-auto flex gap-1"><button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="ruangKat" data-kat="${esc(kg.kategori)}" data-pakai="1">Centang semua</button><button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="ruangKat" data-kat="${esc(kg.kategori)}" data-pakai="0">Kosongkan</button></span></summary>
        <div class="grid gap-1.5 p-2 lg:grid-cols-2">${kg.ruang.map((r) => barisRuang(p, r, sem, g)).join('')}</div></details>`;
    })
    .join('');
  const intro = g
    ? 'Centang = ruang dipakai pelajaran kelas selama kegiatan ini. Hilangkan centang untuk ruang yang dipakai kegiatan (mis. ruang ujian) atau tidak dipakai kelas; atur hari dan jam bila hanya sebagian waktu. Pengaturan mengikuti jadwal induk sampai Anda mengubahnya di sini.'
    : 'Centang = ruang dipakai pelajaran kelas pada jadwal reguler. Hilangkan centang untuk ruang yang tidak dipakai kelas; atur hari dan jam bila hanya sebagian waktu. Kegiatan di bawah semester ini mengikuti pengaturan ini kecuali diubah sendiri.';
  return `<div class="grid content-start gap-3">${kartuAkses(k, sem, g)}${kartuInventaris(p, sem, g)}<div class="kartu p-4"><div class="text-base font-bold">Ruang yang dipakai${g ? ' selama kegiatan ini' : ''}</div>
      <div class="mt-0.5 text-xs text-slate-500">${intro}</div><div class="mt-2 flex flex-wrap gap-1.5">${ringkas}</div>
      <div class="mt-3 grid gap-2">${daftar || '<div class="text-xs text-slate-400">Belum ada ruang di Master Data.</div>'}</div></div>
    ${kartuRuangKelas(k, sem, g)}
    ${kartuAturanRuang(k, sem, g)}
    ${matriksJurusan(p, sem, g)}</div>`;
}

// ------------------------------------------------------------------ aksi

/** Periode yang sedang dibuka (kegiatan, atau semester untuk induk). */
function periodeAktif(k: Konteks): { gId?: string; semId?: string } {
  const g = kegiatanFokus(k.p, k.ui.fokus);
  if (g) return { gId: g.id, semId: semesterKegiatan(k.p, g)?.id };
  return { semId: semesterFokus(k.p, k.ui.fokus)?.id ?? daftarSemester(k.p)[0]?.id };
}

/** Mengubah objek periode pada salinan kerja `x`: `isi(sem, g)`; sem dibuat bila data belum punya semester. */
function ubahPeriode(k: Konteks, isi: (sem: Semester | undefined, g: Kegiatan | undefined, x: Proyek) => void): void {
  const { gId, semId } = periodeAktif(k);
  k.ubah((x) => {
    const g = gId ? x.kalender.find((y) => y.id === gId) : undefined;
    const sem = g ? daftarSemester(x).find((y) => y.id === semId) : pastikanSemester(x, semId);
    isi(sem, g, x);
  });
}

export function klikRuang(k: Konteks, el: HTMLElement): boolean {
  if (klikAkses(k, el)) return true;
  const d = el.dataset;
  const n = jumlahHariKerja(k.p);
  switch (d.aksi) {
    case 'ruangKelasKembali':
      ubahPeriode(k, (_s, g) => g && kembalikanRuangKelas(g, d.rombel ?? ''));
      return true;
    case 'ruangKelasKosong':
      ubahPeriode(k, (s, g) => {
        if (g) g.ruangKelas = Object.fromEntries(Object.keys(ruangKelasEfektif(s, g).peta).map((r) => [r, '']));
        else if (s) delete s.ruangKelas;
      });
      return true;
    case 'ruangKelasUsul': {
      const usul = usulRuangKelas(k.p, k.turunan.slots, k.p.master.rombel.filter((r) => !k.turunan.rombelTidakAktif.has(r.id)).map((r) => r.id));
      ubahPeriode(k, (s, g) => {
        const t = g ?? s;
        if (!t) return;
        for (const [r, id] of Object.entries(usul)) setRuangKelas(t, !!g, r, id);
      });
      k.lapor(Object.keys(usul).length ? `Ruang tetap diisi untuk ${Object.keys(usul).length} kelas dari jadwal yang tampil. Periksa dan ubah bila perlu.` : 'Jadwal yang tampil belum punya ruang terisi, jadi tidak ada yang bisa diusulkan.');
      return true;
    }
    case 'ruangLepasPrio':
    case 'ruangLepasPrioKelas': {
      const ids = d.aksi === 'ruangLepasPrio' ? [d.id ?? ''] : k.turunan.beban.filter((b) => b.rombelId === kelasInspektur && b.ruangPrioritas.length).map((b) => b.id);
      k.ubah((p) => {
        const g = fokusInduk(k.ui.fokus) ? undefined : p.kalender.find((x) => x.id === k.turunan.periode?.id);
        for (const id of ids) ubahBebanWaris(p, bebanUntukDiubah(p, g, id), (b) => void (b.ruangPrioritas = []));
      });
      return true;
    }
    case 'ruangLepasPrioSemua': {
      if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm('Kosongkan ruang prioritas semua beban pada periode ini? Kegiatan lain tidak berubah.')) return true;
      const gId = fokusInduk(k.ui.fokus) ? undefined : k.turunan.periode?.id;
      const ids = new Set(k.turunan.beban.map((b) => b.id));
      k.ubah((p) => {
        const g = gId ? p.kalender.find((x) => x.id === gId) : undefined;
        for (const b of p.beban) {
          if (!ids.has(b.id) || !b.ruangPrioritas.length) continue;
          if (g && b.versiId !== g.versiId) continue;
          b.ruangPrioritas = [];
        }
      });
      return true;
    }
    case 'ruangAturanHapus':
      ubahPeriode(k, (_s, g) => {
        if (g) g.aturan = (g.aturan ?? []).filter((a) => a.id !== d.id);
        if (g && !g.aturan?.length) delete g.aturan;
      });
      return true;
    case 'ruangAturanAbaikan':
      ubahPeriode(k, (_s, g) => {
        if (g) g.aturanDiabaikan = [...new Set([...(g.aturanDiabaikan ?? []), d.id ?? ''])];
      });
      return true;
    case 'ruangAturanKelasHapus':
      ubahPeriode(k, (_s, g) => {
        if (!g) return;
        g.aturan = (g.aturan ?? []).filter((a) => !(a.jenis === 'ruangTerlarang' && aturanPerKelas(a)));
        if (!g.aturan.length) delete g.aturan;
      });
      return true;
    case 'ruangKembali':
      ubahPeriode(k, (_s, g) => g && kembalikanRuang(g, d.ruang ?? ''));
      return true;
    case 'ruangSesuai':
      ubahPeriode(k, (s, g) => g && sesuaikanRuang(s, g, d.ruang ?? ''));
      return true;
    case 'ruangJendelaTambah':
      ubahPeriode(k, (s, g) => tambahJendela(s, g, d.ruang ?? ''));
      return true;
    case 'ruangJendelaHapus':
      ubahPeriode(k, (s, g) => hapusJendela(s, g, d.kunci ?? ''));
      return true;
    case 'ruangHari': {
      let ok = true;
      ubahPeriode(k, (s, g) => {
        const t = g ?? s;
        if (t) ok = ubahHariJendela(t, d.kunci ?? '', Number(d.hari), n);
      });
      if (!ok) k.lapor('Minimal satu hari.');
      return true;
    }
    case 'ruangKat': {
      const kat = d.kat ?? '';
      const pakai = d.pakai === '1';
      const ruang = kelompok(k.p).find((x) => x.kategori === kat)?.ruang ?? [];
      ubahPeriode(k, (s, g) => {
        for (const r of ruang) {
          const kini = kunciBerlaku(s, g, r.id).entri.length === 0;
          if (kini !== pakai) setPakai(s, g, r.id, pakai);
        }
      });
      return true;
    }
    case 'ruangJurReset': {
      const j = d.jur ?? '';
      ubahPeriode(k, (s, g) => {
        const t = g ?? s;
        if (!t) return;
        for (const r of Object.keys(t.jurusanRuang?.[j] ?? {})) setJurusanRuang(t, j, r, '');
      });
      return true;
    }
  }
  return false;
}

export function ubahRuang(k: Konteks, el: HTMLInputElement): boolean {
  if (ubahAksesInput(k, el)) return true;
  const d = el.dataset;
  switch (d.aksi) {
    case 'ruangPakai':
      ubahPeriode(k, (s, g) => setPakai(s, g, d.ruang ?? '', el.checked));
      return true;
    case 'ruangWaktu': {
      const f = d.f as 'mulai' | 'selesai';
      const t0 = periodeAktif(k).gId ? k.p.kalender.find((y) => y.id === periodeAktif(k).gId) : daftarSemester(k.p).find((y) => y.id === periodeAktif(k).semId);
      const e0 = t0?.ruangKunci?.find((y) => y.id === d.kunci);
      const lain = f === 'mulai' ? e0?.selesai : e0?.mulai;
      if (el.value && lain && (f === 'mulai' ? el.value >= lain : lain >= el.value)) {
        k.lapor('Waktu selesai harus setelah waktu mulai.');
        k.gambar();
        return true;
      }
      ubahPeriode(k, (s, g) => {
        const t = g ?? s;
        if (t) ubahJendela(t, d.kunci ?? '', f, el.value);
      });
      return true;
    }
    case 'ruangInspektur':
      kelasInspektur = el.value;
      k.gambar();
      return true;
    case 'ruangAbaikanPrio':
      ubahPeriode(k, (s, g) => {
        const t = g ?? s;
        if (!t) return;
        if (g) g.abaikanPrioritas = el.checked;
        else if (el.checked) t.abaikanPrioritas = true;
        else delete t.abaikanPrioritas;
      });
      return true;
    case 'ruangKelas':
      ubahPeriode(k, (s, g) => {
        const t = g ?? s;
        if (t) setRuangKelas(t, !!g, d.rombel ?? '', el.value);
      });
      return true;
    case 'ruangKelasMutlak':
      ubahPeriode(k, (s, g) => {
        const t = g ?? s;
        if (t) setRuangKelasMutlak(t, g ? el.checked : el.checked ? undefined : false);
      });
      return true;
    case 'ruangJur':
      ubahPeriode(k, (s, g) => {
        const t = g ?? s;
        if (t) setJurusanRuang(t, d.jur ?? '', d.ruang ?? '', el.value as '' | 'boleh' | 'tidak');
      });
      return true;
  }
  return false;
}
