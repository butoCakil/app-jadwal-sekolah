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
    expect(h.jawaban[0]!.hari![0]!.sesi[0]!.tanda).toBe('Mengajar');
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
    expect(JSON.stringify(ukk.jawaban[0])).toMatch(/UKK/);
    const libur = tanya(p, 'Libur bulan Desember', kini);
    expect(JSON.stringify(libur.jawaban[0])).toMatch(/Natal/);
    expect(libur.jawaban[0]!.tautan?.tab).toBe('kalender');
  });

  it('bahasa sehari-hari: pekan, hari apa saja, salah ketik, jam kosong', () => {
    const pekanIni = tanya(p, 'jadwal pak benny minggu ini', kini);
    expect(pekanIni.jawaban[0]!.judul).toMatch(/pekan 7 Des/);
    expect(pekanIni.jawaban[0]!.hari![0]!.nama).toBe('Senin 7 Des');
    expect(pekanIni.jawaban[0]!.baris[0]).toMatch(/Hari mengajar: .*Senin/);
    const harian = tanya(p, 'pak benny mengajar hari apa saja', kini);
    expect(harian.jawaban[0]!.baris[0]).toMatch(/JP dalam pekan ini\. Hari mengajar/);
    expect(tanya(p, 'jam mengajar pak benny', kini).jawaban[0]!.judul).toMatch(/pekan/);
    const salah = tanya(p, 'berapa JP pak benny megajar', kini);
    expect(salah.jawaban[0]!.baris[0]).toMatch(/\d+ JP dalam pekan ini/);
    const bebas = tanya(p, 'ruang B3 kosong kapan saja?', kini);
    expect(bebas.jawaban[0]!.judul).toMatch(/jam kosong · pekan/);
    expect(JSON.stringify(bebas.jawaban[0]!.hari)).toMatch(/jam \d/);
    // "minggu ini" bukan hari Minggu; "hari minggu" tetap hari Minggu
    expect(bacaWaktu(norm('minggu ini'), kini).pekan).toBe(true);
    expect(bacaWaktu(norm('hari minggu'), kini).tanggal).toBe('2026-12-13');
  });

  it('pertanyaan tak dikenal tidak menebak', () => {
    expect(tanya(p, 'xyz qwerty', kini).jawaban).toEqual([]);
    expect(tanya(p, '   ', kini).jawaban).toEqual([]);
  });
});

describe('tanya wali kelas dan pekan kosong', () => {
  const q = structuredClone(p);
  const r = q.master.rombel.find((x) => x.kode === 'XI TE 2')!;
  const g = q.master.guru[0]!;
  r.waliKelasId = g.id;
  q.master.guru.push({ id: 'g-wls', kode: 'WLS', nama: 'Wali kelas' });
  it('menjawab wali kelas, bukan jadwal pekan', () => {
    for (const t of ['Siapa walikelas kelas xi TE 2', 'wali kelas XI TE 2?']) {
      const h = tanya(q, t, kini);
      expect(h.jawaban[0]!.judul).toBe('Wali kelas XI TE 2');
      expect(h.jawaban[0]!.butir![0]).toEqual({ judul: g.nama, rinci: 'Wali kelas' });
    }
    expect(tanya(q, 'siapa saja wali kelas', kini).jawaban[0]!.butir).toHaveLength(q.master.rombel.length);
  });
  it('pekan tanpa jadwal: pertanyaan tanpa waktu menampilkan pekan berjadwal berikutnya', () => {
    const sebelum = { tanggal: '2026-07-04', menit: 600 };
    const h = tanya(q, 'jadwal X TE 1', sebelum);
    expect(h.jawaban[0]!.status).toBe('ada');
    expect(h.jawaban[0]!.baris[0]).toContain('pekan berjadwal berikutnya');
  });
});

it('tanggal tanpa tahun = yang terdekat dengan hari ini', () => {
  const k = { tanggal: '2026-12-26', menit: 600 };
  expect(bacaWaktu(norm('6 januari'), k).tanggal).toBe('2027-01-06');
  expect(bacaWaktu(norm('20 agustus'), k).tanggal).toBe('2026-08-20');
  expect(bacaWaktu(norm('libur bulan januari'), k).bulan).toBe('2027-01');
});
