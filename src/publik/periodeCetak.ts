// Judul, masa berlaku, dan sebutan skema pada berkas jadwal yang dicetak/dibagikan, menurut Info periodenya.

import type { Proyek } from '../model/tipe';
import { berlakuPada } from '../model/kalender';
import { daftarSemester } from '../model/simpul';
import { seninPekan, tambahHari } from '../ui/util';
import { polaPekan } from './skemaJam';
import { jadwalReguler } from './tampil';
import { tgl } from './pdf/umum';

export interface PeriodeCetak {
  /** nama semester, atau nama kegiatan pekan itu */
  judul: string;
  /** "Berlaku 4 Januari – 18 Juni 2027"; kosong bila tidak ada periode yang memuat tanggalnya */
  berlaku: string;
  /** tulisan di kanan atas halaman skema jam */
  skema: string;
}

/** Apakah pekan `tanggal` memakai skema mingguan yang berbeda dari reguler. */
export const skemaKhususPekan = (p: Proyek, tanggal: string): boolean => polaPekan(p, tanggal).join('|') !== p.polaReguler.join('|');

export function teksBerlaku(mulai: string, selesai: string): string {
  if (mulai === selesai) return `Berlaku ${tgl(mulai, true)}`;
  return `Berlaku ${tgl(mulai, mulai.slice(0, 4) !== selesai.slice(0, 4))} – ${tgl(selesai, true)}`;
}

export function periodeCetak(p: Proyek, tanggal: string, skema: 'reguler' | 'pekan', hariIni?: string): PeriodeCetak {
  const semester = (dari: string, sampai: string) => daftarSemester(p).find((s) => dari <= s.selesai && sampai >= s.mulai);
  const dariSemester = (s: ReturnType<typeof semester>, sebutan: string): PeriodeCetak => ({ judul: s?.nama ?? '', berlaku: s ? teksBerlaku(s.mulai, s.selesai) : '', skema: sebutan });
  if (skema === 'reguler') {
    const acuan = jadwalReguler(p, hariIni && hariIni > tanggal ? hariIni : tanggal).tanggal;
    return dariSemester(semester(acuan, acuan), 'Skema reguler');
  }
  const n = p.polaReguler.length;
  const senin = seninPekan(tanggal, n);
  const hari = Array.from({ length: n }, (_, i) => tambahHari(senin, i));
  // agenda tidak mengubah jadwal, dan libur tidak dicetak (lihat tanpaLibur)
  const kegiatan = p.kalender.filter((k) => !k.agenda && k.jenis !== 'libur' && hari.some((h) => berlakuPada(k, h))).sort((a, b) => a.mulai.localeCompare(b.mulai));
  if (!kegiatan.length) return dariSemester(semester(senin, hari[n - 1] as string), skemaKhususPekan(p, tanggal) ? 'Skema khusus' : 'Skema reguler');
  const judul = [...new Set(kegiatan.map((k) => k.nama))].join(', ');
  const mulai = kegiatan.map((k) => k.mulai).sort()[0] as string;
  const selesai = kegiatan.map((k) => k.selesai).sort().pop() as string;
  return { judul, berlaku: teksBerlaku(mulai, selesai), skema: judul };
}
