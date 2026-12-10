import type { AturanAkses, Kegiatan, Proyek, Semester, StatusAkses } from '../model/tipe';
import { usulRuangTetap } from '../model/akses';
import { ambilIsiRuang, kosongkanIsiRuang, pasangIsiRuang, ringkasProfil, simpanProfil, ubahSel, ubahSelKelompok } from '../model/petaAkses';
import { keadaanMapel, tulisMapel, ubahSelGuru, ubahSelMapel, type Lingkup, type UbahanHanya } from '../model/matriksAkses';
import { daftarSemester, semesterKegiatan, tidakAktifPada } from '../model/simpul';

/**
 * Operasi ruang tambahan untuk asisten AI, sejajar dengan matriks di layar (peta kelas × ruang, Guru × Ruang, Mapel × Ruang):
 * menghapus pengaturan satu sel (kembali mengikuti induk), profil ruang, dan membagi ruang Utama yang berebut.
 */
export type OpRuang =
  /** tanpa `ruang` = semua ruang (seluruh baris subjek itu di matriks) */
  | { op: 'hapusAkses'; mapel?: string[]; guru?: string[]; rombel?: string[]; tingkat?: string[]; jurusan?: string[]; ruang?: string[] }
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
  const tingkat = daftarKode(x.tingkat);
  const jurusan = daftarKode(x.jurusan);
  if (ruang === null) galat.push(`${t} (hapusAkses): ruang harus daftar kode ruang (atau dihilangkan untuk semua ruang).`);
  else if (mapel === null || guru === null || rombel === null || tingkat === null || jurusan === null) galat.push(`${t} (hapusAkses): mapel, guru, rombel, tingkat, jurusan berupa kode atau daftar kode.`);
  else if (rombel && (tingkat || jurusan)) galat.push(`${t} (hapusAkses): rombel tidak boleh digabung dengan tingkat atau jurusan.`);
  else if (mapel && (mapel.length !== 1 || (guru && guru.length !== 1) || (rombel && rombel.length !== 1))) galat.push(`${t} (hapusAkses): untuk mapel isi satu kode mapel; opsional satu guru, dan satu rombel atau tingkat/jurusan (lingkup matriks).`);
  else if (!mapel && !guru && !rombel && !tingkat && !jurusan) galat.push(`${t} (hapusAkses): isi mapel, guru, rombel, atau tingkat/jurusan (baris kelompok peta kelas).`);
  if (galat.length > n || ruang === null) return null;
  return { op: 'hapusAkses', ...(ruang ? { ruang } : {}), ...(mapel ? { mapel } : {}), ...(guru ? { guru } : {}), ...(rombel ? { rombel } : {}), ...(tingkat ? { tingkat } : {}), ...(jurusan ? { jurusan } : {}) };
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
 * Menulis satu aturan akses sebagai sel matriks (peta kelas × ruang beserta baris kelompoknya, Guru × Ruang, Mapel × Ruang), supaya
 * tidak menumpuk aturan kembar dan semuanya tampil serta bisa disunting di layar. Beberapa kelas/guru/mapel sekaligus ditulis sel demi
 * sel (hasil sama); aturan mapel/guru boleh untuk beberapa angkatan/jurusan sekaligus (lingkup matriks bisa memilih banyak); aturan kelas
 * untuk angkatan/jurusan ditulis di baris kelompok peta kelas. "Ruang lainnya" pada aturan kelas diuraikan menjadi sel ruang satu per satu
 * (`semuaRuang`). Mengembalikan false hanya bila bentuknya memang tidak punya tempat di matriks (mis. Utama untuk banyak kelas sekaligus).
 */
