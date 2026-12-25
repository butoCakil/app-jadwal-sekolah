// API satu link: /api/pekan-ini.json. Seluruh data publik untuk pekan berjalan dalam satu berkas: kalender, lalu semua
// kelas, guru, dan ruang lengkap dengan info dan jadwalnya, sehingga pemakai tidak perlu menggabungkan berkas apa pun.
// Terpisah dari /api/v1 (bangun.ts) yang bentuknya tidak boleh berubah. Hari dihitung dengan `jadwalHariP()` yang sama
// dengan halaman publik. Spesifikasi: docs/API.md.

import type { Terbit } from '../terbit/format';
import { periksaPrivasi } from '../terbit/format';
import { daftarEntitasP, infoHariUmum, jadwalHariP, type HariP, type ModeP } from '../publik/tampil';
import { identitasEfektif } from '../model/identitas';
import { guruWaliRombel, peranWali, waliKelasRombel } from '../model/wali';
import type { Guru } from '../model/tipe';
import { seninPekan, tambahHari } from '../ui/util';
import { sesiDari, ZONA_WAKTU, type SesiApi } from './bangun';

export const JALUR_PEKAN_INI = 'api/pekan-ini.json';
export const NAMA_PEKAN_INI = 'jadwal-smknbansari/pekan-ini';
export const VERSI_PEKAN_INI = '1.0';

/** Tanggal (YYYY-MM-DD) di WIB untuk satu saat. */
export const tanggalWib = (saat: Date): string => new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_WAKTU }).format(saat);

const kodeNama = (x: { kode: string; nama: string }) => ({ kode: x.kode, nama: x.nama });

/** `hariIni` menentukan pekan yang dimuat (setelah hari kerja terakhir = pekan berikutnya). */
export function bangunPekanIni(t: Terbit, idTerbit: string, hariIni: string, dibuat: Date) {
  const p = t.proyek;
  const hariKerja = p.polaReguler.length;
  const senin = seninPekan(hariIni, hariKerja);
  const tanggal = Array.from({ length: hariKerja }, (_, i) => tambahHari(senin, i));
  const ruangNama = new Map(p.master.ruang.map((r) => [r.kode, r.nama]));
  const mapel = new Map(p.master.mapel.map((m) => [m.id, m]));
  const ruangDari = (kode: string, nama?: string) => ({ kode, nama: nama || ruangNama.get(kode) || '' });

  const kalender = tanggal.map((tgl) => {
    const h = infoHariUmum(p, tgl);
    return {
      tanggal: tgl,
      hari: h.hari,
      status: h.status,
      keterangan: h.keterangan,
      semester: h.semester ?? null,
      kegiatan: h.kegiatan ?? null,
      agenda: h.agenda,
      skema: h.skema ?? null,
      jam: h.kolom.map((c) => ({ ke: c.label, tipe: c.tipe, nama: c.nama, mulai: c.mulai, selesai: c.selesai })),
    };
  });

  /** Jadwal satu entitas selama pekan itu, dan jumlah JP-nya. */
  const sepekan = (mode: ModeP, id: string) => {
    let totalJp = 0;
    const hari = tanggal.map((tgl) => {
      const h: HariP = jadwalHariP(p, tgl, mode, id);
      const sesi: SesiApi[] = h.elemen.flatMap((el) => (el.jenis === 'blok' ? sesiDari(el, ruangNama) : []));
      totalJp += h.totalJp;
      return {
        tanggal: tgl,
        hari: h.hari,
        status: h.status,
        ...(h.status === 'normal' ? {} : { keterangan: h.keterangan }),
        ...(h.alasan ? { alasan: h.alasan } : {}),
        ...(h.status === 'diSekolah' && h.ruang ? { ruang: ruangDari(h.ruang, h.ruangNama) } : {}),
        ...(h.status === 'diSekolah' && h.kelas ? { kelas: h.kelas } : {}),
        sesi,
      };
    });
    return { totalJp, hari };
  };

  const kelas = daftarEntitasP(p, 'rombel').map((e) => {
    const r = p.master.rombel.find((x) => x.id === e.id)!;
    const wali = waliKelasRombel(p, r);
    return {
      kode: r.kode,
      tingkat: r.tingkat,
      jurusan: r.jurusan,
      nomor: r.nomor,
      waliKelas: wali ? kodeNama(wali) : null,
      guruWali: guruWaliRombel(p, r).map(kodeNama),
      ...sepekan('rombel', r.id),
    };
  });

  const mapelGuru = (g: Guru) => {
    const id = g.mapelIds?.length
      ? g.mapelIds
      : p.beban.filter((b) => !b.nonTatapMuka && (b.guruId === g.id || b.timGuruIds.includes(g.id))).map((b) => b.mapelId);
    return [...new Set(id)].flatMap((i) => (mapel.has(i) ? [kodeNama(mapel.get(i)!)] : []));
  };
  const guruAktif = new Set(daftarEntitasP(p, 'guru').map((e) => e.id));
  const guru = p.master.guru
    .filter((g) => guruAktif.has(g.id))
    .sort((a, b) => a.kode.localeCompare(b.kode))
    .map((g) => {
      const { waliDi, guruWaliDi } = peranWali(p, g.id);
      return { kode: g.kode, nama: g.nama, mapel: mapelGuru(g), waliKelas: waliDi.map((r) => r.kode), guruWali: guruWaliDi.map((r) => r.kode), ...sepekan('guru', g.id) };
    });

  const ruang = daftarEntitasP(p, 'ruang').map((e) => {
    const r = p.master.ruang.find((x) => x.id === e.id)!;
    return { kode: r.kode, nama: r.nama, jenis: r.jenis, ...sepekan('ruang', r.id) };
  });

  const identitas = identitasEfektif(p);
  const isi = {
    api: NAMA_PEKAN_INI,
    versiApi: VERSI_PEKAN_INI,
    idTerbit,
    diterapkan: t.diterapkan,
    dibuat: dibuat.toISOString(),
    sekolah: identitas.sekolah,
    zonaWaktu: ZONA_WAKTU,
    pekan: { senin, sampai: tanggal.at(-1)! },
    kalender,
    kelas,
    guru,
    ruang,
  };
  const galat = periksaPrivasi(isi);
  if (galat.length) throw new Error(`API pekan-ini ditolak: ${galat.join('; ')}`);
  return isi;
}
