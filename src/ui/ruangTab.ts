// Tab Ruang: pengaturan ruang per periode (induk maupun kegiatan). Centang = ruang dipakai pelajaran kelas; tanpa centang =
// tidak dipakai (mis. ruang ujian ASAS, ruang bukan kelas), sepanjang hari atau pada jendela hari dan jam tertentu.
// Siapa boleh memakai ruang mana diatur di kartu Akses ruang (satu konsep untuk kelas, jurusan, guru, dan mapel).

import type { Kegiatan, Proyek, Ruang, Semester } from '../model/tipe';
import { NAMA_HARI } from '../model/tipe';
import { jumlahHariKerja } from '../model/kalender';
import { kategoriRuang, ruangDijadwalkan, urutKategoriRuang } from '../model/ruang';
import { daftarSemester, kegiatanFokus, pastikanSemester, semesterFokus, semesterKegiatan } from '../model/simpul';
import { hapusJendela, kembalikanRuang, kunciBerlaku, menimpaInduk, setPakai, sesuaikanRuang, tambahJendela, ubahHariJendela, ubahJendela } from '../model/ruangPeriode';
import { aturanPerKelas } from '../model/aturanKegiatan';
import { PERILAKU_BAWAAN_RUANG, inventarisAturanRuang, uraiPembatas } from '../model/ruangAturan';
import { bebanUntukDiubah, ubahBebanWaris, fokusInduk } from '../model/simpul';
import type { Beban } from '../model/tipe';
import { abaikanPrioritasEfektif, setRuangKelasMutlak } from '../model/ruangKelas';
import { aturMapelBeban, kompilasiAkses } from '../model/akses';
import type { Konteks } from './konteks';
import { klikAkses, ubahAksesInput } from './aksesRuang';
import { klikPeta, renderPetaRuang, ubahPeta } from './petaRuang';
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
  const prioAturan = kompilasiAkses(p, sem, g).prioritas;
  const prioEfektif = (b: Beban): string[] => (b.ruangPrioritas.length ? b.ruangPrioritas : (prioAturan[b.id] ?? []));
  const nPrio = beban.filter((b) => prioEfektif(b).length > 0).length;
  const nPrioLama = beban.filter((b) => b.ruangPrioritas.length > 0).length;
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
      const lepasBtn = prioEfektif(b).length ? `<button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="ruangLepasPrio" data-id="${esc(b.id)}">Lepas ruang prioritas</button>` : '';
      return `<div class="rounded-lg bg-slate-50 px-2 py-1.5 text-xs"><div class="flex flex-wrap items-center gap-2"><b>${esc(mk)}</b><span class="text-slate-500">${esc(gk)} · ${b.jp} JP</span>${lepasBtn}</div><div class="mt-1 grid gap-1">${chips}</div></div>`;
    })
    .join('');
  const adaSemua = beban.filter((b) => b.rombelId === kelasInspektur && prioEfektif(b).length).length;
  return `<div class="kartu p-4"><div class="text-base font-bold">Aturan ruang yang berlaku</div>
    <div class="mt-0.5 text-xs text-slate-500">Semua yang membatasi ruang pada periode ini, termasuk yang berasal dari jadwal lama. Pilih kelas untuk melihat tiap mapelnya, lalu lepas atau ubah.</div>
    <label class="mt-2 flex items-start gap-2 text-sm"><input type="checkbox" data-aksi="ruangAbaikanPrio" ${lepas ? 'checked' : ''}><span><b>Abaikan ruang prioritas semua beban pada periode ini</b><br><span class="text-xs text-slate-500">${nPrio} dari ${beban.length} beban punya ruang prioritas (aturan mapel di Akses ruang, mis. PSRT di D1, PMM di B3). Bila dicentang, ruang ditentukan jenis ruang mapel, akses ruang kelas, dan ruang Utama. ${g ? 'Sakelar ini hanya untuk kegiatan ini.' : 'Tidak mengubah kegiatan yang sudah berjalan: tiap kegiatan punya sakelar sendiri.'}</span></span></label>
    ${nPrioLama ? `<div class="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-600">${nPrioLama} beban masih membawa ruang prioritas lama (pengecualian per beban). <button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="ruangLepasPrioSemua" data-konfirmasi="1">Kosongkan ruang prioritas lama ${nPrioLama} beban${g ? ' kegiatan ini' : ' induk ini'}</button><span>Aturan mapel di Akses ruang tidak berubah. Bisa diurungkan dengan Urungkan.</span></div>` : ''}
    ${aturanKelas.length ? `<div class="mt-2 flex items-center gap-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">Kegiatan ini punya ${aturanKelas.length} aturan "ruang terlarang" per kelas (biasanya dari asisten AI). <button class="tombol !px-2 !py-0 !text-[11px] !text-red-600" data-aksi="ruangAturanKelasHapus">Hapus semuanya</button></div>` : ''}
    <div class="mt-3 flex flex-wrap items-center gap-2 text-sm"><label class="font-medium">Kelas</label><select class="isian !w-auto !py-0.5" data-aksi="ruangInspektur">${rombel.map((r) => `<option value="${esc(r.id)}" ${r.id === kelasInspektur ? 'selected' : ''}>${esc(r.kode)}</option>`).join('')}</select>
      ${adaSemua ? `<button class="tombol !px-2 !py-0 !text-[11px]" data-aksi="ruangLepasPrioKelas">Lepas semua ruang prioritas kelas ini (${adaSemua})</button>` : ''}</div>
    <div class="mt-2 grid gap-1.5 lg:grid-cols-2">${baris || '<div class="text-xs text-slate-400">Kelas ini tidak punya beban pada periode ini.</div>'}</div></div>`;
}

