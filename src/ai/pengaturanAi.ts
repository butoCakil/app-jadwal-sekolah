import type { Proyek, Ruang } from '../model/tipe';
import { APLIKASI_BAWAAN, SEKOLAH_BAWAAN, identitasEfektif, periksaNama, simpanIdentitas, type DenahUnggahan } from '../model/identitas';
import { TINGKAT_KALDIK, bulanDariTahun, efektifSah, kaldikTahun, tahunSah, totalEfektif, ubahKaldik, type BerkasKaldik, type HariBulan } from '../model/kaldik';
import { DASAR_WARNA, GAYA_WARNA, kelompokWarna, type DasarWarnaKelas, type GayaWarnaKelas } from '../model/warnaKelas';
import { KUNCI_BOBOT, NAMA_TINGKAT, PREFERENSI_BAWAAN, TINGKAT_BOBOT, preferensiEfektif, ringkasPreferensi, tingkatDari, type KunciBobot, type PreferensiSusun } from '../mesin/preferensi';

/**
 * Pengaturan yang memengaruhi hasil penyusunan otomatis dan boleh diubah AI: bobot kerapian (preferensi susun) dan jenis ruang
 * yang dipakai tiap mapel. Keduanya berlaku global (semua periode), seperti di layar Susun Otomatis dan Master Data.
 */
export type OpPengaturan =
  | { op: 'aturPreferensi'; bawaan?: boolean; lubangGuru?: Tingkat; lubangRombel?: Tingkat; gantiRuang?: Tingkat; ruangTetap?: Tingkat; mapelSamaSehari?: Tingkat; mapelPagi?: Tingkat; kelasMulaiAwal?: Tingkat; potongIstirahat?: Tingkat; guruPenuh?: Tingkat; hariKejuruan?: Tingkat; batasJpGuru?: number; batasPagi?: string; kodeMapelPagi?: string[]; kategoriKejuruan?: string[] }
  | { op: 'jenisRuangMapel'; mapel: string[]; jenis: Ruang['jenis'][] }
  /** Nama sekolah dan nama aplikasi (judul halaman publik dan aplikasi); "" atau null = kembali ke bawaan. Logo dan favicon diunggah di layar. */
  | { op: 'identitas'; sekolah?: string | null; aplikasi?: string | null }
  /** Warna kolom nama kelas; menurut "tanpa" = dimatikan. Isian yang tidak disebut dipertahankan. */
  | { op: 'warnaKelas'; menurut?: DasarWarnaKelas | 'tanpa'; gaya?: GayaWarnaKelas; warna?: Record<string, string> }
  /** `lampiran` = pakai berkas yang dilampirkan di chat; `unggahan` diisi aplikasi (bukan AI) setelah berkas itu diunggah. */
  | { op: 'denah'; dari: 'lampiran' | 'bawaan'; unggahan?: DenahUnggahan }
  /** Kaldik asli satu tahun ajaran; `unggahan` diisi aplikasi setelah berkas lampiran diunggah. */
  | { op: 'kaldik'; tahun: string; dari: 'lampiran' | 'hapus'; unggahan?: BerkasKaldik }
  /** Hari efektif (HEB) dan minggu efektif (MEB) per bulan per tingkat, menurut kaldik asli. */
  | { op: 'hariEfektif'; tahun: string; bulan: HariBulan[] };

/** Tingkat: nama (abaikan, rendah, sedang, tinggi) atau nomor 0..3. */
export type Tingkat = string | number;

export const DAFTAR_OP_PENGATURAN = ['aturPreferensi', 'jenisRuangMapel', 'identitas', 'denah', 'kaldik', 'hariEfektif', 'warnaKelas'] as const;
const JENIS_RUANG: Ruang['jenis'][] = ['teori', 'praktik', 'lab', 'lapangan'];
const KUNCI: KunciBobot[] = KUNCI_BOBOT;
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

const indeksTingkat = (v: unknown): number => {
  if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < NAMA_TINGKAT.length) return v;
  if (typeof v === 'string') return NAMA_TINGKAT.findIndex((n) => norm(n) === norm(v));
  return -1;
};

