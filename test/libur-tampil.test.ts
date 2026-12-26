import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { daftarEntitasP, jadwalHariP, jadwalHariTampil, jadwalPekanP, jadwalReguler, matriksTampil, tanpaLibur } from '../src/publik/tampil';
import { pekanKosong } from '../src/publik/kosong';
import { tambahHari } from '../src/ui/util';

const p = proyekSekolah('tahun');
const kelas = daftarEntitasP(p, 'rombel');
const sem = p.semesters![0]!;
// pekan pertama dengan pelajaran untuk satu kelas
const { id, senin, hari } = (() => {
  for (let t = sem.mulai; t <= sem.selesai; t = tambahHari(t, 7)) {
    for (const e of kelas) {
      const pk = jadwalPekanP(p, t, 'rombel', e.id);
      const h = pk.hari.find((x) => x.status === 'normal' && x.totalJp > 0);
      if (h) return { id: e.id, senin: pk.senin, hari: h.tanggal };
    }
  }
  throw new Error('tidak ada pekan uji');
})();
const libur = (mulai: string, selesai: string) => ({ ...p, kalender: [...p.kalender, { id: 'uji-libur', nama: 'Libur Uji', jenis: 'libur', mulai, selesai, agenda: true, rombelTidakAktif: [] }] }) as unknown as typeof p;

describe('jadwal pada hari libur (tampilan publik dan cetak)', () => {
  it('API dan Sekarang tetap libur; tampilan dan cetak memakai jadwal utuh dengan tanda', () => {
    const q = libur(hari, hari);
    expect(jadwalHariP(q, hari, 'rombel', id).status).toBe('libur');
    const h = jadwalHariTampil(q, hari, 'rombel', id);
    expect(h.status).toBe('normal');
    expect(h.libur).toBe('Libur Uji');
    expect(h.totalJp).toBe(jadwalHariP(p, hari, 'rombel', id).totalJp);
    expect(jadwalHariP(tanpaLibur(q), hari, 'rombel', id).totalJp).toBe(h.totalJp);
    const m = matriksTampil(q, hari, 'rombel');
    expect(m.hari.find((x) => x.tanggal === hari)!.libur).toBe('Libur Uji');
    expect(m.baris.find((b) => b.id === id)!.hari.find((x) => x.tanggal === hari)!.totalJp).toBe(h.totalJp);
  });

  it('libur sepekan penuh tetap kartu libur, satu tanggal merah tidak', () => {
    expect(pekanKosong(libur(hari, hari), senin, { mode: 'rombel', id })).toBe(false);
    expect(pekanKosong(libur(senin, tambahHari(senin, 6)), senin, { mode: 'rombel', id })).toBe(true);
  });
});

describe('jadwal reguler untuk cetak dan bagikan', () => {
  it('tanpa kalender dan penggantian manual, diacu ke semester yang berlaku atau berikutnya', () => {
    const q = libur(hari, hari);
    const r = jadwalReguler(q, hari);
    expect(r.p.kalender).toEqual([]);
    expect(r.p.penggantiManual).toBeNull();
    expect(r.tanggal >= sem.mulai && r.tanggal <= sem.selesai).toBe(true);
    const sebelum = jadwalReguler(q, '2000-01-03');
    expect(sebelum.tanggal).toBe(r.tanggal);
  });
});
