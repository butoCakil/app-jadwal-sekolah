// Menguraikan SEMUA pembatas ruang sebuah beban pada satu periode, supaya tidak ada aturan tersembunyi.
// Hanya membaca data; satu baris per sumber pembatas beserta cara mengubahnya.

import type { Aturan, Beban, Kegiatan, Proyek, Semester } from './tipe';
import { aturanEfektif, aturanPerKelas, rombelAturan } from './aturanKegiatan';
import { abaikanPrioritasEfektif, ruangKelasEfektif } from './ruangKelas';
import { JENIS_RUANG_BAWAAN } from '../mesin/penempatan';
import { NAMA_STATUS, aturanGuru, aturanMapel, kompilasiAkses, larangMapel, selesaikanAkses, selesaikanAksesGuru } from './akses';

export interface Pembatas {
  /** jenis sumber */
  sumber: 'prioritas' | 'bebanLarang' | 'aturanJurusan' | 'aturanKelas' | 'daftarPutih' | 'jenisMapel' | 'ruangTetap' | 'akses';
  /** penjelasan singkat */
  teks: string;
  /** kode ruang yang terkait (boleh/terlarang menurut jenis sumber) */
  ruang: string[];
  /** id aturan (bila bisa dihapus/diubah dari tab Aturan) */
  aturanId?: string;
  /** dari mana aturan itu: Master Data, kegiatan, penyesuaian tab Ruang */
  asal?: string;
}

