import type { BarisSkema, JenisBaris, PolaMinggu, Proyek, Skema } from '../model/tipe';
import { NAMA_HARI, PILIHAN_HARI_KERJA } from '../model/tipe';
import { cekSkema, idSkemaBaru, kapasitasKbm, keMenit, WARNA_SKEMA_BARU } from '../model/skema';
import { daftarPola, jadikanDefault, jumlahHariKerja, kapasitasPola, pemakaiPola, pemakaiSkema, tambahPola, ubahJumlahHari, type InfoPola } from '../model/kalender';
import type { HasilTerapkan } from './instruksi';

/**
 * Template skema jam (urutan jam pelajaran, istirahat, dan non-KBM dengan durasinya) dan skema mingguan (template skema jam
 * untuk tiap hari kerja) untuk asisten AI, dengan aturan yang sama dengan layar Skema & Kalender: skema atau skema mingguan
 * yang masih dipakai tidak dihapus, skema mingguan default tidak dihapus, dan jumlah hari kerja hanya 5 atau 6.
 */
export interface BarisAi {
  tipe: JenisBaris;
  kegiatan?: string;
  durasi: number;
}

/** Skema per hari: daftar lengkap (urut Senin dst) atau objek nama hari → skema. */
export type HariSkema = string[] | Record<string, string>;

export type OpSkema =
  | { op: 'tambahSkemaJam'; nama: string; salinDari?: string; jamMulai?: string; baris?: BarisAi[] }
  | { op: 'ubahSkemaJam'; skema: string; nama?: string; jamMulai?: string; baris?: BarisAi[] }
  | { op: 'hapusSkemaJam'; skema: string }
  | { op: 'tambahSkemaMingguan'; nama: string; salinDari?: string; hari?: HariSkema }
  | { op: 'ubahSkemaMingguan'; skemaMingguan: string; nama?: string; hari?: HariSkema; jadikanDefault?: true }
  | { op: 'hapusSkemaMingguan'; skemaMingguan: string }
  | { op: 'hariKerja'; jumlah: number };

export const DAFTAR_OP_SKEMA = ['tambahSkemaJam', 'ubahSkemaJam', 'hapusSkemaJam', 'tambahSkemaMingguan', 'ubahSkemaMingguan', 'hapusSkemaMingguan', 'hariKerja'] as const;

const TIPE: JenisBaris[] = ['kbm', 'istirahat', 'nonKbm'];
const adaObjek = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const normHari = (s: string) => norm(s).replace(/['’]/g, '');

function uraiBaris(v: unknown, t: string, galat: string[]): BarisAi[] | undefined {
  if (!Array.isArray(v) || v.length === 0) {
    galat.push(`${t}: baris harus daftar baris skema, mis. [{"tipe":"kbm","durasi":40},{"tipe":"istirahat","kegiatan":"Istirahat 1","durasi":15}].`);
    return undefined;
  }
  const h: BarisAi[] = [];
  v.forEach((b, i) => {
    if (!adaObjek(b) || Object.keys(b).some((k) => !['tipe', 'kegiatan', 'durasi'].includes(k))) return void galat.push(`${t}: baris ${i + 1} harus {"tipe","kegiatan","durasi"}.`);
    if (!TIPE.includes(b.tipe as JenisBaris)) return void galat.push(`${t}: baris ${i + 1}: tipe harus kbm (pelajaran), istirahat, atau nonKbm (jam 0, mis. pembiasaan).`);
    if (!(typeof b.durasi === 'number' && Number.isInteger(b.durasi) && b.durasi >= 1 && b.durasi <= 240)) return void galat.push(`${t}: baris ${i + 1}: durasi harus bilangan bulat menit 1 sampai 240.`);
    if (b.kegiatan !== undefined && (typeof b.kegiatan !== 'string' || !b.kegiatan.trim())) return void galat.push(`${t}: baris ${i + 1}: kegiatan harus teks tidak kosong.`);
    h.push({ tipe: b.tipe as JenisBaris, durasi: b.durasi, ...(typeof b.kegiatan === 'string' ? { kegiatan: b.kegiatan.trim() } : {}) });
  });
  return h.length === v.length ? h : undefined;
}

function uraiHari(v: unknown, t: string, galat: string[]): HariSkema | undefined {
  if (Array.isArray(v) && v.length && v.every((x) => typeof x === 'string' && x.trim())) return v.map((x) => (x as string).trim());
  if (adaObjek(v) && Object.keys(v).length && Object.values(v).every((x) => typeof x === 'string' && x.trim())) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k.trim(), (x as string).trim()]));
  galat.push(`${t}: hari harus daftar skema jam urut Senin dst (sepanjang hari kerja), atau objek nama hari → skema jam, mis. {"Jum'at":"Skema 9 Jam/Hari"}.`);
  return undefined;
}

