import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { proyekSekolah } from '../src/model/sekolahData';
import { susun } from '../src/mesin/solver';
import { adalahPelanggaran, periksa } from '../src/mesin/validator';
import { PREFERENSI_BAWAAN, PREFERENSI_LAMA, type PreferensiSusun } from '../src/mesin/preferensi';
import { hitungTurunan } from '../src/ui/turunan';
import { hitungSkema, keMenit } from '../src/model/skema';
import type { Beban, Proyek, Slot } from '../src/model/tipe';

/** Metrik mandiri (tidak memakai biaya solver) untuk menilai hasil penyusunan. */
export function metrik(p: Proyek, beban: Beban[], slots: Slot[], skemaPerHari: (string | null)[]) {
  const b = new Map(beban.map((x) => [x.id, x]));
  const mapel = new Map(p.master.mapel.map((m) => [m.id, m]));
  const induk = (id: string) => mapel.get(id)?.induk ?? id;
  const guruHari = new Map<string, number[]>();
  const rombelMapel = new Map<string, number[]>();
  let pjokSiang = 0;
  let pjokJp = 0;
  const selesai = skemaPerHari.map((id) => {
    const s = p.skema.find((x) => x.id === id);
    const r: number[] = [0];
    for (const x of s ? hitungSkema(s) : []) if (x.nomorKbm) r[x.nomorKbm] = keMenit(x.selesai);
    return r;
  });
  for (const s of slots) {
    const x = b.get(s.bebanId);
    if (!x || x.nonTatapMuka) continue;
    for (const g of [x.guruId, ...x.timGuruIds]) guruHari.set(`${g}|${s.hari}`, [...(guruHari.get(`${g}|${s.hari}`) ?? []), s.jam]);
    const k = `${x.rombelId}|${s.hari}|${induk(x.mapelId)}`;
    rombelMapel.set(k, [...(rombelMapel.get(k) ?? []), s.jam]);
    if (mapel.get(x.mapelId)?.kode === 'PJO') {
      pjokJp += 1;
      if (((selesai[s.hari] ?? [])[s.jam] ?? 0) > keMenit('11:00')) pjokSiang += 1;
    }
  }
  let jamKosongGuru = 0;
  for (const j of guruHari.values()) jamKosongGuru += Math.max(...j) - Math.min(...j) + 1 - new Set(j).size;
  let mapelSamaSehari = 0;
  for (const j of rombelMapel.values()) {
    const urut = [...new Set(j)].sort((a, c) => a - c);
    const lari = urut.filter((v, i) => i === 0 || v !== (urut[i - 1] as number) + 1).length;
    mapelSamaSehari += Math.max(0, lari - 1);
  }
  return { jamKosongGuru, mapelSamaSehari, pjokSiang, pjokJp, jp: slots.length };
}

describe.skipIf(!process.env.UKUR)('ukur preferensi pada data nyata (semester gasal 2026)', () => {
  const p = proyekSekolah('tahun');
  const t = hitungTurunan(p, '2026-09-14');
  const pola = t.skemaPerHari;
  const jalankan = (preferensi: PreferensiSusun, benih: number) => {
    const k = structuredClone(p);
    k.beban = structuredClone(t.beban).filter((x) => !t.rombelTidakAktif.has(x.rombelId));
    for (const v of k.versi) v.slots = [];
    const h = susun(k, { skemaPerHari: pola, aturan: t.aturan, kedalaman: 3, prioritasLunak: 'bilaPerlu', batasMs: Number(process.env.UKUR_MS ?? 20000), benih, preferensi });
    const pel = periksa(k, h.slots, { skemaPerHari: pola, rombelTidakAktif: t.rombelTidakAktif, aturan: t.aturan }).filter(adalahPelanggaran);
    return { ...metrik(k, k.beban, h.slots, pola), sisa: h.sisa.reduce((a, x) => a + x.jpSisa, 0), pelanggaran: pel.length, biaya: h.biaya };
  };
  it('bandingkan bobot lama dan bawaan', () => {
    const hasil: Record<string, unknown>[] = [];
    const varian: Record<string, PreferensiSusun> = process.env.UKUR_VARIAN
      ? (JSON.parse(process.env.UKUR_VARIAN) as Record<string, Partial<PreferensiSusun>>) && Object.fromEntries(Object.entries(JSON.parse(process.env.UKUR_VARIAN) as Record<string, Partial<PreferensiSusun>>).map(([k, v]) => [k, { ...PREFERENSI_BAWAAN, ...v }]))
      : { lama: PREFERENSI_LAMA, bawaan: PREFERENSI_BAWAAN };
    for (const benih of (process.env.UKUR_BENIH ?? '1,2,3').split(',').map(Number)) for (const [nama, pref] of Object.entries(varian)) hasil.push({ benih, versi: nama, ...jalankan(pref, benih) });
    writeFileSync('/tmp/ukur.json', JSON.stringify(hasil, null, 1));
    for (const h of hasil) expect(h.pelanggaran).toBe(0);
  }, 600_000);
});
