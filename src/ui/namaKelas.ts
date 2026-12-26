// Nama kelas berwarna sesuai Master Data > Rombel, dipakai di mana pun nama kelas tampil (publik dan admin).

import type { Proyek } from '../model/tipe';
import { cssWarnaKelas, warnaUntukKelas } from '../model/warnaKelas';
import { esc } from './util';

/** Gaya CSS untuk kelas menurut id atau kode; kosong bila warna kelas mati. */
export function gayaKelas(p: Proyek, kelas: string, ringkas = false): string {
  const r = p.master.rombel.find((x) => x.id === kelas || x.kode === kelas);
  const w = r ? warnaUntukKelas(p, r) : undefined;
  if (!w) return '';
  return ringkas && w.gaya === 'palet' ? `box-shadow:inset 3px 0 0 ${w.warna};padding-left:4px` : cssWarnaKelas(w);
}

/** `teks` = kode kelas yang ditampilkan. Tanpa warna kelas hasilnya teks biasa. */
export function namaKelas(p: Proyek, teks: string, kelas: string = teks, ringkas = false): string {
  const g = gayaKelas(p, kelas, ringkas);
  return g ? `<span class="pk-kls" style="${g}">${esc(teks)}</span>` : esc(teks);
}
