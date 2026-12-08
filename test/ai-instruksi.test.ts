import { describe, expect, it } from 'vitest';
import { proyekSekolah } from '../src/model/sekolahData';
import { bebanKonteks, cocokkanBeban, rencanakan, terapkanInstruksi, uraiBalasan, uraiInstruksi, type Instruksi } from '../src/ai/instruksi';
import { bebanInduk, bebanKegiatan, daftarSemester, semesterKegiatan } from '../src/model/simpul';
import { denganAturan } from '../src/model/aturanKegiatan';
import { ruangDilarang } from '../src/mesin/validator';
import { kategoriMapel } from '../src/model/kategoriMapel';

const kodeRombel = (p: ReturnType<typeof proyekSekolah>, id: string) => p.master.rombel.find((r) => r.id === id)?.kode;
const kodeMapel = (p: ReturnType<typeof proyekSekolah>, id: string) => p.master.mapel.find((m) => m.id === id)?.kode;

describe('AI: penguraian balasan dan instruksi', () => {
  it('JSON dalam pagar kode diurai; instruksi dengan op tidak dikenal atau bidang salah dilaporkan', () => {
    const b = uraiBalasan('```json\n{"jawaban":"Siap","instruksi":[{"op":"ubahJp","sasaran":{"mapel":["PRE"]},"kali":2},{"op":"terbang"},{"op":"ubahJp","sasaran":{}},{"op":"ubahJp","sasaran":{"mapel":["PRE"]},"jp":3,"kali":2}]}\n```');
    expect(b.jawaban).toBe('Siap');
    expect(b.instruksi).toEqual([{ op: 'ubahJp', sasaran: { mapel: ['PRE'] }, kali: 2 }]);
    expect(b.galat.length).toBe(4); // op asing, sasaran kosong, dan jp tidak diisi pada instruksi itu, serta jp+kali bersamaan
    expect(b.galat.join('\n')).toMatch(/op tidak dikenal "terbang"/);
    expect(b.galat.join('\n')).toMatch(/sasaran kosong/);
    expect(b.galat.join('\n')).toMatch(/tepat satu dari jp, kali, atau tambah/);
  });

  it('teks yang bukan JSON menjadi jawaban biasa tanpa instruksi', () => {
    const b = uraiBalasan('Maaf, saya belum paham maksudnya.');
    expect(b.instruksi).toEqual([]);
    expect(b.jawaban).toContain('Maaf');
    expect(b.galat.length).toBe(1);
  });

  it('bidang tidak dikenal ditolak (AI tidak boleh menyelipkan bidang sendiri)', () => {
    const u = uraiInstruksi([{ op: 'hapusBeban', sasaran: { mapel: ['PRE'] }, paksa: true }]);
    expect(u.galat.join()).toMatch(/bidang tidak dikenal "paksa"/);
  });
});

