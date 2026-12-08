import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { aturMapelBeban, larangMapel, prioritasMapel, ruangBebanEfektif } from '../src/model/akses';
import { migrasiKeAkses } from '../src/model/migrasiAkses';
import { denganAturan } from '../src/model/aturanKegiatan';
import { ruangDilarang } from '../src/mesin/validator';
import { daftarSemester, semesterDariVersi } from '../src/model/simpul';
import { ringkasData } from '../src/ai/prompt';
import type { Proyek } from '../src/model/tipe';

const asli = JSON.parse(readFileSync('test/fixtures/proyek-admin-8des.json', 'utf8')).proyek as Proyek;
const ru = (p: Proyek, k: string) => (p.master.ruang.find((x) => x.kode === k) as { id: string }).id;

/** Data admin nyata sesudah "Pindahkan sekarang" (keadaan yang Benny punya sekarang). */
function sesudahPindah(): Proyek {
  const q = structuredClone(asli);
  migrasiKeAkses(q);
  return q;
}

describe('aturan mapel (satu konsep ruang)', () => {
  it('status Tidak boleh dan "hanya ruang ini" melarang ruang bagi beban mapel itu saja, dan tidak dibatalkan izin kelas', () => {
    const q = sesudahPindah();
    const sem = daftarSemester(q).find((s) => s.versiId === 'v-gasal');
    const b = q.beban.find((x) => x.versiId === 'v-gasal' && !x.nonTatapMuka) as Proyek['beban'][number];
    const lain = q.beban.find((x) => x.versiId === 'v-gasal' && x.rombelId === b.rombelId && x.mapelId !== b.mapelId) as Proyek['beban'][number];
    const ruangSatu = q.master.ruang.find((r) => r.jenis !== 'nonbelajar' && !ruangDilarang(denganAturan(q, undefined, sem), b).has(r.id)) as { id: string };
    // izin kelas Boleh untuk ruang itu, lalu mapel ini dilarang memakainya
    sem!.akses = [{ id: 'iz', subjek: { rombelIds: [b.rombelId] }, ruangIds: [ruangSatu.id], status: 'boleh' }];
    aturMapelBeban(q, sem, undefined, b, 'tidak', [ruangSatu.id]);
    const pd = denganAturan(q, undefined, sem);
    expect(ruangDilarang(pd, b).has(ruangSatu.id)).toBe(true);
    expect(ruangDilarang(pd, lain).has(ruangSatu.id)).toBe(false);
    expect(ruangBebanEfektif(q, sem, undefined, b).larang).toContain(ruangSatu.id);
    // "hanya ruang ini" pada aturan prioritas
    aturMapelBeban(q, sem, undefined, b, 'tidak', []);
    const a = { id: 'hanya', subjek: { rombelIds: [b.rombelId], mapelIds: [b.mapelId] }, ruangIds: [ruangSatu.id], status: 'boleh' as const, lainnya: 'tidak' as const };
    sem!.akses = [...(sem!.akses ?? []), a];
    const lm = larangMapel(q, sem, undefined).find((x) => x.bebanIds?.includes(b.id));
    expect(lm?.ruangIds).not.toContain(ruangSatu.id);
    expect(lm?.ruangIds.length).toBeGreaterThan(5);
    expect(prioritasMapel(q, sem, undefined)[b.id]).toEqual([ruangSatu.id]);
  });

  it('melepas ruang prioritas satu beban menyimpan aturan kosong bila aturan lebih umum masih memberi prioritas, tanpa mengubah beban lain', () => {
    const q = sesudahPindah();
    // aturan mapel Master yang mencakup lebih dari satu kelas
    const aturan = (q.akses ?? []).find((a) => a.subjek.mapelIds?.length && (a.subjek.rombelIds?.length ?? 0) > 1) as NonNullable<Proyek['akses']>[number];
    const [k1, k2] = aturan.subjek.rombelIds as string[];
    const b1 = q.beban.find((b) => b.rombelId === k1 && b.mapelId === aturan.subjek.mapelIds![0] && !q.kalender.some((g) => g.versiId === b.versiId)) as Proyek['beban'][number];
    const b2 = q.beban.find((b) => b.rombelId === k2 && b.mapelId === aturan.subjek.mapelIds![0] && b.versiId === b1.versiId) as Proyek['beban'][number];
    const sem = semesterDariVersi(q, b1.versiId);
    expect(prioritasMapel(q, sem, undefined)[b1.id]).toEqual(aturan.ruangIds);
    const n = sem?.akses?.length ?? 0;
    aturMapelBeban(q, sem, undefined, b1, 'boleh', []);
    expect(sem?.akses?.length).toBe(n + 1);
    expect(prioritasMapel(q, sem, undefined)[b1.id]).toEqual([]);
    if (b2) expect(prioritasMapel(q, sem, undefined)[b2.id]).toEqual(aturan.ruangIds);
    // mengisi lagi mengganti aturan yang sama (tidak menumpuk)
    aturMapelBeban(q, sem, undefined, b1, 'boleh', [ru(q, 'D1')]);
    expect(sem?.akses?.length).toBe(n + 1);
    expect(prioritasMapel(q, sem, undefined)[b1.id]).toEqual([ru(q, 'D1')]);
  });

  it('DATA untuk asisten AI menampilkan ruang prioritas yang berlaku dari aturan mapel', () => {
    const q = sesudahPindah();
    expect(q.beban.some((b) => b.ruangPrioritas.length)).toBe(false);
    const teks = ringkasData(q, { semesterId: daftarSemester(q)[0]?.id });
    expect(teks).toMatch(/prio=/);
    expect(teks).toMatch(/→ prioritas /);
  });
});
