import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { rencanakan, uraiInstruksi, type KonteksInstruksi } from '../src/ai/instruksi';
import { bebanInduk, daftarSemester, versiSemester } from '../src/model/simpul';
import { daftarPola, jumlahHariKerja } from '../src/model/kalender';
import { kapasitasKbm } from '../src/model/skema';
import { identitasEfektif, SEKOLAH_BAWAAN } from '../src/model/identitas';
import { kategoriMapel } from '../src/model/kategoriMapel';
import { INSTRUKSI_SISTEM, ringkasData } from '../src/ai/prompt';
import { namaOp } from '../src/ui/aiKartu';
import type { Proyek } from '../src/model/tipe';

const p0 = proyekSekolah('tahun');
const semA = daftarSemester(p0)[0]!;
const semB = daftarSemester(p0)[1]!;
const ktx: KonteksInstruksi = { semesterId: semA.id };

const jalan = (mentah: unknown[], k: KonteksInstruksi = ktx, p: Proyek = p0) => {
  const u = uraiInstruksi(mentah);
  expect(u.galat).toEqual([]);
  return rencanakan(p, k, u.instruksi);
};
const galatUrai = (mentah: unknown[]) => uraiInstruksi(mentah).galat.join(' | ');

describe('AI gelombang B: semester', () => {
  it('tambah semester dengan salinan beban, lalu ubah nama, tanggal, kelas tidak aktif, dan alasan per tingkat', () => {
    const h = jalan([
      { op: 'tambahSemester', nama: 'Gasal 2027/2028', mulai: '2027-07-12', selesai: '2027-12-17', salinBebanDari: semB.id },
      { op: 'ubahSemester', semester: 'Gasal 2027/2028', tidakAktif: { tingkat: ['XI'] }, alasanTingkat: { XI: { kode: 'PKL', nama: 'Praktik Kerja Lapangan' } } },
    ]);
    expect(h.galat).toEqual([]);
    const p = h.proyek!;
    const baru = daftarSemester(p).find((s) => s.nama === 'Gasal 2027/2028')!;
    expect(baru).toMatchObject({ mulai: '2027-07-12', selesai: '2027-12-17' });
    expect(versiSemester(p, baru)?.slots).toEqual([]);
    expect(bebanInduk(p, baru).length).toBe(bebanInduk(p0, semB).length);
    const kelasXI = p.master.rombel.filter((r) => r.tingkat === 'XI').map((r) => r.id).sort();
    expect([...baru.rombelTidakAktif].sort()).toEqual(kelasXI);
    expect(baru.keteranganTingkat).toEqual({ XI: { kode: 'PKL', nama: 'Praktik Kerja Lapangan' } });
    // data asal tidak tersentuh
    expect(daftarSemester(p0)).toHaveLength(2);
  });

  it('nama semester kembar dan tanggal terbalik ditolak', () => {
    expect(jalan([{ op: 'tambahSemester', nama: semA.nama, mulai: '2030-01-01', selesai: '2030-06-01' }]).ok).toBe(false);
    expect(jalan([{ op: 'ubahSemester', semester: semB.id, mulai: '2027-06-30', selesai: '2027-01-04' }]).ok).toBe(false);
  });

  it('hapus semester: semester sasaran chat ditolak, semester lain terhapus beserta jadwal dan bebannya', () => {
    const tolak = jalan([{ op: 'hapusSemester', semester: semA.id }]);
    expect(tolak.ok).toBe(false);
    const h = jalan([{ op: 'hapusSemester', semester: semB.nama }]);
    expect(h.galat).toEqual([]);
    const p = h.proyek!;
    expect(daftarSemester(p).map((s) => s.id)).toEqual([semA.id]);
    expect(p.versi.some((v) => v.id === semB.versiId)).toBe(false);
    expect(p.beban.some((b) => b.versiId === semB.versiId)).toBe(false);
  });

  it('salin beban hanya ke semester yang belum punya beban', () => {
    expect(bebanInduk(p0, semB).length).toBeGreaterThan(0);
    const h = jalan([{ op: 'salinBebanSemester', dari: semA.id, ke: semB.id }]);
    expect(h.ok).toBe(false);
    expect(h.galat.join()).toMatch(/samakanBeban/);
  });

  it('bidang alasanTingkat yang salah bentuk ditolak saat diurai', () => {
    expect(galatUrai([{ op: 'ubahSemester', semester: semB.id, alasanTingkat: { XIII: { kode: 'PKL' } } }])).toMatch(/tingkat alasan tidak dikenal/);
    expect(galatUrai([{ op: 'ubahSemester', semester: semB.id, alasanTingkat: { XI: { kode: 'PANJANGSEKALI' } } }])).toMatch(/lebih dari 6/);
  });
});

