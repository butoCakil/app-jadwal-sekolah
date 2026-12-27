// Perakit PDF jadwal: memilih isi (satu halaman per kelas/guru/ruang atau rekap), gaya (bawaan / aSc), dan ukuran kertas (A4 / F4), semuanya landscape.

import type { Proyek } from '../../model/tipe';
import { daftarEntitasP, rombelTidakAktifPekan, jadwalReguler, tanpaLibur, type ModeP } from '../tampil';
import { identitasEfektif } from '../../model/identitas';
import { halamanAsc } from './asc';
import { halamanBawaan } from './bawaan';
import { halamanPoster } from './poster';
import { periodeCetak } from '../periodeCetak';
import { PenulisPdf } from './penulis';
import { halamanKodePdf, rekapPdf } from './rekap';
import { JUDUL_MODE, KERTAS, type UkuranKertas } from './umum';

export type Gaya = 'bawaan' | 'asc';
/** satu = entitas terpilih; semua = satu halaman per entitas; rekap = matriks semua dalam satu halaman */
export type Lingkup = 'satu' | 'semua' | 'rekap';

export interface OpsiPdf {
  mode: ModeP;
  lingkup: Lingkup;
  /** entitas terpilih (untuk lingkup satu) */
  id: string;
  /** lingkup semua: hanya entitas ini (urutan mengikuti daftar halaman); kosong = semuanya */
  ids?: string[];
  /** tanggal mana pun dalam pekan yang sedang dilihat */
  tanggal: string;
  /** hari ini: jadwal reguler tidak memakai pekan yang sudah lewat */
  hariIni?: string;
  /** 'reguler' (bawaan) = jadwal semester dengan skema mingguan default; 'pekan' = mengikuti pengaturan pekan `tanggal` (kegiatan, skema khusus) */
  skema?: 'reguler' | 'pekan';
  gaya: Gaya;
  kertas: UkuranKertas;
  /** sertakan kelas yang sepekan penuh tidak belajar di sekolah (PKL, PJJ, ...); bawaan tidak, berlaku untuk semua tampilan */
  sertakanTidakAktif?: boolean;
  /** teks "diperbarui ..." untuk kaki halaman */
  diperbarui?: string;
  /** logo (JPEG) untuk kop halaman; kosong = tanpa logo */
  logo?: Uint8Array;
  /** gambar site plan (JPEG) yang dilampirkan pada halaman penjelasan kode; kosong = tanpa denah */
  denah?: Uint8Array;
  /** satu/semua: lampirkan rekap semua kelas (satu lembar penuh) di akhir. Bawaan: tidak */
  lampiranRekap?: boolean;
  /** halaman penjelasan kode (+ denah bila `denah` diisi) di akhir PDF. Bawaan: ya untuk rekap, tidak untuk satu/semua */
  lampiranKode?: boolean;
}

export function buatPdf(asli: Proyek, o: OpsiPdf): Uint8Array<ArrayBuffer> {
  // cetak dan bagikan = jadwal utuh tanpa tanggal; hari libur tidak mengosongkan kolom (permintaan Benny)
  const { p, tanggal } = o.skema === 'pekan' ? { p: tanpaLibur(asli), tanggal: o.tanggal } : jadwalReguler(asli, o.hariIni && o.hariIni > o.tanggal ? o.hariIni : o.tanggal);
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
  const periode = periodeCetak(asli, o.tanggal, o.skema ?? 'reguler', o.hariIni);
  pen.periode = periode;
  halamanPoster(pen, p, tanggal, { diperbarui: o.diperbarui, keterangan: periode.skema });
  const lewati = o.mode === 'rombel' && !o.sertakanTidakAktif ? rombelTidakAktifPekan(p, tanggal) : new Set<string>();
  if (o.lingkup === 'rekap') {
    // rekap hanya bergaya bawaan (matriks padat)
    pen.halamanBaru();
    rekapPdf(pen, p, o.mode, tanggal, o.kertas, o.diperbarui, o.denah, lewati, o.lampiranKode !== false);
    return pen.hasil();
  }
  const pilihan = o.ids ? new Set(o.ids) : null;
  const ids = o.lingkup === 'satu' ? [o.id] : daftarEntitasP(p, o.mode).map((e) => e.id).filter((id) => !lewati.has(id) && (!pilihan || pilihan.has(id)));
  if (!ids.length) throw new Error('Tidak ada halaman untuk dicetak (kelas yang dipilih sepekan penuh tidak belajar; centang "Sertakan kelas yang tidak belajar").');
  ids.forEach((id) => {
    pen.halamanBaru();
    if (o.gaya === 'asc') halamanAsc(pen, p, o.mode, id, tanggal, { diperbarui: o.diperbarui });
    else halamanBawaan(pen, p, o.mode, id, tanggal, { diperbarui: o.diperbarui });
  });
  // lampiran di akhir: rekap semua kelas satu lembar, lalu penjelasan kode + denah
  if (o.lampiranRekap) {
    pen.halamanBaru();
    const lewatiKelas = o.sertakanTidakAktif ? new Set<string>() : rombelTidakAktifPekan(p, tanggal);
    rekapPdf(pen, p, 'rombel', tanggal, o.kertas, o.diperbarui, undefined, lewatiKelas, false);
  }
  if (o.lampiranKode) {
    pen.halamanBaru();
    halamanKodePdf(pen, p, o.lampiranRekap ? 'rombel' : o.mode, tanggal, o.diperbarui, o.denah);
  }
  return pen.hasil();
}