export function uraiPembatas(p: Proyek, g: Kegiatan | undefined, sem: Semester | undefined, b: Beban): Pembatas[] {
  const kode = (ids: string[]) => ids.map((id) => p.master.ruang.find((r) => r.id === id)?.kode ?? '?');
  const hasil: Pembatas[] = [];
  const rombel = p.master.rombel.find((r) => r.id === b.rombelId);
  const mapel = p.master.mapel.find((m) => m.id === b.mapelId);
  const rk = ruangKelasEfektif(sem, g, p);
  const rumah = rk.peta[b.rombelId];
  if (rumah) hasil.push({ sumber: 'ruangTetap', teks: rk.mutlak ? 'Ruang tetap kelas (mengalahkan ruang prioritas)' : 'Ruang tetap kelas (kecuali mapel terikat ruang)', ruang: kode([rumah]) });
  // Akses ruang (Master, induk, kegiatan): status tiap ruang bagi kelas ini, dan aturan khusus guru
  const ak = selesaikanAkses(p, sem, g);
  const lapisDari = (id: string): string => (g?.akses?.some((a) => a.id === id) ? `kegiatan ${g.nama}`.trim() : sem?.akses?.some((a) => a.id === id) ? 'induk semester' : 'Master Data > Akses ruang');
  const perStatus = new Map<string, { ruang: string[]; asal: Set<string> }>();
  for (const [u, st] of ak.sel.get(b.rombelId) ?? []) {
    const e = perStatus.get(st) ?? { ruang: [], asal: new Set<string>() };
    e.ruang.push(u);
    const id = ak.asal.get(b.rombelId)?.get(u);
    if (id) e.asal.add(lapisDari(id));
    perStatus.set(st, e);
  }
  const KET_AKSES: Record<string, string> = { utama: 'ruang tetap kelas, dipakai lebih dulu', boleh: 'boleh dipakai; mengalahkan daftar putih dan larangan lama', cadangan: 'pilihan terakhir bila ruang lain penuh', tidak: 'tidak boleh dipakai' };
  for (const st of ['utama', 'boleh', 'cadangan', 'tidak'] as const) {
    const e = perStatus.get(st);
    if (e) hasil.push({ sumber: 'akses', teks: `Akses ruang: ${NAMA_STATUS[st]} (${KET_AKSES[st]})`, ruang: kode(e.ruang), asal: [...e.asal].join(', ') });
  }
  const guruMap = selesaikanAksesGuru(p, sem, g);
  for (const gid of new Set([b.guruId, ...b.timGuruIds])) {
    const m = guruMap.get(`${gid}|${b.rombelId}`);
    if (!m) continue;
    const gk = p.master.guru.find((x) => x.id === gid)?.kode ?? '?';
    for (const st of ['boleh', 'tidak'] as const) {
      const ids = [...m].filter(([, x]) => x === st).map(([u]) => u);
      if (ids.length) hasil.push({ sumber: 'akses', teks: `Akses ruang, aturan guru ${gk}: ${NAMA_STATUS[st]}`, ruang: kode(ids), asal: 'tab Ruang > Akses ruang' });
    }
  }
  const prioAkses = kompilasiAkses(p, sem, g).prioritas[b.id];
  if (!b.ruangPrioritas.length && prioAkses?.length) {
    const lepasA = abaikanPrioritasEfektif(sem, g);
    hasil.push({ sumber: 'akses', teks: lepasA ? 'Akses ruang, aturan mapel (DIABAIKAN: sakelar periode aktif)' : 'Akses ruang, aturan mapel: ruang prioritas berurutan', ruang: kode(prioAkses), asal: 'tab Ruang > Akses ruang' });
  }
  const larangM = larangMapel(p, sem, g).filter((x) => x.bebanIds?.includes(b.id)).flatMap((x) => x.ruangIds);
  if (larangM.length) hasil.push({ sumber: 'akses', teks: 'Akses ruang, aturan mapel: tidak boleh dipakai mapel ini', ruang: kode(larangM), asal: 'tab Ruang > Akses ruang' });
  if (b.ruangPrioritas.length) {
    const lepas = abaikanPrioritasEfektif(sem, g);
    hasil.push({ sumber: 'prioritas', teks: lepas ? 'Ruang prioritas beban (DIABAIKAN: sakelar periode aktif)' : 'Ruang prioritas beban: hanya ruang ini yang dipilih (berurutan)', ruang: kode(b.ruangPrioritas) });
  }
  if (b.ruangTerlarang.length) hasil.push({ sumber: 'bebanLarang', teks: 'Ruang terlarang khusus beban ini', ruang: kode(b.ruangTerlarang) });
  const efektif: Aturan[] = aturanEfektif(p, g, sem);
  const khusus = new Set((g?.aturan ?? []).map((a) => a.id));
  const global = new Set(p.aturan.map((a) => a.id));
  for (const a of efektif) {
    if (a.jenis !== 'ruangTerlarang' || !a.ruangIds.length) continue;
    const kena = rombelAturan(a).includes(b.rombelId) || (a.jurusan && rombel && a.jurusan === rombel.jurusan);
    if (!kena) continue;
    const asal = khusus.has(a.id) ? `kegiatan ${g?.nama ?? ''}`.trim() : global.has(a.id) ? 'Master Data > Aturan' : 'penyesuaian tab Ruang';
    hasil.push({ sumber: aturanPerKelas(a) ? 'aturanKelas' : 'aturanJurusan', teks: `Ruang terlarang ${aturanPerKelas(a) ? 'untuk kelas ini' : `untuk jurusan ${a.jurusan}`}`, ruang: kode(a.ruangIds), aturanId: global.has(a.id) || khusus.has(a.id) ? a.id : undefined, asal });
  }
  if (rombel?.ruangIds?.length) hasil.push({ sumber: 'daftarPutih', teks: 'Daftar putih ruang kelas (Master Data > Kelas): hanya ruang ini', ruang: kode(rombel.ruangIds) });
  if (mapel?.ruangIds?.length) hasil.push({ sumber: 'daftarPutih', teks: 'Daftar putih ruang mapel (Master Data > Mapel): hanya ruang ini', ruang: kode(mapel.ruangIds) });
  for (const a of efektif) {
    if (a.jenis === 'guruRuang' && a.ruangIds.length && [b.guruId, ...b.timGuruIds].includes(a.guruId)) {
      hasil.push({ sumber: 'daftarPutih', teks: 'Aturan guru–ruang: guru ini hanya boleh di ruang ini', ruang: kode(a.ruangIds), aturanId: a.id, asal: khusus.has(a.id) ? `kegiatan ${g?.nama ?? ''}`.trim() : 'Master Data > Aturan' });
    }
  }
  const urut = mapel?.jenisRuang?.length ? mapel.jenisRuang : JENIS_RUANG_BAWAAN;
  hasil.push({ sumber: 'jenisMapel', teks: `Jenis ruang mapel (berurutan): ${urut.join(' › ')}`, ruang: [] });
  return hasil;
}

// ------------------------------------------------------------------ inventaris

export interface BarisInventaris {
  nama: string;
  /** jumlah yang aktif pada konteks ini (0 = tidak ada) */
  jumlah: number;
  /** keterangan hasil: apa saja yang dihitung */
  rinci: string;
  /** cara melihat dan mengubahnya di menu */
  cara: string;
}