/** Kartu "Ruang tidak dipakai": ruang yang dipakai pelajaran pada periode ini (centang) beserta jendela hari/jam. */
export function kartuRuangDipakai(k: Konteks, g: Kegiatan | undefined, sem: Semester | undefined): string {
  const p = k.p;
  const grup = kelompok(p);
  const semua = grup.flatMap((x) => x.ruang);
  const tidak = semua.filter((r) => kunciBerlaku(sem, g, r.id).entri.length > 0).length;
  const diubah = g ? semua.filter((r) => menimpaInduk(g, r.id)).length : 0;
  const ringkas = `<span class="lencana bg-slate-100 text-slate-700">${semua.length - tidak} ruang dipakai pelajaran</span> <span class="lencana ${tidak ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'}">${tidak} tidak dipakai</span>${diubah ? ` <span class="lencana bg-amber-100 text-amber-800">${diubah} diubah dari induk</span>` : ''}`;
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
  return `<div class="kartu p-4"><div class="text-base font-bold">Ruang yang dipakai${g ? ' selama kegiatan ini' : ''}</div>
      <div class="mt-0.5 text-xs text-slate-500">${intro}</div><div class="mt-2 flex flex-wrap gap-1.5">${ringkas}</div>
      <div class="mt-3 grid gap-2">${daftar || '<div class="text-xs text-slate-400">Belum ada ruang di Master Data.</div>'}</div></div>`;
}

/** Isi tab Ruang untuk kegiatan `g` atau semester `sem` (induk): peta kelas × ruang, bagian lain di sub-tab. */
export function ruangTab(k: Konteks, g: Kegiatan | undefined, sem: Semester | undefined): string {
  return renderPetaRuang(k, false, { pakai: kartuRuangDipakai(k, g, sem), lanjutan: `${kartuInventaris(k.p, sem, g)}${kartuAturanRuang(k, sem, g)}` });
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
  if (klikPeta(k, el)) return true;
  if (klikAkses(k, el)) return true;
  const d = el.dataset;
  const n = jumlahHariKerja(k.p);
  switch (d.aksi) {
    case 'ruangLepasPrio':
    case 'ruangLepasPrioKelas': {
      // satu konsep: melepas = aturan mapel "tanpa ruang prioritas" untuk kelas + mapel itu pada periode ini (pengecualian lama di beban ikut dilepas)
      const prio = kompilasiAkses(k.p, k.turunan.semester, fokusInduk(k.ui.fokus) ? undefined : k.p.kalender.find((x) => x.id === k.turunan.periode?.id)).prioritas;
      const pilih = d.aksi === 'ruangLepasPrio' ? k.turunan.beban.filter((b) => b.id === d.id) : k.turunan.beban.filter((b) => b.rombelId === kelasInspektur && (b.ruangPrioritas.length || prio[b.id]?.length));
      ubahPeriode(k, (s, g, p) => {
        for (const b of pilih) {
          if (b.ruangPrioritas.length) ubahBebanWaris(p, bebanUntukDiubah(p, g, b.id), (x) => void (x.ruangPrioritas = []));
          aturMapelBeban(p, s, g, b, 'boleh', []);
        }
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
  }
  return false;
}

export function ubahRuang(k: Konteks, el: HTMLInputElement): boolean {
  if (ubahPeta(k, el)) return true;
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
    case 'ruangKelasMutlak':
      ubahPeriode(k, (s, g) => {
        const t = g ?? s;
        if (t) setRuangKelasMutlak(t, g ? el.checked : el.checked ? undefined : false);
      });
      return true;
  }
  return false;
}