export function uraiSkema(x: Record<string, unknown>, t: string, galat: string[]): OpSkema | undefined {
  const op = String(x.op);
  const awal = galat.length;
  const tt = `${t} (${op})`;
  const tolak = (boleh: string[]) => {
    for (const k of Object.keys(x)) if (k !== 'op' && k !== 'alasan' && !boleh.includes(k)) galat.push(`${tt}: bidang tidak dikenal "${k}".`);
  };
  const teks = (k: string, wajib: boolean): string | undefined => {
    const v = x[k];
    if (v === undefined) {
      if (wajib) galat.push(`${tt}: ${k} wajib.`);
      return undefined;
    }
    if (typeof v !== 'string' || !v.trim()) {
      galat.push(`${tt}: ${k} harus teks tidak kosong.`);
      return undefined;
    }
    return v.trim();
  };
  const jam = (): string | undefined => {
    const v = teks('jamMulai', false);
    if (v === undefined) return undefined;
    try {
      const m = keMenit(v);
      if (m >= 24 * 60) throw new Error('lewat 23:59');
      return v;
    } catch {
      galat.push(`${tt}: jamMulai harus berformat HH:MM, mis. "07:00".`);
      return undefined;
    }
  };
  const ok = () => galat.length === awal;
  switch (op) {
    case 'tambahSkemaJam': {
      tolak(['nama', 'salinDari', 'jamMulai', 'baris']);
      const nama = teks('nama', true);
      const salinDari = teks('salinDari', false);
      const jamMulai = jam();
      const baris = x.baris === undefined ? undefined : uraiBaris(x.baris, tt, galat);
      if (salinDari && baris) galat.push(`${tt}: isi salah satu dari salinDari atau baris.`);
      return nama && ok() ? { op, nama, ...(salinDari ? { salinDari } : {}), ...(jamMulai ? { jamMulai } : {}), ...(baris ? { baris } : {}) } : undefined;
    }
    case 'ubahSkemaJam': {
      tolak(['skema', 'nama', 'jamMulai', 'baris']);
      const skema = teks('skema', true);
      const nama = teks('nama', false);
      const jamMulai = jam();
      const baris = x.baris === undefined ? undefined : uraiBaris(x.baris, tt, galat);
      if (!nama && !jamMulai && !baris && ok()) galat.push(`${tt}: tidak ada yang diubah (isi minimal satu dari nama, jamMulai, baris).`);
      return skema && ok() ? { op, skema, ...(nama ? { nama } : {}), ...(jamMulai ? { jamMulai } : {}), ...(baris ? { baris } : {}) } : undefined;
    }
    case 'hapusSkemaJam': {
      tolak(['skema']);
      const skema = teks('skema', true);
      return skema && ok() ? { op, skema } : undefined;
    }
    case 'tambahSkemaMingguan': {
      tolak(['nama', 'salinDari', 'hari']);
      const nama = teks('nama', true);
      const salinDari = teks('salinDari', false);
      const hari = x.hari === undefined ? undefined : uraiHari(x.hari, tt, galat);
      return nama && ok() ? { op, nama, ...(salinDari ? { salinDari } : {}), ...(hari ? { hari } : {}) } : undefined;
    }
    case 'ubahSkemaMingguan': {
      tolak(['skemaMingguan', 'nama', 'hari', 'jadikanDefault']);
      const skemaMingguan = teks('skemaMingguan', true);
      const nama = teks('nama', false);
      const hari = x.hari === undefined ? undefined : uraiHari(x.hari, tt, galat);
      if (x.jadikanDefault !== undefined && x.jadikanDefault !== true) galat.push(`${tt}: jadikanDefault hanya boleh true (jadikan skema mingguan default).`);
      if (!nama && !hari && x.jadikanDefault !== true && ok()) galat.push(`${tt}: tidak ada yang diubah (isi minimal satu dari nama, hari, jadikanDefault).`);
      return skemaMingguan && ok() ? { op, skemaMingguan, ...(nama ? { nama } : {}), ...(hari ? { hari } : {}), ...(x.jadikanDefault === true ? { jadikanDefault: true as const } : {}) } : undefined;
    }
    case 'hapusSkemaMingguan': {
      tolak(['skemaMingguan']);
      const skemaMingguan = teks('skemaMingguan', true);
      return skemaMingguan && ok() ? { op, skemaMingguan } : undefined;
    }
    case 'hariKerja': {
      tolak(['jumlah']);
      if (!(PILIHAN_HARI_KERJA as readonly unknown[]).includes(x.jumlah)) galat.push(`${tt}: jumlah harus ${PILIHAN_HARI_KERJA.join(' atau ')}.`);
      return ok() ? { op, jumlah: x.jumlah as number } : undefined;
    }
  }
  return undefined;
}

