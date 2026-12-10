import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { hitungTurunan } from '../src/ui/turunan';
import { siapkanSusun } from '../src/ui/susun';
import { susun } from '../src/mesin/solver';
import { periksa } from '../src/mesin/validator';
import { cadanganBeban, kompilasiAkses } from '../src/model/akses';
import { keadaanMapel, mapelPadaKelas, ubahSelGuru, ubahSelMapel, efektifGuru } from '../src/model/matriksAkses';
import type { Proyek, Slot } from '../src/model/tipe';

const asli = JSON.parse(readFileSync('test/fixtures/proyek-admin-10des.json', 'utf8')).proyek as Proyek;
const TGL = '2027-01-11';

/** Banyaknya pindah ruang per kelas-hari (kelompok paralel: ruang yang sama dengan jam sebelahnya dianggap ruang kelas). */
function pindahRuang(p: Proyek, slots: Slot[]): number {
  const rombel = new Map(p.beban.map((b) => [b.id, b.rombelId]));
  const per = new Map<string, string[][]>();
  for (const s of slots) {
    const k = `${rombel.get(s.bebanId)}|${s.hari}`;
    const l = per.get(k) ?? [];
    (l[s.jam] ??= []).push(s.ruangId ?? '');
    per.set(k, l);
  }
  let n = 0;
  for (const l of per.values()) {
    let prev: string[] = [];
    for (const r of l) {
      if (!r) continue;
      if (prev.length && !r.some((x) => prev.includes(x))) n++;
      prev = r;
    }
  }
  return n;
}

describe('satu kelas satu ruang seharian (ditegakkan sesudah menyusun)', () => {
  it('mode Pertahankan merapikan ruang tanpa mengubah jam: X TE 3 Selasa tidak lagi pindah ke J2, tanpa bentrok', () => {
    const p = structuredClone(asli);
    const t = hitungTurunan(p, TGL, 'sem:genap');
    const { pesan } = siapkanSusun(p, t, t.fokus, TGL, { mode: 'pertahankan', detik: 4, lunak: true, berani: 0 });
    const h = susun(pesan.p, { ...pesan, batasMs: 4000, sabarMs: undefined });
    expect(h.terjadwal).toBe(h.total);
    expect(periksa(pesan.p, h.slots).length).toBe(0);
    expect(pindahRuang(p, h.slots)).toBeLessThan(pindahRuang(p, t.slots));
    // jam tidak berubah
    const kunci = (s: Slot) => `${s.bebanId}|${s.hari}|${s.jam}`;
    const lama = new Set(t.slots.map(kunci));
    expect(h.slots.filter((s) => lama.has(kunci(s))).length / t.slots.length).toBeGreaterThan(0.95);
    const r = p.master.rombel.find((x) => x.kode === 'X TE 3')!.id;
    const B = new Map(p.beban.map((b) => [b.id, b]));
    const selasa = new Set(h.slots.filter((s) => B.get(s.bebanId)?.rombelId === r && s.hari === 1).map((s) => s.ruangId));
    expect(selasa.size).toBe(1);
  }, 60000);
});