/**
 * Daftar SEMUA mekanisme yang memengaruhi ruang pada periode ini, berapa banyak yang terisi, dan menu untuk mengubahnya.
 * `sem`/`g` kosong = ringkasan data dasar (Master). Hanya membaca data.
 */
export function inventarisAturanRuang(p: Proyek, sem: Semester | undefined, g: Kegiatan | undefined): BarisInventaris[] {
  const bar: BarisInventaris[] = [];
  const t = g ?? sem;
  const hitungAkses = (l?: { akses?: unknown[] }) => l?.akses?.length ?? 0;
  const aksesGuru = [p.akses, sem?.akses, g?.akses].reduce((n, l) => n + (l ?? []).filter(aturanGuru).length, 0);
  const aksesMapel = [p.akses, sem?.akses, g?.akses].reduce((n, l) => n + (l ?? []).filter(aturanMapel).length, 0);
  const aksesJml = hitungAkses(p) + hitungAkses(sem) + hitungAkses(g);
  bar.push({ nama: 'Akses ruang (utama, boleh, cadangan, tidak boleh)', jumlah: aksesJml, rinci: `${hitungAkses(p)} di Master, ${hitungAkses(sem)} di semester, ${hitungAkses(g)} di kegiatan; ${aksesGuru} aturan guru dan ${aksesMapel} aturan mapel (ruang prioritas atau terlarang per mapel) di antaranya. Satu-satunya cara mengatur siapa memakai ruang apa; baris "cara lama" di bawah hanya untuk data yang belum dipindah.`, cara: 'Master Data > Akses ruang (dasar semua periode); tab Ruang > kartu Akses ruang (periode ini); tab Beban > ⚙ (ruang prioritas/terlarang satu beban, disimpan sebagai aturan mapel).' });
  const rk = ruangKelasEfektif(sem, g, p);
  const nRk = Object.values(rk.peta).filter(Boolean).length;
  const nRkLama = Object.values({ ...(sem?.ruangKelas ?? {}), ...(g?.ruangKelas ?? {}) }).filter(Boolean).length;
  bar.push({ nama: 'Ruang tetap kelas (Utama)', jumlah: nRk, rinci: `Dari aturan Akses ruang berstatus Utama${nRkLama ? `; ${nRkLama} masih isian cara lama` : ''}. Sakelar "Ruang Utama mengalahkan ruang prioritas mapel" ada di kartu Akses ruang.`, cara: 'Tab Ruang > Akses ruang (status Utama, satu kelas satu ruang).' });
  bar.push({ nama: 'Daftar putih ruang per kelas', jumlah: p.master.rombel.filter((r) => r.ruangIds?.length).length, rinci: 'Kelas hanya boleh memakai ruang yang dicentang (data awal dari aSc). Akses Boleh mengalahkannya.', cara: 'Cara lama, tidak bisa ditambah lagi: pindahkan lewat Master Data > Akses ruang > Pindahkan pengaturan lama.' });
  bar.push({ nama: 'Daftar putih ruang per mapel', jumlah: p.master.mapel.filter((m) => m.ruangIds?.length).length, rinci: 'Mapel hanya boleh memakai ruang yang dicentang.', cara: 'Cara lama, tidak bisa ditambah lagi: pindahkan lewat Master Data > Akses ruang > Pindahkan pengaturan lama.' });
  const aturanSemua = aturanEfektif(p, g, sem);
  const nGuruRuang = aturanSemua.filter((a) => a.jenis === 'guruRuang').length;
  const nLarang = aturanSemua.filter((a) => a.jenis === 'ruangTerlarang').length;
  bar.push({ nama: 'Aturan guru hanya boleh di ruang tertentu (cara lama)', jumlah: nGuruRuang, rinci: 'Padanannya kini aturan guru di Akses ruang.', cara: 'Cara lama, tidak bisa ditambah lagi: pindahkan lewat Master Data > Akses ruang > Pindahkan pengaturan lama.' });
  bar.push({ nama: 'Aturan ruang terlarang per jurusan atau kelas (cara lama)', jumlah: nLarang, rinci: 'Termasuk hasil kompilasi Akses ruang berstatus Tidak boleh dan penyesuaian jurusan × ruang lama.', cara: 'Akses ruang status Tidak boleh. Yang lama: Cara lama, tidak bisa ditambah lagi: pindahkan lewat Master Data > Akses ruang > Pindahkan pengaturan lama.' });
  const nJur = Object.values(t?.jurusanRuang ?? {}).reduce((n, v) => n + Object.keys(v).length, 0);
  bar.push({ nama: 'Penyesuaian jurusan × ruang pada periode ini (cara lama)', jumlah: nJur, rinci: 'Padanannya kini aturan jurusan di Akses ruang periode ini.', cara: 'Cara lama, tidak bisa ditambah lagi: pindahkan lewat Master Data > Akses ruang > Pindahkan pengaturan lama.' });
  const beban = p.beban.filter((b) => !b.nonTatapMuka);
  bar.push({ nama: 'Ruang prioritas yang menempel pada beban (pengecualian lama per beban)', jumlah: beban.filter((b) => b.ruangPrioritas.length).length, rinci: `dari ${beban.length} beban; menang atas aturan mapel.${abaikanPrioritasEfektif(sem, g) ? ' Saat ini DIABAIKAN pada periode ini.' : ''}`, cara: 'Tab Ruang > Aturan ruang yang berlaku (Kosongkan ruang prioritas lama), atau Cara lama, tidak bisa ditambah lagi: pindahkan lewat Master Data > Akses ruang > Pindahkan pengaturan lama.' });
  bar.push({ nama: 'Ruang terlarang yang menempel pada beban (cara lama)', jumlah: beban.filter((b) => b.ruangTerlarang.length).length, rinci: '', cara: 'Cara lama, tidak bisa ditambah lagi: pindahkan lewat Master Data > Akses ruang > Pindahkan pengaturan lama.' });
  const nKunci = (t?.ruangKunci ?? []).length + (g?.ruangBuka?.length ?? 0);
  bar.push({ nama: 'Ruang tidak dipakai pelajaran (kunci/jendela) pada periode ini', jumlah: nKunci, rinci: 'Mis. ruang ujian atau bengkel yang dipesan kegiatan.', cara: 'Tab Ruang > daftar ruang (centang dan jendela hari/jam).' });
  bar.push({ nama: 'Jenis ruang per mapel (urutan teori, praktik, lab)', jumlah: p.master.mapel.filter((m) => m.jenisRuang?.length).length, rinci: `Mapel lain memakai bawaan: ${JENIS_RUANG_BAWAAN.join(' › ')}.`, cara: 'Master Data > Mapel, kolom "Jenis ruang (berurutan)".' });
  const tak = p.master.ruang.filter((r) => r.dijadwalkan === false || r.jenis === 'nonbelajar');
  bar.push({ nama: 'Ruang tidak ikut dipilih otomatis / bukan ruang belajar', jumlah: tak.length, rinci: tak.map((r) => r.kode).join(', '), cara: 'Master Data > Ruang: jenis "bukan ruang belajar" atau centang "Ikut dijadwalkan".' });
  const bersama = p.master.ruang.filter((r) => r.bersama);
  bar.push({ nama: 'Ruang dipakai bersama (tidak dihitung bentrok)', jumlah: bersama.length, rinci: bersama.map((r) => r.kode).join(', '), cara: 'Master Data > Ruang, kolom "Bersama".' });
  const pr = p.preferensiSusun ?? {};
  bar.push({ nama: 'Preferensi penyusun yang terkait ruang', jumlah: Object.keys(pr).filter((x) => x === 'ruangTetap' || x === 'gantiRuang').length, rinci: 'Bila kosong, bobot bawaan dipakai: satu kelas satu ruang seharian = Tinggi, ganti ruang = Sedang.', cara: 'Susun Otomatis > Kerapian yang diutamakan.' });
  return bar;
}

/** Perilaku tetap sistem (bukan data, tidak ada tombolnya) yang ikut menentukan ruang. */
export const PERILAKU_BAWAAN_RUANG: string[] = [
  'Ruang yang bertanda "dipakai bersama" boleh dipakai banyak kelas sekaligus.',
  'Mapel berjenis ruang lapangan tidak dipaksa ke ruang tetap kelas.',
  'Anggota kelompok paralel (mis. PA) selain yang pertama tidak dipaksa ke ruang tetap kelas.',
  'Ruang tetap (Utama) kelas lain dicadangkan: kelas yang bukan pemiliknya memakainya hanya sebagai pilihan terakhir, berbiaya.',
  'Ruang cadangan hanya dipakai bila ruang utama dan prioritas penuh (jadwal reguler: tahap kedua penyusun; kegiatan: langsung).',
  'Beban dengan ruang prioritas atau mapel tanpa jenis teori dianggap terikat ruang, sehingga mapel lain di hari itu diusahakan memakai ruang yang sama.',
];