export function uraiPengaturan(x: Record<string, unknown>, t: string, galat: string[]): OpPengaturan | null {
  const n = galat.length;
  const tolak = (boleh: string[]) => {
    for (const k of Object.keys(x)) if (k !== 'op' && k !== 'alasan' && !boleh.includes(k)) galat.push(`${t} (${String(x.op)}): bidang tidak dikenal "${k}".`);
  };
  if (x.op === 'aturPreferensi') {
    tolak(['bawaan', ...KUNCI, 'batasJpGuru', 'batasPagi', 'kodeMapelPagi', 'kategoriKejuruan']);
    const hasil: Extract<OpPengaturan, { op: 'aturPreferensi' }> = { op: 'aturPreferensi' };
    if (x.bawaan !== undefined) {
      if (x.bawaan !== true) galat.push(`${t} (aturPreferensi): bawaan hanya boleh true (kembali ke bawaan).`);
      else hasil.bawaan = true;
    }
    for (const k of KUNCI) {
      if (x[k] === undefined) continue;
      if (indeksTingkat(x[k]) < 0) galat.push(`${t} (aturPreferensi): ${k} harus salah satu dari ${NAMA_TINGKAT.map((v) => v.toLowerCase()).join(', ')}.`);
      else hasil[k] = x[k] as Tingkat;
    }
    if (x.batasJpGuru !== undefined) {
      if (typeof x.batasJpGuru === 'number' && Number.isInteger(x.batasJpGuru) && x.batasJpGuru >= 1 && x.batasJpGuru <= 14) hasil.batasJpGuru = x.batasJpGuru;
      else galat.push(`${t} (aturPreferensi): batasJpGuru harus bilangan bulat 1 sampai 14.`);
    }
    if (x.batasPagi !== undefined) {
      if (typeof x.batasPagi === 'string' && /^\d{1,2}:\d{2}$/.test(x.batasPagi)) hasil.batasPagi = x.batasPagi;
      else galat.push(`${t} (aturPreferensi): batasPagi harus berformat HH:MM.`);
    }
    if (x.kodeMapelPagi !== undefined) {
      if (Array.isArray(x.kodeMapelPagi) && x.kodeMapelPagi.every((v) => typeof v === 'string' && v.trim() !== '')) hasil.kodeMapelPagi = (x.kodeMapelPagi as string[]).map((v) => v.trim());
      else galat.push(`${t} (aturPreferensi): kodeMapelPagi harus daftar kode mapel.`);
    }
    if (x.kategoriKejuruan !== undefined) {
      if (Array.isArray(x.kategoriKejuruan) && x.kategoriKejuruan.length > 0 && x.kategoriKejuruan.every((v) => typeof v === 'string' && v.trim() !== '')) hasil.kategoriKejuruan = (x.kategoriKejuruan as string[]).map((v) => v.trim());
      else galat.push(`${t} (aturPreferensi): kategoriKejuruan harus daftar awalan kategori mapel, mis. ["Produktif"].`);
    }
    if (Object.keys(hasil).length === 1) galat.push(`${t} (aturPreferensi): isi minimal satu pengaturan.`);
    return galat.length > n ? null : hasil;
  }
  if (x.op === 'denah') {
    tolak(['dari']);
    if (x.dari !== 'lampiran' && x.dari !== 'bawaan') galat.push(`${t} (denah): dari harus "lampiran" (berkas yang dilampirkan admin) atau "bawaan".`);
    return galat.length > n ? null : { op: 'denah', dari: x.dari as 'lampiran' | 'bawaan' };
  }
  if (x.op === 'kaldik') {
    tolak(['tahun', 'dari']);
    if (!tahunSah(x.tahun)) galat.push(`${t} (kaldik): tahun harus tahun ajaran, mis. "2026/2027".`);
    if (x.dari !== 'lampiran' && x.dari !== 'hapus') galat.push(`${t} (kaldik): dari harus "lampiran" (berkas yang dilampirkan admin) atau "hapus".`);
    return galat.length > n ? null : { op: 'kaldik', tahun: x.tahun as string, dari: x.dari as 'lampiran' | 'hapus' };
  }
  if (x.op === 'hariEfektif') {
    tolak(['tahun', 'bulan']);
    if (!tahunSah(x.tahun)) {
      galat.push(`${t} (hariEfektif): tahun harus tahun ajaran, mis. "2026/2027".`);
      return null;
    }
    const sah = bulanDariTahun(x.tahun);
    const bulan: HariBulan[] = [];
    if (!Array.isArray(x.bulan) || !x.bulan.length) galat.push(`${t} (hariEfektif): bulan harus daftar, minimal satu.`);
    else {
      for (const b of x.bulan as Record<string, unknown>[]) {
        const nama = String(b?.bulan);
        if (!sah.includes(nama)) {
          galat.push(`${t} (hariEfektif): bulan "${nama}" bukan YYYY-MM pada tahun ajaran ${x.tahun}.`);
          continue;
        }
        const h: HariBulan = { bulan: nama };
        for (const [kunci, v] of Object.entries(b)) {
          if (kunci === 'bulan') continue;
          const tk = TINGKAT_KALDIK.find((y) => y === kunci);
          if (!tk || !efektifSah(v)) galat.push(`${t} (hariEfektif): ${nama} ${kunci}: isi {"heb":0..31,"meb":0..6} untuk ${TINGKAT_KALDIK.join(', ')}.`);
          else h[tk] = { heb: v.heb, meb: v.meb };
        }
        if (Object.keys(h).length > 1) bulan.push(h);
        else galat.push(`${t} (hariEfektif): ${nama} tidak berisi angka.`);
      }
    }
    return galat.length > n ? null : { op: 'hariEfektif', tahun: x.tahun, bulan };
  }
  if (x.op === 'warnaKelas') {
    tolak(['menurut', 'gaya', 'warna']);
    const hasil: Extract<OpPengaturan, { op: 'warnaKelas' }> = { op: 'warnaKelas' };
    if (x.menurut !== undefined) {
      if (x.menurut === 'tanpa' || DASAR_WARNA.includes(x.menurut as DasarWarnaKelas)) hasil.menurut = x.menurut as DasarWarnaKelas | 'tanpa';
      else galat.push(`${t} (warnaKelas): menurut harus "tingkat", "jurusan", atau "tanpa".`);
    }
    if (x.gaya !== undefined) {
      if (GAYA_WARNA.includes(x.gaya as GayaWarnaKelas)) hasil.gaya = x.gaya as GayaWarnaKelas;
      else galat.push(`${t} (warnaKelas): gaya harus "penuh", "gradasi", atau "palet".`);
    }
    if (x.warna !== undefined) {
      const w = x.warna && typeof x.warna === 'object' ? Object.entries(x.warna) : [];
      if (w.length && w.every(([, v]) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v))) hasil.warna = Object.fromEntries(w) as Record<string, string>;
      else galat.push(`${t} (warnaKelas): warna harus {"kelompok":"#rrggbb"}.`);
    }
    if (hasil.menurut === undefined && hasil.gaya === undefined && hasil.warna === undefined && galat.length === n) galat.push(`${t} (warnaKelas): isi menurut, gaya, dan/atau warna.`);
    return galat.length > n ? null : hasil;
  }
  if (x.op === 'identitas') {
    tolak(['sekolah', 'aplikasi']);
    const hasil: Extract<OpPengaturan, { op: 'identitas' }> = { op: 'identitas' };
    for (const f of ['sekolah', 'aplikasi'] as const) {
      const v = x[f];
      if (v === undefined) continue;
      if (v === null || (typeof v === 'string' && !v.trim())) {
        hasil[f] = null;
        continue;
      }
      if (typeof v !== 'string') {
        galat.push(`${t} (identitas): ${f} harus teks ("" atau null = kembali ke bawaan).`);
        continue;
      }
      const nilai = v.replace(/\s+/g, ' ').trim();
      const salah = periksaNama(nilai);
      if (salah) galat.push(`${t} (identitas): ${f}: ${salah}`);
      else hasil[f] = nilai;
    }
    if (hasil.sekolah === undefined && hasil.aplikasi === undefined && galat.length === n) galat.push(`${t} (identitas): isi sekolah dan/atau aplikasi. Logo dan favicon diunggah di layar Master Data › Identitas.`);
    return galat.length > n ? null : hasil;
  }
  tolak(['mapel', 'jenis']);
  const mapel = Array.isArray(x.mapel) && x.mapel.length > 0 && x.mapel.every((v) => typeof v === 'string' && v.trim() !== '') ? (x.mapel as string[]).map((v) => v.trim()) : null;
  const jenis = Array.isArray(x.jenis) && x.jenis.every((v) => JENIS_RUANG.includes(v as Ruang['jenis'])) ? (x.jenis as Ruang['jenis'][]) : null;
  if (!mapel) galat.push(`${t} (jenisRuangMapel): mapel harus daftar kode mapel, minimal satu.`);
  if (!jenis) galat.push(`${t} (jenisRuangMapel): jenis harus daftar dari ${JENIS_RUANG.join(', ')} (berurutan = urutan pilihan; kosong = kembali ke bawaan).`);
  return galat.length > n || !mapel || !jenis ? null : { op: 'jenisRuangMapel', mapel, jenis };
}