describe('AI gelombang B: skema jam, skema mingguan, hari kerja', () => {
  const skemaAwal = p0.skema[0]!;
  const tak = daftarPola(p0).find((x) => !x.default && !p0.kalender.some((g) => g.polaId === x.id))!;

  it('tambah skema jam dari baris, pasang di skema mingguan baru, lalu jadikan default', () => {
    const h = jalan([
      { op: 'tambahSkemaJam', nama: 'Skema Uji 3 Jam', jamMulai: '07:30', baris: [{ tipe: 'kbm', durasi: 40 }, { tipe: 'istirahat', kegiatan: 'Istirahat', durasi: 15 }, { tipe: 'kbm', durasi: 40 }, { tipe: 'kbm', durasi: 40 }] },
      { op: 'tambahSkemaMingguan', nama: 'Skema Uji Mingguan', salinDari: 'Skema reguler', hari: { "Jum'at": 'Skema Uji 3 Jam' } },
      { op: 'ubahSkemaMingguan', skemaMingguan: 'Skema Uji Mingguan', jadikanDefault: true },
    ]);
    expect(h.galat).toEqual([]);
    const p = h.proyek!;
    const s = p.skema.find((x) => x.nama === 'Skema Uji 3 Jam')!;
    expect(s.jamMulai).toBe('07:30');
    expect(kapasitasKbm(s)).toBe(3);
    const def = daftarPola(p).find((x) => x.default)!;
    expect(def.nama).toBe('Skema Uji Mingguan');
    expect(def.pola.at(-1)).toBe(s.id);
    expect(def.pola.slice(0, -1)).toEqual(p0.polaReguler.slice(0, -1));
    // default lama tetap ada sebagai skema mingguan biasa
    expect(daftarPola(p).some((x) => x.nama === 'Skema reguler' && !x.default)).toBe(true);
  });

  it('ubah skema jam: baris diganti, kapasitas berkurang diberi peringatan', () => {
    const h = jalan([{ op: 'ubahSkemaJam', skema: skemaAwal.id, baris: [{ tipe: 'kbm', durasi: 45 }, { tipe: 'kbm', durasi: 45 }] }]);
    expect(h.galat).toEqual([]);
    expect(kapasitasKbm(h.proyek!.skema.find((x) => x.id === skemaAwal.id)!)).toBe(2);
    expect(h.peringatan.join()).toMatch(/Tampungan/);
  });

  it('skema jam atau skema mingguan yang masih dipakai, dan skema mingguan default, tidak dihapus', () => {
    expect(jalan([{ op: 'hapusSkemaJam', skema: skemaAwal.id }]).galat.join()).toMatch(/masih dipakai/);
    expect(jalan([{ op: 'hapusSkemaMingguan', skemaMingguan: 'Skema reguler' }]).galat.join()).toMatch(/default/);
    const dipakai = p0.kalender.find((g) => g.polaId)!;
    expect(jalan([{ op: 'hapusSkemaMingguan', skemaMingguan: dipakai.polaId! }]).galat.join()).toMatch(/masih dipakai/);
    const h = jalan([{ op: 'hapusSkemaMingguan', skemaMingguan: tak.id }]);
    expect(h.galat).toEqual([]);
    expect(daftarPola(h.proyek!).some((x) => x.id === tak.id)).toBe(false);
  });

  it('skema mingguan dengan jumlah hari yang tidak sama dengan hari kerja ditolak', () => {
    const h = jalan([{ op: 'tambahSkemaMingguan', nama: 'Salah', hari: [skemaAwal.id, skemaAwal.id] }]);
    expect(h.ok).toBe(false);
    expect(h.galat.join()).toMatch(/hari kerja/);
  });

  it('hari kerja 6 lalu kembali 5; jumlah selain 5 atau 6 ditolak saat diurai', () => {
    const enam = jalan([{ op: 'hariKerja', jumlah: 6 }]);
    expect(enam.galat).toEqual([]);
    expect(jumlahHariKerja(enam.proyek!)).toBe(6);
    expect(daftarPola(enam.proyek!).every((x) => x.pola.length === 6)).toBe(true);
    const lima = jalan([{ op: 'hariKerja', jumlah: 5 }], ktx, enam.proyek!);
    expect(jumlahHariKerja(lima.proyek!)).toBe(5);
    expect(galatUrai([{ op: 'hariKerja', jumlah: 4 }])).toMatch(/5 atau 6/);
  });

  it('nama skema yang ambigu dilaporkan, tidak ditebak', () => {
    const h = jalan([{ op: 'hapusSkemaJam', skema: 'Jam/Hari' }]);
    expect(h.ok).toBe(false);
    expect(h.galat.join()).toMatch(/ambigu/);
  });
});