describe('AI: penerapan instruksi pada data Tahun 2026', () => {
  it('induk: JP berubah, pola yang tak cocok dihapus, dan pratinjau tidak mengubah data asli', () => {
    const p = proyekSekolah('tahun');
    const awal = JSON.stringify(p);
    const ins: Instruksi[] = [{ op: 'ubahJp', sasaran: { rombel: ['XII TE 1'], mapel: ['PRE'] }, jp: 6 }];
    const r = rencanakan(p, {}, ins);
    expect(r.ok).toBe(true);
    expect(JSON.stringify(p)).toBe(awal);
    expect(r.perubahan[0]?.teks).toBe('XII TE 1 · PRE (BEN): 4 → 6 JP');
    expect(r.peringatan.join(' ')).toMatch(/pola pertemuan dihapus/);
    const b = bebanInduk(r.proyek!).find((x) => kodeRombel(r.proyek!, x.rombelId) === 'XII TE 1' && kodeMapel(r.proyek!, x.mapelId) === 'PRE');
    expect(b?.jp).toBe(6);
    expect(b?.pola).toBeUndefined();
  });

  it('kegiatan: beban induk disalin khusus kegiatan, kelas menjadi terdampak, induk tidak berubah', () => {
    const p = proyekSekolah('tahun');
    const g = p.kalender.find((x) => x.id === 'k-asaj')!;
    const sem = bebanInduk(p, semesterKegiatan(p, g));
    const rb = p.master.rombel.find((x) => !g.rombelTerdampak?.includes(x.id) && !g.rombelTidakAktif.includes(x.id) && sem.some((b) => b.rombelId === x.id && !b.nonTatapMuka && b.jp > 0))!;
    expect(rb).toBeTruthy();
    const target = sem.find((b) => b.rombelId === rb.id && !b.nonTatapMuka && b.jp > 0)!;
    const mapelKode = kodeMapel(p, target.mapelId)!;
    const indukSebelum = JSON.stringify(bebanInduk(p, semesterKegiatan(p, g)));
    const r = rencanakan(p, { kegiatanId: 'k-asaj' }, [{ op: 'ubahJp', sasaran: { rombel: [rb.kode], mapel: [mapelKode], guru: [p.master.guru.find((x) => x.id === target.guruId)!.kode] }, tambah: 1 }]);
    expect(r.ok).toBe(true);
    expect(r.perubahan[0]?.teks).toMatch(/menjadi kelas terdampak/);
    const g2 = r.proyek!.kalender.find((x) => x.id === 'k-asaj')!;
    expect(g2.rombelTerdampak).toContain(rb.id);
    const khusus = bebanKegiatan(r.proyek!, g2).find((x) => x.asal === target.id);
    expect(khusus?.jp).toBe(target.jp + 1);
    expect(khusus?.versiId).toBe(g.versiId);
    expect(JSON.stringify(bebanInduk(r.proyek!, semesterKegiatan(r.proyek!, g2)))).toBe(indukSebelum);
  });

  it('semua atau tidak sama sekali: satu instruksi salah membatalkan semuanya', () => {
    const p = proyekSekolah('tahun');
    const awal = JSON.stringify(p);
    const h = terapkanInstruksi(p, {}, [
      { op: 'ubahJp', sasaran: { rombel: ['XII TE 1'], mapel: ['PRE'] }, jp: 6 },
      { op: 'ubahJp', sasaran: { rombel: ['XII TE 1'], mapel: ['XXX'] }, jp: 2 },
    ]);
    expect(h.ok).toBe(false);
    expect(h.galat.join()).toMatch(/Kode mapel tidak dikenal: "XXX"/);
    expect(JSON.stringify(p)).toBe(awal);
  });

  it('batas JP dan hasil pembulatan dijaga', () => {
    const p = proyekSekolah('tahun');
    const h = terapkanInstruksi(p, {}, [{ op: 'ubahJp', sasaran: { rombel: ['XII TE 1'], mapel: ['PRE'] }, kali: 10 }]);
    expect(h.ok).toBe(false);
    expect(h.galat.join()).toMatch(/harus bilangan bulat 0 sampai 20/);
  });

  it('aturan guru: pada induk berlaku global, pada kegiatan menjadi aturan khusus kegiatan itu', () => {
    const p = proyekSekolah('tahun');
    const ins: Instruksi[] = [{ op: 'guruTidakTersedia', guru: 'BEN', hari: ['Jumat', 'Senin'], jam: [1, 2] }];
    const khusus = rencanakan(p, { kegiatanId: 'k-asas' }, ins);
    expect(khusus.ok).toBe(true);
    expect(khusus.proyek!.aturan.length).toBe(p.aturan.length);
    expect(khusus.proyek!.kalender.find((k) => k.id === 'k-asas')!.aturan?.length).toBe(2);
    const ok = rencanakan(p, {}, ins);
    expect(ok.ok).toBe(true);
    expect(ok.proyek!.aturan.length).toBe(p.aturan.length + 2);
    const baru = ok.proyek!.aturan.filter((a) => a.jenis === 'guruTidakTersedia' && a.jam.length === 2 && a.guruId === p.master.guru.find((x) => x.kode === 'BEN')!.id);
    expect(baru.map((a) => a.jenis === 'guruTidakTersedia' && a.hari).sort()).toEqual([0, 4]);
  });

  it('kunci ruang hanya pada kegiatan dan tercatat di kegiatan itu', () => {
    const p = proyekSekolah('tahun');
    const ins: Instruksi[] = [{ op: 'kunciRuang', ruang: ['G1', 'G2'], hari: ['Senin'], mulai: '07:00', selesai: '10:00' }];
    expect(rencanakan(p, {}, ins).ok).toBe(false);
    const r = rencanakan(p, { kegiatanId: 'k-tka1' }, ins);
    expect(r.ok).toBe(true);
    const g = r.proyek!.kalender.find((x) => x.id === 'k-tka1')!;
    const lama = p.kalender.find((x) => x.id === 'k-tka1')!;
    expect(g.ruangKunci?.length).toBe((lama.ruangKunci?.length ?? 0) + 1);
    expect(g.ruangKunci?.at(-1)).toMatchObject({ hari: [0], mulai: '07:00', selesai: '10:00' });
  });

  it('ruang beban: prioritas dan terlarang diganti, dan tidak boleh bertabrakan', () => {
    const p = proyekSekolah('tahun');
    const ok = rencanakan(p, {}, [{ op: 'ruangBeban', sasaran: { rombel: ['XII TE 1'], mapel: ['PRE'] }, prioritas: ['B2', 'B3'], terlarang: ['I1'] }]);
    expect(ok.ok).toBe(true);
    expect(ok.perubahan[0]?.teks).toMatch(/aturan mapel prioritas .* → B2, B3; terlarang → I1/);
    // satu konsep: tersimpan sebagai aturan mapel di Akses ruang semester, bukan di beban
    const q = ok.proyek!;
    const sem = daftarSemester(q)[0];
    const mapel = sem?.akses?.filter((a) => a.subjek.mapelIds?.length) ?? [];
    expect(mapel.map((a) => a.status).sort()).toEqual(['boleh', 'tidak']);
    const ruang = (k: string) => q.master.ruang.find((r) => r.kode === k)?.id;
    const bb = q.beban.find((b) => q.master.rombel.find((r) => r.id === b.rombelId)?.kode === 'XII TE 1' && q.master.mapel.find((m) => m.id === b.mapelId)?.kode === 'PRE' && !q.kalender.some((g) => g.versiId === b.versiId))!;
    const pd = denganAturan(q, undefined, sem);
    expect(pd.beban.find((b) => b.id === bb.id)?.ruangPrioritas).toEqual([ruang('B2'), ruang('B3')]);
    expect(ruangDilarang(pd, pd.beban.find((b) => b.id === bb.id)!).has(ruang('I1')!)).toBe(true);
    // aturan mapel lewat aksesRuang
    const u = uraiInstruksi([{ op: 'aksesRuang', mapel: ['PRE'], tingkat: ['XII'], jurusan: ['TE'], ruang: ['D1', 'C1'], status: 'boleh' }]);
    expect(u.galat).toEqual([]);
    expect(rencanakan(p, {}, u.instruksi).ok).toBe(true);
    expect(uraiInstruksi([{ op: 'aksesRuang', mapel: ['PRE'], ruang: ['D1'], status: 'utama' }]).galat).toHaveLength(1);
    expect(uraiInstruksi([{ op: 'aksesRuang', mapel: ['PRE'], ruang: [], status: 'tidak' }]).galat).toHaveLength(1);
    const bentrok = rencanakan(p, {}, [{ op: 'ruangBeban', sasaran: { rombel: ['XII TE 1'], mapel: ['PRE'] }, prioritas: ['B2'], terlarang: ['B2'] }]);
    expect(bentrok.ok).toBe(false);
  });

  it('hapus dan tambah beban mengikuti cara tab Beban', () => {
    const p = proyekSekolah('tahun');
    const r = rencanakan(p, {}, [
      { op: 'hapusBeban', sasaran: { rombel: ['XII TE 1'], mapel: ['BK'] } },
      { op: 'tambahBeban', rombel: ['XII TE 1'], mapel: 'BK', guru: 'MIF', jp: 2 },
    ]);
    expect(r.ok).toBe(true);
    const bk = bebanInduk(r.proyek!).filter((x) => kodeRombel(r.proyek!, x.rombelId) === 'XII TE 1' && kodeMapel(r.proyek!, x.mapelId) === 'BK');
    expect(bk.map((x) => x.jp)).toEqual([2]);
  });

  it('sasaran: kategori dan tingkat dicocokkan, kode asing dilaporkan', () => {
    const p = proyekSekolah('tahun');
    const c = cocokkanBeban(p, {}, { kategori: ['Jurusan TE'], tingkat: ['XII'] });
    expect(c.beban.length).toBeGreaterThan(0);
    expect(c.beban.every((b) => p.master.rombel.find((r) => r.id === b.rombelId)?.tingkat === 'XII')).toBe(true);
    expect(c.beban.every((b) => kategoriMapel(p.master.mapel.find((m) => m.id === b.mapelId)!, p.master.mapel) === 'Jurusan TE')).toBe(true);
    expect(cocokkanBeban(p, {}, { jurusan: ['ZZ'] }).galat.join()).toMatch(/Jurusan tidak dikenal/);
    expect(cocokkanBeban(p, {}, { guru: ['QQQ'] }).galat.join()).toMatch(/Kode guru tidak dikenal/);
  });

  it('susun cara "induk" hanya untuk kegiatan', () => {
    const p = proyekSekolah('tahun');
    const r = rencanakan(p, {}, [{ op: 'susun', cara: 'induk' }]);
    expect(r.ok).toBe(false);
    expect(r.galat.join()).toMatch(/hanya untuk kegiatan/);
    expect(rencanakan(p, {}, [{ op: 'susun', cara: 'lengkapi' }]).ok).toBe(true);
  });

  it('susun tidak mengubah data; hanya dicatat sebagai tindakan', () => {
    const p = proyekSekolah('tahun');
    const awal = JSON.stringify(p);
    const r = rencanakan(p, { kegiatanId: 'k-asas' }, [{ op: 'susun', cara: 'induk', detik: 20 }]);
    expect(r.ok).toBe(true);
    expect(r.susun).toEqual({ cara: 'induk', detik: 20 });
    expect(JSON.stringify(r.proyek)).toBe(awal);
  });
});