/** Menerapkan pengaturan pada `p` (diubah di tempat). Mengembalikan baris perubahan; galat ditambahkan ke `galat`. */
export function terapkanPengaturan(p: Proyek, ins: OpPengaturan, t: string, galat: string[]): { teks: string; jenis: 'ubah' }[] {
  if (ins.op === 'denah') {
    if (ins.dari === 'bawaan') {
      if (!p.identitas?.denah) return [];
      simpanIdentitas(p, (i) => delete i.denah);
      return [{ teks: 'Denah sekolah dikembalikan ke bawaan', jenis: 'ubah' }];
    }
    if (ins.unggahan) simpanIdentitas(p, (i) => (i.denah = ins.unggahan));
    return [{ teks: 'Denah sekolah diganti dengan berkas lampiran (diunggah ke repo saat diterapkan)', jenis: 'ubah' }];
  }
  if (ins.op === 'kaldik') {
    if (ins.dari === 'hapus') {
      if (!kaldikTahun(p, ins.tahun)?.asli) return [];
      ubahKaldik(p, ins.tahun, (x) => delete x.asli);
      return [{ teks: `Kaldik asli ${ins.tahun} dilepas dari daftar unduhan`, jenis: 'ubah' }];
    }
    if (ins.unggahan) ubahKaldik(p, ins.tahun, (x) => (x.asli = ins.unggahan));
    return [{ teks: `Kaldik asli ${ins.tahun} dipasang dari berkas lampiran. Berkas diunggah ke repo publik saat diterapkan, jadi pastikan NIP dan tanda tangan sudah disensor`, jenis: 'ubah' }];
  }
  if (ins.op === 'hariEfektif') {
    ubahKaldik(p, ins.tahun, (x) => {
      const peta = new Map((x.hari ?? []).map((h) => [h.bulan, h]));
      for (const b of ins.bulan) peta.set(b.bulan, { ...peta.get(b.bulan), ...b });
      x.hari = [...peta.values()];
    });
    const baris = ins.bulan.map((b) => ({ teks: `${b.bulan}: ${TINGKAT_KALDIK.flatMap((tk) => (b[tk] ? [`${tk} ${b[tk]!.heb} hari/${b[tk]!.meb} minggu`] : [])).join(', ')}`, jenis: 'ubah' as const }));
    const total = totalEfektif(kaldikTahun(p, ins.tahun)).map(([tk, e]) => `${tk} ${e.heb} hari/${e.meb} minggu`).join(', ');
    return [...baris, { teks: `Jumlah setahun ${ins.tahun} sesudahnya (cocokkan dengan kaldik asli): ${total}`, jenis: 'ubah' }];
  }
  if (ins.op === 'warnaKelas') {
    const lama = p.identitas?.warnaKelas;
    if (ins.menurut === 'tanpa') {
      if (!lama || lama.mati) return [];
      simpanIdentitas(p, (i) => (i.warnaKelas = { ...lama, mati: true }));
      return [{ teks: 'Warna kolom kelas dimatikan', jenis: 'ubah' }];
    }
    const menurut = ins.menurut ?? lama?.menurut ?? 'tingkat';
    const gaya = ins.gaya ?? lama?.gaya ?? 'palet';
    const warna = { ...lama?.warna, ...ins.warna };
    const kelompok = kelompokWarna(p, { menurut, warna }).map(([k]) => k);
    const asing = Object.keys(ins.warna ?? {}).filter((k) => !kelompok.includes(k));
    if (asing.length) {
      galat.push(`${t} (warnaKelas): ${menurut} tidak dikenal: ${asing.join(', ')}. Yang ada: ${kelompok.join(', ')}.`);
      return [];
    }
    simpanIdentitas(p, (i) => (i.warnaKelas = { menurut, gaya, ...(Object.keys(warna).length ? { warna } : {}) }));
    return [{ teks: `Warna kolom kelas menurut ${menurut}, gaya ${gaya}: ${kelompokWarna(p, { menurut, warna }).map(([k, v]) => `${k} ${v}`).join(', ')}`, jenis: 'ubah' }];
  }
  if (ins.op === 'identitas') {
    const sebelum = identitasEfektif(p);
    simpanIdentitas(p, (i) => {
      if (ins.sekolah !== undefined) i.sekolah = ins.sekolah ?? undefined;
      if (ins.aplikasi !== undefined) i.aplikasi = ins.aplikasi ?? undefined;
    });
    const sesudah = identitasEfektif(p);
    const baris: { teks: string; jenis: 'ubah' }[] = [];
    if (sesudah.sekolah !== sebelum.sekolah) baris.push({ teks: `Nama sekolah: ${sebelum.sekolah} → ${sesudah.sekolah}${sesudah.sekolah === SEKOLAH_BAWAAN && !p.identitas?.sekolah ? ' (bawaan)' : ''}`, jenis: 'ubah' });
    if (sesudah.aplikasi !== sebelum.aplikasi) baris.push({ teks: `Nama aplikasi: ${sebelum.aplikasi} → ${sesudah.aplikasi}${sesudah.aplikasi === APLIKASI_BAWAAN && !p.identitas?.aplikasi ? ' (bawaan)' : ''}`, jenis: 'ubah' });
    return baris;
  }
  if (ins.op === 'aturPreferensi') {
    const sebelum = preferensiEfektif(p.preferensiSusun);
    const sesudah: PreferensiSusun = ins.bawaan ? { ...PREFERENSI_BAWAAN } : { ...sebelum };
    for (const k of KUNCI) if (ins[k] !== undefined) sesudah[k] = TINGKAT_BOBOT[k][indeksTingkat(ins[k])] as number;
    if (ins.batasPagi) sesudah.batasPagi = ins.batasPagi;
    if (ins.batasJpGuru) sesudah.batasJpGuru = ins.batasJpGuru;
    if (ins.kodeMapelPagi) {
      const ada = new Set(p.master.mapel.map((m) => m.kode));
      const tak = ins.kodeMapelPagi.filter((k) => !ada.has(k));
      if (tak.length) {
        galat.push(`${t}: kode mapel tidak dikenal untuk mapel pagi: ${tak.join(', ')}.`);
        return [];
      }
      sesudah.kodeMapelPagi = ins.kodeMapelPagi;
    }
    if (ins.kategoriKejuruan) sesudah.kategoriKejuruan = ins.kategoriKejuruan;
    const ringkas = ringkasPreferensi(sesudah);
    if (ringkas) p.preferensiSusun = ringkas;
    else delete p.preferensiSusun;
    const baris: { teks: string; jenis: 'ubah' }[] = [];
    if (ins.bawaan) baris.push({ teks: 'Preferensi penyusunan dikembalikan ke bawaan', jenis: 'ubah' });
    for (const k of KUNCI) if (sesudah[k] !== sebelum[k]) baris.push({ teks: `Kerapian ${k}: ${NAMA_TINGKAT[tingkatDari(k, sebelum[k])]} → ${NAMA_TINGKAT[tingkatDari(k, sesudah[k])]}`, jenis: 'ubah' });
    if (sesudah.batasJpGuru !== sebelum.batasJpGuru) baris.push({ teks: `Batas JP guru per hari: ${sebelum.batasJpGuru} → ${sesudah.batasJpGuru}`, jenis: 'ubah' });
    if (sesudah.batasPagi !== sebelum.batasPagi) baris.push({ teks: `Batas pagi: ${sebelum.batasPagi} → ${sesudah.batasPagi}`, jenis: 'ubah' });
    if (sesudah.kodeMapelPagi.join(',') !== sebelum.kodeMapelPagi.join(',')) baris.push({ teks: `Mapel pagi: ${sebelum.kodeMapelPagi.join(', ') || '—'} → ${sesudah.kodeMapelPagi.join(', ') || '—'}`, jenis: 'ubah' });
    if (sesudah.kategoriKejuruan.join(',') !== sebelum.kategoriKejuruan.join(',')) baris.push({ teks: `Kategori mapel kejuruan: ${sebelum.kategoriKejuruan.join(', ') || '—'} → ${sesudah.kategoriKejuruan.join(', ') || '—'}`, jenis: 'ubah' });
    return baris;
  }
  const baris: { teks: string; jenis: 'ubah' }[] = [];
  for (const kode of ins.mapel) {
    const m = p.master.mapel.find((x) => norm(x.kode) === norm(kode));
    if (!m) {
      galat.push(`${t}: mapel "${kode}" tidak ada.`);
      continue;
    }
    const lama = m.jenisRuang?.join(' > ') || 'bawaan';
    if (ins.jenis.length) m.jenisRuang = [...ins.jenis];
    else delete m.jenisRuang;
    baris.push({ teks: `Jenis ruang ${m.kode}: ${lama} → ${ins.jenis.join(' > ') || 'bawaan'}`, jenis: 'ubah' });
  }
  return baris;
}

