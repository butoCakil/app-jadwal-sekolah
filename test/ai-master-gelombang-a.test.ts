import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { bebanKonteks, rencanakan, uraiInstruksi } from '../src/ai/instruksi';
import { uraiKodeRombel } from '../src/ai/masterAi';

const p0 = proyekSekolah('tahun');
const ktx = { semesterId: p0.semesters?.[0]?.id ?? p0.periodeAktifId };

const jalan = (mentah: unknown[]) => {
  const u = uraiInstruksi(mentah);
  expect(u.galat).toEqual([]);
  return rencanakan(p0, ktx, u.instruksi);
};

describe('AI: tambah, ubah, hapus data master', () => {
  it('kode kelas diurai menjadi tingkat, jurusan, nomor', () => {
    expect(uraiKodeRombel('XI TE 2')).toEqual({ tingkat: 'XI', jurusan: 'TE', nomor: 2 });
    expect(uraiKodeRombel('xii dkv 10')).toEqual({ tingkat: 'XII', jurusan: 'dkv', nomor: 10 });
    expect(uraiKodeRombel('TE 2')).toBeNull();
  });

  it('kelas: tambah, ubah (kode ikut pola), hapus; kode kembar ditolak', () => {
    const h = jalan([
      { op: 'tambahRombel', kelas: ['X UJI 1', 'X UJI 2'], jpButuh: 40 },
      { op: 'ubahRombel', rombel: 'X UJI 2', tingkat: 'XI', nomor: 7 },
      { op: 'hapusRombel', rombel: ['X UJI 1'] },
    ]);
    expect(h.ok).toBe(true);
    const r = h.proyek!.master.rombel.filter((x) => x.jurusan === 'UJI');
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ kode: 'XI UJI 7', tingkat: 'XI', nomor: 7, jpButuh: 40 });
    const kembar = jalan([{ op: 'tambahRombel', kelas: [p0.master.rombel[0]!.kode] }]);
    expect(kembar.ok).toBe(false);
    expect(kembar.galat.join()).toMatch(/sudah ada/);
  });

  it('mapel: tambah sebagai elemen, ubah kode dan nama, hapus; kode baru langsung bisa dipakai instruksi berikutnya', () => {
    const induk = p0.master.mapel.find((m) => !m.induk)!;
    const r = p0.master.rombel[0]!;
    const g = p0.master.guru[0]!;
    const h = jalan([
      { op: 'tambahMapel', nama: 'Mapel Uji', kode: 'MUJ', induk: induk.kode, kategori: 'Uji' },
      { op: 'ubahMapel', mapel: ['MUJ'], kode: 'MUX', nama: 'Mapel Uji Dua' },
      { op: 'tambahBeban', rombel: [r.kode], mapel: 'MUX', guru: g.kode, jp: 2 },
    ]);
    expect(h.ok).toBe(true);
    const m = h.proyek!.master.mapel.find((x) => x.kode === 'MUX')!;
    expect(m).toMatchObject({ nama: 'Mapel Uji Dua', induk: induk.id, kategori: 'Uji' });
    expect(h.proyek!.beban.some((b) => b.mapelId === m.id && b.rombelId === r.id)).toBe(true);
    const hapus = jalan([{ op: 'tambahMapel', nama: 'Sementara', kode: 'SMT' }, { op: 'hapusMapel', mapel: ['SMT'] }]);
    expect(hapus.ok).toBe(true);
    expect(hapus.proyek!.master.mapel.some((x) => x.kode === 'SMT')).toBe(false);
  });

  it('ruang: tambah dengan kode otomatis, ubah kode dan nama, hapus', () => {
    const h = jalan([
      { op: 'tambahRuang', nama: 'Ruang Uji', jenis: 'lab' },
      { op: 'tambahRuang', nama: 'Ruang Uji Dua', kode: 'ZU2' },
      { op: 'ubahRuang', ruang: ['ZU2'], kode: 'ZU3', nama: 'Ruang Uji Tiga' },
    ]);
    expect(h.ok).toBe(true);
    const baru = h.proyek!.master.ruang.slice(-2);
    expect(baru[0]).toMatchObject({ nama: 'Ruang Uji', jenis: 'lab' });
    expect(p0.master.ruang.some((x) => x.kode === baru[0]!.kode)).toBe(false);
    expect(baru[1]).toMatchObject({ kode: 'ZU3', nama: 'Ruang Uji Tiga', jenis: 'teori' });
    const hapus = jalan([{ op: 'tambahRuang', nama: 'Hapus Saya', kode: 'ZZ9' }, { op: 'hapusRuang', ruang: ['ZZ9'] }]);
    expect(hapus.proyek!.master.ruang.some((x) => x.kode === 'ZZ9')).toBe(false);
  });

  it('guru: ubah kode, hapus guru yang tidak dipakai; kode tidak sah ditolak', () => {
    const g = p0.master.guru[0]!;
    const kodeBaru = ['QQ', 'QQQ', 'QXZ'].find((k) => !p0.master.guru.some((x) => x.kode === k))!;
    const h = jalan([{ op: 'ubahGuru', guru: g.kode, kode: kodeBaru }, { op: 'tambahGuru', nama: 'Guru Sementara', kode: 'ZZ' }, { op: 'hapusGuru', guru: ['ZZ'] }]);
    expect(h.ok).toBe(true);
    expect(h.proyek!.master.guru.find((x) => x.id === g.id)?.kode).toBe(kodeBaru);
    expect(h.proyek!.master.guru.some((x) => x.kode === 'ZZ')).toBe(false);
    const salah = jalan([{ op: 'ubahGuru', guru: g.kode, kode: 'AB1' }]);
    expect(salah.ok).toBe(false);
    expect(salah.galat.join()).toMatch(/1–3 huruf/);
  });

  it('data yang masih dipakai tidak dihapus, dan seluruh usulan batal', () => {
    const b = p0.beban[0]!;
    const g = p0.master.guru.find((x) => x.id === b.guruId)!;
    const m = p0.master.mapel.find((x) => x.id === b.mapelId)!;
    const r = p0.master.rombel.find((x) => x.id === b.rombelId)!;
    for (const [op, bidang, kode] of [['hapusGuru', 'guru', g.kode], ['hapusMapel', 'mapel', m.kode], ['hapusRombel', 'rombel', r.kode]] as const) {
      const h = jalan([{ op, [bidang]: [kode] }]);
      expect(h.ok).toBe(false);
      expect(h.galat.join()).toMatch(/masih dipakai/);
    }
  });

  it('penguraian menolak bentuk yang salah', () => {
    expect(uraiInstruksi([{ op: 'tambahRombel', kelas: ['TE 5'] }]).galat.join()).toMatch(/tingkat jurusan nomor/);
    expect(uraiInstruksi([{ op: 'ubahMapel', mapel: ['A', 'B'], kode: 'C' }]).galat.join()).toMatch(/satu mapel/);
    expect(uraiInstruksi([{ op: 'ubahRuang', ruang: ['A', 'B'], nama: 'C' }]).galat.join()).toMatch(/satu ruang/);
    expect(uraiInstruksi([{ op: 'ubahGuru', guru: 'ABC' }]).galat.join()).toMatch(/nama baru dan\/atau kode baru/);
    expect(uraiInstruksi([{ op: 'ubahRombel', rombel: 'X TE 1', tingkat: 'XIII' }]).galat.join()).toMatch(/X, XI, atau XII/);
    expect(uraiInstruksi([{ op: 'hapusRuang', ruang: [] }]).galat.join()).toMatch(/minimal satu/);
  });
});

