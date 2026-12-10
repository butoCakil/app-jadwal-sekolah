import type { AturanAkses, Kegiatan, Proyek, Semester, StatusAkses } from '../model/tipe';
import { usulRuangTetap } from '../model/akses';
import { ambilIsiRuang, kosongkanIsiRuang, pasangIsiRuang, ringkasProfil, simpanProfil, ubahSel } from '../model/petaAkses';
import { keadaanMapel, tulisMapel, ubahSelGuru, ubahSelMapel, type Lingkup, type UbahanHanya } from '../model/matriksAkses';
import { daftarSemester, semesterKegiatan, tidakAktifPada } from '../model/simpul';

/**
 * Operasi ruang tambahan untuk asisten AI, sejajar dengan matriks di layar (peta kelas × ruang, Guru × Ruang, Mapel × Ruang):
 * menghapus pengaturan satu sel (kembali mengikuti induk), profil ruang, dan membagi ruang Utama yang berebut.
 */
export type OpRuang =
  | { op: 'hapusAkses'; mapel?: string[]; guru?: string[]; rombel?: string[]; tingkat?: string; jurusan?: string; ruang: string[] }
  | { op: 'profilRuang'; aksi: 'simpan' | 'pakai' | 'salin' | 'kosongkan'; nama?: string; dari?: string }
  | { op: 'bagiUtama' };

export const DAFTAR_OP_RUANG = ['hapusAkses', 'profilRuang', 'bagiUtama'] as const;
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

const daftarKode = (v: unknown): string[] | null | undefined => {
  if (v === undefined) return undefined;
  if (typeof v === 'string' && v.trim()) return [v.trim()];
  if (Array.isArray(v) && v.length && v.every((s) => typeof s === 'string' && s.trim())) return (v as string[]).map((s) => s.trim());
  return null;
};
const satuKode = (v: unknown): string | null | undefined => {
  const d = daftarKode(v);
  return d === undefined ? undefined : d && d.length === 1 ? (d[0] as string) : null;
};

export function uraiRuang(x: Record<string, unknown>, t: string, galat: string[]): OpRuang | null {
  const n = galat.length;
  const tolak = (boleh: string[]) => {
    for (const k of Object.keys(x)) if (k !== 'op' && k !== 'alasan' && !boleh.includes(k)) galat.push(`${t} (${String(x.op)}): bidang tidak dikenal "${k}".`);
  };
  if (x.op === 'bagiUtama') {
    tolak([]);
    return galat.length > n ? null : { op: 'bagiUtama' };
  }
  if (x.op === 'profilRuang') {
    tolak(['aksi', 'nama', 'dari']);
    const aksi = x.aksi;
    if (aksi !== 'simpan' && aksi !== 'pakai' && aksi !== 'salin' && aksi !== 'kosongkan') galat.push(`${t} (profilRuang): aksi harus simpan, pakai, salin, atau kosongkan.`);
    else if ((aksi === 'simpan' || aksi === 'pakai') && !(typeof x.nama === 'string' && x.nama.trim())) galat.push(`${t} (profilRuang): ${aksi} perlu "nama" profil.`);
    else if (aksi === 'salin' && !(typeof x.dari === 'string' && /^(semester|kegiatan):\S+$/.test(x.dari.trim()))) galat.push(`${t} (profilRuang): salin perlu "dari" berbentuk "semester:<id>" atau "kegiatan:<id>".`);
    return galat.length > n ? null : { op: 'profilRuang', aksi: aksi as 'simpan', ...(typeof x.nama === 'string' && x.nama.trim() ? { nama: x.nama.trim() } : {}), ...(typeof x.dari === 'string' ? { dari: x.dari.trim() } : {}) };
  }
  // hapusAkses
  tolak(['mapel', 'guru', 'rombel', 'tingkat', 'jurusan', 'ruang']);
  const ruang = daftarKode(x.ruang);
  const mapel = daftarKode(x.mapel);
  const guru = daftarKode(x.guru);
  const rombel = daftarKode(x.rombel);
  const tingkat = satuKode(x.tingkat);
  const jurusan = satuKode(x.jurusan);
  if (!ruang) galat.push(`${t} (hapusAkses): ruang harus daftar kode ruang, minimal satu.`);
  else if (mapel === null || guru === null || rombel === null || tingkat === null || jurusan === null) galat.push(`${t} (hapusAkses): mapel, guru, rombel berupa kode atau daftar kode; tingkat dan jurusan satu nilai.`);
  else if (mapel) {
    if (mapel.length !== 1 || guru || rombel) galat.push(`${t} (hapusAkses): untuk mapel isi satu kode mapel (opsional tingkat dan/atau jurusan), tanpa guru atau rombel. Aturan mapel khusus kelas atau guru tidak dihapus lewat operasi ini.`);
  } else if (guru) {
    if (rombel || tingkat || jurusan) galat.push(`${t} (hapusAkses): untuk guru cukup kode guru dan ruang (aturan guru yang berlaku di semua kelasnya).`);
  } else if (rombel) {
    if (tingkat || jurusan) galat.push(`${t} (hapusAkses): untuk kelas isi rombel dan ruang saja.`);
  } else galat.push(`${t} (hapusAkses): isi salah satu dari mapel, guru, atau rombel.`);
  if (galat.length > n || !ruang) return null;
  return { op: 'hapusAkses', ruang, ...(mapel ? { mapel } : {}), ...(guru ? { guru } : {}), ...(rombel ? { rombel } : {}), ...(tingkat ? { tingkat } : {}), ...(jurusan ? { jurusan } : {}) };
}