/** Cari menurut id, nama persis, atau bagian nama yang hanya cocok dengan satu; yang meragukan dilaporkan, tidak ditebak. */
function cari<T extends { id: string; nama: string }>(daftar: T[], ref: string, jenis: string, galat: string[]): T | undefined {
  const r = norm(ref);
  const id = daftar.find((x) => norm(x.id) === r);
  if (id) return id;
  const nama = daftar.filter((x) => norm(x.nama) === r);
  if (nama.length === 1) return nama[0];
  const sebagian = nama.length ? nama : daftar.filter((x) => norm(x.nama).includes(r));
  if (sebagian.length === 1) return sebagian[0];
  galat.push(sebagian.length ? `${jenis} "${ref}" ambigu: ${sebagian.map((x) => `${x.id} (${x.nama})`).join('; ')}. Sebut id-nya.` : `${jenis} "${ref}" tidak ditemukan (yang ada: ${daftar.map((x) => `${x.id} (${x.nama})`).join('; ') || '—'}).`);
  return undefined;
}

export const cariSkemaJam = (p: Proyek, ref: string, galat: string[]): Skema | undefined => cari(p.skema, ref, 'Template skema jam', galat);
export const cariSkemaMingguan = (p: Proyek, ref: string, galat: string[]): InfoPola | undefined => cari(daftarPola(p), ref, 'Skema mingguan', galat);

const barisBaru = (id: string, b: BarisAi[]): BarisSkema[] =>
  b.map((x, i) => ({ id: `${id}_${i}`, tipe: x.tipe, kegiatan: x.kegiatan ?? (x.tipe === 'istirahat' ? 'Istirahat' : x.tipe === 'nonKbm' ? 'Pembiasaan' : 'Pelajaran'), durasi: x.durasi }));

const ringkasBaris = (s: Pick<Skema, 'baris' | 'jamMulai'>) => `mulai ${s.jamMulai}, ${kapasitasKbm(s as Skema)} jam pelajaran, ${s.baris.length} baris`;