describe('AI: kebutuhan vs kapasitas dan kurangiKelebihan', () => {
  it('kelas yang kebutuhannya melebihi kapasitas terdaftar; ringkasData memuatnya untuk AI', async () => {
    const p = proyekSekolah('tahun');
    const { kebutuhanKapasitas } = await import('../src/ai/instruksi');
    const { ringkasData } = await import('../src/ai/prompt');
    const kk = kebutuhanKapasitas(p, { semesterId: 'genap' });
    expect(kk.kapasitas).toBe(48);
    const lebih = kk.kelas.filter((x) => x.selisih > 0);
    expect(lebih.length).toBeGreaterThan(0);
    expect(lebih.every((x) => x.butuh > 48)).toBe(true);
    const teks = ringkasData(p, { semesterId: 'genap' });
    expect(teks).toContain('KAPASITAS: 48 JP');
    expect(teks).toContain(`${lebih[0]?.kode} butuh ${lebih[0]?.butuh} (lebih ${lebih[0]?.selisih})`);
  });

  it('kurangiKelebihan mengurangi tepat selisihnya, hanya di kelas yang kelebihan, minimal 1 JP, tanpa menyentuh yang lain', async () => {
    const p = proyekSekolah('tahun');
    const { kebutuhanKapasitas } = await import('../src/ai/instruksi');
    const ktx = { semesterId: 'genap' };
    const sebelum = kebutuhanKapasitas(p, ktx);
    const lebih = sebelum.kelas.filter((x) => x.selisih > 0);
    const kat = [...new Set(bebanInduk(p, undefined).length ? p.master.mapel.map((m) => kategoriMapel(m, p.master.mapel)).filter((k) => k.startsWith('Jurusan')) : [])];
    const ins: Instruksi[] = [{ op: 'kurangiKelebihan', sasaran: { kategori: kat } }];
    const awal = JSON.stringify(p);
    const r = rencanakan(p, ktx, ins);
    expect(JSON.stringify(p)).toBe(awal); // pratinjau tidak mengubah data asli
    expect(r.ok).toBe(true);
    const sesudah = kebutuhanKapasitas(r.proyek!, ktx);
    const lebihLagi = sesudah.kelas.filter((x) => x.selisih > 0);
    const sisaTotal = lebihLagi.reduce((a, x) => a + x.selisih, 0);
    const kurangTotal = lebih.reduce((a, x) => a + x.selisih, 0) - sisaTotal;
    expect(kurangTotal).toBeGreaterThan(0);
    // JP yang berkurang sama dengan jumlah selisih (dikurangi sisa yang tidak bisa dipenuhi)
    const butuhSebelum = new Map(sebelum.kelas.map((x) => [x.kode, x.butuh]));
    for (const x of sesudah.kelas) {
      const dulu = butuhSebelum.get(x.kode) as number;
      if (dulu <= 48) expect(x.butuh).toBe(dulu); // kelas yang muat tidak disentuh
      else expect(x.butuh).toBeLessThan(dulu);
    }
    expect(r.perubahan.length).toBeGreaterThan(0);
    expect(r.perubahan.every((b) => /\d+ → \d+ JP/.test(b.teks))).toBe(true);
    expect(bebanInduk(r.proyek!).every((b) => b.nonTatapMuka || b.jp >= 1)).toBe(true);
  });

  it('tanpa kelas yang kelebihan: tidak ada perubahan, hanya peringatan', () => {
    const p = proyekSekolah('tahun');
    const r = rencanakan(p, { semesterId: 'genap' }, [{ op: 'kurangiKelebihan', sasaran: { rombel: ['XII TE 1'] } }]);
    expect(r.ok).toBe(true);
    expect(r.perubahan).toEqual([]);
    expect(r.peringatan.join(' ')).toMatch(/tidak ada kelas yang kebutuhan JP-nya melebihi kapasitas/);
  });

  it('kode asing pada sasaran ditolak seperti op lain', () => {
    const p = proyekSekolah('tahun');
    const r = rencanakan(p, { semesterId: 'genap' }, [{ op: 'kurangiKelebihan', sasaran: { rombel: ['ZZ 9'] } }]);
    expect(r.ok).toBe(false);
  });
});

