// Ruang tetap per kelas, per periode (induk dan kegiatan). Semua mapel sebuah kelas diusahakan di satu ruang sepanjang hari
// (mis. XII TE 1 di D1). Berlapis: semester (induk) → kegiatan; pada kegiatan, nilai "" berarti tidak diatur (menimpa induk).
// Bukan aturan tetap: bisa dikosongkan atau diganti kapan saja, dan bisa dilepas dari ruang prioritas mapel (`ruangKelasMutlak`).

import type { Kegiatan, Proyek, Semester, Slot } from './tipe';
import { kompilasiAkses } from './akses';

/** Ruang tetap yang berlaku untuk tiap kelas pada periode ini, dan apakah ia mengalahkan ruang prioritas mapel. */
export function ruangKelasEfektif(sem: Semester | undefined, g: Kegiatan | undefined, p?: Pick<Proyek, 'master' | 'akses'>): { peta: Record<string, string>; mutlak: boolean } {
  const peta: Record<string, string> = { ...(sem?.ruangKelas ?? {}) };
  for (const [r, v] of Object.entries(g?.ruangKelas ?? {})) {
    if (v) peta[r] = v;
    else delete peta[r];
  }
  for (const r of Object.keys(peta)) if (!peta[r]) delete peta[r];
  // Akses ruang berstatus Utama (lapisan yang lebih baru) menimpa ruang tetap lama
  if (p) Object.assign(peta, kompilasiAkses(p, sem, g).utama);
  return { peta, mutlak: g?.ruangKelasMutlak ?? sem?.ruangKelasMutlak ?? true };
}

/** Mengatur ruang tetap satu kelas pada periode `t`. Ruang kosong: pada semester dihapus; pada kegiatan "" (tidak diatur, menimpa induk). */
export function setRuangKelas(t: Semester | Kegiatan, adaKegiatan: boolean, rombelId: string, ruangId: string): void {
  const peta = { ...(t.ruangKelas ?? {}) };
  if (ruangId) peta[rombelId] = ruangId;
  else if (adaKegiatan) peta[rombelId] = '';
  else delete peta[rombelId];
  if (Object.keys(peta).length) t.ruangKelas = peta;
  else delete t.ruangKelas;
}

/** Kegiatan mengikuti induk lagi untuk kelas ini. */
export function kembalikanRuangKelas(g: Kegiatan, rombelId: string): void {
  if (!g.ruangKelas) return;
  delete g.ruangKelas[rombelId];
  if (!Object.keys(g.ruangKelas).length) delete g.ruangKelas;
}

export function setRuangKelasMutlak(t: Semester | Kegiatan, nilai: boolean | undefined): void {
  if (nilai === undefined) delete t.ruangKelasMutlak;
  else t.ruangKelasMutlak = nilai;
}

/**
 * Usulan ruang tetap dari jadwal yang sedang tampil: ruang bukan teori yang paling sering dipakai tiap kelas (bila kelas tidak
 * memakai ruang non-teori, ruang yang paling sering). Hanya mengambil dari data, tidak menebak; kelas tanpa slot dilewati.
 */
export function usulRuangKelas(p: Proyek, slots: Slot[], rombelIds: string[]): Record<string, string> {
  const rombelBeban = new Map(p.beban.map((b) => [b.id, b.rombelId]));
  const ruang = new Map(p.master.ruang.map((r) => [r.id, r]));
  const hitung = new Map<string, Map<string, number>>();
  for (const s of slots) {
    const rb = rombelBeban.get(s.bebanId);
    if (!rb || !s.ruangId || !ruang.has(s.ruangId)) continue;
    const m = hitung.get(rb) ?? new Map<string, number>();
    m.set(s.ruangId, (m.get(s.ruangId) ?? 0) + 1);
    hitung.set(rb, m);
  }
  const hasil: Record<string, string> = {};
  for (const rb of rombelIds) {
    const m = hitung.get(rb);
    if (!m) continue;
    const urut = [...m].sort((a, b) => b[1] - a[1]);
    const nonTeori = urut.find(([id]) => ruang.get(id)?.jenis !== 'teori');
    hasil[rb] = (nonTeori ?? urut[0])![0];
  }
  return hasil;
}

/** Apakah ruang prioritas beban diabaikan pada periode ini (induk dan tiap kegiatan punya sakelar sendiri; kegiatan tidak mewarisi). */
export function abaikanPrioritasEfektif(sem: Pick<Semester, 'abaikanPrioritas'> | undefined, g: Pick<Kegiatan, 'abaikanPrioritas'> | undefined): boolean {
  // kegiatan TIDAK mewarisi dari induk: kegiatan yang sudah berjalan tetap memakai pengaturannya sendiri
  return g ? (g.abaikanPrioritas ?? false) : (sem?.abaikanPrioritas ?? false);
}