describe('AI gelombang B: kegiatan dan kosongkan jadwal', () => {
  const g = p0.kalender.find((x) => !x.agenda && x.jenis !== 'libur' && x.polaId)!;
  const agenda = p0.kalender.find((x) => x.agenda)!;

  it('ubahKegiatan: skema mingguan, keterangan publik, alasan per tingkat', () => {
    const lain = daftarPola(p0).find((x) => !x.default && x.id !== g.polaId)!;
    const h = jalan([{ op: 'ubahKegiatan', kegiatan: g.id, skemaMingguan: lain.nama, keteranganPublik: 'Siswa membawa kartu ujian.', alasanTingkat: { X: { kode: 'UJI', nama: 'Ujian' } } }]);
    expect(h.galat).toEqual([]);
    const k = h.proyek!.kalender.find((x) => x.id === g.id)!;
    expect(k.polaId).toBe(lain.id);
    expect(k.keteranganPublik).toBe('Siswa membawa kartu ujian.');
    expect(k.keteranganTingkat?.X).toEqual({ kode: 'UJI', nama: 'Ujian' });
    // kembali ke default dan hapus keterangan publik
    const h2 = jalan([{ op: 'ubahKegiatan', kegiatan: g.id, skemaMingguan: null, keteranganPublik: '' }], ktx, h.proyek!);
    expect(h2.galat).toEqual([]);
    const k2 = h2.proyek!.kalender.find((x) => x.id === g.id)!;
    expect(k2.polaId).toBeUndefined();
    expect(k2.keteranganPublik).toBeUndefined();
  });

  it('skema mingguan dan alasan tidak berlaku untuk agenda', () => {
    expect(jalan([{ op: 'ubahKegiatan', kegiatan: agenda.id, skemaMingguan: daftarPola(p0)[1]!.id }]).ok).toBe(false);
    expect(jalan([{ op: 'ubahKegiatan', kegiatan: agenda.id, keteranganPublik: 'Info' }]).ok).toBe(true);
  });

  it('kosongkanJadwal mengosongkan jadwal semester sasaran saja', () => {
    const v = versiSemester(p0, semA)!;
    const vb = versiSemester(p0, semB)!;
    const sebelumB = vb.slots.length;
    const h = jalan([{ op: 'kosongkanJadwal' }]);
    expect(h.ok).toBe(true);
    const p = h.proyek!;
    expect(p.versi.find((x) => x.id === v.id)!.slots).toHaveLength(0);
    expect(p.versi.find((x) => x.id === vb.id)!.slots).toHaveLength(sebelumB);
    expect(p.beban).toHaveLength(p0.beban.length);
    expect(v.slots.length).toBeGreaterThan(0);
    expect(h.perubahan.map((x) => x.teks).join()).toContain(`${v.slots.length} pertemuan dihapus`);
    // sudah kosong: hanya peringatan
    const h2 = jalan([{ op: 'kosongkanJadwal' }], ktx, p);
    expect(h2.perubahan).toEqual([]);
    expect(h2.peringatan.join()).toMatch(/sudah kosong/);
    expect(galatUrai([{ op: 'kosongkanJadwal', semua: true }])).toMatch(/bidang tidak dikenal/);
  });
});

