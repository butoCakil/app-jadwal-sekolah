import type { KeteranganTingkat } from '../model/tipe';
import { esc } from './util';

/** Isian sementara alasan per tingkat (boleh setengah terisi); diselesaikan dengan saran saat disimpan. */
export type IsianKet = Partial<Record<'X' | 'XI' | 'XII', { kode: string; nama: string }>>;
export const TINGKAT_KET = ['X', 'XI', 'XII'] as const;

export const keIsian = (k: KeteranganTingkat | undefined): IsianKet => {
  const h: IsianKet = {};
  for (const t of TINGKAT_KET) if (k?.[t]) h[t] = { kode: k[t].kode, nama: k[t].nama };
  return h;
};

/** Mengubah isian menjadi data: baris kosong dibuang, yang setengah terisi dilengkapi saran. Semua kosong = `{}` (tanda bahwa admin sengaja mengosongkan). */
export function dariIsian(i: IsianKet, saran: { kode: string; nama: string }): KeteranganTingkat {
  const h: KeteranganTingkat = {};
  for (const t of TINGKAT_KET) {
    const v = i[t];
    const kode = v?.kode.trim() ?? '';
    const nama = v?.nama.trim() ?? '';
    if (kode || nama) h[t] = { kode: kode || saran.kode, nama: nama || saran.nama };
  }
  return h;
}

/** Mengisi satu bidang isian; mengembalikan salinan baru. */
export function isiKet(i: IsianKet, tingkat: string, f: string, nilai: string): IsianKet {
  if (!(TINGKAT_KET as readonly string[]).includes(tingkat) || (f !== 'kode' && f !== 'nama')) return i;
  const t = tingkat as 'X' | 'XI' | 'XII';
  const lama = i[t] ?? { kode: '', nama: '' };
  return { ...i, [t]: { ...lama, [f]: nilai } };
}

/**
 * Editor alasan "tidak ada KBM di sekolah" per tingkat (mis. XII = UKK). `aksi` dan `data` dipasang pada tiap isian;
 * `saran` tampil sebagai petunjuk (dipakai bila kolom dikosongkan sebagian).
 */
export function editorKeterangan(i: IsianKet, aksi: string, data: string, saran: { kode: string; nama: string }, judul: string, bantuan: string): string {
  const baris = TINGKAT_KET.map((t) => {
    const v = i[t] ?? { kode: '', nama: '' };
    return `<div class="grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-2 sm:grid-cols-[4rem_5rem_minmax(0,1fr)]"><span class="col-span-2 whitespace-nowrap text-sm font-semibold text-slate-600 sm:col-span-1">Kelas ${t}</span>
      <input class="isian !py-1 w-full font-normal" maxlength="6" value="${esc(v.kode)}" placeholder="${esc(saran.kode)}" aria-label="Kode alasan kelas ${t}" data-aksi="${aksi}" data-tkt="${t}" data-f="kode" ${data}>
      <input class="isian !py-1 w-full font-normal" value="${esc(v.nama)}" placeholder="${esc(saran.nama)}" aria-label="Nama alasan kelas ${t}" data-aksi="${aksi}" data-tkt="${t}" data-f="nama" ${data}></div>`;
  }).join('');
  return `<div class="mt-3 rounded-lg bg-slate-50 p-2"><div class="text-xs font-semibold text-slate-600">${esc(judul)}</div>
    <div class="mt-1.5 grid grid-cols-[5rem_minmax(0,1fr)] gap-2 text-[11px] text-slate-500 sm:grid-cols-[4rem_5rem_minmax(0,1fr)]"><span class="hidden sm:block"></span><span>Kode jadwal</span><span>Nama lengkap</span></div>
    <div class="mt-1 space-y-1.5">${baris}</div>
    <div class="mt-1 text-[11px] text-slate-500">${esc(bantuan)}</div></div>`;
}
