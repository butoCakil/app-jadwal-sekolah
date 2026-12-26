import type { Proyek, Semester } from '../model/tipe';
import { daftarSemester, semesterKegiatan, versiSemester, bebanInduk } from '../model/simpul';
import { hapusSemester, salinBebanSemester, tambahSemester } from '../model/semester';
import { kodeKelas, labelRentang, rombelDari, tanggalSah, type KelasTidakAktif } from './kalenderAi';
import { gabungAlasan, teksAlasan, uraiAlasan, type IsiAlasan, alasanPerRombel, gabungAlasanKelas, uraiAlasanKelas, type IsiAlasanKelas } from './alasanAi';
import type { HasilTerapkan, KonteksInstruksi } from './instruksi';

/**
 * Operasi semester (periode induk) untuk asisten AI, dengan aturan yang sama dengan layar Periode & Jadwal:
 * menambah (dengan jadwal reguler sendiri yang kosong, opsional menyalin beban dari semester lain), mengubah nama, tanggal,
 * kelas yang tidak aktif sepanjang semester, dan alasannya per tingkat, menghapus (bukan semester terakhir), dan menyalin beban.
 */
export type OpSemester =
  | { op: 'tambahSemester'; nama: string; mulai: string; selesai: string; salinBebanDari?: string }
  | { op: 'ubahSemester'; semester: string; nama?: string; mulai?: string; selesai?: string; tidakAktif?: KelasTidakAktif; alasanTingkat?: IsiAlasan; alasanKelas?: IsiAlasanKelas }
  | { op: 'hapusSemester'; semester: string }
  | { op: 'salinBebanSemester'; dari: string; ke: string };

export const DAFTAR_OP_SEMESTER = ['tambahSemester', 'ubahSemester', 'hapusSemester', 'salinBebanSemester'] as const;

const adaObjek = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const daftarTeks = (x: unknown): string[] | null => (Array.isArray(x) && x.every((v) => typeof v === 'string' && v.trim() !== '') ? x.map((v) => (v as string).trim()) : null);
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

