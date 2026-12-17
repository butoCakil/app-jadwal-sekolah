import type { Kegiatan, Proyek } from './tipe';
import { semesterPada } from './simpul';

/**
 * Menyalin satu kegiatan ke tanggal lain (mis. rapor Kamis disalin ke Jumat lalu diubah). Semua isinya ikut: kelas yang ikut,
 * status tiap kelas (jadwal sendiri, Kegiatan, tidak di sekolah + alasan), jadwal dan beban khusus (termasuk Tampungan),
 * pola jam, pengaturan ruang (akses, kunci ruang, ruang tetap), aturan khusus, dan tugas mengawas.
 *
 * Bila tanggal baru jatuh pada nama hari yang berbeda (Kamis → Jumat), semua yang terikat nama hari ikut digeser: hari berlaku,
 * slot jadwal khusus, kunci ruang per hari, dan aturan "guru tidak tersedia". Yang jatuh di luar hari kerja tidak disalin dan
 * dilaporkan. Tugas mengawas digeser tanggalnya sejauh selisih hari.
 */
export interface OpsiSalin {
  mulai: string;
  /** Kosong = panjang rentang sama dengan aslinya. */
  selesai?: string;
  /** Kosong = nama sama. */
  nama?: string;
}

export interface HasilSalin {
  kegiatan: Kegiatan;
  peringatan: string[];
}

const NAMA_HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

const utc = (t: string): number => {
  const [y, m, d] = t.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
};
const geser = (t: string, n: number): string => new Date(utc(t) + n * 86_400_000).toISOString().slice(0, 10);
const selisih = (a: string, b: string): number => Math.round((utc(b) - utc(a)) / 86_400_000);

/** Nama hari sebuah tanggal (1 Jan 1970 = Kamis). */
const namaHari = (t: string): string => NAMA_HARI[(utc(t) / 86_400_000 + 3) % 7] ?? '';

let urut = 0;
const idUnik = (awal: string): string => `${awal}${Date.now().toString(36)}${(urut++).toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;

export function salinKegiatan(p: Proyek, kegiatanId: string, opsi: OpsiSalin): HasilSalin {
  const asli = p.kalender.find((g) => g.id === kegiatanId);
  if (!asli) throw new Error('Kegiatan sumber tidak ditemukan.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(opsi.mulai)) throw new Error('Tanggal mulai harus berformat YYYY-MM-DD.');
  const d = selisih(asli.mulai, opsi.mulai);
  const mulai = opsi.mulai;
  const selesai = opsi.selesai ?? geser(asli.selesai, d);
  if (selesai < mulai) throw new Error(`Tanggal selesai (${selesai}) lebih awal dari mulai (${mulai}).`);
  const nama = (opsi.nama ?? '').trim() || asli.nama;
  if (p.kalender.some((g) => g.nama.trim().toLowerCase() === nama.toLowerCase() && g.mulai === mulai && g.selesai === selesai)) {
    throw new Error(`Kegiatan “${nama}” pada tanggal itu sudah ada.`);
  }

  const n = p.polaReguler.length;
  const geserHari = (((d % 7) + 7) % 7);
  const peringatan: string[] = [];
  const hariBaru = (h: number): number => (h + geserHari) % 7;
  const sah = (h: number): boolean => h < n;

  const g: Kegiatan = structuredClone(asli);
  g.id = idUnik('k');
  g.nama = nama;
  g.mulai = mulai;
  g.selesai = selesai;

  if (geserHari) {
    if (g.hariBerlaku?.length) {
      const baru = g.hariBerlaku.map(hariBaru);
      const luar = baru.filter((h) => !sah(h));
      if (luar.length) peringatan.push(`Hari berlaku ${luar.map((h) => NAMA_HARI[h]).join('/')} di luar hari kerja, tidak disalin.`);
      const tetap = [...new Set(baru.filter(sah))].sort((a, b) => a - b);
      if (tetap.length) g.hariBerlaku = tetap;
      else delete g.hariBerlaku;
    }
    for (const k of g.ruangKunci ?? []) if (k.hari?.length) k.hari = [...new Set(k.hari.map(hariBaru).filter(sah))].sort((a, b) => a - b);
    g.aturan = (g.aturan ?? []).filter((a) => {
      if (a.jenis !== 'guruTidakTersedia') return true;
      a.hari = hariBaru(a.hari);
      if (sah(a.hari)) return true;
      peringatan.push('Satu aturan "guru tidak tersedia" jatuh di luar hari kerja, tidak disalin.');
      return false;
    });
  }

  // id baru untuk semua isi yang punya id sendiri, supaya mengubah salinan tidak menyentuh aslinya
  for (const a of g.aturan ?? []) a.id = idUnik('a');
  if (g.aturan && !g.aturan.length) delete g.aturan;
  for (const a of g.akses ?? []) a.id = idUnik('ak');
  for (const k of g.ruangKunci ?? []) k.id = idUnik('kr');
  if (g.pengawas?.length) {
    g.pengawas = g.pengawas.map((x) => ({ ...x, id: idUnik('pw'), tanggal: geser(x.tanggal, d) }));
    const luar = g.pengawas.filter((x) => x.tanggal < mulai || x.tanggal > selesai).length;
    if (luar) peringatan.push(`${luar} tugas mengawas berada di luar rentang baru.`);
  }

  // versi jadwal sendiri: slot dan beban khusus kegiatan disalin (id baru); beban induk tetap dipakai bersama
  if (asli.versiId) {
    const v = p.versi.find((x) => x.id === asli.versiId);
    if (v && v.jenis !== 'reguler') {
      const versiId = idUnik('v');
      const petaBeban = new Map<string, string>();
      for (const b of p.beban.filter((x) => x.versiId === v.id)) {
        const baru = `${b.id}~${versiId}`;
        petaBeban.set(b.id, baru);
        p.beban.push({ ...structuredClone(b), id: baru, versiId });
      }
      let dibuang = 0;
      const slots = v.slots.flatMap((s) => {
        const hari = geserHari ? hariBaru(s.hari) : s.hari;
        if (!sah(hari)) {
          dibuang++;
          return [];
        }
        return [{ ...structuredClone(s), id: idUnik('s'), hari, bebanId: petaBeban.get(s.bebanId) ?? s.bebanId }];
      });
      if (dibuang) peringatan.push(`${dibuang} slot jadwal khusus jatuh di luar hari kerja, tidak disalin.`);
      const kantong = (v.kantong ?? []).map((x) => ({ ...structuredClone(x), id: idUnik('kt'), bebanId: petaBeban.get(x.bebanId) ?? x.bebanId }));
      p.versi.push({ id: versiId, nama, jenis: 'varian', slots, ...(kantong.length ? { kantong } : {}) });
      g.versiId = versiId;
    }
  }

  if (!g.agenda && g.jenis !== 'libur' && geserHari && g.versiId) {
    peringatan.push(`Nama hari berubah (${namaHari(asli.mulai)} → ${namaHari(mulai)}): jadwal khusus ikut dipindah ke hari baru. Bila skema jam hari baru lebih pendek, periksa grid kegiatan itu.`);
  }
  if (!g.semesterId) {
    const lama = semesterPada(p, asli.mulai);
    const baru = semesterPada(p, mulai);
    if (lama && baru && lama.id !== baru.id) peringatan.push('Tanggal baru berada di semester lain; beban dan jadwal induk yang dipakai ikut semester itu.');
    if (!baru) peringatan.push('Tanggal baru berada di luar semester mana pun, jadwalnya tidak akan tampil.');
  }
  p.kalender.push(g);
  return { kegiatan: g, peringatan };
}