describe('ruang Cadangan pada aturan mapel dan guru', () => {
  it('matriks Mapel: sel Cadangan tersimpan sebagai aturan sendiri dan tidak menjadi prioritas', () => {
    const p = structuredClone(asli);
    const i1 = p.master.ruang.find((r) => r.kode === 'I1')!.id;
    const kik = p.master.mapel.find((m) => m.kode === 'P4E')!.id;
    const sem = p.semesters!.find((s) => s.id === 'genap')!;
    sem.akses = ubahSelMapel(sem.akses, { tingkat: 'XI', jurusan: 'TE' }, [{ mapelId: kik, ruangId: i1, aksi: 'cadangan' }]);
    const k = keadaanMapel(sem.akses, kik, { tingkat: 'XI', jurusan: 'TE' });
    expect(k).toMatchObject({ prio: [], cadangan: [i1], tidak: [] });
    const r = p.master.rombel.find((x) => x.kode === 'XI TE 1')!.id;
    expect(mapelPadaKelas(p, [p.akses, sem.akses], kik, r).cadangan).toEqual([i1]);
    const b = p.beban.find((x) => x.rombelId === r && x.mapelId === kik && x.versiId === 'v-genap')!;
    const ak = kompilasiAkses(p, sem);
    expect(ak.cadanganBeban[b.id]).toEqual([i1]);
    expect(ak.prioritas[b.id]).toBeUndefined();
    // prioritas menggantikan cadangan pada sel yang sama
    sem.akses = ubahSelMapel(sem.akses, { tingkat: 'XI', jurusan: 'TE' }, [{ mapelId: kik, ruangId: i1, aksi: 'prioritas' }]);
    expect(keadaanMapel(sem.akses, kik, { tingkat: 'XI', jurusan: 'TE' })).toMatchObject({ prio: [i1], cadangan: [] });
  });

  it('matriks Guru: sel Cadangan berlaku bagi beban guru itu', () => {
    const p = structuredClone(asli);
    const i1 = p.master.ruang.find((r) => r.kode === 'I1')!.id;
    const b = p.beban.find((x) => x.versiId === 'v-genap' && p.master.rombel.find((r) => r.id === x.rombelId)?.kode === 'XI TE 2')!;
    const sem = p.semesters!.find((s) => s.id === 'genap')!;
    sem.akses = ubahSelGuru(sem.akses, [{ guruId: b.guruId, ruangId: i1, status: 'cadangan' }]);
    expect(efektifGuru(p, sem).get(b.guruId)?.get(i1)?.status).toBe('cadangan');
    expect(cadanganBeban(p, sem)[b.id]).toContain(i1);
  });

  it('penyusun: kelas XI TE menandai I1 Cadangan, KIK diberi prioritas I1 → I1 dipakai KIK, mapel lain hanya bila lab lain penuh, tanpa bentrok', () => {
    const p = structuredClone(asli);
    const sem = p.semesters!.find((x) => x.id === 'genap')!;
    const i1 = p.master.ruang.find((r) => r.kode === 'I1')!.id;
    const kik = p.master.mapel.find((m) => m.kode === 'KIK')!.id;
    // data Benny (10 Des 2026): I1 tidak boleh untuk semua kelas, Cadangan untuk XI TE 1-3, KIK XI TE/DKV berprioritas I1
    expect(sem.akses?.some((a) => a.status === 'cadangan' && a.ruangIds.includes(i1))).toBe(true);
    const t = hitungTurunan(p, TGL, 'sem:genap');
    const { pesan } = siapkanSusun(p, t, t.fokus, TGL, { mode: 'nol', detik: 6, lunak: true, berani: 0 });
    const h = susun(pesan.p, { ...pesan, batasMs: 6000, sabarMs: undefined });
    expect(h.terjadwal).toBe(h.total);
    expect(periksa(pesan.p, h.slots).length).toBe(0);
    const B = new Map(p.beban.map((b) => [b.id, b]));
    const diI1 = h.slots.filter((s) => s.ruangId === i1).map((s) => B.get(s.bebanId)!.mapelId);
    expect(diI1.length).toBeGreaterThan(0);
    // selain KIK, I1 hanya boleh dipakai bila semua ruang praktik/lab yang diizinkan bagi TE (B3, C1, D1, G1) penuh di jam itu
    const lab = ['B3', 'C1', 'D1', 'G1'].map((k) => p.master.ruang.find((r) => r.kode === k)!.id);
    const blok = new Map<string, number[]>();
    for (const x of h.slots.filter((y) => y.ruangId === i1 && B.get(y.bebanId)!.mapelId !== kik)) blok.set(`${x.bebanId}|${x.hari}`, [...(blok.get(`${x.bebanId}|${x.hari}`) ?? []), x.jam]);
    for (const [k, jam] of blok) {
      const hari = Number(k.split('|')[1]);
      const bebas = lab.filter((u) => jam.every((j) => !h.slots.some((x) => x.hari === hari && x.jam === j && x.ruangId === u)));
      expect(bebas).toEqual([]);
    }
  }, 60000);
});
