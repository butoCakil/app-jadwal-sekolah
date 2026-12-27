// Susunan kartu ruang yang sama di halaman publik (pemilih ruang) dan admin (pemilih ruang kartu jadwal):
// per jenis (dengan penanda K/P/L/Lp/U), di dalamnya per kategori Master Data bila lebih dari satu, lalu satu baris satu gedung.

import type { Ruang } from '../model/tipe';
import { TANDA_JENIS_RUANG, URUT_JENIS_RUANG, satuJenis } from '../model/tandaRuang';
import { kategoriRuang } from '../model/ruang';
import { blokRuang } from '../model/denah';
import { esc } from './util';

/** Satu baris berlabel di kiri (jurusan / gedung) dengan kartu berjajar ke samping. */
export const barisBerlabel = (label: string, judulLabel: string, isi: string): string =>
  `<div class="flex items-start gap-2 py-0.5"><div class="w-10 shrink-0 pt-2 text-right text-[11px] font-bold text-slate-500" title="${esc(judulLabel)}">${esc(label)}</div><div class="flex min-w-0 flex-1 flex-wrap gap-1.5">${isi}</div></div>`;
export const judulKelompok = (t: string): string => `<div class="mb-1.5 mt-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-500 first:mt-0">${t}</div>`;

export function kelompokRuangHtml(ruang: Ruang[], kartuRuang: (r: Ruang) => string): string {
  const perGedung = (daftar: Ruang[]) => {
    const gedung = [...new Set(daftar.map((r) => blokRuang(r.kode)))].sort((a, b) => (a === '?' ? 1 : b === '?' ? -1 : a.localeCompare(b)));
    return gedung
      .map((g) => barisBerlabel(g === '?' ? 'Lain' : `Gd ${g}`, g === '?' ? 'Di luar gedung berhuruf (mis. lapangan)' : `Gedung ${g}`, daftar.filter((r) => blokRuang(r.kode) === g).sort((a, b) => a.kode.localeCompare(b.kode, 'id', { numeric: true })).map(kartuRuang).join('')))
      .join('');
  };
  return URUT_JENIS_RUANG.map((j) => {
    const daftar = ruang.filter((r) => satuJenis(r.jenis) === j);
    if (!daftar.length) return '';
    const t = TANDA_JENIS_RUANG[j];
    const tanda = `<span class="rounded px-1 text-[10px] font-bold normal-case" style="background:${t.bg};color:${t.fg}">${esc(t.huruf)}</span>`;
    const kategori = [...new Set(daftar.map((r) => kategoriRuang(r)))].sort((a, b) => a.localeCompare(b, 'id'));
    const isiJenis = kategori.length > 1
      ? kategori.map((kt) => `<div class="mb-0.5 mt-1.5 pl-12 text-[11px] font-semibold text-navy-700">${esc(kt)}</div>${perGedung(daftar.filter((r) => kategoriRuang(r) === kt))}`).join('')
      : perGedung(daftar);
    return `${judulKelompok(`${tanda}${esc(t.nama)}`)}${isiJenis}`;
  }).join('');
}
