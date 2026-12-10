import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { terapkanInstruksi, uraiInstruksi, type Instruksi } from '../src/ai/instruksi';
import { INSTRUKSI_SISTEM, ringkasData } from '../src/ai/prompt';
import { konteksSlot, ringkasPindahRuang } from '../src/ai/slotAi';
import { daftarSemester } from '../src/model/simpul';
import { petaGuruLapis } from '../src/model/matriksAkses';
import { migrasiKeAkses } from '../src/model/migrasiAkses';
import type { Proyek } from '../src/model/tipe';

// Temuan uji menyeluruh asisten AI (10 Des 2026) dari riwayat percakapan Gemini sungguhan.
const asli = JSON.parse(readFileSync('test/fixtures/proyek-admin-8des.json', 'utf8')).proyek as Proyek;
const baru = (): Proyek => {
  const q = structuredClone(asli);
  migrasiKeAkses(q);
  return q;
};

describe('uji nyata asisten AI', () => {
  it('pindah ruang dalam sehari dihitung kode dan cocok dengan slot', () => {
    const p = baru();
    const sem = daftarSemester(p).find((s) => konteksSlot(p, undefined, s)?.turunan.slots.length)!;
    const t = konteksSlot(p, undefined, sem)!.turunan;
    const teks = ringkasPindahRuang(p, t);
    expect(teks).toMatch(/^PINDAH RUANG DALAM SEHARI/);
    // hitung ulang secara bebas: jumlah pergantian ruang berurutan per kelas per hari
    const bebanById = new Map([...t.beban, ...p.beban].map((b) => [b.id, b]));
    let n = 0;
    for (const r of p.master.rombel) for (let h = 0; h < p.polaReguler.length; h++) {
      const ruang = t.slots.filter((s) => bebanById.get(s.bebanId)?.rombelId === r.id && s.hari === h).sort((a, b) => a.jam - b.jam).map((s) => s.ruangId);
      for (let i = 1; i < ruang.length; i++) if (ruang[i] !== ruang[i - 1]) n++;
    }
    expect(teks).toContain(`Total ${n} kali pindah`);
  });

  it('DATA memuat pemakaian ruang semester lain dan pindah ruang sasaran; prompt melarang mengarang periode lain', () => {
    const p = baru();
    const sems = daftarSemester(p);
    const d = ringkasData(p, { semesterId: sems[0]!.id });
    if (sems.length > 1 && konteksSlot(p, undefined, sems[1]!)?.turunan.slots.length) expect(d).toContain(`PEMAKAIAN RUANG jadwal induk semester ${sems[1]!.nama}`);
    expect(d).not.toContain(`PEMAKAIAN RUANG jadwal induk semester ${sems[0]!.nama}`);
    expect(INSTRUKSI_SISTEM).toMatch(/PINDAH RUANG DALAM SEHARI/);
    expect(INSTRUKSI_SISTEM).toMatch(/dikhususkan untuk X/);
    expect(INSTRUKSI_SISTEM).not.toMatch(/"Jurusan (AT|TE|DKV)"/);
  });

  it('hapusAkses tanpa ruang menghapus seluruh baris guru di matriks', () => {
    const p = baru();
    const sem = () => daftarSemester(p)[0]!;
    const g = p.master.guru[0]!;
    const ruang = p.master.ruang.filter((r) => r.jenis !== 'lapangan' && r.jenis !== 'nonbelajar').slice(0, 2);
    const jalan = (ins: unknown[]) => {
      const u = uraiInstruksi(ins);
      expect(u.galat).toEqual([]);
      const r = terapkanInstruksi(p, { semesterId: sem().id }, u.instruksi as Instruksi[]);
      expect(r.galat).toEqual([]);
      return r;
    };
    jalan([{ op: 'aksesRuang', guru: [g.kode], ruang: ruang.map((r) => r.kode), status: 'boleh' }]);
    expect(petaGuruLapis(sem().akses).get(g.id)?.size).toBe(2);
    const r = jalan([{ op: 'hapusAkses', guru: [g.kode] }]);
    expect(petaGuruLapis(sem().akses).get(g.id)?.size ?? 0).toBe(0);
    expect(r.perubahan.map((x) => x.teks).join()).toMatch(/semua ruang/);
  });

  it('aturan mapel berstatus cadangan tidak dilaporkan sebagai ruang prioritas', () => {
    const p = baru();
    const m = p.master.mapel[0]!;
    const ruang = p.master.ruang.find((r) => r.jenis === 'lab')!;
    const u = uraiInstruksi([{ op: 'aksesRuang', mapel: [m.kode], ruang: [ruang.kode], status: 'cadangan' }]);
    expect(u.galat).toEqual([]);
    const r = terapkanInstruksi(p, { semesterId: daftarSemester(p)[0]!.id }, u.instruksi as Instruksi[]);
    expect(r.perubahan[0]!.teks).toMatch(/ruang cadangan/);
    expect(r.perubahan[0]!.teks).not.toMatch(/prioritas/);
  });
});
