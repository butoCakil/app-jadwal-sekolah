import { namaKelas } from './namaKelas';
import { guruWaliRombel, waliKelasGanda } from '../model/wali';
import type { Guru, Proyek, Rombel } from '../model/tipe';
import type { Konteks } from './konteks';
import { esc, opsi } from './util';

const urutGuru = (p: Proyek): Guru[] => [...p.master.guru].sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
const teksRombel = (rs: Rombel[]) => rs.map((r) => r.kode).join(', ');


/** Master Data › Wali kelas: satu baris per rombel (wali kelas = satu guru; guru wali = beberapa guru). */
export function renderWali(k: Konteks): string {
  const p = k.p;
  const guru = urutGuru(p);
  const ganda = waliKelasGanda(p);
  const baris = p.master.rombel.map((r) => {
    const gw = guruWaliRombel(p, r);
    const sisa = guru.filter((g) => !r.guruWaliIds?.includes(g.id));
    const chip = gw.map((g) => `<span class="inline-flex items-center gap-1 rounded-full bg-slate-100 py-0.5 pl-2 pr-0.5 text-xs">${esc(g.nama)}<button type="button" class="grid h-6 w-6 place-items-center rounded-full text-red-600 hover:bg-red-50" data-aksi="waliLepas" data-id="${esc(r.id)}" data-g="${esc(g.id)}" aria-label="Lepas ${esc(g.nama)}" title="Lepas">✕</button></span>`).join('');
    const peringatan = r.waliKelasId && ganda.has(r.waliKelasId) ? `<div class="text-[10px] text-amber-700">Guru ini wali kelas ${teksRombel(ganda.get(r.waliKelasId) as Rombel[])}.</div>` : '';
    return `<div class="rounded-lg border border-slate-200 p-1.5 sm:grid sm:grid-cols-[5.5rem_minmax(0,14rem)_minmax(0,1fr)] sm:items-start sm:gap-2 sm:border-0 sm:p-0">
      <div class="mb-1 text-sm font-bold text-slate-800 sm:mb-0 sm:pt-1.5">${namaKelas(k.p, r.kode)}</div>
      <div class="min-w-0"><div class="text-[9px] font-medium leading-none text-slate-500 sm:hidden">Wali kelas</div><select class="isian w-full" data-aksi="waliKelas" data-id="${esc(r.id)}" aria-label="Wali kelas ${esc(r.kode)}">${opsi(guru, r.waliKelasId ?? '', (g) => g.id, (g) => g.nama, '— belum diisi —')}</select>${peringatan}</div>
      <div class="mt-1 min-w-0 sm:mt-0"><div class="text-[9px] font-medium leading-none text-slate-500 sm:hidden">Guru wali</div><div class="flex flex-wrap items-center gap-1">${chip}<select class="isian !w-auto max-w-[11rem]" data-aksi="waliTambah" data-id="${esc(r.id)}" aria-label="Tambah guru wali ${esc(r.kode)}"><option value="">+ Guru wali</option>${opsi(sisa, '', (g) => g.id, (g) => g.nama)}</select></div></div></div>`;
  }).join('');
  const terisi = p.master.rombel.filter((r) => r.waliKelasId).length;
  return `<div class="kartu p-3"><div class="mb-1 flex items-baseline gap-2"><h3 class="text-base font-semibold">Wali kelas &amp; guru wali</h3><span class="text-xs text-slate-500">${terisi} dari ${p.master.rombel.length} rombel punya wali kelas</span></div>
    <div class="mb-2 text-xs text-slate-500">Wali kelas: satu guru untuk satu rombel. Guru wali: boleh lebih dari satu per rombel; seorang guru wali boleh juga menjadi wali kelas rombel lain atau rombelnya sendiri. Pilihan diambil dari Master Data Guru dan Rombel, dan tampil di halaman publik (tab Semua dan tab Kelas) setelah Terapkan.</div>
    <div class="space-y-1.5">${baris || '<div class="text-sm text-slate-500">Belum ada rombel.</div>'}</div></div>`;
}

export function ubahWali(k: Konteks, el: HTMLInputElement & HTMLSelectElement): boolean {
  const d = el.dataset;
  if (d.aksi === 'waliKelas') {
    const nilai = el.value;
    k.ubah((p) => {
      const r = p.master.rombel.find((x) => x.id === d.id);
      if (!r) return;
      if (nilai) r.waliKelasId = nilai;
      else delete r.waliKelasId;
    });
    return true;
  }
  if (d.aksi === 'waliTambah') {
    const nilai = el.value;
    if (!nilai) return true;
    k.ubah((p) => {
      const r = p.master.rombel.find((x) => x.id === d.id);
      if (r && !r.guruWaliIds?.includes(nilai)) r.guruWaliIds = [...(r.guruWaliIds ?? []), nilai];
    });
    return true;
  }
  return false;
}

export function klikWali(k: Konteks, el: HTMLElement): boolean {
  const d = el.dataset;
  if (d.aksi !== 'waliLepas') return false;
  k.ubah((p) => {
    const r = p.master.rombel.find((x) => x.id === d.id);
    if (!r?.guruWaliIds) return;
    r.guruWaliIds = r.guruWaliIds.filter((i) => i !== d.g);
    if (!r.guruWaliIds.length) delete r.guruWaliIds;
  });
  return true;
}