describe('AI: ubah beban dan hapus aturan guru tidak tersedia', () => {
  const daftar = bebanKonteks(p0, ktx).filter((b) => !b.paralel);
  const b = daftar.find((x) => x.jp >= 2 && daftar.filter((y) => y.rombelId === x.rombelId && y.mapelId === x.mapelId).length === 1)!;
  const r = p0.master.rombel.find((x) => x.id === b.rombelId)!;
  const m = p0.master.mapel.find((x) => x.id === b.mapelId)!;
  const lain = p0.master.guru.filter((x) => x.id !== b.guruId && !b.timGuruIds.includes(x.id));
  const gBaru = lain[0]!;
  const gTim = lain[1]!;
  const sasaran = { rombel: [r.kode], mapel: [m.kode] };
  const cari = (p: typeof p0) => bebanKonteks(p, ktx).find((x) => x.rombelId === b.rombelId && x.mapelId === b.mapelId)!;

  it('ganti guru, tim, paralel, dan pola dalam satu instruksi', () => {
    const pola = b.jp === 2 ? [1, 1] : [2, b.jp - 2];
    const h = jalan([{ op: 'ubahBeban', sasaran, guru: gBaru.kode, timTambah: [gTim.kode], paralel: 'PX', pola }]);
    expect(h.ok).toBe(true);
    const x = cari(h.proyek!);
    expect(x.guruId).toBe(gBaru.id);
    expect(x.timGuruIds).toContain(gTim.id);
    expect(x.paralel).toBe('PX');
    expect(x.pola).toEqual(pola);
    expect(h.perubahan[0]?.jenis).toBe('ubah');
  });

  it('guru utama tidak masuk tim; timGanti kosong melepas tim', () => {
    const h = jalan([{ op: 'ubahBeban', sasaran, timGanti: [gTim.kode] }, { op: 'ubahBeban', sasaran, guru: gTim.kode }]);
    const x = cari(h.proyek!);
    expect(x.guruId).toBe(gTim.id);
    expect(x.timGuruIds).not.toContain(gTim.id);
    const kosong = jalan([{ op: 'ubahBeban', sasaran, timGanti: [gTim.kode] }, { op: 'ubahBeban', sasaran, timGanti: [] }]);
    expect(cari(kosong.proyek!).timGuruIds).toEqual([]);
  });

  it('pola yang jumlahnya tidak sama dengan JP ditolak', () => {
    const h = jalan([{ op: 'ubahBeban', sasaran, pola: [b.jp + 1] }]);
    expect(h.ok).toBe(false);
    expect(h.galat.join()).toMatch(/tidak sama dengan/);
  });

  it('hapusGuruTidakTersedia: per jam, per hari, dan aturan sehari penuh', () => {
    const g = p0.master.guru[0]!;
    const sebagian = jalan([
      { op: 'guruTidakTersedia', guru: g.kode, hari: ['Senin'], jam: [1, 2, 3] },
      { op: 'hapusGuruTidakTersedia', guru: g.kode, hari: ['Senin'], jam: [1, 2] },
    ]);
    expect(sebagian.ok).toBe(true);
    const sisa = sebagian.proyek!.aturan.filter((a) => a.jenis === 'guruTidakTersedia' && a.guruId === g.id);
    expect(sisa).toHaveLength(1);
    expect(sisa[0]).toMatchObject({ hari: 0, jam: [3] });
    const semua = jalan([
      { op: 'guruTidakTersedia', guru: g.kode, hari: ['Senin', 'Selasa'] },
      { op: 'hapusGuruTidakTersedia', guru: g.kode },
    ]);
    expect(semua.proyek!.aturan.some((a) => a.jenis === 'guruTidakTersedia' && a.guruId === g.id)).toBe(false);
    const penuh = jalan([{ op: 'guruTidakTersedia', guru: g.kode, hari: ['Rabu'] }, { op: 'hapusGuruTidakTersedia', guru: g.kode, hari: ['Rabu'], jam: [1] }]);
    expect(penuh.ok).toBe(false);
    expect(penuh.galat.join()).toMatch(/sehari penuh/);
    const tidakAda = jalan([{ op: 'hapusGuruTidakTersedia', guru: g.kode }]);
    expect(tidakAda.ok).toBe(false);
  });

  it('penguraian ubahBeban dan hapusGuruTidakTersedia', () => {
    expect(uraiInstruksi([{ op: 'ubahBeban', sasaran }]).galat.join()).toMatch(/minimal satu/);
    expect(uraiInstruksi([{ op: 'ubahBeban', sasaran, timGanti: ['A'], timTambah: ['B'] }]).galat.join()).toMatch(/tidak bisa digabung/);
    expect(uraiInstruksi([{ op: 'hapusGuruTidakTersedia', guru: 'ABC', jam: [1] }]).galat.join()).toMatch(/bersama hari/);
    expect(uraiInstruksi([{ op: 'ubahBeban', sasaran, guru: 'ABC', periode: 'semua' }]).galat).toEqual([]);
  });
});
