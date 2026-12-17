import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { migrasiPola } from '../src/model/kalender';
import { validasiProyek } from '../src/model/validasi';
import { jadwalHariP } from '../src/publik/tampil';
import { hitungTurunan } from '../src/ui/turunan';
import type { Kegiatan, Proyek } from '../src/model/tipe';

// Kelas di kegiatan: 4 status per kelas (Reguler, Sendiri, Kegiatan, Tidak di sekolah) + alasan per kelas.
const idKelas = (p: Proyek, kode: string) => p.master.rombel.find((r) => r.kode === kode)!.id;

function kegiatan(p: Proyek, isi: Partial<Kegiatan> = {}): Kegiatan {
  p.versi.push({ id: 'v-uji', nama: 'Uji', jenis: 'varian', slots: [] });
  const g: Kegiatan = { id: 'k-uji', nama: 'Uji', jenis: 'TKA', mulai: '2026-12-07', selesai: '2026-12-11', rombelTidakAktif: [...(p.semesters?.[0]?.rombelTidakAktif ?? [])], versiId: 'v-uji', rombelTerdampak: [], ...isi };
  p.kalender.push(g);
  return g;
}

describe('kelas di kegiatan: status dan alasan per kelas', () => {
  it('migrasi: centang lama "Kegiatan di sekolah" menjadi status Kegiatan untuk semua kelas yang tidak Tidak di sekolah', () => {
    const p = proyekSekolah('gasal');
    const xii = p.master.rombel.filter((r) => r.tingkat === 'XII').map((r) => r.id);
    const g = kegiatan(p, { diSekolah: true, rombelTidakAktif: xii });
    migrasiPola(p);
    expect(g.diSekolah).toBeUndefined();
    expect(new Set(g.rombelDiSekolah)).toEqual(new Set(p.master.rombel.filter((r) => !xii.includes(r.id)).map((r) => r.id)));
    expect(validasiProyek(p)).toEqual([]);
  });

  it('alasan per kelas mengalahkan alasan bawaan tingkat; kelas lain seangkatan tetap memakai bawaan', () => {
    const p = proyekSekolah('gasal');
    const xi = p.master.rombel.filter((r) => r.tingkat === 'XI');
    const [a, b] = [xi[0]!, xi[1]!];
    kegiatan(p, {
      rombelTidakAktif: [a.id, b.id],
      keteranganTingkat: { XI: { kode: 'PKL', nama: 'Praktik Kerja Lapangan' } },
      alasanKelas: { [b.id]: { kode: 'PJJ', nama: 'Pembelajaran Jarak Jauh' } },
    });
    expect(jadwalHariP(p, '2026-12-10', 'rombel', a.id)).toMatchObject({ status: 'tidakAktif', alasan: { kode: 'PKL' } });
    expect(jadwalHariP(p, '2026-12-10', 'rombel', b.id)).toMatchObject({ status: 'tidakAktif', alasan: { kode: 'PJJ' } });
  });

  it('campuran dalam satu kegiatan: kelas Kegiatan di sekolah tanpa pelajaran, kelas reguler tetap belajar', () => {
    const p = proyekSekolah('gasal');
    const tdkSem = new Set(p.semesters?.[0]?.rombelTidakAktif ?? []);
    const aktif = p.master.rombel.filter((r) => !tdkSem.has(r.id));
    const x1 = idKelas(p, aktif[0]!.kode);
    const xi1 = aktif.at(-1)!.id;
    kegiatan(p, { rombelDiSekolah: [x1] });
    expect(jadwalHariP(p, '2026-12-08', 'rombel', x1).status).toBe('diSekolah');
    const reguler = jadwalHariP(p, '2026-12-08', 'rombel', xi1);
    expect(reguler.status).toBe('normal');
    expect(reguler.totalJp).toBeGreaterThan(0);
    const t = hitungTurunan(p, '2026-12-08', 'k-uji');
    expect(t.rombelTidakAktif.has(x1)).toBe(true);
    expect(t.rombelDiSekolah.has(x1)).toBe(true);
    expect(t.slots.some((s) => t.beban.find((b) => b.id === s.bebanId)?.rombelId === x1)).toBe(false);
  });
});

describe('grid kegiatan: hari di luar kegiatan tampil apa adanya dan terkunci', () => {
  it('kegiatan hanya Kamis: hari lain masuk `luar` dengan slot yang benar-benar berlaku', () => {
    const p = proyekSekolah('gasal');
    kegiatan(p, { hariBerlaku: [3] });
    const t = hitungTurunan(p, '2026-12-07', 'k-uji');
    expect(t.luar).toBeDefined();
    expect([...t.luar!.hari].sort()).toEqual([0, 1, 2, 4]);
    const auto = hitungTurunan(p, '2026-12-07');
    for (const h of [0, 1, 2, 4]) expect(t.luar!.slots.filter((s) => s.hari === h).length).toBe(auto.slots.filter((s) => s.hari === h).length);
  });

  it('fokus semester induk tidak punya hari luar', () => {
    const p = proyekSekolah('gasal');
    kegiatan(p, { hariBerlaku: [3] });
    expect(hitungTurunan(p, '2026-12-07', `sem:${p.semesters![0]!.id}`).luar).toBeUndefined();
  });
});