type Wadah = { akses?: AturanAkses[] };

const tutup = (w: Wadah, d: AturanAkses[]): void => {
  if (d.length) w.akses = d;
  else delete w.akses;
};

export interface SubjekId {
  mapelIds: string[];
  guruIds: string[];
  rombelIds: string[];
  tingkat: string[];
  jurusan: string[];
}

/**
 * Menulis satu aturan akses sebagai sel matriks bila bentuknya sederhana (kelas × ruang, guru × ruang, mapel × ruang pada satu lingkup),
 * supaya tidak menumpuk aturan kembar dan tampil persis seperti disunting di matriks. Mengembalikan false bila bentuknya lebih rumit
 * (dipakai cara lama: tambah satu aturan).
 */
export function tulisAksesSederhana(w: Wadah, s: SubjekId, ruangIds: string[], status: StatusAkses, lainnya?: 'tidak' | 'cadangan'): boolean {
  const kosongLain = !s.mapelIds.length && !s.guruIds.length && !s.rombelIds.length && !s.tingkat.length && !s.jurusan.length;
  if (kosongLain) return false;
  const lingkupSatu = (s.rombelIds.length === 1 && !s.tingkat.length && !s.jurusan.length) || (!s.rombelIds.length && s.tingkat.length <= 1 && s.jurusan.length <= 1);
  if (s.mapelIds.length && s.guruIds.length <= 1 && lingkupSatu && (status === 'boleh' || status === 'tidak' || status === 'cadangan')) {
    if (lainnya === 'cadangan' || (lainnya === 'tidak' && status !== 'boleh')) return false;
    if (status !== 'boleh' && !ruangIds.length) return false;
    const l: Lingkup = { ...(s.rombelIds[0] ? { rombelId: s.rombelIds[0] } : {}), ...(s.tingkat[0] ? { tingkat: s.tingkat[0] } : {}), ...(s.jurusan[0] ? { jurusan: s.jurusan[0] } : {}), ...(s.guruIds[0] ? { guruId: s.guruIds[0] } : {}) };
    let d = w.akses ?? [];
    for (const m of s.mapelIds) {
      const cur = keadaanMapel(d, m, l);
      const tanpa = (xs: string[]) => xs.filter((u) => !ruangIds.includes(u));
      d = status === 'boleh'
        ? tulisMapel(d, m, l, { prio: [...ruangIds], tidak: tanpa(cur.tidak), cadangan: tanpa(cur.cadangan), hanya: lainnya === 'tidak' && ruangIds.length > 0, lepas: !ruangIds.length })
        : status === 'cadangan'
          ? tulisMapel(d, m, l, { cadangan: [...new Set([...cur.cadangan, ...ruangIds])], prio: tanpa(cur.prio), tidak: tanpa(cur.tidak) })
          : tulisMapel(d, m, l, { tidak: [...new Set([...cur.tidak, ...ruangIds])], prio: tanpa(cur.prio), cadangan: tanpa(cur.cadangan) });
    }
    tutup(w, d);
    return true;
  }
  const hanyaGuru = lainnya === 'tidak' && status === 'boleh' && s.guruIds.length === 1;
  if (s.guruIds.length && !s.mapelIds.length && lingkupSatu && (status === 'boleh' || status === 'tidak' || status === 'cadangan') && (!lainnya || hanyaGuru) && ruangIds.length) {
    const l: Lingkup = s.rombelIds[0] ? { rombelId: s.rombelIds[0] } : { ...(s.tingkat[0] ? { tingkat: s.tingkat[0] } : {}), ...(s.jurusan[0] ? { jurusan: s.jurusan[0] } : {}) };
    const hanya: UbahanHanya[] = hanyaGuru ? [{ guruId: s.guruIds[0] as string, hanya: true }] : [];
    tutup(w, ubahSelGuru(w.akses, s.guruIds.flatMap((guruId) => ruangIds.map((ruangId) => ({ guruId, ruangId, status }))), l, hanya));
    return true;
  }
  if (s.rombelIds.length && !s.mapelIds.length && !s.guruIds.length && !s.tingkat.length && !s.jurusan.length && !lainnya && ruangIds.length) {
    tutup(w, ubahSel(w.akses, s.rombelIds.flatMap((rombelId) => ruangIds.map((ruangId) => ({ rombelId, ruangId, status })))));
    return true;
  }
  return false;
}