/** Nilai pengaturan saat ini untuk AI (supaya usulannya relatif terhadap yang berlaku). */
export function ringkasPengaturan(p: Proyek): string {
  const pr = preferensiEfektif(p.preferensiSusun);
  const nama = (k: KunciBobot) => NAMA_TINGKAT[tingkatDari(k, pr[k])]!.toLowerCase();
  const jenis = p.master.mapel.filter((m) => m.jenisRuang?.length).map((m) => `${m.kode}=${(m.jenisRuang as string[]).join('>')}`);
  return `PENGATURAN PENYUSUN (tingkat: abaikan, rendah, sedang, tinggi): lubangGuru=${nama('lubangGuru')}, lubangRombel=${nama('lubangRombel')}, gantiRuang=${nama('gantiRuang')}, ruangTetap=${nama('ruangTetap')}, mapelSamaSehari=${nama('mapelSamaSehari')}, mapelPagi=${nama('mapelPagi')}, kelasMulaiAwal=${nama('kelasMulaiAwal')}, potongIstirahat=${nama('potongIstirahat')}, guruPenuh=${nama('guruPenuh')} (batasJpGuru ${pr.batasJpGuru} JP/hari) (mapel pagi: ${pr.kodeMapelPagi.join(', ') || '—'}, batas ${pr.batasPagi}), hariKejuruan=${nama('hariKejuruan')} (kategori kejuruan: ${pr.kategoriKejuruan.join(', ') || '—'}). JENIS RUANG KHUSUS PER MAPEL (selain itu mengikuti bawaan teori>praktik>lab): ${jenis.length ? jenis.join(', ') : 'tidak ada'}.`;
}