/** Pola per hari baru dari isian AI di atas pola lama; galat bila skema tidak dikenal atau panjangnya tidak sama dengan hari kerja. */
function polaBaru(p: Proyek, lama: PolaMinggu, hari: HariSkema, t: string, galat: string[]): PolaMinggu | undefined {
  const n = jumlahHariKerja(p);
  const awal = galat.length;
  const id = (ref: string) => cariSkemaJam(p, ref, galat)?.id ?? '';
  let pola: PolaMinggu;
  if (Array.isArray(hari)) {
    if (hari.length !== n) galat.push(`${t}: hari berisi ${hari.length} skema, padahal hari kerja ${n} (${NAMA_HARI.slice(0, n).join(', ')}).`);
    pola = hari.map(id);
  } else {
    pola = [...lama];
    for (const [nm, ref] of Object.entries(hari)) {
      const i = NAMA_HARI.findIndex((h) => normHari(h) === normHari(nm));
      if (i < 0 || i >= n) galat.push(`${t}: hari tidak dikenal atau di luar hari kerja: "${nm}".`);
      else pola[i] = id(ref);
    }
  }
  return galat.length > awal ? undefined : pola;
}

const ringkasPola = (p: Proyek, pola: PolaMinggu) => pola.map((id, i) => `${NAMA_HARI[i]} ${p.skema.find((s) => s.id === id)?.nama ?? id}`).join(', ');