interface Hasil {
  galat: string[];
  perubahan: { teks: string }[];
}

type Peta = { rombel: Map<string, string>; ruang: Map<string, string>; guru: Map<string, string>; mapel: Map<string, string> };

/** Menerapkan operasi ruang tambahan pada semester atau kegiatan sasaran. */
export function terapkanRuang(p: Proyek, g: Kegiatan | undefined, sem: Semester | undefined, ins: OpRuang, t: string, peta: Peta, hasil: Hasil): void {
  const w = (g ?? sem) as (Wadah & Record<string, unknown>) | undefined;
  if (!w) return void hasil.galat.push(`${t}: tidak ada semester atau kegiatan sasaran.`);
  const tujuan = g ? `hanya kegiatan ${g.nama}` : 'jadwal induk';
  const cari = (m: Map<string, string>, kode: string, jenis: string, gl: string[]): string => {
    const id = m.get(norm(kode));
    if (!id) gl.push(`Kode ${jenis} tidak dikenal: "${kode}".`);
    return id ?? '';
  };
  if (ins.op === 'bagiUtama') {
    const aktif = p.master.rombel.filter((r) => !tidakAktifPada(p, g, sem).has(r.id)).map((r) => r.id);
    const usul = usulRuangTetap(p, g ? semesterKegiatan(p, g) : sem, g, aktif);
    const kode = (id: string) => p.master.rombel.find((r) => r.id === id)?.kode ?? '?';
    if (!usul.aturan.length) return void hasil.galat.push(`${t}: ${usul.gagal.length ? `tidak ada ruang tersisa untuk ${usul.gagal.map(kode).join(', ')}` : 'tidak ada ruang Utama yang kembar'}.`);
    w.akses = [...(w.akses ?? []), ...usul.aturan];
    hasil.perubahan.push({ teks: `Ruang Utama dibagi tanpa berebut untuk ${usul.diubah.length} kelas${usul.gagal.length ? `; belum kebagian: ${usul.gagal.map(kode).join(', ')}` : ''} (${tujuan})` });
    return;
  }
  if (ins.op === 'profilRuang') {
    if (ins.aksi === 'kosongkan') {
      kosongkanIsiRuang(w as never);
      hasil.perubahan.push({ teks: `Semua pengaturan ruang dikosongkan, mengikuti induk (${tujuan})` });
    } else if (ins.aksi === 'simpan') {
      const isi = ambilIsiRuang(w as never);
      const pr = simpanProfil(p, ins.nama as string, isi);
      hasil.perubahan.push({ teks: `Pengaturan ruang disimpan sebagai profil "${pr.nama}" (${ringkasProfil(isi)})` });
    } else if (ins.aksi === 'pakai') {
      const pr = (p.profilRuang ?? []).find((x) => norm(x.nama) === norm(ins.nama as string));
      if (!pr) return void hasil.galat.push(`${t}: profil "${ins.nama}" tidak ada. Profil yang ada: ${(p.profilRuang ?? []).map((x) => x.nama).join(', ') || 'belum ada'}.`);
      pasangIsiRuang(w as never, pr);
      hasil.perubahan.push({ teks: `Profil ruang "${pr.nama}" dipasang (${ringkasProfil(pr)}) (${tujuan})` });
    } else {
      const [jenis, id] = (ins.dari as string).split(':') as [string, string];
      const src = jenis === 'semester' ? daftarSemester(p).find((s) => s.id === id) : p.kalender.find((k) => k.id === id);
      if (!src) return void hasil.galat.push(`${t}: periode asal "${ins.dari}" tidak ada.`);
      const isi = ambilIsiRuang(src as never);
      pasangIsiRuang(w as never, isi);
      hasil.perubahan.push({ teks: `Pengaturan ruang disalin dari ${src.nama} (${ringkasProfil(isi)}) (${tujuan})` });
    }
    return;
  }
  // hapusAkses
  const gl: string[] = [];
  const ruang = ins.ruang.map((k) => cari(peta.ruang, k, 'ruang', gl));
  const rombel = (ins.rombel ?? []).map((k) => cari(peta.rombel, k, 'rombel', gl));
  const guru = (ins.guru ?? []).map((k) => cari(peta.guru, k, 'guru', gl));
  const mapel = (ins.mapel ?? []).map((k) => cari(peta.mapel, k, 'mapel', gl));
  const tingkat = ins.tingkat ? (p.master.rombel.find((r) => norm(r.tingkat) === norm(ins.tingkat as string))?.tingkat ?? (gl.push(`Angkatan tidak dikenal: "${ins.tingkat}".`), '')) : '';
  const jurusan = ins.jurusan ? (p.master.rombel.find((r) => norm(r.jurusan) === norm(ins.jurusan as string))?.jurusan ?? (gl.push(`Jurusan tidak dikenal: "${ins.jurusan}".`), '')) : '';
  if (gl.length) return void hasil.galat.push(...gl.map((x) => `${t}: ${x}`));
  const sebelum = JSON.stringify(w.akses ?? []);
  if (mapel.length) {
    const l: Lingkup = { ...(tingkat ? { tingkat } : {}), ...(jurusan ? { jurusan } : {}) };
    tutup(w, ubahSelMapel(w.akses, l, ruang.map((ruangId) => ({ mapelId: mapel[0] as string, ruangId, aksi: 'hapus' as const }))));
  } else if (guru.length) tutup(w, ubahSelGuru(w.akses, guru.flatMap((guruId) => ruang.map((ruangId) => ({ guruId, ruangId, status: null })))));
  else tutup(w, ubahSel(w.akses, rombel.flatMap((rombelId) => ruang.map((ruangId) => ({ rombelId, ruangId, status: null })))));
  if (JSON.stringify(w.akses ?? []) === sebelum) return void hasil.perubahan.push({ teks: `Tidak ada pengaturan sel yang dihapus di sini: ${(ins.mapel ?? ins.guru ?? ins.rombel ?? []).join(', ')} pada ${ins.ruang.join(', ')} memang belum diatur di ${g ? 'kegiatan ini' : 'jadwal induk'} (${tujuan}). Aturan rumit (khusus kelas/guru, "hanya ruang ini") tidak ikut terhapus.` });
  hasil.perubahan.push({ teks: `Pengaturan ruang ${ins.ruang.join(', ')} untuk ${(ins.mapel ?? ins.guru ?? ins.rombel ?? []).join(', ')} dihapus, kembali mengikuti induk (${tujuan})` });
}
