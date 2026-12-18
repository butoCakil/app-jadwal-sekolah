import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { rencanakan, uraiInstruksi } from '../src/ai/instruksi';
import { cariGuru, namaInti } from '../src/ai/masterAi';

const p0 = proyekSekolah('tahun');
const ktx = { semesterId: p0.semesters?.[0]?.id ?? p0.periodeAktifId };
const g1 = p0.master.guru[0]!;
const g2 = p0.master.guru[1]!;
const r1 = p0.master.rombel[0]!;
const r2 = p0.master.rombel[1]!;

const jalan = (mentah: unknown[]) => {
  const u = uraiInstruksi(mentah);
  expect(u.galat).toEqual([]);
  return rencanakan(p0, ktx, u.instruksi);
};

describe('AI: data master (wali kelas, guru wali, dll.)', () => {
  it('nama guru bergelar dicocokkan dengan kode atau nama tanpa gelar', () => {
    expect(namaInti('Puji Hartini, ST., M.Pd.')).toBe('puji hartini');
    expect(cariGuru(p0, g1.kode).guru?.id).toBe(g1.id);
    expect(cariGuru(p0, `${g1.nama.split(',')[0]}, S.Pd`).guru?.id).toBe(g1.id);
    expect(cariGuru(p0, 'Tidak Ada Orangnya').galat).toMatch(/tidak ditemukan/);
  });

  it('waliKelas lewat pasangan kelas → guru (kode atau nama), pratinjau tidak mengubah data asli', () => {
    const awal = JSON.stringify(p0);
    const h = jalan([{ op: 'waliKelas', pasangan: { [r1.kode]: g1.kode, [r2.kode]: g2.nama } }]);
    expect(h.ok).toBe(true);
    expect(h.proyek?.master.rombel[0]?.waliKelasId).toBe(g1.id);
    expect(h.proyek?.master.rombel[1]?.waliKelasId).toBe(g2.id);
    expect(h.perubahan).toHaveLength(2);
    expect(JSON.stringify(p0)).toBe(awal);
  });

  it('guruWali: ganti, tambah, hapus; seluruh instruksi gagal bila ada kode yang salah', () => {
    const h = jalan([{ op: 'guruWali', rombel: [r1.kode], ganti: [g1.kode, g2.kode] }, { op: 'guruWali', rombel: [r1.kode], hapus: [g1.kode] }, { op: 'guruWali', rombel: [r2.kode], tambah: [g1.kode] }]);
    expect(h.proyek?.master.rombel[0]?.guruWaliIds).toEqual([g2.id]);
    expect(h.proyek?.master.rombel[1]?.guruWaliIds).toEqual([g1.id]);
    const salah = jalan([{ op: 'waliKelas', rombel: ['KELAS GAIB'], guru: g1.kode }]);
    expect(salah.ok).toBe(false);
    expect(salah.galat.join()).toMatch(/kelas "KELAS GAIB" tidak ada/);
  });

  it('mapelDiampu, ubahMapel, ubahRuang, tambahGuru, ubahGuru', () => {
    const m = p0.master.mapel[0]!;
    const ru = p0.master.ruang[0]!;
    const h = jalan([
      { op: 'mapelDiampu', guru: g1.kode, ganti: [m.kode] },
      { op: 'ubahMapel', mapel: [m.kode], kategori: 'Kategori Uji' },
      { op: 'ubahRuang', ruang: [ru.kode], bersama: true, dijadwalkan: false },
      { op: 'tambahGuru', nama: 'Guru Baru Uji, S.Pd', mapel: [m.kode] },
      { op: 'ubahGuru', guru: g2.kode, nama: 'Nama Ganti' },
    ]);
    expect(h.ok).toBe(true);
    const p = h.proyek!;
    expect(p.master.guru.find((g) => g.id === g1.id)?.mapelIds).toEqual([m.id]);
    expect(p.master.mapel.find((x) => x.id === m.id)?.kategori).toBe('Kategori Uji');
    expect(p.master.ruang.find((x) => x.id === ru.id)).toMatchObject({ bersama: true, dijadwalkan: false });
    expect(p.master.guru.at(-1)?.nama).toBe('Guru Baru Uji, S.Pd');
    expect(p.master.guru.find((g) => g.id === g2.id)?.nama).toBe('Nama Ganti');
  });

  it('bentuk yang salah ditolak saat penguraian', () => {
    expect(uraiInstruksi([{ op: 'waliKelas' }]).galat.join()).toMatch(/isi pasangan atau rombel/);
    expect(uraiInstruksi([{ op: 'waliKelas', pasangan: { 'X AT 1': ['A', 'B'] } }]).galat.join()).toMatch(/satu guru saja/);
    expect(uraiInstruksi([{ op: 'ubahRuang', ruang: ['B3'], jenis: 'gudang' }]).galat.join()).toMatch(/jenis harus/);
  });
});

import { bersihkanPenolakan } from '../src/ai/sesi';
describe('AI: riwayat berisi penolakan lama', () => {
  it('penolakan tanpa instruksi diganti ringkasan netral, jawaban berinstruksi tetap', () => {
    const r = bersihkanPenolakan([
      { peran: 'user', teks: 'tambah wali kelas' },
      { peran: 'model', teks: '{"jawaban":"belum didukung","instruksi":[],"tidakBisa":["wali kelas belum didukung"]}' },
      { peran: 'user', teks: 'ubah jp' },
      { peran: 'model', teks: '{"jawaban":"ok","instruksi":[{"op":"hapusBeban","sasaran":{"mapel":["PRE"]}}]}' },
    ]);
    expect(r.ditolakLama).toBe(true);
    expect(r.riwayat[1]?.teks).not.toContain('belum didukung"');
    expect(r.riwayat[1]?.teks).toContain('instruksi');
    expect(r.riwayat[3]?.teks).toContain('hapusBeban');
    expect(bersihkanPenolakan([{ peran: 'user', teks: 'a' }]).ditolakLama).toBe(false);
  });
});

import { teksUntukSalin } from '../src/ui/ai';
describe('Asisten: teks untuk tombol salin', () => {
  it('memuat jawaban, pertanyaan, dan catatan belum bisa', () => {
    const t = teksUntukSalin({ id: 1, peran: 'ai', teks: 'Jawaban', galat: [], pertanyaan: 'Kelas mana?', tidakBisa: ['A', 'B'] } as never);
    expect(t).toBe('Jawaban\nAsisten bertanya: Kelas mana?\nBelum bisa:\n- A\n- B');
    expect(teksUntukSalin({ id: 2, peran: 'admin', teks: 'Halo', galat: [] } as never)).toBe('Halo');
  });
});
