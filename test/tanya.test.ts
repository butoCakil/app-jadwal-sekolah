import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { bacaWaktu, norm, tanya, type Kini } from '../src/publik/tanya';

const p = proyekSekolah('tahun');
// Senin 7 Des 2026 pukul 08.30 WIB: hari belajar normal
const kini: Kini = { tanggal: '2026-12-07', menit: 8 * 60 + 30 };

describe('tanya jadwal', () => {
  it('membaca waktu: hari ini, besok, hari bernama, jam ke-n, pukul', () => {
    expect(bacaWaktu(norm('jadwal besok'), kini).tanggal).toBe('2026-12-08');
    expect(bacaWaktu(norm('hari jumat'), kini).tanggal).toBe('2026-12-11');
    expect(bacaWaktu(norm('tanggal 15 desember 2026'), kini).tanggal).toBe('2026-12-15');
    expect(bacaWaktu(norm('guru kosong jam ke-3'), kini).jamKe).toBe(3);
    expect(bacaWaktu(norm('ruang G3 jam 08.00'), kini).menit).toBe(480);
    expect(bacaWaktu(norm('sekarang'), kini).menit).toBe(510);
  });

  it('jadwal kelas hari ini', () => {
    const h = tanya(p, 'Jadwal XI TE 2 hari ini', kini);
    expect(h.jawaban).toHaveLength(1);
    expect(h.jawaban[0]!.status).toBe('ada');
    expect(h.jawaban[0]!.tautan).toMatchObject({ tab: 'rombel', tanggal: '2026-12-07' });
    expect(h.jawaban[0]!.baris[0]).toMatch(/jam pelajaran/);
  });

  it('guru dikenali dari nama dan menjawab ada/kosong pada waktu tertentu', () => {
    const h = tanya(p, 'Apakah Pak Benny sekarang kosong?', kini);
    expect(h.jawaban[0]!.tautan?.tab).toBe('guru');
    expect(h.jawaban[0]!.status).toBe('ada');
    expect(h.jawaban[0]!.baris[0]).toMatch(/^Mengajar:/);
    const malam = tanya(p, 'Benny pukul 20.00', kini);
    expect(malam.jawaban[0]!.status).toBe('kosong');
  });

  it('kode guru huruf besar dikenali', () => {
    const h = tanya(p, 'jadwal BEN hari ini', kini);
    expect(h.jawaban[0]!.tautan?.tab).toBe('guru');
  });

  it('ruang pada waktu tertentu', () => {
    const h = tanya(p, 'Ruang G3 besok jam 08.00', kini);
    expect(h.jawaban[0]!.tautan).toMatchObject({ tab: 'ruang', tanggal: '2026-12-08' });
    expect(h.jawaban[0]!.judul).toContain('08.00');
  });

  it('daftar guru kosong pada jam ke-n', () => {
    const h = tanya(p, 'Guru yang kosong jam ke-3', kini);
    expect(h.jawaban[0]!.judul).toContain('jam ke-3');
    expect(h.jawaban[0]!.baris[0]).toMatch(/kosong, \d+ sedang dipakai/);
  });

  it('kegiatan dan libur dari kalender', () => {
    const ukk = tanya(p, 'Kapan UKK?', kini);
    expect(ukk.jawaban[0]!.baris.join(' ')).toMatch(/UKK/);
    const libur = tanya(p, 'Libur bulan Desember', kini);
    expect(libur.jawaban[0]!.baris.join(' ')).toMatch(/Natal/);
    expect(libur.jawaban[0]!.tautan?.tab).toBe('kalender');
  });

  it('pertanyaan tak dikenal tidak menebak', () => {
    expect(tanya(p, 'xyz qwerty', kini).jawaban).toEqual([]);
    expect(tanya(p, '   ', kini).jawaban).toEqual([]);
  });
});
