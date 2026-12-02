// Perakit PDF jadwal: memilih isi (satu halaman per kelas/guru/ruang atau rekap), gaya (bawaan / aSc), dan ukuran kertas (A4 / F4), semuanya landscape.

import type { Proyek } from '../../model/tipe';
import { daftarEntitasP, rombelTidakAktifPekan, type ModeP } from '../tampil';
import { identitasEfektif } from '../../model/identitas';
import { halamanAsc } from './asc';
import { halamanBawaan } from './bawaan';
import { halamanPoster } from './poster';
import { PenulisPdf } from './penulis';
import { rekapPdf } from './rekap';
import { JUDUL_MODE, KERTAS, type UkuranKertas } from './umum';

export type Gaya = 'bawaan' | 'asc';
/** satu = entitas terpilih; semua = satu halaman per entitas; rekap = matriks semua dalam satu halaman */
export type Lingkup = 'satu' | 'semua' | 'rekap';

export interface OpsiPdf {
  mode: ModeP;
  lingkup: Lingkup;
  /** entitas terpilih (untuk lingkup satu) */
  id: string;
  /** tanggal mana pun dalam pekan yang dicetak */
  tanggal: string;
  gaya: Gaya;
  kertas: UkuranKertas;
  /** sertakan kelas yang sepekan penuh tidak belajar di sekolah (PKL, PJJ, ...); bawaan tidak, berlaku untuk semua tampilan */
  sertakanTidakAktif?: boolean;
  /** teks "diperbarui ..." untuk kaki halaman */
  diperbarui?: string;
  /** logo (JPEG) untuk kop halaman; kosong = tanpa logo */
  logo?: Uint8Array;
  /** gambar site plan (JPEG) yang dilampirkan pada halaman penjelasan kode rekap; kosong = tanpa denah */
  denah?: Uint8Array;
}

export function buatPdf(p: Proyek, o: OpsiPdf): Uint8Array<ArrayBuffer> {
  const k = KERTAS[o.kertas];
  const ident = identitasEfektif(p);
  const pen = new PenulisPdf(k.lebar, k.tinggi, `Jadwal ${JUDUL_MODE[o.mode]} ${ident.sekolah}`);
  pen.identitas = { sekolah: ident.sekolah, aplikasi: ident.aplikasi };
  if (o.logo) {
    try {
      pen.daftarkanJpeg('Logo', o.logo);
    } catch {
      // logo tidak terbaca: PDF tetap jadi tanpa logo
    }
  }
  // semua cetak (satu kelas/guru/ruang, semua, rekap; gaya aSc maupun bawaan): halaman pertama selalu poster skema jam,
  // karena waktu tiap jam tidak ditulis pada kepala kolom jadwal
  halamanPoster(pen, p, o.tanggal, { diperbarui: o.diperbarui });
  const lewati = o.mode === 'rombel' && !o.sertakanTidakAktif ? rombelTidakAktifPekan(p, o.tanggal) : new Set<string>();
  if (o.lingkup === 'rekap') {
    // rekap hanya bergaya bawaan (matriks padat)
    pen.halamanBaru();
    rekapPdf(pen, p, o.mode, o.tanggal, o.kertas, o.diperbarui, o.denah, lewati);
    return pen.hasil();
  }
  const ids = o.lingkup === 'satu' ? [o.id] : daftarEntitasP(p, o.mode).map((e) => e.id).filter((id) => !lewati.has(id));
  ids.forEach((id) => {
    pen.halamanBaru();
    if (o.gaya === 'asc') halamanAsc(pen, p, o.mode, id, o.tanggal, { diperbarui: o.diperbarui });
    else halamanBawaan(pen, p, o.mode, id, o.tanggal, { diperbarui: o.diperbarui });
  });
  return pen.hasil();
}