describe('AI: ringkasan lintas periode', () => {
  it('sasaran Gasal tetap memperlihatkan kelebihan JP di Genap dan menandai sasaran saat ini', async () => {
    const p = proyekSekolah('tahun');
    const { ringkasData } = await import('../src/ai/prompt');
    const teks = ringkasData(p, { semesterId: 'gasal' });
    expect(teks).toContain('RINGKASAN LINTAS PERIODE');
    const baris = teks.split('\n').filter((x) => x.startsWith('semester:'));
    const gasal = baris.find((x) => x.startsWith('semester:gasal'));
    const genap = baris.find((x) => x.startsWith('semester:genap'));
    expect(gasal).toContain('[SASARAN CHAT SAAT INI]');
    expect(genap).toBeDefined();
    expect(genap).not.toContain('[SASARAN CHAT SAAT INI]');
    expect(genap).toMatch(/kelebihan: .*butuh 51 \(lebih 3\)/);
  });
});

describe('AI: instruksi lintas periode', () => {
  const KAT = ['Jurusan AT', 'Jurusan DKV', 'Jurusan TE'];

  it('periode "semua" dari sasaran Gasal mengurangi kelebihan di Genap tanpa menyentuh data asli', async () => {
    const p = proyekSekolah('tahun');
    const { kebutuhanKapasitas } = await import('../src/ai/instruksi');
    const awal = JSON.stringify(p);
    const r = rencanakan(p, { semesterId: 'gasal' }, [{ op: 'kurangiKelebihan', periode: 'semua', sasaran: { kategori: KAT } }]);
    expect(JSON.stringify(p)).toBe(awal);
    expect(r.ok).toBe(true);
    expect(r.perubahan.length).toBeGreaterThan(0);
    expect(r.perubahan.every((b) => b.teks.startsWith('[Genap 2026/2027] '))).toBe(true);
    expect(r.perubahan.every((b) => b.instruksi === 0)).toBe(true);
    expect(kebutuhanKapasitas(p, { semesterId: 'genap' }).kelas.some((x) => x.selisih > 0)).toBe(true);
    expect(kebutuhanKapasitas(r.proyek!, { semesterId: 'genap' }).kelas.some((x) => x.selisih > 0)).toBe(false);
    // peringatan umum tidak diulang per periode, dan tidak ada peringatan "tidak ada kelas" yang menyesatkan
    expect(r.peringatan.filter((x) => /JP dikurangi hanya pada kelas/.test(x))).toHaveLength(1);
    expect(r.peringatan.join(' ')).not.toMatch(/tidak ada kelas yang kebutuhan/);
  });

  it('ubahJp tambah 1 pada periode "semua": induk bertambah tepat 1 dan kegiatan yang mewarisinya tidak bertambah dua kali', async () => {
    const p = proyekSekolah('tahun');
    const { bebanInduk, bebanKegiatan, daftarSemester } = await import('../src/model/simpul');
    const sem = daftarSemester(p).find((s) => s.id === 'gasal')!;
    const contoh = bebanInduk(p, sem).find((b) => !b.nonTatapMuka && !b.paralel && b.jp < 10)!;
    const kodeR = p.master.rombel.find((x) => x.id === contoh.rombelId)!.kode;
    const kodeM = p.master.mapel.find((x) => x.id === contoh.mapelId)!.kode;
    const r = rencanakan(p, { semesterId: 'genap' }, [{ op: 'ubahJp', periode: 'semua', sasaran: { rombel: [kodeR], mapel: [kodeM] }, tambah: 1 }]);
    expect(r.ok).toBe(true);
    const q = r.proyek!;
    const bq = (id: string) => q.beban.find((x) => x.id === id)!;
    expect(bq(contoh.id).jp).toBe(contoh.jp + 1);
    // kegiatan yang mewarisi beban itu dari induk Gasal melihat tepat jp + 1 (bukan + 2)
    const g = q.kalender.find((x) => x.id === 'k-pkl-xii-gasal')!;
    expect(bebanKegiatan(q, g).find((b) => b.id === contoh.id)?.jp).toBe(contoh.jp + 1);
    // tidak ada beban yang naik lebih dari 1 JP, dan tidak ada salinan baru (kegiatan tidak dijadikan terdampak lagi)
    expect(q.beban.length).toBe(p.beban.length);
    for (const b of q.beban) {
      const asal = p.beban.find((x) => x.id === b.id);
      if (asal && !asal.nonTatapMuka) expect(b.jp - asal.jp).toBeLessThanOrEqual(1);
    }
  });

  it('daftar periode eksplisit, id asing ditolak, dan susun/kalender tidak boleh membawa periode', () => {
    const p = proyekSekolah('tahun');
    const ok = uraiInstruksi([{ op: 'ubahJp', periode: ['semester:genap', 'kegiatan:k-asas'], sasaran: { mapel: ['BI'] }, tambah: 1 }]);
    expect(ok.galat).toEqual([]);
    expect(ok.instruksi[0]).toMatchObject({ periode: ['semester:genap', 'kegiatan:k-asas'] });
    const asing = rencanakan(p, { semesterId: 'gasal' }, [{ op: 'ubahJp', periode: ['semester:xx'], sasaran: { mapel: ['BI'] }, tambah: 1 }]);
    expect(asing.ok).toBe(false);
    expect(asing.galat.join(' ')).toMatch(/Periode tidak dikenal/);
    expect(uraiInstruksi([{ op: 'susun', periode: 'semua' }]).galat.join(' ')).toMatch(/bidang tidak dikenal "periode"/);
    expect(uraiInstruksi([{ op: 'ubahJp', periode: 'sebagian', sasaran: { mapel: ['BI'] }, tambah: 1 }]).galat.join(' ')).toMatch(/periode/);
    expect(uraiInstruksi([{ op: 'ubahJp', periode: 'semua', sasaran: { mapel: ['BI'] }, tambah: 1 }]).instruksi[0]).toMatchObject({ periode: 'semua' });
  });

  it('kunciRuang dengan periode "semua" hanya mengunci pada kegiatan', () => {
    const p = proyekSekolah('tahun');
    const kode = p.master.ruang[0]!.kode;
    const r = rencanakan(p, { semesterId: 'gasal' }, [{ op: 'kunciRuang', periode: 'semua', ruang: [kode] }]);
    expect(r.ok).toBe(true);
    const jumlah = p.kalender.filter((g) => !g.agenda).length;
    expect(r.perubahan).toHaveLength(jumlah);
    expect(r.proyek!.kalender.filter((g) => !g.agenda).every((g) => g.ruangKunci?.some((k) => k.ruangIds.length === 1))).toBe(true);
  });
});