describe('AI gelombang C: identitas dan akses ruang per kategori', () => {
  it('nama sekolah dan aplikasi diubah, lalu kembali ke bawaan', () => {
    const h = jalan([{ op: 'identitas', sekolah: 'SMK Uji', aplikasi: 'Jadwal Uji' }]);
    expect(h.galat).toEqual([]);
    expect(identitasEfektif(h.proyek!)).toMatchObject({ sekolah: 'SMK Uji', aplikasi: 'Jadwal Uji' });
    const h2 = jalan([{ op: 'identitas', sekolah: null, aplikasi: '' }], ktx, h.proyek!);
    expect(h2.proyek!.identitas).toBeUndefined();
    expect(identitasEfektif(h2.proyek!).sekolah).toBe(SEKOLAH_BAWAAN);
    expect(galatUrai([{ op: 'identitas', logo: 'x' }])).toMatch(/bidang tidak dikenal/);
    expect(galatUrai([{ op: 'identitas', sekolah: 'x'.repeat(81) }])).toMatch(/terlalu panjang/);
  });

  it('aksesRuang dengan kategori menulis aturan untuk setiap mapel berkategori itu yang punya beban', () => {
    const mapelBerbeban = p0.master.mapel.filter((m) => p0.beban.some((b) => b.mapelId === m.id));
    const kat = kategoriMapel(mapelBerbeban.find((m) => !['Normatif', 'Adaptif'].includes(kategoriMapel(m, p0.master.mapel)))!, p0.master.mapel);
    const target = mapelBerbeban.filter((m) => kategoriMapel(m, p0.master.mapel) === kat).map((m) => m.id).sort();
    const ruang = p0.master.ruang.find((r) => r.dijadwalkan !== false)!;
    const h = jalan([{ op: 'aksesRuang', kategori: [kat], ruang: [ruang.kode], status: 'tidak' }]);
    expect(h.galat).toEqual([]);
    const akses = daftarSemester(h.proyek!).find((s) => s.id === semA.id)!.akses ?? [];
    const kena = new Set(akses.filter((a) => a.status === 'tidak' && a.ruangIds.includes(ruang.id)).flatMap((a) => a.subjek.mapelIds ?? []));
    expect([...kena].filter((id) => target.includes(id)).sort()).toEqual(target);
    expect(h.perubahan.map((x) => x.teks).join()).toContain(`kategori ${kat}`);
    expect(jalan([{ op: 'aksesRuang', kategori: ['Kategori Tidak Ada'], ruang: [ruang.kode], status: 'tidak' }]).galat.join()).toMatch(/Kategori mapel tidak dikenal/);
  });
});

describe('AI gelombang B dan C: prompt dan label', () => {
  it('DATA memuat skema jam, skema mingguan, dan identitas; setiap operasi baru punya label', () => {
    const teks = `${INSTRUKSI_SISTEM}\n${ringkasData(p0, ktx)}`;
    expect(teks).toContain('SKEMA JAM (');
    expect(teks).toContain('SKEMA MINGGUAN (');
    expect(teks).toContain('IDENTITAS:');
    for (const op of ['kosongkanJadwal', 'tambahSemester', 'ubahSemester', 'hapusSemester', 'salinBebanSemester', 'tambahSkemaJam', 'ubahSkemaJam', 'hapusSkemaJam', 'tambahSkemaMingguan', 'ubahSkemaMingguan', 'hapusSkemaMingguan', 'hariKerja', 'identitas']) {
      expect(teks).toContain(`"op":"${op}"`);
      expect(namaOp({ op } as never)).toBeTruthy();
    }
  });

  it('prompt meminta model memeriksa ulang penolakan lama di riwayat', () => {
    expect(INSTRUKSI_SISTEM).toContain('periksa ulang daftar ini sebelum menjawab hal yang sama lagi');
  });
});
