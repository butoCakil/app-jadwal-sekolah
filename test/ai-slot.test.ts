import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { terapkanInstruksi, uraiInstruksi } from '../src/ai/instruksi';
import { konteksSlot, ringkasJadwal } from '../src/ai/slotAi';
import { cekPenempatan } from '../src/mesin/penempatan';
import { NAMA_HARI } from '../src/model/tipe';
import type { Proyek, Slot } from '../src/model/tipe';

const ktx = { kegiatanId: 'k-asas' };
const baca = (p: Proyek) => konteksSlot(p, p.kalender.find((k) => k.id === 'k-asas'), undefined)!.turunan;
const kunci = (s: Slot) => `${s.bebanId}|${s.hari}|${s.jam}`;

describe('instruksi slot AI: pindahRuang dan pindahSlot', () => {
  it('menguraikan dan menolak bentuk yang salah', () => {
    const ok = uraiInstruksi([{ op: 'pindahRuang', dari: 'O1', ke: 'N3' }, { op: 'pindahSlot', kelas: 'XI TE 1', mapel: 'PRE', dari: { hari: 'Senin', jam: 3 }, ke: { hari: 'Selasa', jam: 1 } }]);
    expect(ok.galat).toEqual([]);
    expect(ok.instruksi.map((x) => x.op)).toEqual(['pindahRuang', 'pindahSlot']);
    expect(uraiInstruksi([{ op: 'pindahRuang', ke: 'N3' }]).galat.join(' ')).toContain('penyaring');
    expect(uraiInstruksi([{ op: 'pindahRuang', dari: 'O1' }]).galat.join(' ')).toContain('ke wajib');
    expect(uraiInstruksi([{ op: 'pindahSlot', kelas: 'A', mapel: 'B', dari: { hari: 'Senin' }, ke: { hari: 'Selasa', jam: 1 } }]).galat.join(' ')).toContain('dari harus');
  });

  it('pindahRuang: hanya pertemuan yang disebut berpindah ruang, jam dan hari tidak berubah, tanpa susun ulang', () => {
    const p = structuredClone(proyekSekolah('tahun'));
    const sebelum = baca(p).slots;
    const s0 = sebelum[0]!;
    const b0 = p.beban.find((b) => b.id === s0.bebanId)!;
    const rombel = p.master.rombel.find((r) => r.id === b0.rombelId)!;
    const asal = p.master.ruang.find((r) => r.id === s0.ruangId)!;
    // ruang tujuan: yang tidak dipakai kelas itu sama sekali pada jam-jam ini dan bukan terlarang
    const tujuan = p.master.ruang.find((r) => r.id !== asal.id && !sebelum.some((s) => s.ruangId === r.id && sebelum.some((x) => x.bebanId === s0.bebanId && x.hari === s.hari && x.jam === s.jam)) && cekPenempatan(p, sebelum, [{ ...s0, ruangId: r.id }], baca(p).aturan).length === 0)!;
    const ins = uraiInstruksi([{ op: 'pindahRuang', dari: asal.kode, ke: tujuan.kode, kelas: [rombel.kode], hari: [NAMA_HARI[s0.hari]!], jam: [s0.jam] }]).instruksi;
    const h = terapkanInstruksi(p, ktx, ins);
    expect(h.galat).toEqual([]);
    expect(h.ok).toBe(true);
    expect(h.susun).toBeUndefined();
    expect(h.perubahan.length).toBe(1);
    expect(h.perubahan[0]!.teks).toContain(`${asal.kode} → ${tujuan.kode}`);
    const sesudah = baca(p).slots;
    expect(sesudah.length).toBe(sebelum.length);
    expect(new Set(sesudah.map(kunci))).toEqual(new Set(sebelum.map(kunci)));
    const beda = sesudah.filter((s) => sebelum.find((x) => kunci(x) === kunci(s))!.ruangId !== s.ruangId);
    expect(beda.length).toBe(1);
    expect(beda[0]!.ruangId).toBe(tujuan.id);
  });

  it('pindahRuang strict menolak semuanya bila ada yang bentrok; sebisanya memindahkan yang bisa', () => {
    const p = structuredClone(proyekSekolah('tahun'));
    const sebelum = baca(p).slots;
    // cari pasangan ruang: sebagian pertemuan di ruang asal bisa pindah ke ruang tujuan, sebagian bentrok
    const aturan = baca(p).aturan;
    const hitung = new Map<string, Slot[]>();
    for (const x of sebelum) hitung.set(x.ruangId, [...(hitung.get(x.ruangId) ?? []), x]);
    let pasangan: [string, string] | null = null;
    for (const [idA, daftar] of [...hitung].sort((x, y) => y[1].length - x[1].length).slice(0, 6)) {
      for (const rb of p.master.ruang) {
        if (rb.id === idA) continue;
        const bisa = daftar.filter((x) => cekPenempatan(p, sebelum, [{ ...x, ruangId: rb.id }], aturan).length === 0).length;
        if (bisa > 0 && bisa < daftar.length) { pasangan = [p.master.ruang.find((r) => r.id === idA)!.kode, rb.kode]; break; }
      }
      if (pasangan) break;
    }
    expect(pasangan).not.toBeNull();
    const [a, b] = pasangan!;
    const awal = JSON.stringify(p);
    const strict = terapkanInstruksi(p, ktx, uraiInstruksi([{ op: 'pindahRuang', dari: a, ke: b }]).instruksi);
    expect(strict.ok).toBe(false);
    expect(strict.galat.join(' ')).toContain('tidak ada yang diterapkan');
    expect(JSON.stringify(p)).toBe(awal);
    const longgar = terapkanInstruksi(p, ktx, uraiInstruksi([{ op: 'pindahRuang', dari: a, ke: b, sebisanya: true }]).instruksi);
    expect(longgar.galat).toEqual([]);
    expect(longgar.peringatan.join(' ')).toContain('tidak dipindah karena bentrok');
    const sesudah = baca(p).slots;
    expect(new Set(sesudah.map(kunci))).toEqual(new Set(sebelum.map(kunci)));
  });

  it('kode tidak dikenal dan pertemuan yang tidak ada dilaporkan jelas', () => {
    const p = structuredClone(proyekSekolah('tahun'));
    const h = terapkanInstruksi(p, ktx, uraiInstruksi([{ op: 'pindahRuang', dari: 'ZZZ', ke: p.master.ruang[0]!.kode }]).instruksi);
    expect(h.ok).toBe(false);
    expect(h.galat.join(' ')).toContain('"ZZZ"');
    const t = baca(p);
    const s0 = t.slots[0]!;
    const b0 = p.beban.find((b) => b.id === s0.bebanId)!;
    const h2 = terapkanInstruksi(p, ktx, uraiInstruksi([{ op: 'pindahSlot', kelas: p.master.rombel.find((r) => r.id === b0.rombelId)!.kode, mapel: p.master.mapel.find((m) => m.id === b0.mapelId)!.kode, dari: { hari: NAMA_HARI[s0.hari]!, jam: 15 }, ke: { hari: 'Senin', jam: 1 } }]).instruksi);
    expect(h2.ok).toBe(false);
    expect(h2.galat.join(' ')).toContain('Yang ada:');
  });

  it('pindahSlot memindahkan seluruh blok JP ke sel kosong kelasnya; jadwal lain tidak berubah', () => {
    const p = structuredClone(proyekSekolah('tahun'));
    const t = baca(p);
    const sebelum = t.slots;
    // cari satu pertemuan yang bisa pindah ke sel lain milik kelas yang sama tanpa bentrok, dicoba lewat instruksi sampai ada yang berhasil
    let berhasil = false;
    for (const s of sebelum.slice(0, 60)) {
      const b = p.beban.find((x) => x.id === s.bebanId)!;
      const kelas = p.master.rombel.find((r) => r.id === b.rombelId)!.kode;
      const mapel = p.master.mapel.find((m) => m.id === b.mapelId)!.kode;
      for (let hari = 0; hari < 5 && !berhasil; hari++) for (const jam of [1, 5, 8]) {
        if (hari === s.hari && jam === s.jam) continue;
        const uji = structuredClone(p);
        const h = terapkanInstruksi(uji, ktx, uraiInstruksi([{ op: 'pindahSlot', kelas, mapel, dari: { hari: NAMA_HARI[s.hari]!, jam: s.jam }, ke: { hari: NAMA_HARI[hari]!, jam } }]).instruksi);
        if (!h.ok) continue;
        const sesudah = baca(uji).slots;
        expect(sesudah.length).toBe(sebelum.length);
        const hilang = sebelum.filter((x) => !sesudah.some((y) => kunci(y) === kunci(x)));
        const baru = sesudah.filter((x) => !sebelum.some((y) => kunci(y) === kunci(x)));
        expect(hilang.length).toBe(baru.length);
        expect(hilang.length).toBeGreaterThanOrEqual(1);
        expect(h.perubahan[0]!.jenis).toBe('geser');
        expect(h.susun).toBeUndefined();
        berhasil = true;
      }
      if (berhasil) break;
    }
    expect(berhasil).toBe(true);
  });

  it('ringkasJadwal memuat kode kelas, ruang, dan menandai pemotongan', () => {
    const p = proyekSekolah('tahun');
    const t = baca(p);
    const penuh = ringkasJadwal(p, t, 1e9);
    expect(penuh).toContain('JADWAL SAAT INI PER KELAS');
    expect(penuh).toContain('PEMAKAIAN RUANG SAAT INI');
    const r = p.master.rombel.find((x) => t.slots.some((s) => p.beban.find((b) => b.id === s.bebanId)?.rombelId === x.id))!;
    expect(penuh).toContain(`${r.kode} | `);
    expect(ringkasJadwal(p, t, 300)).toContain('dipotong');
  });
});