describe('AI: perbandingan beban antar semester', () => {
  it('memuat mapel yang lebih banyak di Genap daripada Gasal per kelompok kelas, dihitung kode', async () => {
    const p = proyekSekolah('tahun');
    const { ringkasData, barisPerbandingan, barisBebanRingkas } = await import('../src/ai/prompt');
    const teks = ringkasData(p, { semesterId: 'genap' });
    expect(teks).toContain('PERBANDINGAN BEBAN');
    const baris = barisPerbandingan(p);
    const at = baris.find((x) => x.startsWith('- X AT 1, X AT 2, X AT 3'));
    expect(at).toContain('total 48→51 JP');
    expect(at).toContain('IPA 5→6');
    expect(at).toContain('KKA 0→2');
    // elemen dijumlahkan ke induknya: DAT 10 + TAT 2 di Gasal = DAT 12 di Genap, bukan "DAT bertambah" dan bukan "TAT hilang"
    expect(at).not.toMatch(/DAT \d+→/);
    expect(at).not.toContain('TAT 2→0');
    expect(at).toContain('struktur elemen berbeda: DAT');
    // TAV 18 di XI TE 2/3 sama di kedua semester (elemen PRE, PMM, ... berganti struktur), tidak boleh tampil sebagai "TAV 0→18"
    const te = baris.find((x) => x.startsWith('- XI TE 2, XI TE 3'));
    expect(te).toContain('KIK 4→5');
    expect(te).not.toContain('TAV 0→18');
    // kelas yang baru aktif di Genap tetap tertulis per mapel dengan angka persisnya
    expect(baris.find((x) => x.startsWith('- XI TE 1:'))).toContain('TAV 0→18');
    const ringkas = barisBebanRingkas(p).join('\n');
    expect(ringkas).toContain('BEBAN RINGKAS Gasal');
    expect(ringkas).toContain('DAT 12 (DAT 10 + TAT 2)');
    expect(teks).toContain('BEBAN RINGKAS Genap');
    // satu semester saja: tidak ada perbandingan
    const satu = structuredClone(p);
    satu.semesters = satu.semesters?.slice(0, 1);
    expect(barisPerbandingan(satu)).toEqual([]);
  });
});