export function uraiSemester(x: Record<string, unknown>, t: string, galat: string[]): OpSemester | undefined {
  const op = String(x.op);
  const awal = galat.length;
  const tolak = (boleh: string[]) => {
    for (const k of Object.keys(x)) if (k !== 'op' && k !== 'alasan' && !boleh.includes(k)) galat.push(`${t} (${op}): bidang tidak dikenal "${k}".`);
  };
  const teks = (k: string, wajib: boolean): string | undefined => {
    const v = x[k];
    if (v === undefined) {
      if (wajib) galat.push(`${t} (${op}): ${k} wajib.`);
      return undefined;
    }
    if (typeof v !== 'string' || !v.trim()) {
      galat.push(`${t} (${op}): ${k} harus teks tidak kosong.`);
      return undefined;
    }
    return v.trim();
  };
  const tgl = (k: string, wajib: boolean): string | undefined => {
    const v = x[k];
    if (v === undefined) {
      if (wajib) galat.push(`${t} (${op}): ${k} wajib (YYYY-MM-DD).`);
      return undefined;
    }
    if (!tanggalSah(v)) {
      galat.push(`${t} (${op}): ${k} bukan tanggal yang sah (YYYY-MM-DD): ${JSON.stringify(v)}.`);
      return undefined;
    }
    return v;
  };
  switch (op) {
    case 'tambahSemester': {
      tolak(['nama', 'mulai', 'selesai', 'salinBebanDari']);
      const nama = teks('nama', true);
      const mulai = tgl('mulai', true);
      const selesai = tgl('selesai', true);
      const dari = teks('salinBebanDari', false);
      if (mulai && selesai && selesai < mulai) galat.push(`${t} (${op}): selesai (${selesai}) lebih awal dari mulai (${mulai}).`);
      if (nama && mulai && selesai && galat.length === awal) return { op, nama, mulai, selesai, ...(dari ? { salinBebanDari: dari } : {}) };
      return undefined;
    }
    case 'ubahSemester': {
      tolak(['semester', 'nama', 'mulai', 'selesai', 'tidakAktif', 'alasanTingkat', 'alasanKelas']);
      const semester = teks('semester', true);
      const nama = teks('nama', false);
      const mulai = tgl('mulai', false);
      const selesai = tgl('selesai', false);
      let tidakAktif: KelasTidakAktif | undefined;
      if (x.tidakAktif !== undefined) {
        const v = x.tidakAktif;
        if (!adaObjek(v) || Object.keys(v).some((k) => k !== 'rombel' && k !== 'tingkat')) galat.push(`${t} (${op}): tidakAktif harus objek {"rombel":[...],"tingkat":[...]} (keduanya kosong = semua kelas aktif).`);
        else {
          tidakAktif = {};
          for (const k of ['rombel', 'tingkat'] as const) {
            if (v[k] === undefined) continue;
            const d = Array.isArray(v[k]) && (v[k] as unknown[]).length === 0 ? [] : daftarTeks(v[k]);
            if (!d) galat.push(`${t} (${op}): tidakAktif.${k} harus daftar teks.`);
            else tidakAktif[k] = d;
          }
        }
      }
      const alasan = uraiAlasan(x.alasanTingkat, `${t} (${op})`, galat);
      const perKelas = uraiAlasanKelas(x.alasanKelas, `${t} (${op})`, galat);
      const ada = [nama, mulai, selesai, tidakAktif, alasan, perKelas].some((v) => v !== undefined);
      if (!ada && galat.length === awal) galat.push(`${t} (${op}): tidak ada yang diubah (isi minimal satu dari nama, mulai, selesai, tidakAktif, alasanTingkat, alasanKelas).`);
      if (semester && ada && galat.length === awal) return { op, semester, ...(nama ? { nama } : {}), ...(mulai ? { mulai } : {}), ...(selesai ? { selesai } : {}), ...(tidakAktif ? { tidakAktif } : {}), ...(alasan ? { alasanTingkat: alasan } : {}), ...(perKelas ? { alasanKelas: perKelas } : {}) };
      return undefined;
    }
    case 'hapusSemester': {
      tolak(['semester']);
      const semester = teks('semester', true);
      return semester && galat.length === awal ? { op, semester } : undefined;
    }
    case 'salinBebanSemester': {
      tolak(['dari', 'ke']);
      const dari = teks('dari', true);
      const ke = teks('ke', true);
      return dari && ke && galat.length === awal ? { op, dari, ke } : undefined;
    }
  }
  return undefined;
}

/** Semester menurut id (boleh berawalan "semester:"), nama, atau bagian nama yang hanya cocok dengan satu semester. */
export function cariSemester(p: Proyek, ref: string, galat: string[]): Semester | undefined {
  const r = norm(ref.replace(/^semester:/i, ''));
  const semua = daftarSemester(p);
  const daftar = semua.map((s) => `${s.id} (${s.nama})`).join('; ') || 'belum ada semester';
  const id = semua.find((s) => norm(s.id) === r);
  if (id) return id;
  const nama = semua.filter((s) => norm(s.nama) === r);
  if (nama.length === 1) return nama[0];
  const sebagian = nama.length ? nama : semua.filter((s) => norm(s.nama).includes(r));
  if (sebagian.length === 1) return sebagian[0];
  galat.push(sebagian.length ? `Semester "${ref}" ambigu: ${sebagian.map((s) => `${s.id} (${s.nama})`).join('; ')}. Sebut id-nya.` : `Semester "${ref}" tidak ditemukan (yang ada: ${daftar}).`);
  return undefined;
}

const tumpang = (p: Proyek, s: Pick<Semester, 'mulai' | 'selesai'>, kecuali?: string): Semester[] =>
  daftarSemester(p).filter((x) => x.id !== kecuali && x.mulai && x.selesai && s.mulai <= x.selesai && x.mulai <= s.selesai);