describe('instruksi pengaturan AI', () => {
  it('aturPreferensi mengubah bobot dan bisa kembali ke bawaan; kode salah ditolak', () => {
    const p = structuredClone(proyekSekolah('tahun'));
    const u = uraiInstruksi([{ op: 'aturPreferensi', gantiRuang: 'tinggi', mapelSamaSehari: 'abaikan' }]);
    expect(u.galat).toEqual([]);
    const h = terapkanInstruksi(p, ktx, u.instruksi);
    expect(h.ok).toBe(true);
    expect(p.preferensiSusun).toEqual({ gantiRuang: 12, mapelSamaSehari: 0 });
    expect(h.perubahan.map((x) => x.teks).join(' ')).toContain('Tinggi');
    const balik = terapkanInstruksi(p, ktx, uraiInstruksi([{ op: 'aturPreferensi', bawaan: true }]).instruksi);
    expect(balik.ok).toBe(true);
    expect(p.preferensiSusun).toBeUndefined();
    expect(uraiInstruksi([{ op: 'aturPreferensi', gantiRuang: 'maksimal' }]).galat.join(' ')).toContain('gantiRuang harus');
    expect(uraiInstruksi([{ op: 'aturPreferensi' }]).galat.join(' ')).toContain('minimal satu');
    expect(terapkanInstruksi(p, ktx, uraiInstruksi([{ op: 'aturPreferensi', kodeMapelPagi: ['TIDAKADA'] }]).instruksi).ok).toBe(false);
  });

  it('jenisRuangMapel mengatur dan mengosongkan jenis ruang', () => {
    const p = structuredClone(proyekSekolah('tahun'));
    const kode = p.master.mapel[0]!.kode;
    const h = terapkanInstruksi(p, ktx, uraiInstruksi([{ op: 'jenisRuangMapel', mapel: [kode], jenis: ['lab', 'praktik'] }]).instruksi);
    expect(h.ok).toBe(true);
    expect(p.master.mapel[0]!.jenisRuang).toEqual(['lab', 'praktik']);
    terapkanInstruksi(p, ktx, uraiInstruksi([{ op: 'jenisRuangMapel', mapel: [kode], jenis: [] }]).instruksi);
    expect(p.master.mapel[0]!.jenisRuang).toBeUndefined();
    expect(uraiInstruksi([{ op: 'jenisRuangMapel', mapel: [kode], jenis: ['kolam'] }]).galat.join(' ')).toContain('jenis harus');
    expect(terapkanInstruksi(p, ktx, uraiInstruksi([{ op: 'jenisRuangMapel', mapel: ['NOPE'], jenis: ['lab'] }]).instruksi).ok).toBe(false);
  });
});

