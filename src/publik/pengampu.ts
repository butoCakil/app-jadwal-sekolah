// Pengampu di halaman publik: siapa mengajar mapel apa di kelas mana pada pekan yang sedang tampil, dikelompokkan menurut kategori mapel.
// Hanya memakai data yang memang sudah tampil di jadwal publik (kode mapel, guru, kelas, JP); tanpa data pribadi tambahan.

import type { Proyek } from '../model/tipe';
import { BELUM_DIKATEGORIKAN, kategoriMapel, urutKategori } from '../model/kategoriMapel';
import { seninPekan } from '../ui/util';
import { matriksTampil } from './tampil';

/** Kelompok = nama kategori mapel apa adanya (Normatif, Adaptif, Produktif, Produktif TE, …); yang belum diisi memakai BELUM_DIKATEGORIKAN. */
export type GrupKode = string;

/** kelas -> JP per pekan */
export type JpKelas = Map<string, number>;

export interface Pengampu {
  /** mapel -> guru -> kelas -> JP */
  mapel: Map<string, Map<string, JpKelas>>;
  /** guru -> mapel -> kelas -> JP */
  guru: Map<string, Map<string, JpKelas>>;
}

export function grupMapel(p: Proyek, kode: string): GrupKode {
  const m = p.master.mapel.find((x) => x.kode === kode);
  return m ? kategoriMapel(m, p.master.mapel) : BELUM_DIKATEGORIKAN;
}

/** Urutan kelompok: Normatif, Adaptif, Produktif (semua jurusan), Produktif per jurusan (urutan jurusan kelas), lainnya, Belum dikategorikan. */
export function urutanGrup(p: Proyek, nama: GrupKode[]): GrupKode[] {
  const jurusan = [...new Set(p.master.rombel.map((r) => r.jurusan))];
  return [...new Set(nama)].sort((a, b) => urutKategori(a, jurusan) - urutKategori(b, jurusan) || a.localeCompare(b, 'id'));
}

const simpan = new WeakMap<Proyek, Map<string, Pengampu>>();

/** Jadwal semua kelas pada pekan `tanggal`, dijumlahkan per (mapel, guru, kelas). Guru tim dihitung untuk tiap guru. */
export function pengampuPekan(p: Proyek, tanggal: string): Pengampu {
  const kunci = seninPekan(tanggal, p.polaReguler.length);
  const peta = simpan.get(p) ?? new Map<string, Pengampu>();
  simpan.set(p, peta);
  const ada = peta.get(kunci);
  if (ada) return ada;
  const mt = matriksTampil(p, tanggal, 'rombel');
  const mapel: Pengampu['mapel'] = new Map();
  const guru: Pengampu['guru'] = new Map();
  const tambah = <T extends Map<string, Map<string, JpKelas>>>(m: T, a: string, b: string, kelas: string, jp: number) => {
    const bb = m.get(a) ?? new Map<string, JpKelas>();
    m.set(a, bb);
    const kk = bb.get(b) ?? new Map<string, number>();
    bb.set(b, kk);
    kk.set(kelas, (kk.get(kelas) ?? 0) + jp);
  };
  for (const b of mt.baris) for (const h of b.hari) {
    if (h.status !== 'normal') continue;
    for (const e of h.elemen) {
      if (e.jenis !== 'blok') continue;
      for (const it of e.item) for (const g of it.guru) {
        tambah(mapel, it.mapel.kode, g.kode, it.rombel, e.jp);
        tambah(guru, g.kode, it.mapel.kode, it.rombel, e.jp);
      }
    }
  }
  const hasil = { mapel, guru };
  peta.set(kunci, hasil);
  return hasil;
}

/**
 * Kelompok sebuah guru = kategori mapel pada "Mapel yang diampu" di Master Data (bisa lebih dari satu; guru muncul di tiap kelompoknya).
 * Aturan guru produktif: kategori "Produktif" tanpa jurusan (mis. KIK, berlaku untuk semua jurusan) tidak pernah menjadi kelompok guru sendiri.
 * Guru ditentukan oleh mapelnya yang lain (ERN: IPA + KIK = Adaptif; ARF: DTE + KIK = Produktif TE). Bila seluruh mapelnya hanya "Produktif"
 * tanpa jurusan, kelompoknya = jurusan kelas tempat ia mengajar mapel itu (Produktif AT/DKV/TE). Tanpa mapel diampu = Belum dikategorikan.
 * Data terbitan lama yang belum membawa "Mapel yang diampu" memakai mapel yang diajar pada pekan itu.
 */
export function grupGuru(p: Proyek, pg: Pengampu, kodeGuru: string): GrupKode[] {
  const g = p.master.guru.find((x) => x.kode === kodeGuru);
  const adaIsian = p.master.guru.some((x) => x.mapelIds?.length);
  const mapel = adaIsian
    ? (g?.mapelIds ?? []).map((id) => p.master.mapel.find((m) => m.id === id)).filter((x): x is NonNullable<typeof x> => !!x)
    : [...(pg.guru.get(kodeGuru)?.keys() ?? [])].map((k) => p.master.mapel.find((m) => m.kode === k)).filter((x): x is NonNullable<typeof x> => !!x);
  const kat = mapel.map((m) => kategoriMapel(m, p.master.mapel));
  const hasil = [...new Set(kat.filter((k) => k !== 'Produktif'))];
  if (!hasil.length && kat.includes('Produktif') && g) {
    const idMapel = new Set(mapel.filter((_m, i) => kat[i] === 'Produktif').map((m) => m.id));
    const jurusan = new Set(
      p.beban.filter((b) => idMapel.has(b.mapelId) && (b.guruId === g.id || b.timGuruIds?.includes(g.id))).map((b) => p.master.rombel.find((r) => r.id === b.rombelId)?.jurusan).filter((j): j is string => !!j),
    );
    for (const j of jurusan) hasil.push(`Produktif ${j}`);
  }
  return hasil.length ? hasil : [BELUM_DIKATEGORIKAN];
}