export function terapkanSemester(p: Proyek, ins: OpSemester, t: string, hasil: HasilTerapkan, ktx: KonteksInstruksi): void {
  switch (ins.op) {
    case 'tambahSemester': {
      if (daftarSemester(p).some((s) => norm(s.nama) === norm(ins.nama))) return void hasil.galat.push(`${t}: semester bernama “${ins.nama}” sudah ada.`);
      const dari = ins.salinBebanDari ? cariSemester(p, ins.salinBebanDari, hasil.galat) : undefined;
      if (ins.salinBebanDari && !dari) return;
      const lain = tumpang(p, ins);
      if (lain.length) hasil.peringatan.push(`${t}: rentang ${labelRentang(ins.mulai, ins.selesai)} tumpang tindih dengan ${lain.map((s) => s.nama).join(', ')}; tanggal yang sama mengikuti semester yang lebih dulu tercantum.`);
      if (!daftarSemester(p).length) hasil.peringatan.push(`${t}: data ini belum memakai daftar semester; jadwal reguler yang ada menjadi milik semester pertama.`);
      const s = tambahSemester(p, { nama: ins.nama, mulai: ins.mulai, selesai: ins.selesai });
      const n = dari ? salinBebanSemester(p, dari.id, s.id) : 0;
      hasil.perubahan.push({ teks: `Semester baru: “${s.nama}” ${labelRentang(s.mulai, s.selesai)} (id ${s.id}), jadwal reguler masih kosong${dari ? `; ${n} beban disalin dari ${dari.nama}` : '; belum ada beban'}` });
      return;
    }
    case 'ubahSemester': {
      const s = cariSemester(p, ins.semester, hasil.galat);
      if (!s) return;
      const awalGalat = hasil.galat.length;
      const mulai = ins.mulai ?? s.mulai;
      const selesai = ins.selesai ?? s.selesai;
      if (mulai && selesai && selesai < mulai) hasil.galat.push(`${t}: tanggal selesai (${selesai}) lebih awal dari mulai (${mulai}).`);
      if (ins.nama && norm(ins.nama) !== norm(s.nama) && daftarSemester(p).some((x) => x.id !== s.id && norm(x.nama) === norm(ins.nama as string))) hasil.galat.push(`${t}: semester bernama “${ins.nama}” sudah ada.`);
      const kelas = ins.tidakAktif ? rombelDari(p, ins.tidakAktif, t, hasil.galat) : undefined;
      if (hasil.galat.length > awalGalat) return;
      const bagian: string[] = [];
      if (ins.nama && ins.nama !== s.nama) {
        bagian.push(`nama “${s.nama}” → “${ins.nama}”`);
        s.nama = ins.nama;
      }
      if (mulai !== s.mulai || selesai !== s.selesai) {
        const sebelum = new Map(p.kalender.filter((g) => !g.agenda).map((g) => [g.id, semesterKegiatan(p, g)?.id]));
        bagian.push(`tanggal ${s.mulai && s.selesai ? labelRentang(s.mulai, s.selesai) : '—'} → ${labelRentang(mulai, selesai)}`);
        s.mulai = mulai;
        s.selesai = selesai;
        const pindah = p.kalender.filter((g) => sebelum.has(g.id) && sebelum.get(g.id) !== semesterKegiatan(p, g)?.id);
        if (pindah.length) hasil.peringatan.push(`${t}: ${pindah.length} kegiatan berganti semester induk karena tanggalnya (beban dan jadwal induk yang dipakainya ikut berganti): ${pindah.map((g) => g.nama).join(', ')}.`);
        const lain = tumpang(p, s, s.id);
        if (lain.length) hasil.peringatan.push(`${t}: rentang baru tumpang tindih dengan ${lain.map((x) => x.nama).join(', ')}.`);
      }
      if (kelas) {
        const lama = s.rombelTidakAktif;
        if (lama.length !== kelas.length || lama.some((x) => !kelas.includes(x))) {
          bagian.push(`kelas tidak aktif sepanjang semester ${kodeKelas(p, lama)} → ${kodeKelas(p, kelas)}`);
          s.rombelTidakAktif = kelas;
          const keg = p.kalender.filter((g) => !g.agenda && g.jenis !== 'libur' && semesterKegiatan(p, g)?.id === s.id);
          if (keg.length) hasil.peringatan.push(`${t}: ${keg.length} kegiatan di semester ini punya daftar kelas tidak aktif sendiri dan tidak ikut berubah (ubah lewat ubahKegiatan "tidakAktif" bila perlu): ${keg.map((g) => g.nama).join(', ')}.`);
        }
      }
      if (ins.alasanTingkat) {
        const baru = gabungAlasan(s.keteranganTingkat, ins.alasanTingkat, { kode: 'Lain', nama: 'Tidak belajar di sekolah' });
        if (teksAlasan(baru) !== teksAlasan(s.keteranganTingkat)) {
          bagian.push(`alasan tidak di sekolah ${teksAlasan(s.keteranganTingkat)} → ${teksAlasan(baru)}`);
          if (Object.keys(baru).length) s.keteranganTingkat = baru;
          else delete s.keteranganTingkat;
        }
      }
      if (ins.alasanKelas) {
        const isi = alasanPerRombel(p, ins.alasanKelas, s.rombelTidakAktif, t, hasil.galat);
        const baru = gabungAlasanKelas(s.alasanKelas, isi);
        const teks = (m: typeof baru) => Object.entries(m).map(([id, a]) => `${kodeKelas(p, [id])} ${a.kode}`).sort().join(', ') || '—';
        if (teks(baru) !== teks(s.alasanKelas ?? {}) || JSON.stringify(baru) !== JSON.stringify(s.alasanKelas ?? {})) {
          bagian.push(`alasan per kelas ${teks(s.alasanKelas ?? {})} → ${teks(baru)}`);
          if (Object.keys(baru).length) s.alasanKelas = baru;
          else delete s.alasanKelas;
        }
      }
      if (!bagian.length) return void hasil.peringatan.push(`${t}: semester ${s.nama} sudah sesuai, tidak ada yang berubah.`);
      hasil.perubahan.push({ teks: `Semester ${s.nama}: ${bagian.join('; ')}` });
      return;
    }
    case 'hapusSemester': {
      const s = cariSemester(p, ins.semester, hasil.galat);
      if (!s) return;
      if (daftarSemester(p).length < 2) return void hasil.galat.push(`${t}: semester terakhir tidak bisa dihapus.`);
      if (ktx.semesterId === s.id || (!ktx.kegiatanId && !ktx.semesterId && daftarSemester(p)[0]?.id === s.id)) return void hasil.galat.push(`${t}: ${s.nama} sedang menjadi sasaran percakapan; pilih semester atau kegiatan lain sebagai sasaran dulu, lalu minta hapus lagi.`);
      const beban = s.versiId ? p.beban.filter((b) => b.versiId === s.versiId).length : bebanInduk(p, s).length;
      const slot = versiSemester(p, s)?.slots.length ?? 0;
      const keg = p.kalender.filter((x) => !x.agenda && semesterKegiatan(p, x)?.id === s.id);
      hapusSemester(p, s.id);
      hasil.perubahan.push({ teks: `Semester dihapus: “${s.nama}”${s.mulai ? ` ${labelRentang(s.mulai, s.selesai)}` : ''} beserta jadwal regulernya (${slot} slot) dan ${beban} beban` });
      if (keg.length) hasil.peringatan.push(`${t}: ${keg.length} kegiatan di dalamnya pindah ke semester lain menurut tanggalnya (atau semester pertama): ${keg.map((x) => x.nama).join(', ')}.`);
      return;
    }
    case 'salinBebanSemester': {
      const dari = cariSemester(p, ins.dari, hasil.galat);
      const ke = cariSemester(p, ins.ke, hasil.galat);
      if (!dari || !ke) return;
      if (dari.id === ke.id) return void hasil.galat.push(`${t}: semester asal dan tujuan sama.`);
      const ada = bebanInduk(p, ke).length;
      if (ada) return void hasil.galat.push(`${t}: ${ke.nama} sudah punya ${ada} beban; menyalin akan membuat beban kembar. Untuk menyamakan JP pakai samakanBeban, atau hapus dulu bebannya.`);
      const n = salinBebanSemester(p, dari.id, ke.id);
      if (!n) return void hasil.peringatan.push(`${t}: ${dari.nama} tidak punya beban untuk disalin.`);
      hasil.perubahan.push({ teks: `${n} beban disalin dari ${dari.nama} ke ${ke.nama}` });
      return;
    }
  }
}