export function tulisAksesSederhana(w: Wadah, s: SubjekId, ruangIds: string[], status: StatusAkses, lainnya?: 'tidak' | 'cadangan', semuaRuang: string[] = []): boolean {
  if (s.rombelIds.length && (s.tingkat.length || s.jurusan.length)) return false;
  const lingkupKelas: Lingkup[] = s.rombelIds.length ? s.rombelIds.map((rombelId) => ({ rombelId })) : [{ ...(s.tingkat.length ? { tingkat: [...s.tingkat] } : {}), ...(s.jurusan.length ? { jurusan: [...s.jurusan] } : {}) }];
  if (s.mapelIds.length && (status === 'boleh' || status === 'tidak' || status === 'cadangan')) {
    if (lainnya === 'cadangan' || (lainnya === 'tidak' && status !== 'boleh')) return false;
    if (status !== 'boleh' && !ruangIds.length) return false;
    let d = w.akses ?? [];
    for (const lk of lingkupKelas) for (const guruId of s.guruIds.length ? s.guruIds : [undefined]) {
      const l: Lingkup = { ...lk, ...(guruId ? { guruId } : {}) };
      for (const m of s.mapelIds) {
        const cur = keadaanMapel(d, m, l);
        const tanpa = (xs: string[]) => xs.filter((u) => !ruangIds.includes(u));
        d = status === 'boleh'
          ? tulisMapel(d, m, l, { prio: [...ruangIds], tidak: tanpa(cur.tidak), cadangan: tanpa(cur.cadangan), hanya: lainnya === 'tidak' && ruangIds.length > 0, lepas: !ruangIds.length })
          : status === 'cadangan'
            ? tulisMapel(d, m, l, { cadangan: [...new Set([...cur.cadangan, ...ruangIds])], prio: tanpa(cur.prio), tidak: tanpa(cur.tidak) })
            : tulisMapel(d, m, l, { tidak: [...new Set([...cur.tidak, ...ruangIds])], prio: tanpa(cur.prio), cadangan: tanpa(cur.cadangan) });
      }
    }
    tutup(w, d);
    return true;
  }
  if (s.mapelIds.length) return false;
  const hanyaGuru = lainnya === 'tidak' && status === 'boleh';
  if (s.guruIds.length && (status === 'boleh' || status === 'tidak' || status === 'cadangan') && (!lainnya || hanyaGuru) && ruangIds.length) {
    let d = w.akses ?? [];
    for (const l of lingkupKelas) {
      // "hanya ruang ini" ditulis per guru (sel matriks guru menandai satu guru)
      for (const kelompok of hanyaGuru ? s.guruIds.map((g) => [g]) : [s.guruIds]) {
        const hanya: UbahanHanya[] = hanyaGuru ? [{ guruId: kelompok[0] as string, hanya: true }] : [];
        d = ubahSelGuru(d, kelompok.flatMap((guruId) => ruangIds.map((ruangId) => ({ guruId, ruangId, status }))), l, hanya);
      }
    }
    tutup(w, d);
    return true;
  }
  if (s.guruIds.length) return false;
  // aturan kelas: "ruang lainnya" diuraikan menjadi sel satu per satu
  const sel: { ruangId: string; status: StatusAkses }[] = [...ruangIds.map((ruangId) => ({ ruangId, status })), ...(lainnya ? semuaRuang.filter((u) => !ruangIds.includes(u)).map((ruangId) => ({ ruangId, status: lainnya as StatusAkses })) : [])];
  if (!sel.length) return false;
  if (s.rombelIds.length) {
    tutup(w, ubahSel(w.akses, s.rombelIds.flatMap((rombelId) => sel.map((x) => ({ rombelId, ...x })))));
    return true;
  }
  // baris kelompok peta kelas: semua kelas, angkatan, jurusan, atau angkatan + jurusan (beberapa nilai = beberapa baris)
  // Utama hanya satu kelas per ruang: tidak ada baris kelompok untuk Utama
  if (status === 'utama') return false;
  let d = w.akses ?? [];
  for (const t of s.tingkat.length ? s.tingkat : [undefined]) for (const j of s.jurusan.length ? s.jurusan : [undefined]) {
    d = ubahSelKelompok(d, { ...(t ? { tingkat: t } : {}), ...(j ? { jurusan: j } : {}) }, sel);
  }
  tutup(w, d);
  return true;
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
  const semuaRuang = !ins.ruang;
  const kodeRuang = ins.ruang ?? p.master.ruang.map((r) => r.kode);
  const teksRuang = semuaRuang ? 'semua ruang' : kodeRuang.join(', ');
  const ruang = kodeRuang.map((k) => cari(peta.ruang, k, 'ruang', gl));
  const rombel = (ins.rombel ?? []).map((k) => cari(peta.rombel, k, 'rombel', gl));
  const guru = (ins.guru ?? []).map((k) => cari(peta.guru, k, 'guru', gl));
  const mapel = (ins.mapel ?? []).map((k) => cari(peta.mapel, k, 'mapel', gl));
  const tingkat = (ins.tingkat ?? []).map((v) => p.master.rombel.find((r) => norm(r.tingkat) === norm(v))?.tingkat ?? (gl.push(`Angkatan tidak dikenal: "${v}".`), ''));
  const jurusan = (ins.jurusan ?? []).map((v) => p.master.rombel.find((r) => norm(r.jurusan) === norm(v))?.jurusan ?? (gl.push(`Jurusan tidak dikenal: "${v}".`), ''));
  if (gl.length) return void hasil.galat.push(...gl.map((x) => `${t}: ${x}`));
  const sebelum = JSON.stringify(w.akses ?? []);
  const lk: Lingkup = rombel.length === 1 ? { rombelId: rombel[0] as string } : { ...(tingkat.length ? { tingkat } : {}), ...(jurusan.length ? { jurusan } : {}) };
  if (mapel.length) {
    tutup(w, ubahSelMapel(w.akses, { ...lk, ...(guru[0] ? { guruId: guru[0] } : {}) }, ruang.map((ruangId) => ({ mapelId: mapel[0] as string, ruangId, aksi: 'hapus' as const }))));
  } else if (guru.length) {
    let d = w.akses ?? [];
    for (const l of rombel.length ? rombel.map((rombelId) => ({ rombelId })) : [lk]) d = ubahSelGuru(d, guru.flatMap((guruId) => ruang.map((ruangId) => ({ guruId, ruangId, status: null }))), l);
    tutup(w, d);
  } else if (rombel.length) tutup(w, ubahSel(w.akses, rombel.flatMap((rombelId) => ruang.map((ruangId) => ({ rombelId, ruangId, status: null })))));
  else {
    let d = w.akses ?? [];
    for (const tk of tingkat.length ? tingkat : [undefined]) for (const j of jurusan.length ? jurusan : [undefined]) d = ubahSelKelompok(d, { ...(tk ? { tingkat: tk } : {}), ...(j ? { jurusan: j } : {}) }, ruang.map((ruangId) => ({ ruangId, status: null })));
    tutup(w, d);
  }
  if (JSON.stringify(w.akses ?? []) === sebelum) return void hasil.perubahan.push({ teks: `Tidak ada pengaturan sel yang dihapus di sini: ${(ins.mapel ?? ins.guru ?? ins.rombel ?? [...(ins.tingkat ?? []), ...(ins.jurusan ?? [])]).join(', ')} pada ${teksRuang} memang belum diatur di ${g ? 'kegiatan ini' : 'jadwal induk'} (${tujuan}).` });
  hasil.perubahan.push({ teks: `Pengaturan ${teksRuang === 'semua ruang' ? 'semua ruang' : `ruang ${teksRuang}`} untuk ${(ins.mapel ?? ins.guru ?? ins.rombel ?? [...(ins.tingkat ?? []), ...(ins.jurusan ?? [])]).join(', ')} dihapus, kembali mengikuti induk (${tujuan})` });
}