export function terapkanSkema(p: Proyek, ins: OpSkema, t: string, hasil: HasilTerapkan): void {
  switch (ins.op) {
    case 'tambahSkemaJam': {
      if (p.skema.some((s) => norm(s.nama) === norm(ins.nama))) return void hasil.galat.push(`${t}: template skema jam bernama “${ins.nama}” sudah ada.`);
      const sumber = ins.salinDari ? cariSkemaJam(p, ins.salinDari, hasil.galat) : p.skema[0];
      if (ins.salinDari && !sumber) return;
      if (!ins.baris && !sumber) return void hasil.galat.push(`${t}: belum ada skema untuk disalin; isi baris.`);
      const id = idSkemaBaru(p);
      const s: Skema = {
        id,
        nama: ins.nama,
        jamMulai: ins.jamMulai ?? sumber?.jamMulai ?? '07:00',
        warna: WARNA_SKEMA_BARU[p.skema.length % WARNA_SKEMA_BARU.length] as string,
        baris: ins.baris ? barisBaru(id, ins.baris) : (sumber?.baris ?? []).map((b, i) => ({ ...b, id: `${id}_${i}` })),
      };
      const gl = cekSkema(s);
      if (gl.length) return void hasil.galat.push(...gl.map((x) => `${t}: ${x}`));
      p.skema.push(s);
      hasil.perubahan.push({ teks: `Template skema jam baru: “${s.nama}” (id ${id}; ${ringkasBaris(s)}${!ins.baris && sumber ? `; salinan ${sumber.nama}` : ''}). Belum dipakai hari mana pun sampai dipasang di skema mingguan.` });
      return;
    }
    case 'ubahSkemaJam': {
      const s = cariSkemaJam(p, ins.skema, hasil.galat);
      if (!s) return;
      if (ins.nama && norm(ins.nama) !== norm(s.nama) && p.skema.some((x) => x.id !== s.id && norm(x.nama) === norm(ins.nama as string))) return void hasil.galat.push(`${t}: template skema jam bernama “${ins.nama}” sudah ada.`);
      const baru: Skema = { ...s, ...(ins.nama ? { nama: ins.nama } : {}), ...(ins.jamMulai ? { jamMulai: ins.jamMulai } : {}), ...(ins.baris ? { baris: barisBaru(s.id, ins.baris) } : {}) };
      const gl = cekSkema(baru);
      if (gl.length) return void hasil.galat.push(...gl.map((x) => `${t}: ${x}`));
      const bagian: string[] = [];
      if (baru.nama !== s.nama) bagian.push(`nama “${s.nama}” → “${baru.nama}”`);
      if (baru.jamMulai !== s.jamMulai) bagian.push(`jam mulai ${s.jamMulai} → ${baru.jamMulai}`);
      if (ins.baris) {
        const dulu = s.baris.map((b) => `${b.tipe}:${b.kegiatan}:${b.durasi}`).join('|');
        const kini = baru.baris.map((b) => `${b.tipe}:${b.kegiatan}:${b.durasi}`).join('|');
        if (dulu !== kini) bagian.push(`baris ${ringkasBaris(s)} → ${ringkasBaris(baru)}`);
      }
      if (!bagian.length) return void hasil.peringatan.push(`${t}: ${s.nama} sudah sesuai, tidak ada yang berubah.`);
      const kapLama = kapasitasKbm(s);
      const kapBaru = kapasitasKbm(baru);
      const pakai = pemakaiSkema(p, s.id);
      if (kapBaru < kapLama && pakai.length) hasil.peringatan.push(`${t}: jam pelajaran ${s.nama} berkurang dari ${kapLama} menjadi ${kapBaru}; pertemuan di jam yang hilang pada hari yang memakai skema ini keluar dari kapasitas dan tampil di Tampungan.`);
      if (kapBaru !== kapLama && pakai.length) hasil.peringatan.push(`${t}: kapasitas JP per pekan ikut berubah untuk ${pakai.join(', ')}; periksa KAPASITAS kelas.`);
      Object.assign(s, baru);
      hasil.perubahan.push({ teks: `Template skema jam ${s.nama}: ${bagian.join('; ')}` });
      return;
    }
    case 'hapusSkemaJam': {
      const s = cariSkemaJam(p, ins.skema, hasil.galat);
      if (!s) return;
      if (p.skema.length <= 1) return void hasil.galat.push(`${t}: template skema jam terakhir tidak bisa dihapus.`);
      const pakai = pemakaiSkema(p, s.id);
      if (pakai.length) return void hasil.galat.push(`${t}: ${s.nama} masih dipakai (${pakai.join(', ')}); ganti dulu skema jam hari-hari itu.`);
      p.skema = p.skema.filter((x) => x.id !== s.id);
      hasil.perubahan.push({ teks: `Template skema jam dihapus: “${s.nama}”` });
      return;
    }
    case 'tambahSkemaMingguan': {
      if (daftarPola(p).some((x) => norm(x.nama) === norm(ins.nama))) return void hasil.galat.push(`${t}: skema mingguan bernama “${ins.nama}” sudah ada.`);
      const sumber = ins.salinDari ? cariSkemaMingguan(p, ins.salinDari, hasil.galat) : undefined;
      if (ins.salinDari && !sumber) return;
      const dasar = sumber ? [...sumber.pola] : p.polaReguler.map(() => p.skema[0]?.id ?? '');
      const pola = ins.hari ? polaBaru(p, dasar, ins.hari, t, hasil.galat) : dasar;
      if (!pola) return;
      const id = tambahPola(p, ins.nama, sumber?.id);
      const x = p.polaLain?.find((y) => y.id === id);
      if (x) x.pola = pola;
      hasil.perubahan.push({ teks: `Skema mingguan baru: “${ins.nama}” (id ${id}): ${ringkasPola(p, pola)}; kapasitas ${kapasitasPola(pola, p.skema).total} JP/pekan. Dipakai kegiatan yang memilihnya (ubahKegiatan "skemaMingguan").` });
      return;
    }
    case 'ubahSkemaMingguan': {
      const x = cariSkemaMingguan(p, ins.skemaMingguan, hasil.galat);
      if (!x) return;
      if (ins.nama && norm(ins.nama) !== norm(x.nama) && daftarPola(p).some((y) => y.id !== x.id && norm(y.nama) === norm(ins.nama as string))) return void hasil.galat.push(`${t}: skema mingguan bernama “${ins.nama}” sudah ada.`);
      const pola = ins.hari ? polaBaru(p, x.pola, ins.hari, t, hasil.galat) : undefined;
      if (ins.hari && !pola) return;
      const bagian: string[] = [];
      if (ins.nama && ins.nama !== x.nama) {
        bagian.push(`nama “${x.nama}” → “${ins.nama}”`);
        if (x.default) p.polaRegulerNama = ins.nama;
        else {
          const y = p.polaLain?.find((z) => z.id === x.id);
          if (y) y.nama = ins.nama;
        }
      }
      if (pola && pola.join('|') !== x.pola.join('|')) {
        const kapLama = kapasitasPola(x.pola, p.skema).total;
        const kapBaru = kapasitasPola(pola, p.skema).total;
        bagian.push(`${ringkasPola(p, x.pola)} → ${ringkasPola(p, pola)} (kapasitas ${kapLama} → ${kapBaru} JP/pekan)`);
        const sasaran = x.default ? p.polaReguler : p.polaLain?.find((z) => z.id === x.id)?.pola;
        if (sasaran) sasaran.splice(0, sasaran.length, ...pola);
        const pakai = pemakaiPola(p, x.id);
        if (kapBaru < kapLama && pakai.length) hasil.peringatan.push(`${t}: kapasitas turun ${kapLama - kapBaru} JP/pekan untuk ${pakai.join(', ')}; pertemuan pada jam yang hilang tampil di Tampungan.`);
      }
      if (ins.jadikanDefault && !x.default) {
        bagian.push('dijadikan skema mingguan default (berlaku bila periode tidak memilih skema mingguan lain)');
        jadikanDefault(p, x.id);
      }
      if (!bagian.length) return void hasil.peringatan.push(`${t}: ${x.nama} sudah sesuai, tidak ada yang berubah.`);
      hasil.perubahan.push({ teks: `Skema mingguan ${ins.nama ?? x.nama}: ${bagian.join('; ')}` });
      return;
    }
    case 'hapusSkemaMingguan': {
      const x = cariSkemaMingguan(p, ins.skemaMingguan, hasil.galat);
      if (!x) return;
      if (x.default) return void hasil.galat.push(`${t}: ${x.nama} adalah skema mingguan default dan tidak bisa dihapus; jadikan yang lain default dulu.`);
      const pakai = pemakaiPola(p, x.id);
      if (pakai.length) return void hasil.galat.push(`${t}: ${x.nama} masih dipakai kegiatan ${pakai.join(', ')}; ganti dulu skema mingguan kegiatan itu.`);
      p.polaLain = (p.polaLain ?? []).filter((y) => y.id !== x.id);
      hasil.perubahan.push({ teks: `Skema mingguan dihapus: “${x.nama}”` });
      return;
    }
    case 'hariKerja': {
      const n = ins.jumlah;
      const lama = jumlahHariKerja(p);
      if (n === lama) return void hasil.peringatan.push(`${t}: hari kerja sudah ${n} hari, tidak ada yang berubah.`);
      const terpakai = n < lama ? p.versi.reduce((a, v) => a + v.slots.filter((sl) => sl.hari >= n).length, 0) : 0;
      if (terpakai) hasil.peringatan.push(`${t}: ${terpakai} JP terjadwal pada hari ${NAMA_HARI.slice(n, lama).join(', ')} keluar dari kapasitas dan tampil di Tampungan.`);
      if (n > lama) hasil.peringatan.push(`${t}: hari ${NAMA_HARI.slice(lama, n).join(', ')} memakai template skema jam pertama (${p.skema[0]?.nama ?? '—'}) di semua skema mingguan; ubah bila perlu.`);
      ubahJumlahHari(p, n);
      hasil.perubahan.push({ teks: `Hari kerja ${lama} → ${n} hari (Senin–${NAMA_HARI[n - 1]})` });
      return;
    }
  }
}
