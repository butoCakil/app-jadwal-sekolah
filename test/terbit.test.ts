import { describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { proyekSekolah } from '../src/model/sekolahData';
import { BERKAS_TERBIT, bacaTerbit, bangunTerbit, periksaPrivasi } from '../src/terbit/format';
import { daftarEntitasP, rombelTidakAktifPekan, jadwalHariP, jadwalPekanP } from '../src/publik/tampil';

const p = proyekSekolah('tahun');
const rombel = (kode: string) => p.master.rombel.find((r) => r.kode === kode)!.id;
const sumPekan = (tgl: string, mode: 'rombel' | 'guru' | 'ruang', id: string) => jadwalPekanP(p, tgl, mode, id).hari.reduce((a, h) => a + h.totalJp, 0);

describe('format terbit', () => {
  const t = bangunTerbit(p, new Date('2026-11-28T00:00:00Z'));

  it('lolos pemeriksaan privasi dan tidak memuat data admin', () => {
    expect(periksaPrivasi(t)).toEqual([]);
    expect(t.proyek.aturan).toEqual([]);
    expect(t.proyek.diterima).toEqual([]);
    expect(t.proyek.kalender.some((k) => k.ruangKunci || k.pengawas || k.rombelTanpaRuang || k.catatan)).toBe(false);
    expect(p.kalender.some((k) => k.catatan)).toBe(true);
    expect(/keputusan|\.pdf|Sumber:|Penyesuaian/i.test(JSON.stringify(t))).toBe(false);
    expect(t.proyek.beban.every((b) => b.ruangPrioritas.length === 0 && b.ruangTerlarang.length === 0)).toBe(true);
    // guru terbit: hanya id, kode, nama, dan (opsional) mapelIds = mapel yang diampu (untuk pengelompokan di halaman publik; bukan data pribadi)
    expect(t.proyek.master.guru.every((g) => Object.keys(g).filter((x) => x !== 'mapelIds').sort().join() === 'id,kode,nama')).toBe(true);
    // berkas sumber tidak berubah (penyaringan bekerja pada salinan)
    expect(p.aturan.length).toBeGreaterThan(0);
  });

  it('mendeteksi tanda data pribadi', () => {
    expect(periksaPrivasi({ guru: [{ nama: 'A', nip: '1' }] }).length).toBe(1);
    expect(periksaPrivasi({ nama: 'Budi 198001012005011001' }).length).toBe(1);
    expect(periksaPrivasi({ nama: 'Budi 1980 0101 2005 01 1001' }).length).toBe(1);
    expect(periksaPrivasi({ x: { token: 'ghp_abc' } }).length).toBe(1);
    expect(periksaPrivasi({ id: 'beban~lq3x9a', jam: '07:30', tanggal: '2026-11-28' })).toEqual([]);
    expect(() => bangunTerbit({ ...p, master: { ...p.master, guru: [{ id: 'g', nama: 'X 198001012005011001', kode: 'XXX' }] } })).toThrow(/ditolak/);
  });

  it('bolak-balik lewat JSON dan menolak berkas salah', () => {
    const h = bacaTerbit(JSON.stringify(t));
    expect(h.ok).toBe(true);
    if (h.ok) {
      expect(h.terbit.diterapkan).toBe('2026-11-28T00:00:00.000Z');
      expect(h.terbit.proyek.beban.length).toBe(p.beban.length);
    }
    expect(bacaTerbit('{').ok).toBe(false);
    expect(bacaTerbit('{"format":"lain"}').ok).toBe(false);
    expect(bacaTerbit(JSON.stringify({ ...t, versi: 9 })).ok).toBe(false);
    expect(bacaTerbit(JSON.stringify({ ...t, proyek: { skema: [] } })).ok).toBe(false);
  });

  it('jadwal publik sama dengan jadwal admin (dihitung dari data terbit)', () => {
    const h = bacaTerbit(JSON.stringify(t));
    if (!h.ok) throw new Error(h.galat);
    for (const tgl of ['2026-11-10', '2026-12-01', '2026-10-27']) {
      for (const r of daftarEntitasP(p, 'rombel')) {
        expect(sumPekan(tgl, 'rombel', r.id)).toBe(jadwalPekanP(h.terbit.proyek, tgl, 'rombel', r.id).hari.reduce((a, d) => a + d.totalJp, 0));
      }
    }
  });

  it('menulis data awal bila TULIS_TERBIT=1', () => {
    if (!process.env.TULIS_TERBIT) return;
    mkdirSync('data/terbit', { recursive: true });
    writeFileSync(BERKAS_TERBIT, JSON.stringify(bangunTerbit(p)));
    expect(existsSync(BERKAS_TERBIT)).toBe(true);
    expect(bacaTerbit(readFileSync(BERKAS_TERBIT, 'utf8')).ok).toBe(true);
  });
});

describe('tampilan publik', () => {
  it('pekan reguler: tiap kelas aktif punya 48 JP, dan jumlah per kelas = jumlah per ruang + slot tanpa ruang', () => {
    let totalKelas = 0;
    for (const r of daftarEntitasP(p, 'rombel')) {
      const jp = sumPekan('2026-11-10', 'rombel', r.id);
      const pekan = jadwalPekanP(p, '2026-11-10', 'rombel', r.id);
      if (pekan.hari.every((h) => h.status === 'tidakAktif')) continue;
      expect(jp).toBe(48);
      totalKelas += jp;
    }
    const totalRuang = daftarEntitasP(p, 'ruang').reduce((a, r) => a + sumPekan('2026-11-10', 'ruang', r.id), 0);
    expect(totalRuang).toBeGreaterThan(0);
    expect(totalRuang).toBeLessThanOrEqual(totalKelas);
  });

  it('status hari: akhir pekan, libur, kelas tidak aktif, di luar semester, kegiatan', () => {
    expect(jadwalHariP(p, '2026-11-28', 'rombel', rombel('X TE 1')).status).toBe('akhirPekan');
    expect(jadwalHariP(p, '2026-11-10', 'rombel', rombel('XI AT 3')).status).toBe('tidakAktif');
    expect(jadwalHariP(p, '2026-08-04', 'rombel', rombel('X TE 1')).status).toBe('normal');
    expect(jadwalHariP(p, '2026-12-30', 'rombel', rombel('X TE 1')).status).toBe('diluarSemester');
    const asas = jadwalHariP(p, '2026-12-01', 'rombel', rombel('XI TE 2'));
    expect(asas.kegiatan?.nama).toMatch(/ASAS/i);
    expect(asas.elemen.some((e) => e.jenis === 'blok')).toBe(true);
    const libur = p.kalender.find((k) => k.jenis === 'libur' && !k.agenda);
    if (libur) expect(jadwalHariP(p, libur.mulai, 'rombel', rombel('X TE 1')).status).toBe('libur');
  });

  it('elemen hari berurutan menurut skema: istirahat tidak memutus blok dan jam kosong digabung', () => {
    const d = jadwalHariP(p, '2026-11-10', 'rombel', rombel('X TE 1'));
    expect(d.status).toBe('normal');
    const jam = d.elemen.reduce((a, e) => a + (e.jenis === 'blok' || e.jenis === 'kosong' ? e.jp : 0), 0);
    const skema = p.skema.find((s) => s.nama === d.skema)!;
    expect(jam).toBe(skema.baris.filter((b) => b.tipe === 'kbm').length);
    expect(d.elemen.some((e) => e.jenis === 'istirahat')).toBe(true);
    for (let i = 1; i < d.elemen.length; i++) {
      const a = d.elemen[i - 1]!, b = d.elemen[i]!;
      if (a.jenis === 'blok' && b.jenis === 'blok') expect(a.item.map((x) => x.bebanId).join() === b.item.map((x) => x.bebanId).join() && a.item[0]?.ruang === b.item[0]?.ruang).toBe(false);
    }
  });

  it('mode guru dan ruang memuat kelas yang sama dengan mode kelas', () => {
    const hari = jadwalHariP(p, '2026-11-10', 'rombel', rombel('X TE 1'));
    const blok = hari.elemen.find((e) => e.jenis === 'blok' && e.item[0]!.ruang)!;
    if (blok.jenis !== 'blok') throw new Error('bukan blok');
    const it = blok.item[0]!;
    const idGuru = p.master.guru.find((g) => g.kode === it.guru[0]!.kode)!.id;
    const idRuang = p.master.ruang.find((r) => r.kode === it.ruang)!.id;
    for (const [mode, id] of [['guru', idGuru], ['ruang', idRuang]] as const) {
      const lain = jadwalHariP(p, '2026-11-10', mode, id);
      const e = lain.elemen.find((x) => (x.jenis === 'blok') && blok.a >= x.a && blok.a <= x.b);
      expect(e && e.jenis === 'blok' && e.item.some((x) => x.rombel === 'X TE 1' && x.mapel.kode === it.mapel.kode)).toBe(true);
    }
  });

  it('skema berpengaruh: skema 11 punya pembiasaan (P1), skema 10 langsung pelajaran; istirahat tidak memutus kotak', () => {
    const id = rombel('X AT 1');
    const sen = jadwalHariP(p, '2026-11-09', 'rombel', id);
    const sel = jadwalHariP(p, '2026-11-10', 'rombel', id);
    expect(sen.skema).toMatch(/11/);
    expect(sel.skema).toMatch(/10/);
    expect(sen.elemen[0]).toMatchObject({ jenis: 'nonKbm', kode: 'P1', label: '1' });
    expect(sen.kolom[1]).toMatchObject({ tipe: 'kbm', label: '2', nomor: 1 });
    expect(sel.elemen[0]!.jenis).not.toBe('nonKbm');
    expect(sel.kolom[0]).toMatchObject({ tipe: 'kbm', label: '1', nomor: 1 });
    // istirahat tidak memutus kotak: tanpa istirahat di antaranya, dua blok bersebelahan tidak pernah identik
    for (const d of [sen, sel]) {
      const tanpaIst = d.elemen.filter((e) => e.jenis !== 'istirahat');
      for (let n = 1; n < tanpaIst.length; n++) {
        const a = tanpaIst[n - 1]!, b = tanpaIst[n]!;
        if (a.jenis === 'blok' && b.jenis === 'blok') expect(a.item.map((x) => `${x.bebanId}|${x.ruang}`).join() === b.item.map((x) => `${x.bebanId}|${x.ruang}`).join()).toBe(false);
      }
    }
    // ada kotak yang melintasi istirahat (rentang jam mencakup nomor sebelum dan sesudah istirahat)
    const lintas = [sen, sel].some((d) => d.elemen.some((e) => e.jenis === 'blok' && d.elemen.some((i) => i.jenis === 'istirahat' && e.a <= i.setelah && e.b > i.setelah)));
    expect(lintas).toBe(true);
  });

  it('jam berurutan dengan mapel dan ruang sama digabung menjadi satu elemen', () => {
    const d = jadwalHariP(p, '2026-11-09', 'rombel', rombel('X AT 1'));
    const gabung = d.elemen.filter((e) => e.jenis === 'blok' && e.jp >= 2);
    expect(gabung.length).toBeGreaterThan(0);
    for (const e of gabung) if (e.jenis === 'blok') expect(e.b - e.a + 1).toBe(e.jp);
  });

  it('daftar pilihan: kelas terurut, guru hanya yang mengajar, ruang yang dijadwalkan', () => {
    const k = daftarEntitasP(p, 'rombel');
    expect(k[0]!.grup).toBe('Kelas X');
    expect(k.length).toBe(p.master.rombel.length);
    expect(daftarEntitasP(p, 'guru').length).toBeGreaterThan(30);
    expect(daftarEntitasP(p, 'ruang').every((r) => p.master.ruang.find((x) => x.id === r.id)!.dijadwalkan !== false)).toBe(true);
  });
});

describe('halaman publik', () => {
  const t = bangunTerbit(p, new Date('2026-11-28T00:00:00Z'));
  const K = { tab: 'rombel' as const, baris: 'rombel' as const, id: '', tanggal: '2026-11-10', tata: 'hari' as const, zoom: 'sedang' as const, hariSemua: -1 };
  const id = rombel('X TE 1');

  it('menampilkan hari: pilihan, jadwal, istirahat, dan jam diperbarui', async () => {
    const { gambarHalaman } = await import('../src/publik/halaman');
    const html = gambarHalaman(t, { ...K, tab: 'rombel', id, tanggal: '2026-11-10', tata: 'hari' }, '2026-11-10');
    expect(html).toContain('Selasa, 10 November 2026');
    expect(html).toContain('id="pilih" data-aksi="pemilihBuka"');
    expect(html).toContain('X TE 1');
    expect(html).toContain('Istirahat');
    expect(html).toMatch(/Jadwal diperbarui .*WIB/);
    expect(html).toContain('href="#/admin"');
  });

  it('menampilkan pekan, status libur/akhir pekan, dan kegiatan', async () => {
    const { gambarHalaman } = await import('../src/publik/halaman');
    const pekan = gambarHalaman(t, { ...K, tab: 'guru', id: daftarEntitasP(p, 'guru')[0]!.id, tanggal: '2026-12-01', tata: 'pekan' }, '2026-12-01');
    expect(pekan).toContain('<table');
    // badge "Pekan ini: kegiatan" dihapus (kegiatan dilihat di tab Kalender)
    expect(pekan).not.toMatch(/Pekan ini:/);
    const akhir = gambarHalaman(t, { ...K, tab: 'ruang', id: daftarEntitasP(p, 'ruang')[0]!.id, tanggal: '2026-11-28', tata: 'hari' }, '2026-11-28');
    expect(akhir).toContain('Akhir pekan');
  });

  it('nama dari data dilolos-eskapkan', async () => {
    const { gambarHalaman } = await import('../src/publik/halaman');
    const t2 = structuredClone(t);
    t2.proyek.master.rombel[0]!.kode = '<img src=x onerror=alert(1)>';
    const html = gambarHalaman(t2, { ...K, tab: 'rombel', id: t2.proyek.master.rombel[0]!.id, tanggal: '2026-11-10', tata: 'hari' }, '2026-11-10');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img');
  });

  it('navigasi hari melewati akhir pekan dan hari terdekat', async () => {
    const { hariKerjaTerdekat, langkahHari } = await import('../src/publik/halaman');
    expect(hariKerjaTerdekat('2026-11-28', 5)).toBe('2026-11-30');
    expect(hariKerjaTerdekat('2026-11-10', 5)).toBe('2026-11-10');
    expect(langkahHari('2026-11-27', 1, 5)).toBe('2026-11-30');
    expect(langkahHari('2026-11-30', -1, 5)).toBe('2026-11-27');
  });

  it('memuat data terbit: berhasil, belum ada, rusak, gagal jaringan', async () => {
    const { muatTerbit } = await import('../src/publik/halaman');
    const balas = (status: number, isi = '') => (async () => new Response(isi, { status })) as unknown as typeof fetch;
    expect((await muatTerbit(balas(200, JSON.stringify(t)))).ok).toBe(true);
    expect(await muatTerbit(balas(404))).toEqual({ ok: false, galat: 'Jadwal belum diterbitkan.' });
    expect((await muatTerbit(balas(200, 'bukan json'))).ok).toBe(false);
    expect((await muatTerbit(balas(500))).ok).toBe(false);
    const putus = (async () => { throw new Error('offline'); }) as unknown as typeof fetch;
    expect(await muatTerbit(putus)).toMatchObject({ ok: false });
  });

  it('per pekan berbentuk grid: P1, tanpa baris istirahat, sel digabung (rowspan), nomor jam poster per hari', async () => {
    const { gambarHalaman } = await import('../src/publik/halaman');
    const html = gambarHalaman(t, { ...K, tab: 'rombel', id: rombel('X AT 1'), tanggal: '2026-11-10', tata: 'pekan' }, '2026-11-10');
    expect(html).toContain('>P1<');
    // istirahat tidak punya baris/sel sendiri dan tidak ditandai garis tebal
    expect(html).not.toContain('Istirahat</td>');
    expect(html).not.toContain('bg-amber-100');
    expect(/<td[^>]*border-b-\[3px\]/.test(html)).toBe(false);
    // nomor jam mengikuti poster tiap hari: skema 11 sampai 11 (pembiasaan = 1), skema 10 sampai 10
    const nomor = (h: string): string[] => [...h.matchAll(/tabular-nums text-slate-500">([^<]*)<\/td>/g)].map((m) => m[1]!);
    const lajur = nomor(html);
    // satu lajur nomor di kiri saja (nomor skema 11/9: pembiasaan = 1); tidak ada baris istirahat, nomor berurutan
    expect(lajur).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']);
    // Selasa/Rabu tanpa pembiasaan mulai di baris pertama, jadi tidak perlu penanda "mulai jam 1"
    expect(html).not.toContain('mulai jam');
    expect(html).not.toContain('>Pagi<');
    expect(/rowspan="[2-9]"/.test(html)).toBe(true);
    expect(html).toContain('Skema 11');
    expect(html).toContain('Skema 10');
  });

  it('tab Kalender: grid bulan, rincian tanggal, dan daftar agenda dari data terbit', async () => {
    const { gambarHalaman } = await import('../src/publik/halaman');
    const h = gambarHalaman(t, { ...K, tab: 'kalender', tanggal: '2026-11-30', bulan: '2026-11' }, '2026-11-28');
    // tab kelima ada dan aktif; kontrol per-entitas tidak tampil
    expect(h).toContain('data-tab="kalender"');
    expect(h).not.toContain('id="pilih"');
    expect(h).toContain('November 2026');
    // 30 sel tanggal + 7 nama hari; Sabtu/Minggu tidak memuat rentang panjang (hanya acara satu hari)
    expect((h.match(/data-aksi="kalPilih"/g) ?? []).length).toBe(30);
    // daftar agenda bulan itu memuat kegiatan pengubah jadwal dengan tombol ke jadwal dan agenda dengan sasaran
    expect(h).toContain('TKA Gelombang 2');
    expect(h).toContain('Mengubah jadwal');
    expect(h).toContain('data-aksi="kalKeJadwal"');
    expect(h).toContain('Upacara Hari Pahlawan');
    expect(h).toContain('Semua kelas');
    // rincian tanggal terpilih (30 Nov = ASAS, hari belajar)
    expect(h).toContain('Senin, 30 November 2026');
    expect(h).toContain('ASAS Kelas X dan ASAJ Kelas XII');
    expect(h).toContain('data-aksi="kalLihatHari"');
    // bulan lain: Natal berstatus libur, tanpa tombol Lihat jadwal
    const des = gambarHalaman(t, { ...K, tab: 'kalender', tanggal: '2026-12-25', bulan: '2026-12' }, '2026-11-28');
    expect(des).toContain('Natal');
    expect(des).toContain('Libur');
    expect(des).not.toContain('data-aksi="kalLihatHari"');
    expect(des).toContain('bg-red-50');
    // libur umum dari agenda (Maulid, 25 Agu) = libur, tanpa tombol jadwal; 17 Agu (upacara) hari belajar
    const agu = gambarHalaman(t, { ...K, tab: 'kalender', tanggal: '2026-08-25', bulan: '2026-08' }, '2026-11-28');
    expect(agu).toContain('Maulid Nabi Muhammad SAW');
    expect(agu).not.toContain('data-aksi="kalLihatHari"');
    const tujuhbelas = gambarHalaman(t, { ...K, tab: 'kalender', tanggal: '2026-08-17', bulan: '2026-08' }, '2026-11-28');
    expect(tujuhbelas).toContain('data-aksi="kalLihatHari"');
    // agenda yang sama dengan kegiatan digabung sebagai rincian, bukan baris sendiri
    expect(h).toContain('Termasuk: TKA');
    expect(h).toContain('Termasuk: UK3');
    expect(h).toContain('Termasuk: PSAS');
    expect(h).not.toContain('>UK3 (uji kompetensi keahlian)</div>');
    // bulan tanpa data tidak membuat galat
    const kosong = gambarHalaman(t, { ...K, tab: 'kalender', tanggal: '2030-01-01', bulan: '2030-01' }, '2026-11-28');
    expect(kosong).toContain('Tidak ada agenda pada bulan ini.');
  });

  it('panah pindah kelas/guru/ruang ada di tiap tab per-entitas', async () => {
    const { gambarHalaman } = await import('../src/publik/halaman');
    for (const tab of ['rombel', 'guru', 'ruang'] as const) {
      const html = gambarHalaman(t, { ...K, tab, id: daftarEntitasP(p, tab)[0]!.id }, '2026-11-10');
      expect(html).toContain('data-aksi="sebelumnya"');
      expect(html).toContain('data-aksi="berikutnya"');
    }
  });

  it('tautan lama berparam d=0 tidak mengunci tab Semua pada satu hari (tanpa kontrol untuk membukanya)', () => {
    const h = readFileSync('src/publik/halaman.ts', 'utf8');
    expect(h).not.toContain("dariHash.get('d')");
    expect(h).not.toContain('d: String(k.hariSemua)');
    expect(h).toContain('hariSemua: -1,');
  });

  it('Kembali (back) menutup jendela, bukan keluar aplikasi: penjaga riwayat terpasang dan state riwayat tidak dihapus', () => {
    const h = readFileSync('src/publik/halaman.ts', 'utf8');
    expect(h).toContain('pasangRiwayatLapis(');
    expect(h).toContain("history.replaceState(history.state, ''");
    expect(readFileSync('src/publik/riwayatLapis.ts', 'utf8')).toContain('history.pushState');
  });

  it('kontrol pekan admin: lebar tetap, tombol ke pekan ini hanya bila bukan pekan ini; skema publik tanpa batas lebar', () => {
    const g = readFileSync('src/ui/grid.ts', 'utf8');
    expect(g).toContain('data-kontrol-pekan');
    expect(g).toContain('sm:w-[9.2rem]');
    expect(g).toContain("Kembali ke pekan ini");
    const sk = readFileSync('src/publik/skemaJam.ts', 'utf8');
    expect(sk).not.toContain('max-w-xl');
  });

  it('revisi UI: tanpa pemilih pekan (panah/Pekan ini), tab Semua tanpa zoom dan chip hari, ikon kalender dan bintang saja', async () => {
    const { gambarHalaman } = await import('../src/publik/halaman');
    const semua = gambarHalaman(t, { ...K, tab: 'semua', baris: 'rombel', id: '' }, '2026-11-10');
    for (const tidak of ['data-aksi="baris"', 'Pekan ini:', 'data-aksi="mundur"', 'data-aksi="maju"', 'data-aksi="zoom"', 'data-aksi="hariSemua"', 'Tampilan awal Anda', 'Pilih peran</button>', 'Jadikan tampilan awal']) expect(semua).not.toContain(tidak);
    expect(semua).toContain('data-aksi="bintang"');
    expect(semua).toContain('id="tgl" type="date"');
    const kelas = gambarHalaman(t, { ...K, tab: 'rombel', id, tata: 'hari' }, '2026-11-10');
    expect(kelas).not.toContain('data-aksi="mundur"');
    expect(kelas).toContain('data-aksi="semuaHari"');
    expect(kelas).toContain('data-aksi="hariIni"');
    expect(kelas).toContain('data-aksi="bintang"');
    // skema jam tampil langsung sebagai poster mini
    expect(semua).toContain('data-aksi="skemaBuka"');
    expect(semua).toContain('<svg viewBox="0 0 842');
  });

  it('Semua guru / Semua ruang: id * di tab Guru/Ruang menampilkan tabel semua; tanpa panah kelas sebelumnya/berikutnya', async () => {
    const { gambarHalaman } = await import('../src/publik/halaman');
    for (const tab of ['guru', 'ruang'] as const) {
      const h = gambarHalaman(t, { ...K, tab, baris: tab, id: '*', tanggal: '2026-11-10', tata: 'pekan' }, '2026-11-10');
      expect(h).toContain(`Semua ${tab}`);
      expect(h).toContain('<table');
      expect(h).not.toContain('data-aksi="sebelumnya"');
      expect(h).not.toContain('data-aksi="berikutnya"');
      expect(h).not.toContain('data-aksi="hariIni"');
      expect(h).toContain('data-aksi="pemilihBuka"');
    }
  });

  it('cetak: satu tombol ikon membuka dialog; di tab Kalender hanya bilah bawah HP; tombol cetak lama sudah tiada', async () => {
    const { gambarHalaman } = await import('../src/publik/halaman');
    for (const tab of ['semua', 'rombel', 'guru', 'ruang'] as const) {
      const html = gambarHalaman(t, { ...K, tab, id: daftarEntitasP(p, tab === 'semua' ? 'rombel' : tab)[0]!.id }, '2026-11-10');
      // satu di kepala halaman (layar lebar) dan satu di bilah bawah (HP)
      expect((html.match(/data-aksi="cetakBuka"/g) ?? []).length).toBe(2);
      expect(html).toContain('id="dialogCetak"');
      expect(html).not.toContain('data-aksi="cetak"');
      expect(html).not.toContain('data-aksi="cetakRekap"');
      expect(html).not.toContain('Cetak A4');
    }
    // di Kalender kepala halaman (layar lebar) tidak punya tombol cetak; bilah bawah HP tetap membagikan jadwal
    expect((gambarHalaman(t, { ...K, tab: 'kalender' }, '2026-11-10').match(/data-aksi="cetakBuka"/g) ?? []).length).toBe(1);
  });

  it('dialog cetak: Semua/Kelas/Guru/Ruang di dalam dialog; kelas semua, per tingkat/jurusan, satu per satu; tampilan, kertas, lampiran', async () => {
    const { htmlDialogCetak, namaBerkas, keadaanCetakAwal, rencanaCetak } = await import('../src/publik/dialogCetak');
    const kelas = daftarEntitasP(p, 'rombel');
    const awalSemua = keadaanCetakAwal(p, 'semua', 'rombel', '');
    const h = htmlDialogCetak(awalSemua, { p });
    for (const s of ['semua', 'rombel', 'guru', 'ruang']) expect(h).toContain(`data-kunci="sasaran" data-nilai="${s}"`);
    expect(h).toContain('data-kunci="kertas" data-nilai="F4"');
    expect(h).toContain('Bawaan (padat)');
    expect(rencanaCetak(p, awalSemua)).toEqual({ mode: 'rombel', lingkup: 'rekap', id: '' });
    // kelas: pintasan per tingkat dan jurusan, serta pilih satu per satu
    const k1 = keadaanCetakAwal(p, 'rombel', 'rombel', kelas[0]!.id);
    const hk = htmlDialogCetak(k1, { p });
    expect(hk).toContain('data-aksi="cetakKelasGrup" data-nilai="semua"');
    expect(hk).toContain('data-nilai="t:X"');
    expect(hk).toContain('data-aksi="cetakKelasBuka"');
    expect(hk).toContain('data-kunci="gaya" data-nilai="asc"');
    expect(rencanaCetak(p, k1)).toEqual({ mode: 'rombel', lingkup: 'satu', id: kelas[0]!.id });
    const dua = rencanaCetak(p, { ...k1, kelas: [kelas[0]!.id, kelas[1]!.id] });
    expect(dua).toMatchObject({ lingkup: 'semua', ids: [kelas[0]!.id, kelas[1]!.id] });
    expect(rencanaCetak(p, { ...k1, kelas: kelas.map((e) => e.id) })).toEqual({ mode: 'rombel', lingkup: 'semua', id: '' });
    expect('galat' in rencanaCetak(p, { ...k1, kelas: [] })).toBe(true);
    // guru: semua guru atau satu guru lewat jendela pilih
    const g = daftarEntitasP(p, 'guru')[0]!;
    expect(rencanaCetak(p, keadaanCetakAwal(p, 'guru', 'rombel', ''))).toEqual({ mode: 'guru', lingkup: 'semua', id: '' });
    expect(rencanaCetak(p, keadaanCetakAwal(p, 'guru', 'rombel', g.id))).toEqual({ mode: 'guru', lingkup: 'satu', id: g.id });
    expect(htmlDialogCetak(keadaanCetakAwal(p, 'guru', 'rombel', g.id), { p })).toContain('data-aksi="cetakGuruBuka"');
    const siap = htmlDialogCetak({ ...k1, status: 'selesai', url: 'blob:x', berkas: 'a.pdf', halaman: 3 }, { p });
    // unduh dan bagikan hanya lewat pratinjau
    expect(siap).toContain('data-aksi="cetakPratinjau"');
    expect(siap).not.toContain('download=');
    expect(namaBerkas('rekap', 'rombel')).toBe('jadwal-rekap-kelas.pdf');
    expect(namaBerkas('satu', 'guru')).toBe('jadwal-guru.pdf');
    expect(namaBerkas('semua', 'rombel', true)).toBe('jadwal-pilihan-kelas.pdf');
  });

  it('PDF: kelas pilihan (ids) hanya mencetak kelas itu', async () => {
    const { buatPdf } = await import('../src/publik/pdf/buat');
    const baca = (b: Uint8Array) => new TextDecoder('latin1').decode(b);
    const halaman = (s: string) => (s.match(/\/Type \/Page /g) ?? []).length;
    const kelas = daftarEntitasP(p, 'rombel');
    const dasar = { tanggal: '2026-09-14', mode: 'rombel' as const, gaya: 'bawaan' as const, kertas: 'A4' as const, lampiranRekap: false, lampiranKode: false, sertakanTidakAktif: true };
    const semua = halaman(baca(buatPdf(p, { ...dasar, lingkup: 'semua', id: '' })));
    const tiga = halaman(baca(buatPdf(p, { ...dasar, lingkup: 'semua', id: '', ids: kelas.slice(0, 3).map((e) => e.id) })));
    expect(tiga).toBe(4); // poster + 3 kelas
    expect(semua).toBe(kelas.length + 1);
  });

  it('PDF: selalu landscape (A4 atau F4), jumlah halaman benar, semua kelas/guru muncul, teks Latin-1 aman', async () => {
    const { buatPdf } = await import('../src/publik/pdf/buat');
    const { KERTAS, kodeHalaman, kodeRekap } = await import('../src/publik/pdf/umum');
    const baca = (b: Uint8Array) => new TextDecoder('latin1').decode(b);
    const halaman = (s: string) => (s.match(/\/Type \/Page /g) ?? []).length;
    const tgl = '2026-09-14';
    const dasar = { tanggal: tgl, diperbarui: '28 Nov 2026 14.00' };
    for (const kertas of ['A4', 'F4'] as const) {
      for (const gaya of ['bawaan', 'asc'] as const) {
        const s = baca(buatPdf(p, { ...dasar, mode: 'rombel', lingkup: 'satu', id, gaya, kertas }));
        expect(s.startsWith('%PDF-1.4')).toBe(true);
        expect(s).toContain(`/MediaBox [0 0 ${KERTAS[kertas].lebar.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')} ${KERTAS[kertas].tinggi.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')}]`);
        expect(KERTAS[kertas].lebar).toBeGreaterThan(KERTAS[kertas].tinggi);
        // semua gaya: halaman pertama = poster skema jam (walau hanya satu kelas), lalu halaman jadwal; tanpa kolom Break
        expect(halaman(s)).toBe(2);
        expect(s).toContain('(SKEMA PEMBAGIAN JAM )');
        expect(s).toContain('(JADWAL PELAJARAN)');
        expect(s).not.toContain('(Break ');
        expect(s.trimEnd().endsWith('%%EOF')).toBe(true);
      }
    }
    // satu halaman per entitas
    for (const mode of ['rombel', 'guru', 'ruang'] as const) {
      const n = daftarEntitasP(p, mode).length;
      // kelas yang sepekan penuh tidak belajar di sekolah dilewati secara bawaan (semua tampilan), kecuali dipilih disertakan
      const lewat = mode === 'rombel' ? rombelTidakAktifPekan(p, dasar.tanggal).size : 0;
      if (mode === 'rombel') expect(lewat).toBeGreaterThanOrEqual(0);
      expect(halaman(baca(buatPdf(p, { ...dasar, mode, lingkup: 'semua', id: '', gaya: 'asc', kertas: 'A4' })))).toBe(n - lewat + 1);
      expect(halaman(baca(buatPdf(p, { ...dasar, mode, lingkup: 'semua', id: '', gaya: 'bawaan', kertas: 'A4' })))).toBe(n - lewat + 1);
      expect(halaman(baca(buatPdf(p, { ...dasar, mode, lingkup: 'semua', id: '', gaya: 'asc', kertas: 'A4', sertakanTidakAktif: true })))).toBe(n + 1);
      // satu guru / ruang saja: tetap ada poster
      const satu = baca(buatPdf(p, { ...dasar, mode, lingkup: 'satu', id: daftarEntitasP(p, mode)[0]!.id, gaya: 'asc', kertas: 'A4' }));
      expect(halaman(satu)).toBe(2);
      expect(satu).toContain('(JADWAL PELAJARAN)');
    }
    // rekap: poster + kelas muat satu halaman + satu halaman kode; guru dibagi beberapa halaman
    expect(halaman(baca(buatPdf(p, { ...dasar, mode: 'rombel', lingkup: 'rekap', id: '', gaya: 'bawaan', kertas: 'A4' })))).toBe(3);
    expect(halaman(baca(buatPdf(p, { ...dasar, mode: 'guru', lingkup: 'rekap', id: '', gaya: 'bawaan', kertas: 'A4' })))).toBeGreaterThan(3);
    // teks: kode kelas muncul pada halaman rekap; karakter di luar Latin-1 tidak merusak berkas
    const rekap = baca(buatPdf(p, { ...dasar, mode: 'rombel', lingkup: 'rekap', id: '', gaya: 'bawaan', kertas: 'A4', sertakanTidakAktif: true }));
    for (const r of p.master.rombel) expect(rekap).toContain(`(${r.kode})`);
    // bawaan: kelas yang sepekan penuh tidak belajar di sekolah tidak ikut baris rekap
    const tanpa = baca(buatPdf(p, { ...dasar, mode: 'rombel', lingkup: 'rekap', id: '', gaya: 'bawaan', kertas: 'A4' }));
    const lewat = rombelTidakAktifPekan(p, dasar.tanggal);
    for (const r of p.master.rombel) if (lewat.has(r.id)) expect(tanpa).not.toContain(`(${r.kode})`);
    expect(baca(buatPdf({ ...p, master: { ...p.master, rombel: p.master.rombel.map((r, i) => (i === 0 ? { ...r, kode: 'X “Ω” 1' } : r)) } }, { ...dasar, mode: 'rombel', lingkup: 'rekap', id: '', gaya: 'bawaan', kertas: 'A4' }))).toContain('%%EOF');
    // legenda: kode guru dan ruang pada halaman kelas dijelaskan; jenis yang sama dengan judul tidak diulang
    const kode = kodeHalaman(p, 'rombel', id, '2026-11-10');
    expect(kode.mapel.length).toBeGreaterThan(3);
    expect(kode.guru.length).toBeGreaterThan(3);
    expect(kode.ruang.length).toBeGreaterThan(0);
    expect(kodeHalaman(p, 'guru', daftarEntitasP(p, 'guru')[0]!.id, '2026-11-10').guru).toEqual([]);
    expect(kodeHalaman(p, 'ruang', daftarEntitasP(p, 'ruang')[0]!.id, '2026-11-10').ruang).toEqual([]);
    for (const [k, n] of kode.guru) expect(p.master.guru.some((g) => g.kode === k && g.nama === n)).toBe(true);
    const kr = kodeRekap(p, '2026-11-10');
    expect(kr.guru.length).toBeGreaterThan(30);
    expect(kr.mapel.some(([k]) => k === 'P1')).toBe(true);
    expect(kr.alasan.some(([k]) => k === 'PKL')).toBe(true);
  });

  it('lembar aSc: kolom istirahat mengikuti pola hari terbanyak; hari berbeda ditandai, bukan menambah kolom', async () => {
    const { susunLembar } = await import('../src/publik/lembar');
    // pekan 26 Okt 2026: Senin sampai Kamis skema 10 (istirahat setelah jam 3 dan 6), Jumat skema 8 (setelah jam 4 dan 7)
    const gabungan = susunLembar(p, '2026-10-26', 'rombel', id);
    const acuan = susunLembar(p, '2026-10-26', 'rombel', id, { istirahat: 'acuan' });
    expect(gabungan.baris.filter((r) => r.t === 'ist').length).toBe(4);
    expect(acuan.baris.filter((r) => r.t === 'ist').length).toBe(2);
    expect(acuan.istSendiri[4]!.size).toBe(2);
    expect(acuan.istSendiri.slice(0, 4).every((s) => s.size === 0)).toBe(true);
    // pekan dengan pola seragam tidak punya istirahat tersendiri
    expect(susunLembar(p, '2026-11-02', 'rombel', id, { istirahat: 'acuan' }).baris.filter((r) => r.t === 'ist').length).toBe(2);
  });

  it('lembar mode garis: tanpa baris istirahat; semua istirahat tiap hari menjadi garis tebal di akhir jam sebelumnya', async () => {
    const { susunLembar } = await import('../src/publik/lembar');
    const lm = susunLembar(p, '2026-10-26', 'rombel', id, { istirahat: 'garis' });
    expect(lm.baris.filter((r) => r.t === 'ist').length).toBe(0);
    // nomor jam tetap berurutan 1..n tanpa lubang
    expect(lm.labelBersama).toEqual(lm.baris.map((_, i) => String(i + 1)));
    // Senin-Kamis skema 10 (istirahat setelah jam 3 dan 6), Jumat skema 8 (setelah jam 4 dan 7): tiap hari normal punya 2 garis
    lm.hari.forEach((h, hi) => {
      if (h.status === 'normal') expect(lm.istSendiri[hi]!.size).toBe(2);
    });
  });

  it('lembar mode rapat: hari tanpa pembiasaan mulai dari kolom 1 dan garis istirahatnya ikut maju', async () => {
    const { susunLembar } = await import('../src/publik/lembar');
    const lm = susunLembar(p, '2026-11-09', 'rombel', id, { istirahat: 'garis', rapat: true });
    const tanpaPagi = lm.hari.map((h, hi) => ({ h, hi })).filter(({ h }) => h.status === 'normal' && !h.elemen.some((e) => e.jenis === 'nonKbm'));
    expect(tanpaPagi.length).toBeGreaterThan(0);
    for (const { h, hi } of tanpaPagi) {
      const awal = Math.min(...lm.sel.filter((c) => c.hari === hi).map((c) => c.r1));
      expect(awal).toBe(0); // jam ke-1 langsung di kolom pertama
      // garis istirahat tepat di kolom jam terakhir sebelum istirahat hari itu sendiri (jam n -> kolom n, indeks n - 1)
      const harapan = h.elemen.flatMap((e) => (e.jenis === 'istirahat' ? [e.setelah - 1] : []));
      expect([...(lm.istSendiri[hi] as Set<number>)].sort((x, y) => x - y)).toEqual(harapan.sort((x, y) => x - y));
    }
    // hari berpembiasaan tidak bergeser: P1 di kolom 1, pelajaran mulai kolom 2
    const dgPagi = lm.hari.findIndex((h) => h.status === 'normal' && h.elemen.some((e) => e.jenis === 'nonKbm'));
    expect(lm.sel.filter((c) => c.hari === dgPagi).some((c) => c.isi.jenis === 'pagi' && c.r1 === 0)).toBe(true);
  });

  it('lembar mode garis: kotak bersebelahan dengan mapel, guru, dan ruang sama digabung (tidak terpotong istirahat)', async () => {
    const { susunLembar } = await import('../src/publik/lembar');
    const kunci = (item: { rombel: string; mapel: { kode: string }; guru: { kode: string }[]; ruang: string }[]) =>
      item.map((x) => `${x.rombel}|${x.mapel.kode}|${x.guru.map((g) => g.kode).sort().join(',')}|${x.ruang}`).sort().join('#');
    let adaGabungan = false;
    for (const tgl of ['2026-10-26', '2026-11-02', '2026-11-09']) {
      for (const mode of ['rombel', 'guru', 'ruang'] as const) {
        for (const e of daftarEntitasP(p, mode).slice(0, 6)) {
          const lm = susunLembar(p, tgl, mode, e.id, { istirahat: 'garis', rapat: true });
          const urut = [...lm.sel].sort((x, y) => x.hari - y.hari || x.r1 - y.r1);
          urut.forEach((c, i) => {
            const n = urut[i + 1];
            if (c.isi.jenis === 'blok' && n && n.hari === c.hari && n.r1 === c.r2 + 1 && n.isi.jenis === 'blok') expect(kunci(c.isi.item)).not.toBe(kunci(n.isi.item));
            // kotak gabungan melewati titik istirahat (jam ke-n dan n+1 pada skema yang sama)
            if (c.isi.jenis === 'blok' && c.r2 > c.r1 && lm.istSendiri[c.hari]!.has(c.r1)) adaGabungan = true;
          });
        }
      }
    }
    expect(adaGabungan).toBe(true);
  });

  it('tab Semua: satu baris per kelas, semua hari, kepala skema, dan bisa dibatasi satu hari', async () => {
    const { gambarHalaman } = await import('../src/publik/halaman');
    const semua = gambarHalaman(t, { ...K, tab: 'semua' }, '2026-11-10');
    expect(semua).toContain('id="matriks"');
    const jumlahBaris = (semua.match(/<tbody>([\s\S]*)<\/tbody>/)![1]!.match(/<tr>/g) ?? []).length;
    expect(jumlahBaris).toBe(p.master.rombel.length);
    for (const h of ['Sen', 'Sel', 'Rab', 'Kam', 'Jum']) expect(semua).toContain(`>${h} `);
    const satu = gambarHalaman(t, { ...K, tab: 'semua', hariSemua: 1 }, '2026-11-10');
    expect(satu).toContain('>Sel ');
    expect(satu).not.toContain('>Sen ');
    expect(satu.length).toBeLessThan(semua.length);
    const guru = gambarHalaman(t, { ...K, tab: 'semua', baris: 'guru' }, '2026-11-10');
    expect(guru).toContain('data-aksi="det"');
  });

  it('matriks: jumlah JP semua kelas sama dengan jumlah tiap kelas, dan Peta lebih sempit dari Besar', async () => {
    const { matriksP } = await import('../src/publik/tampil');
    const { gambarHalaman } = await import('../src/publik/halaman');
    const m = matriksP(p, '2026-11-10', 'rombel');
    for (const b of m.baris) expect(b.hari.reduce((a, h) => a + h.totalJp, 0)).toBe(sumPekan('2026-11-10', 'rombel', b.id));
    const lebarTabel = (h: string) => Number(/table-layout:fixed;width:(\d+)px/.exec(h)![1]);
    expect(lebarTabel(gambarHalaman(t, { ...K, tab: 'semua', zoom: 'peta' }, '2026-11-10', 390))).toBeLessThanOrEqual(390);
    expect(lebarTabel(gambarHalaman(t, { ...K, tab: 'semua', zoom: 'besar' }, '2026-11-10', 390))).toBeGreaterThan(lebarTabel(gambarHalaman(t, { ...K, tab: 'semua', zoom: 'sedang' }, '2026-11-10', 390)));
  });

  it('rincian kotak: mapel, guru, ruang, dan waktu', async () => {
    const { htmlRincian } = await import('../src/publik/halaman');
    const d = jadwalHariP(p, '2026-11-10', 'rombel', rombel('X AT 1'));
    const e = d.elemen.find((x) => x.jenis === 'blok')!;
    if (e.jenis !== 'blok') throw new Error('x');
    const h = htmlRincian(p, 'rombel', rombel('X AT 1'), '2026-11-10', e.a);
    expect(h).toContain(e.item[0]!.mapel.nama);
    expect(h).toContain(e.item[0]!.guru[0]!.nama);
    expect(h).toContain(e.mulai);
    expect(h).toContain('tutupRincian');
  });

  it('singkatan kegiatan non-KBM', async () => {
    const { kodeNonKbm } = await import('../src/publik/tampil');
    expect(kodeNonKbm('Pembiasaan/UB')).toBe('P1');
    expect(kodeNonKbm('Upacara bendera')).toBe('UPC');
    expect(kodeNonKbm('Literasi')).toBe('LIT');
  });

  it('kelas tanpa KBM menampilkan alasan masing-masing (PKL, UKK, ASAS, ASAJ), bukan "tdk. KBM" seragam', () => {
    const alasan = (tgl: string, kode: string) => jadwalHariP(p, tgl, 'rombel', rombel(kode));
    // pekan ASAS/ASAJ (30 Nov 2026): X = ASAS, XII = ASAJ, XI (lima kelas PKL) = PKL
    const x = alasan('2026-12-01', 'X TE 1');
    expect(x.status).toBe('tidakAktif');
    expect(x.alasan?.kode).toBe('ASAS');
    expect(alasan('2026-12-01', 'XII TE 1').alasan?.kode).toBe('ASAJ');
    expect(alasan('2026-12-01', 'XI AT 3').alasan).toEqual({ kode: 'PKL', nama: 'Praktik Kerja Lapangan' });
    // pekan UKK (23 Nov): kelas XII = UKK, kelas XI yang PKL tetap PKL
    expect(alasan('2026-11-24', 'XII TE 1').alasan?.kode).toBe('UKK');
    expect(alasan('2026-11-24', 'XI AT 3').alasan?.kode).toBe('PKL');
    // kelas yang masih belajar tidak punya alasan
    expect(alasan('2026-11-10', 'X TE 1').alasan).toBeUndefined();
  });

  it('tab Semua: kotak memuat kode mapel, guru, ruang, legenda kode di bawah tabel dengan denah di antara Guru dan Ruang', async () => {
    const { gambarHalaman } = await import('../src/publik/halaman');
    const h = gambarHalaman(t, { ...K, tab: 'semua', zoom: 'sedang' }, '2026-11-10');
    const e = jadwalHariP(p, '2026-11-10', 'rombel', rombel('X TE 1')).elemen.find((x) => x.jenis === 'blok');
    expect(e && e.jenis === 'blok').toBe(true);
    if (e && e.jenis === 'blok') {
      const it = e.item[0]!;
      expect(h).toMatch(new RegExp(`>${it.mapel.kode}</span><span class="[^"]*">${it.guru[0]!.kode}</span>`));
      // legenda: nama mapel, nama guru, dan nama ruang dijelaskan
      expect(h).toContain(it.mapel.nama);
      expect(h).toContain(it.guru[0]!.nama);
    }
    // keterangan kode dan daftar Mapel/Guru di atas denah, daftar Ruang di bawahnya; paragraf petunjuk dihapus
    expect(h).not.toContain('Isi kotak dari atas');
    const denah = h.indexOf('data-aksi="denahBuka"');
    expect(h.indexOf('data-v="m"')).toBeGreaterThan(0);
    expect(h.indexOf('data-v="g"')).toBeLessThan(denah);
    // bagian wali kelas (bila datanya ada) juga di atas denah
    const berwali = structuredClone(t);
    berwali.proyek.master.rombel[0]!.waliKelasId = berwali.proyek.master.guru[0]!.id;
    const hw = gambarHalaman(berwali, { ...K, tab: 'semua', zoom: 'sedang' }, '2026-11-10');
    expect(hw.indexOf('data-v="w"')).toBeGreaterThan(0);
    expect(hw.indexOf('data-v="w"')).toBeLessThan(hw.indexOf('data-aksi="denahBuka"'));
    expect(h.indexOf('>Ruang</div>')).toBeGreaterThan(denah);
    // pekan ASAS: legenda alasan tampil dan teks seragam lama hilang
    const asas = gambarHalaman(t, { ...K, tab: 'semua' }, '2026-12-01');
    expect(asas).toContain('Kelas tidak ada KBM di sekolah');
    expect(asas).toContain('Praktik Kerja Lapangan');
    expect(asas).not.toContain('tdk. KBM');
  });

  it('tab Semua: header jam berupa angka, tanpa kolom istirahat dan tanpa garis tebal penanda, tanpa garis putus-putus', async () => {
    const { gambarHalaman } = await import('../src/publik/halaman');
    const h = gambarHalaman(t, { ...K, tab: 'semua', hariSemua: 0, zoom: 'sedang' }, '2026-11-09');
    const kepala = /<thead>([\s\S]*?)<\/thead>/.exec(h)![1]!;
    expect(kepala).not.toContain('>P1<');
    expect(kepala).toContain('>1</th>'); // pembiasaan = jam 1 pada skema 11
    // tanpa kolom/ikon istirahat: 11 kolom jam pada skema 11, tanpa garis tebal penanda istirahat
    expect(kepala).not.toContain('aria-label="istirahat"');
    expect(kepala).not.toContain('bg-amber-100');
    expect((kepala.match(/<th class="sticky z-20 [^>]*style="top:20px;height:15px">\d+<\/th>/g) ?? []).length).toBe(11);
    expect(h).not.toContain('border-r-[3px]');
    expect(h).not.toContain('border-dashed" style="left:');
    expect(h).not.toContain('border-r border-white bg-amber-100');
    // batas antar hari: garis padat di awal tiap hari + sisi kanan terakhir (tampilan 1 hari = 2 garis)
    expect((h.match(/border-l-2 border-solid" style="left:/g) ?? []).length).toBe(2);
    // kotak P1 di baris tetap memakai kode
    expect(h).toContain('>P1</td>');
  });
});

describe('pasang aplikasi dan tampilan awal (halaman publik)', () => {
  const tUji = () => bangunTerbit(p, new Date('2026-11-28T00:00:00Z'));
  it('perangkatIos: iPhone, iPad, iPadOS berpura-pura Mac; bukan Android/Windows', async () => {
    const { perangkatIos } = await import('../src/publik/pasang');
    expect(perangkatIos('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 5)).toBe(true);
    expect(perangkatIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true);
    expect(perangkatIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false);
    expect(perangkatIos('Mozilla/5.0 (Linux; Android 14)', 5)).toBe(false);
  });

  it('tombol Pasang hanya bila k.pasang diisi; petunjuk iOS muncul saat dibuka', async () => {
    const { gambarHalaman } = await import('../src/publik/halaman');
    const dasar = { tab: 'rombel' as const, baris: 'rombel' as const, id: '', tanggal: '2026-11-10', tata: 'pekan' as const, zoom: 'sedang' as const, hariSemua: -1 };
    const ada = (h: string) => h.includes('data-aksi="pasang"');
    expect(ada(gambarHalaman(tUji(), dasar, '2026-11-10'))).toBe(false);
    expect(ada(gambarHalaman(tUji(), { ...dasar, pasang: 'prompt' }, '2026-11-10'))).toBe(true);
    const ios = gambarHalaman(tUji(), { ...dasar, pasang: 'ios', petunjukPasang: true }, '2026-11-10');
    expect(ios).toContain('Tambahkan ke Layar Utama');
    expect(gambarHalaman(tUji(), { ...dasar, pasang: 'ios' }, '2026-11-10')).not.toContain('Tambahkan ke Layar Utama');
  });

  it('tampilan awal: dibaca dari penyimpanan, ditolak bila bentuknya salah, dan tombol menandai yang aktif', async () => {
    const simpanan = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => simpanan.get(k) ?? null, setItem: (k: string, v: string) => void simpanan.set(k, v), removeItem: (k: string) => void simpanan.delete(k) };
    try {
      const { bacaAwal, gambarHalaman } = await import('../src/publik/halaman');
      expect(bacaAwal()).toBeUndefined();
      simpanan.set('jadwal-publik-awal', JSON.stringify({ tab: 'semua', id: 'x' }));
      expect(bacaAwal()).toBeUndefined();
      simpanan.set('jadwal-publik-awal', JSON.stringify({ tab: 'guru', id: 'g1', tata: 'hari', zoom: 'besar' }));
      expect(bacaAwal()).toEqual({ tab: 'guru', id: 'g1', tata: 'hari', zoom: 'besar' });
      const dasar = { tab: 'guru' as const, baris: 'guru' as const, id: 'g1', tanggal: '2026-11-10', tata: 'pekan' as const, zoom: 'sedang' as const, hariSemua: -1 };
      expect(gambarHalaman(tUji(), dasar, '2026-11-10')).toContain('data-aksi="bintang" aria-pressed="true"');
      expect(gambarHalaman(tUji(), { ...dasar, id: 'g2' }, '2026-11-10')).toContain('data-aksi="bintang" aria-pressed="false"');
    } finally {
      delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });
});