describe('AI: samakanBeban (samakan beban satu periode dengan periode lain)', () => {
  const jpDi = (p: ReturnType<typeof proyekSekolah>, semesterId: string, rombel: string, mapel: string) =>
    bebanKonteks(p, { semesterId })
      .filter((b) => kodeRombel(p, b.rombelId) === rombel && kodeMapel(p, b.mapelId) === mapel)
      .reduce((a, b) => a + b.jp, 0);

  it('Genap disamakan dengan Gasal: JP mapel yang ada di keduanya mengikuti Gasal, struktur yang hanya di satu sisi tidak diubah tetapi dilaporkan', () => {
    const p = proyekSekolah('tahun');
    const awal = JSON.stringify(p);
    const r = rencanakan(p, { semesterId: 'genap' }, [{ op: 'samakanBeban', dari: 'semester:gasal' }]);
    expect(JSON.stringify(p)).toBe(awal); // pratinjau tidak menyentuh data asli
    expect(r.ok).toBe(true);
    const q = r.proyek as ReturnType<typeof proyekSekolah>;
    expect(jpDi(p, 'genap', 'X DKV 1', 'IPA')).toBe(6);
    expect(jpDi(q, 'genap', 'X DKV 1', 'IPA')).toBe(5);
    // dipecah per guru di Gasal (5+5+5), satu beban 18 di Genap: mengikuti total Gasal
    expect(jpDi(q, 'genap', 'XI DKV 3', 'DKV')).toBe(15);
    // tidak ditambah/dihapus: KKA hanya ada di Genap, tetap 2; Gasal tidak berubah sama sekali
    expect(jpDi(q, 'genap', 'X DKV 1', 'KKA')).toBe(2);
    expect(jpDi(q, 'genap', 'X DKV 1', 'TAT')).toBe(0);
    expect(JSON.stringify(bebanKonteks(q, { semesterId: 'gasal' }))).toBe(JSON.stringify(bebanKonteks(p, { semesterId: 'gasal' })));
    const w = r.peringatan.join('\n');
    expect(w).toMatch(/beban disamakan JP-nya dengan Gasal/);
    expect(w).toMatch(/TIDAK diubah[^]*KKA 2/);
    expect(w).toMatch(/TIDAK ditambahkan[^]*TAT 2/);
    // X DKV masih 50 JP karena KKA 2 JP tidak ada di Gasal; dilaporkan, bukan disembunyikan
    expect(w).toMatch(/masih melebihi kapasitas \(48 JP\)[^]*X DKV 1[^]*= 50 JP/);
    // tiap baris perubahan memuat nilai lama dan baru
    expect(r.perubahan.some((b) => /X DKV 1 · IPA \(\w+\): 6 → 5 JP/.test(b.teks))).toBe(true);
    expect(r.perubahan.every((b) => b.instruksi === 0 && b.jenis === 'ubah')).toBe(true);
  });

  it('sasaran mempersempit; periode asal yang sama, tidak dikenal, atau bentuk salah ditolak', () => {
    const p = proyekSekolah('tahun');
    const r = rencanakan(p, { semesterId: 'genap' }, [{ op: 'samakanBeban', dari: 'semester:gasal', sasaran: { rombel: ['X DKV 1'] } }]);
    expect(r.ok).toBe(true);
    const q = r.proyek as ReturnType<typeof proyekSekolah>;
    expect(jpDi(q, 'genap', 'X DKV 1', 'IPA')).toBe(5);
    expect(jpDi(q, 'genap', 'X DKV 2', 'IPA')).toBe(6); // di luar sasaran
    expect(rencanakan(p, { semesterId: 'genap' }, [{ op: 'samakanBeban', dari: 'semester:genap' }]).galat.join()).toMatch(/sama dengan periode yang diubah/);
    expect(rencanakan(p, { semesterId: 'genap' }, [{ op: 'samakanBeban', dari: 'semester:x9' }]).galat.join()).toMatch(/tidak dikenal/);
    expect(rencanakan(p, { semesterId: 'genap' }, [{ op: 'samakanBeban', dari: 'kegiatan:tidak-ada' }]).galat.join()).toMatch(/tidak ditemukan/);
    expect(uraiInstruksi([{ op: 'samakanBeban', dari: 'gasal' }]).galat.join()).toMatch(/"dari" wajib/);
    expect(uraiInstruksi([{ op: 'samakanBeban', dari: 'semester:gasal', paksa: 1 }]).galat.join()).toMatch(/bidang tidak dikenal "paksa"/);
    expect(uraiInstruksi([{ op: 'samakanBeban', dari: 'semester:gasal', periode: ['semester:genap'] }])).toEqual({ instruksi: [{ op: 'samakanBeban', dari: 'semester:gasal', periode: ['semester:genap'] }], galat: [] });
  });

  it('periode berisi periode asal sendiri: periode asal dilewati, yang lain diubah', () => {
    const p = proyekSekolah('tahun');
    const r = rencanakan(p, { semesterId: 'gasal' }, [{ op: 'samakanBeban', dari: 'semester:gasal', periode: ['semester:gasal', 'semester:genap'] }]);
    expect(r.ok).toBe(true);
    const q = r.proyek as ReturnType<typeof proyekSekolah>;
    expect(jpDi(q, 'genap', 'X DKV 1', 'IPA')).toBe(5);
    expect(jpDi(q, 'gasal', 'X DKV 1', 'IPA')).toBe(5);
    expect(r.perubahan.every((b) => b.teks.startsWith('[Genap'))).toBe(true);
  });
});
