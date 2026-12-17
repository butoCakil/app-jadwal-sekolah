import type { Beban, Proyek } from '../model/tipe';
import { berlakuPada, skemaUntukTanggal } from '../model/kalender';
import { adalahPelanggaran, masalahPerSlot, periksa } from '../mesin/validator';
import { bebanRombel, daftarSemester, fokusInduk, jadwalPekan, kalenderFokus, kegiatanFokus, kegiatanPadaTanggal, semesterKegiatan, semesterPada, semesterPadaFokus, tanpaPelajaranPada, versiDari, versiSemester, type Fokus } from '../model/simpul';
import type { Turunan } from './konteks';
import { aturanPekan, denganAturan } from '../model/aturanKegiatan';
import { seninPekan, tambahHari } from './util';

/**
 * Data turunan untuk pekan yang memuat `tanggal` pada fokus tertentu (menurut tanggal, induk, atau satu kegiatan).
 * Slot digabung per hari: rombel terdampak dari versi kegiatan yang berlaku hari itu, rombel lain dari induk.
 */
export function hitungTurunan(p: Proyek, tanggal: string, fokus: Fokus = 'auto'): Turunan {
  const n = p.polaReguler.length;
  const senin = seninPekan(tanggal, n);
  const pf = { ...p, kalender: kalenderFokus(p, fokus) };
  const hari = Array.from({ length: n }, (_, i) => i).map((i) => {
    const tgl = tambahHari(senin, i);
    return { tgl, info: skemaUntukTanggal(tgl, pf) };
  });
  const skemaPerHari = hari.map((h) => h.info.skemaId);
  // grid admin: hari libur tetap memakai skema harinya agar kartu jadwal reguler tetap tampil di tempatnya
  const skemaGrid = hari.map((h) => (h.info.alasan === 'libur' ? (h.info.skemaTanpaLibur ?? null) : h.info.skemaId));
  const pekan = jadwalPekan(p, hari.map((h) => h.tgl), fokus);
  // kegiatan utama pekan ini: yang difokuskan, atau yang berlaku pada tanggal acuan
  const periode = kegiatanFokus(p, fokus) ?? (fokusInduk(fokus) ? undefined : kegiatanPadaTanggal(p, tanggal, fokus));
  const semester = periode ? semesterKegiatan(p, periode) : semesterPadaFokus(p, tanggal, fokus);
  const rombelTidakAktif = tanpaPelajaranPada(p, periode, semester);
  const rombelDiSekolah = new Set(periode?.rombelDiSekolah ?? []);
  // kegiatan yang dibuka: hari di luar kegiatan itu menampilkan yang sebenarnya berlaku (menurut tanggal), terkunci
  const fokusKegiatan = kegiatanFokus(p, fokus);
  let luar: Turunan['luar'];
  if (fokusKegiatan) {
    const hariLuar = new Set(hari.map((h, i) => (berlakuPada(fokusKegiatan, h.tgl) ? -1 : i)).filter((i) => i >= 0));
    if (hariLuar.size) {
      const auto = jadwalPekan(p, hari.map((h) => h.tgl), 'auto');
      const skemaAuto = hari.map((h) => skemaUntukTanggal(h.tgl, p));
      luar = {
        hari: hariLuar,
        slots: auto.slots.filter((s) => hariLuar.has(s.hari)),
        kegiatan: auto.kegiatanHari,
        skema: skemaAuto.map((x) => (x.alasan === 'libur' ? (x.skemaTanpaLibur ?? null) : x.skemaId)),
      };
    }
  }
  const versi = (periode?.versiId ? versiDari(p, periode.versiId) : undefined) ?? versiSemester(p, semester);
  const beban: Beban[] = p.master.rombel.flatMap((r) => bebanRombel(p, periode, r.id, semester));
  const ada = new Set(beban.map((b) => b.id));
  const rujukan = p.beban.filter((b) => !ada.has(b.id) && pekan.slots.some((s) => s.bebanId === b.id));
  const semesterHari = pekan.kegiatanHari.map((g, i) => (g ? semesterKegiatan(p, g) : (semesterPada(p, (hari[i] as { tgl: string }).tgl) ?? semester ?? daftarSemester(p)[0])));
  const aturan = aturanPekan(p, pekan.kegiatanHari, hari.map((h) => h.tgl), skemaPerHari, semesterHari);
  const diterima = new Map((p.diterima ?? []).map((x) => [x.pesan, x.catatan?.trim() || 'diterima']));
  const semuaMasalah = periksa({ ...denganAturan(p, periode, semester), beban: [...beban, ...rujukan] }, pekan.slots, { skemaPerHari, rombelTidakAktif, aturan }).map((m) => (adalahPelanggaran(m) && diterima.has(m.pesan) ? { ...m, diterima: diterima.get(m.pesan) as string } : m));
  // hari di luar kegiatan yang dibuka hanya dilihat (terkunci): masalahnya milik semester/kegiatan yang mengatur hari itu
  const hariSlot = new Map(pekan.slots.map((x) => [x.id, x.hari]));
  const masalah = luar ? semuaMasalah.filter((m) => !m.slotIds.length || m.slotIds.some((id) => !luar.hari.has(hariSlot.get(id) ?? -1))) : semuaMasalah;
  return {
    senin, hari, skemaPerHari, skemaGrid, slots: pekan.slots, beban, masalah, peta: masalahPerSlot(masalah.filter((m) => !m.diterima)), diterimaPeta: masalahPerSlot(masalah.filter((m) => !!m.diterima)), jumlahPelanggaran: masalah.filter((m) => adalahPelanggaran(m) && !m.diterima).length,
    versi, periode, semester, rombelTidakAktif, rombelDiSekolah, ...(luar ? { luar } : {}), pekan, fokus, aturan,
  };
}
