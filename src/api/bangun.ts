// Membangun API baca-saja /api/v1 (berkas JSON statis) dari data terbit. Dipanggil saat build (vite.config.ts), jadi tiap
// Terapkan otomatis memperbarui API. Jadwal per tanggal dihitung dengan `jadwalHariP()` yang sama dengan halaman publik,
// sehingga isi API selalu sama dengan yang tampil di halaman publik. Spesifikasi untuk pengembang luar: docs/API.md.

import type { Proyek } from '../model/tipe';
import type { Terbit } from '../terbit/format';
import { periksaPrivasi } from '../terbit/format';
import { daftarEntitasP, infoHariUmum, jadwalHariP, type ElemenHari, type HariP } from '../publik/tampil';
import { hitungSkema } from '../model/skema';
import { identitasEfektif } from '../model/identitas';
import { daftarSemester } from '../model/simpul';
import { seninPekan, tambahHari } from '../ui/util';

export const VERSI_API = '1.3';
export const NAMA_API = 'jadwal-smknbansari/v1';
export const AKAR_API = 'api/v1';
export const ZONA_WAKTU = 'Asia/Jakarta';

/** Slug berkas dari kode: huruf kecil, selain huruf/angka menjadi tanda hubung. "X AT 1" → "x-at-1", "RK.P1" → "rk-p1". */
export function slug(kode: string): string {
  return kode
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export interface Amplop {
  api: string;
  versiApi: string;
  idTerbit: string;
  diterapkan: string;
}

export interface SesiApi {
  kelas: string;
  mapel: { kode: string; nama: string };
  guru: { kode: string; nama: string }[];
  /** null = belum ada ruang */
  ruang: { kode: string; nama: string } | null;
  /** nomor jam seperti di poster (pembiasaan ikut dihitung pada skema yang memilikinya) */
  jamKe: { dari: number; sampai: number };
  /** nomor jam pelajaran (KBM): 1 = pelajaran pertama, pembiasaan/upacara tidak dihitung */
  kbm: { dari: number; sampai: number };
  jp: number;
  mulai: string;
  selesai: string;
}

export interface JamApi {
  ke: string;
  tipe: 'nonKbm' | 'kbm' | 'istirahat';
  nama: string;
  kode?: string;
  /** nomor jam pelajaran (KBM); 0 = non-KBM (pembiasaan); null = istirahat */
  kbm: number | null;
  mulai: string;
  selesai: string;
}

type Status = 'normal' | 'libur' | 'akhirPekan' | 'diluarSemester' | 'tidakAktif' | 'diSekolah';

interface DasarHari {
  tanggal: string;
  hari: string;
  status: Status;
  keterangan: string;
  semester: { id: string; nama: string } | null;
  kegiatan: { nama: string; jenis: string; keteranganPublik?: string } | null;
  agenda: { nama: string; jenis: string; untuk?: string }[];
  skema: { nama: string; warna?: string } | null;
}

export const sesiDari = (el: Extract<ElemenHari, { jenis: 'blok' }>, ruangNama: Map<string, string>): SesiApi[] =>
  el.item.map((it) => ({
    kelas: it.rombel,
    mapel: { kode: it.mapel.kode, nama: it.mapel.nama },
    guru: it.guru.map((g) => ({ kode: g.kode, nama: g.nama })),
    ruang: it.ruang ? { kode: it.ruang, nama: it.ruangNama || ruangNama.get(it.ruang) || '' } : null,
    jamKe: { dari: Number(el.dari), sampai: Number(el.sampai) },
    kbm: { dari: el.a, sampai: el.b },
    jp: el.jp,
    mulai: el.mulai,
    selesai: el.selesai,
  }));

/** Rentang tanggal API: awal semester pertama sampai akhir semester terakhir. */
export function rentangApi(p: Proyek): { mulai: string; selesai: string } | null {
  const sem = daftarSemester(p);
  if (!sem.length) return null;
  return { mulai: sem.map((s) => s.mulai).sort()[0] as string, selesai: sem.map((s) => s.selesai).sort().at(-1) as string };
}

/**
 * Semua berkas API: peta jalur (relatif terhadap akar situs) → isi objek. `idTerbit` dihitung pemanggil dari isi berkas
 * terbit (12 karakter awal SHA-256), supaya fungsi ini murni dan bisa diuji.
 */
export function bangunApi(t: Terbit, idTerbit: string): Map<string, unknown> {
  const p = t.proyek;
  const amplop: Amplop = { api: NAMA_API, versiApi: VERSI_API, idTerbit, diterapkan: t.diterapkan };
  const berkas = new Map<string, unknown>();
  const taruh = (jalur: string, isi: object) => berkas.set(`${AKAR_API}/${jalur}`, { ...amplop, ...isi });

  const semesterNama = new Map(daftarSemester(p).map((s) => [s.nama, s.id]));
  const ruangNama = new Map(p.master.ruang.map((r) => [r.kode, r.nama]));
  const skemaWarna = new Map(p.skema.map((s) => [s.nama, s.warna]));

  // ------------------------------------------------------------------ entitas
  const kelas = daftarEntitasP(p, 'rombel').map((e) => p.master.rombel.find((r) => r.id === e.id)!);
  const guruAktif = new Set(daftarEntitasP(p, 'guru').map((e) => e.id));
  const guru = p.master.guru.filter((g) => guruAktif.has(g.id)).sort((a, b) => a.kode.localeCompare(b.kode));
  const ruangAktif = new Set(daftarEntitasP(p, 'ruang').map((e) => e.id));
  const ruang = p.master.ruang.filter((r) => ruangAktif.has(r.id)).sort((a, b) => a.kode.localeCompare(b.kode, undefined, { numeric: true }));

  const periksaSlug = (jenis: string, kode: string[]) => {
    const lihat = new Map<string, string>();
    for (const k of kode) {
      const s = slug(k);
      if (!s) throw new Error(`API: kode ${jenis} "${k}" tidak menghasilkan nama berkas.`);
      const ada = lihat.get(s);
      if (ada !== undefined) throw new Error(`API: kode ${jenis} "${ada}" dan "${k}" menghasilkan berkas yang sama (${s}.json). Ubah salah satu kode.`);
      lihat.set(s, k);
    }
  };
  periksaSlug('kelas', kelas.map((k) => k.kode));
  periksaSlug('guru', guru.map((g) => g.kode));
  periksaSlug('ruang', ruang.map((r) => r.kode));

  const kelasApi = kelas.map((k) => ({ kode: k.kode, slug: slug(k.kode), tingkat: k.tingkat, jurusan: k.jurusan, nomor: k.nomor }));
  const guruApi = guru.map((g) => ({ kode: g.kode, slug: slug(g.kode), nama: g.nama }));
  const ruangApi = ruang.map((r) => ({ kode: r.kode, slug: slug(r.kode), nama: r.nama, jenis: r.jenis }));
  taruh('kelas.json', { kelas: kelasApi });
  taruh('guru.json', { guru: guruApi });
  taruh('ruang.json', { ruang: ruangApi });
  taruh('mapel.json', {
    mapel: [...p.master.mapel]
      .sort((a, b) => a.kode.localeCompare(b.kode))
      .map((m) => ({ kode: m.kode, nama: m.nama, induk: m.induk ? (p.master.mapel.find((x) => x.id === m.induk)?.kode ?? null) : null })),
  });

  // ------------------------------------------------------------------ skema dan kalender
  const jamDari = (k: HariP['kolom']): JamApi[] =>
    k.map((c) => ({ ke: c.label, tipe: c.tipe, nama: c.nama, ...(c.kode ? { kode: c.kode } : {}), kbm: c.nomor, mulai: c.mulai, selesai: c.selesai }));
  taruh('skema.json', {
    skema: p.skema.map((s) => ({
      nama: s.nama,
      warna: s.warna,
      jam: hitungSkema(s).map((r) => ({
        ke: r.label,
        tipe: r.nomorKbm === null ? 'istirahat' : r.nomorKbm === 0 ? 'nonKbm' : 'kbm',
        nama: r.baris.kegiatan,
        kbm: r.nomorKbm,
        mulai: r.mulai,
        selesai: r.selesai,
      })),
    })),
  });
  const kodeKelas = new Map(p.master.rombel.map((r) => [r.id, r.kode]));
  taruh('kalender.json', {
    semester: daftarSemester(p).map((s) => ({ id: s.id, nama: s.nama, mulai: s.mulai, selesai: s.selesai })),
    kegiatan: p.kalender
      .filter((k) => !k.agenda)
      .sort((a, b) => a.mulai.localeCompare(b.mulai))
      .map((k) => ({
        nama: k.nama,
        jenis: k.jenis,
        mulai: k.mulai,
        selesai: k.selesai,
        hariBerlaku: k.hariBerlaku?.length ? k.hariBerlaku : null,
        kelasTidakAktif: k.rombelTidakAktif.map((id) => kodeKelas.get(id)).filter((x): x is string => !!x),
        keteranganPublik: k.keteranganPublik ?? null,
      })),
    agenda: p.kalender
      .filter((k) => k.agenda)
      .sort((a, b) => a.mulai.localeCompare(b.mulai))
      .map((k) => ({ nama: k.nama, jenis: k.jenis, mulai: k.mulai, selesai: k.selesai, untuk: k.untuk ?? null, libur: k.jenis === 'libur' && !k.tetapMasuk })),
  });

  // ------------------------------------------------------------------ per tanggal
  const rentang = rentangApi(p);
  const dasar = (h: HariP): DasarHari => ({
    tanggal: h.tanggal,
    hari: h.hari,
    status: h.status,
    keterangan: h.keterangan,
    semester: h.semester ? { id: semesterNama.get(h.semester) ?? '', nama: h.semester } : null,
    kegiatan: h.kegiatan ?? null,
    agenda: h.agenda,
    skema: h.skema ? { nama: h.skema, ...(skemaWarna.get(h.skema) ? { warna: skemaWarna.get(h.skema) } : {}) } : null,
  });
  /** Hari di berkas per kelas/guru/ruang: ringkas (agenda dan semester ada di hari/ dan kalender.json). */
  const ringkas = (h: HariP, sesi: SesiApi[], alasan?: { kode: string; nama: string }) => ({
    tanggal: h.tanggal,
    hari: h.hari,
    status: h.status,
    ...(h.status === 'normal' ? {} : { keterangan: h.keterangan }),
    ...(alasan ? { alasan } : {}),
    // kegiatan di sekolah tanpa pelajaran: ruang kelas (berkas kelas) atau kelas yang menempati (berkas ruang)
    ...(h.status === 'diSekolah' && h.ruang ? { ruang: { kode: h.ruang, nama: h.ruangNama || ruangNama.get(h.ruang) || '' } } : {}),
    ...(h.status === 'diSekolah' && h.kelas ? { kelas: h.kelas } : {}),
    ...(h.kegiatan ? { kegiatan: h.kegiatan.nama } : {}),
    ...(h.skema ? { skema: h.skema } : {}),
    sesi,
  });
  const sesiHari = (h: HariP): SesiApi[] => h.elemen.flatMap((el) => (el.jenis === 'blok' ? sesiDari(el, ruangNama) : []));

  const perEntitas = (ids: string[]) => new Map(ids.map((id) => [id, [] as unknown[]]));
  const hariKelas = perEntitas(kelas.map((k) => k.id));
  const hariGuru = perEntitas(guru.map((g) => g.id));
  const hariRuang = perEntitas(ruang.map((r) => r.id));
  const tanggal: string[] = [];

  const isiHari = new Map<string, object>();
  type KelasDiSekolah = { kelas: string; ruang: { kode: string; nama: string } | null };
  const taruhHari = (tgl: string, umum: HariP, tidakAktif: { kelas: string; alasan: { kode: string; nama: string } }[] = [], sesi: SesiApi[] = [], diSekolah: KelasDiSekolah[] = []) => {
    const isi = { ...dasar(umum), jam: jamDari(umum.kolom), kelasTidakAktif: tidakAktif, ...(diSekolah.length ? { kelasDiSekolah: diSekolah } : {}), sesi };
    isiHari.set(tgl, isi);
    taruh(`hari/${tgl}.json`, isi);
  };
  if (rentang) {
    for (let tgl = rentang.mulai; tgl <= rentang.selesai; tgl = tambahHari(tgl, 1)) {
      tanggal.push(tgl);
      const umum = infoHariUmum(p, tgl);
      taruhHari(tgl, umum);
      if (umum.status === 'akhirPekan') continue;
      const sesi: SesiApi[] = [];
      const tidakAktif: { kelas: string; alasan: { kode: string; nama: string } }[] = [];
      const diSekolah: KelasDiSekolah[] = [];
      for (const k of kelas) {
        const h = jadwalHariP(p, tgl, 'rombel', k.id);
        if (h.status === 'tidakAktif') {
          const alasan = h.alasan ?? { kode: 'Lain', nama: h.keterangan };
          tidakAktif.push({ kelas: k.kode, alasan });
          hariKelas.get(k.id)!.push(ringkas(h, [], alasan));
          continue;
        }
        if (h.status === 'diSekolah') {
          diSekolah.push({ kelas: k.kode, ruang: h.ruang ? { kode: h.ruang, nama: h.ruangNama || ruangNama.get(h.ruang) || '' } : null });
          hariKelas.get(k.id)!.push(ringkas(h, []));
          continue;
        }
        const s = sesiHari(h);
        sesi.push(...s);
        hariKelas.get(k.id)!.push(ringkas(h, s));
      }
      for (const g of guru) {
        const h = jadwalHariP(p, tgl, 'guru', g.id);
        hariGuru.get(g.id)!.push(ringkas(h, sesiHari(h)));
      }
      for (const r of ruang) {
        const h = jadwalHariP(p, tgl, 'ruang', r.id);
        hariRuang.get(r.id)!.push(ringkas(h, sesiHari(h)));
      }
      taruhHari(tgl, umum, tidakAktif, sesi, diSekolah);
    }
  }
  // ------------------------------------------------------------------ per pekan (satu permintaan untuk satu pekan)
  const hariKerja = p.polaReguler.length;
  const daftarPekan = [...new Set(tanggal.map((t) => seninPekan(t, hariKerja)))].sort();
  const tglPekan = (senin: string) => Array.from({ length: hariKerja }, (_, i) => tambahHari(senin, i)).filter((t) => isiHari.has(t));
  const kepalaPekan = (senin: string) => {
    const t = tglPekan(senin);
    return { senin, sampai: t.at(-1) ?? senin, tanggal: t };
  };
  for (const senin of daftarPekan) taruh(`pekan/${senin}.json`, { ...kepalaPekan(senin), hari: tglPekan(senin).map((t) => isiHari.get(t)) });
  const pekanEntitas = (jenis: 'kelas' | 'guru' | 'ruang', kunci: string, entitas: unknown, hari: unknown[]) => {
    const olehSenin = new Map<string, unknown[]>();
    for (const h of hari as { tanggal: string }[]) {
      const s = seninPekan(h.tanggal, hariKerja);
      olehSenin.set(s, [...(olehSenin.get(s) ?? []), h]);
    }
    for (const senin of daftarPekan) taruh(`pekan/${senin}/${jenis}/${kunci}.json`, { ...kepalaPekan(senin), [jenis]: entitas, hari: olehSenin.get(senin) ?? [] });
  };
  for (const k of kelas) pekanEntitas('kelas', slug(k.kode), kelasApi.find((x) => x.kode === k.kode), hariKelas.get(k.id)!);
  for (const g of guru) pekanEntitas('guru', slug(g.kode), guruApi.find((x) => x.kode === g.kode), hariGuru.get(g.id)!);
  for (const r of ruang) pekanEntitas('ruang', slug(r.kode), ruangApi.find((x) => x.kode === r.kode), hariRuang.get(r.id)!);

  for (const k of kelas) taruh(`kelas/${slug(k.kode)}.json`, { kelas: kelasApi.find((x) => x.kode === k.kode), hari: hariKelas.get(k.id) });
  for (const g of guru) taruh(`guru/${slug(g.kode)}.json`, { guru: guruApi.find((x) => x.kode === g.kode), hari: hariGuru.get(g.id) });
  for (const r of ruang) taruh(`ruang/${slug(r.kode)}.json`, { ruang: ruangApi.find((x) => x.kode === r.kode), hari: hariRuang.get(r.id) });

  const id = identitasEfektif(p);
  taruh('meta.json', {
    sekolah: id.sekolah,
    aplikasi: id.aplikasi,
    zonaWaktu: ZONA_WAKTU,
    hariKerja: p.polaReguler.length,
    rentang: rentang ?? null,
    pekan: daftarPekan,
    jumlah: { tanggal: tanggal.length, pekan: daftarPekan.length, kelas: kelas.length, guru: guru.length, ruang: ruang.length },
    berkas: {
      meta: 'meta.json',
      kelas: 'kelas.json',
      guru: 'guru.json',
      ruang: 'ruang.json',
      mapel: 'mapel.json',
      skema: 'skema.json',
      kalender: 'kalender.json',
      hari: 'hari/{YYYY-MM-DD}.json',
      pekan: 'pekan/{senin}.json',
      pekanKelas: 'pekan/{senin}/kelas/{slug}.json',
      pekanGuru: 'pekan/{senin}/guru/{slug}.json',
      pekanRuang: 'pekan/{senin}/ruang/{slug}.json',
      jadwalKelas: 'kelas/{slug}.json',
      jadwalGuru: 'guru/{slug}.json',
      jadwalRuang: 'ruang/{slug}.json',
    },
    dokumentasi: 'https://github.com/butoCakil/app-jadwal-sekolah/blob/main/docs/API.md',
  });

  for (const [jalur, isi] of berkas) {
    const galat = periksaPrivasi(isi);
    if (galat.length) throw new Error(`API ${jalur} ditolak: ${galat.join('; ')}`);
  }
  return berkas;
}