describe('aturan khusus kegiatan', () => {
  it('AI pada kegiatan menulis aturan ke kegiatan, bukan ke global; aturanEfektif dan penyusun memakainya', async () => {
    const { aturanEfektif, denganAturan } = await import('../src/model/aturanKegiatan');
    const p = structuredClone(proyekSekolah('tahun'));
    const globalSebelum = p.aturan.length;
    const guru = p.master.guru[0]!;
    const h = terapkanInstruksi(p, ktx, uraiInstruksi([{ op: 'guruTidakTersedia', guru: guru.kode, hari: ['Senin'] }]).instruksi);
    expect(h.galat).toEqual([]);
    expect(p.aturan.length).toBe(globalSebelum);
    const g = p.kalender.find((k) => k.id === 'k-asas')!;
    expect(g.aturan?.length).toBe(1);
    expect(h.perubahan[0]!.teks).toContain('hanya kegiatan');
    expect(aturanEfektif(p, g).length).toBe(globalSebelum + 1);
    // mematikan aturan global di kegiatan itu
    const target = p.aturan[0]!;
    g.aturanDiabaikan = [target.id];
    expect(aturanEfektif(p, g).some((a) => a.id === target.id)).toBe(false);
    expect(aturanEfektif(p, undefined)).toBe(p.aturan);
    expect(denganAturan(p, undefined)).toBe(p);
    // kegiatan lain tidak terpengaruh
    const lain = p.kalender.find((k) => k.id !== 'k-asas' && !k.agenda)!;
    expect(aturanEfektif(p, lain).length).toBe(globalSebelum);
  });
});
