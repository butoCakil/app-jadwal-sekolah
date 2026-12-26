import { grupUtamaGuru, perGrup } from '../model/kategoriGuru';
import { namaKelas } from './namaKelas';
import { ruangKegiatan } from '../model/diSekolah';
import { berlakuPada } from '../model/kalender';
import type { Beban, KantongItem, Proyek, Slot } from '../model/tipe';
import { NAMA_HARI } from '../model/tipe';
import { hitungSkema, kapasitasKbm } from '../model/skema';
import type { BarisHitung } from '../model/skema';
import type { Skema } from '../model/tipe';
import { selisihKapasitas } from '../model/kalender';
import { susunBlok } from '../mesin/blok';
import type { Blok } from '../mesin/blok';
import { denganAturan } from '../model/aturanKegiatan';
import { cekPenempatan, rencanaDariKantong, rencanaPindah, terapkanRencana } from '../mesin/penempatan';
import { ruangDilarang } from '../mesin/validator';
import { ruangDijadwalkan } from '../model/ruang';
import { kelompokRuangHtml } from './kelompokRuang';
import type { RencanaPindah } from '../mesin/penempatan';
import { tombolTerima } from './inspektur';
import { jpRombel } from '../model/jp';
import { denganIkon, ikon } from './ikon';
import { esc, opsi, tambahHari, tanggalPendek, warnaMapel, isoLokal, seninPekan } from './util';
import { modelWarisan, terdampak, fokusInduk, fokusSemester, semesterKegiatan, semesterPada } from '../model/simpul';
import type { Kegiatan } from '../model/tipe';
import { jepitTanggal, rentangFokus } from './hub';
import type { Konteks, ModeLihat } from './konteks';
import { blokSlot } from '../model/blokSlot';
import { kosongkanJadwal, rencanaKosongkan } from '../model/kosongkan';

const LABEL_SUMBER = { manual: 'manual', kegiatan: 'kalender', reguler: 'reguler' } as const;
const NAMA_ENTITAS: Record<ModeLihat, { per: string; judul: string }> = {
  rombel: { per: 'kelas', judul: 'Kelas' },
  guru: { per: 'guru', judul: 'Guru' },
  ruang: { per: 'ruang', judul: 'Ruang' },
};
const MODE: { id: ModeLihat; label: string }[] = [
  { id: 'rombel', label: 'Rombel' },
  { id: 'guru', label: 'Guru' },
  { id: 'ruang', label: 'Ruang' },
];

interface Peta {
  beban: Map<string, Beban>;
  guru: Map<string, string>;
  mapel: Map<string, string>;
  rombel: Map<string, string>;
  ruang: Map<string, string>;
}
/** Kontrol pekan satu baris: panah kiri/kanan, tombol tengah (pilih tanggal), dan "ke pekan ini" yang mencolok bila bukan pekan ini. Lebar tetap. */
function kontrolPekan(k: Konteks, senin: string): string {
  const pekanIni = seninPekan(isoLokal(new Date()), k.p.polaReguler.length);
  const lain = senin !== pekanIni;
  const akhir = tambahHari(senin, k.p.polaReguler.length - 1);
  const [, bln1, tg1] = senin.split('-');
  const [, bln2] = akhir.split('-');
  const pendek = tanggalPendek(akhir);
  const rentang = bln1 === bln2 ? `${Number(tg1)}–${pendek}` : `${tanggalPendek(senin)}–${pendek}`;
  // di HP cukup tanggalnya (tanpa nama bulan) agar tombol ringkas
  const rentangHp = `${Number(tg1)}–${Number(akhir.split('-')[2])}`;
  const [dari, sampai] = rentangFokus(k);
  const panah = (tgl: string, arah: 'kiri' | 'kanan', judul: string) => {
    // di luar rentang semester/kegiatan yang sedang dikerjakan tanggal dijepit, jadi tombol dimatikan dan alasannya dijelaskan
    const luar = !!dari && !!sampai && (arah === 'kiri' ? tambahHari(tgl, 4) < dari : tgl > sampai);
    return `<button class="tombol !px-1.5 ${luar ? 'opacity-40' : ''}" data-aksi="pekan" data-tgl="${tgl}" ${luar ? 'disabled' : ''} title="${luar ? `${judul}: di luar periode ini (${esc(tanggalPendek(dari))}–${esc(tanggalPendek(sampai))})` : judul}" aria-label="${judul}">${ikon(arah, 16)}</button>`;
  };
  const pilih = `<button type="button" class="tombol !px-1.5 ${lain ? 'w-[4.4rem] sm:w-[5.9rem]' : 'w-[7rem] sm:w-[9.2rem]'} inline-flex items-center justify-center whitespace-nowrap text-xs font-semibold" data-aksi="bukaTanggal" title="Pilih pekan lain (pekan yang tampil: ${esc(rentang)})" aria-label="Pilih tanggal, pekan ${esc(rentang)}">${ikon('kalender', 15)}<span class="ml-1 sm:hidden">${esc(rentangHp)}</span><span class="ml-1 hidden sm:inline">${esc(rentang)}</span></button>`;
  const keIni = lain ? `<button type="button" class="w-[2.5rem] shrink-0 rounded-lg sm:w-[3rem] border border-amber-500 bg-amber-400 px-1.5 py-1 text-slate-900 shadow-sm hover:bg-amber-300" data-aksi="pekan" data-tgl="${isoLokal(new Date())}" title="Kembali ke pekan ini" aria-label="Kembali ke pekan ini"><span class="flex justify-center">${ikon('pekanIni', 16)}</span></button>` : '';
  return `<div class="flex items-center gap-1" data-kontrol-pekan>${panah(tambahHari(senin, -7), 'kiri', 'Pekan sebelumnya')}<div class="relative flex w-[7rem] items-center sm:w-[9.2rem] justify-center gap-0.5"><span class="relative inline-flex">${pilih}<input type="date" id="tanggal" ${dari && sampai ? `min="${dari}" max="${sampai}"` : ''} class="pk-tglOverlay absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label="Pilih tanggal" title="Pilih pekan lain" value="${k.ui.tanggal}"></span>${keIni}</div>${panah(tambahHari(senin, 7), 'kanan', 'Pekan berikutnya')}</div>`;
}

function petaKode(p: Proyek): Peta {
  return {
    beban: new Map(p.beban.map((b) => [b.id, b])),
    guru: new Map(p.master.guru.map((g) => [g.id, g.kode])),
    mapel: new Map(p.master.mapel.map((m) => [m.id, m.kode])),
    rombel: new Map(p.master.rombel.map((r) => [r.id, r.kode])),
    ruang: new Map(p.master.ruang.map((r) => [r.id, r.kode])),
  };
}

export function daftarEntitas(p: Proyek, mode: ModeLihat): { id: string; label: string }[] {
  if (mode === 'rombel') return p.master.rombel.map((r) => ({ id: r.id, label: r.kode }));
  if (mode === 'guru') return p.master.guru.map((g) => ({ id: g.id, label: `${g.kode} · ${g.nama}` }));
  return p.master.ruang.map((r) => ({ id: r.id, label: `${r.kode} · ${r.nama}` }));
}

/** Hari ke-i di luar kegiatan yang sedang dibuka: tampil apa adanya, redup, tidak bisa disunting. */
const diLuar = (k: Konteks, i: number): boolean => !!k.turunan.luar?.hari.has(i);

/** Slot yang digambar: slot sasaran, kecuali hari di luar kegiatan yang memakai jadwal yang sebenarnya berlaku di sana. */
function slotTampil(k: Konteks): Slot[] {
  const l = k.turunan.luar;
  return l ? [...k.turunan.slots.filter((s) => !l.hari.has(s.hari)), ...l.slots] : k.turunan.slots;
}

/** Kegiatan yang mengatur hari ke-i menurut tampilan grid (kegiatan yang dibuka, atau yang berlaku di hari luar). */
function kegiatanHariGrid(k: Konteks, i: number): Kegiatan | undefined {
  if (diLuar(k, i)) return k.turunan.luar?.kegiatan[i];
  const g = k.turunan.periode;
  const tgl = k.turunan.hari[i]?.tgl;
  if (g && tgl && !fokusInduk(k.ui.fokus)) return berlakuPada(g, tgl) ? g : undefined;
  return k.turunan.pekan.kegiatanHari[i];
}

/** Label kepala kolom hari di luar kegiatan: siapa yang mengaturnya, dengan tombol untuk membukanya. */
function labelLuar(k: Konteks, i: number): string {
  const g = k.turunan.luar?.kegiatan[i];
  const tgl = k.turunan.hari[i]?.tgl ?? '';
  const sem = g ? semesterKegiatan(k.p, g) : semesterPada(k.p, tgl);
  const fokus = g ? g.id : sem ? fokusSemester(sem.id) : '';
  const nama = g ? g.nama : sem ? `${sem.nama} (reguler)` : 'di luar semester';
  return `<button class="mt-0.5 block max-w-full truncate rounded bg-white/90 px-1 py-px text-left text-[10px] font-semibold text-slate-700 hover:bg-white" ${fokus ? `data-aksi="simpul" data-fokus="${esc(fokus)}"` : ''} title="Di luar kegiatan ini, hanya dilihat. Hari ini diatur ${esc(nama)}. Klik untuk membukanya.">🔒 ${esc(nama)} ↗</button>`;
}

/** Sel bar "nama kegiatan · ruang" untuk kelas berstatus Kegiatan (di sekolah tanpa pelajaran) pada hari ke-i. */
function barDiSekolah(k: Konteks, rombelId: string, i: number): string | undefined {
  const g = kegiatanHariGrid(k, i);
  if (!g?.rombelDiSekolah?.includes(rombelId)) return undefined;
  const idRuang = ruangKegiatan(k.p, g, semesterKegiatan(k.p, g))[rombelId];
  const ruang = k.p.master.ruang.find((r) => r.id === idRuang)?.kode;
  return ruang ? `${g.nama} · ${ruang}` : g.nama;
}

function slotMilik(k: Konteks, pk: Peta): Slot[] {
  const id = k.ui.entitasId;
  return slotTampil(k).filter((s) => {
    const b = pk.beban.get(s.bebanId);
    if (!b) return false;
    if (k.ui.mode === 'rombel') return b.rombelId === id;
    if (k.ui.mode === 'guru') return b.guruId === id || b.timGuruIds.includes(id);
    return s.ruangId === id;
  });
}

interface Rujukan {
  mapel: string;
  guru: string;
  rombel: string;
  ruang: string[];
  kedua: string;
  lencana: string;
  warna: { bg: string; garis: string };
  cls: string;
  judul: string;
  tanda: boolean;
  /** ada pelanggaran yang diterima (keputusan lapangan): tampil sebagai info */
  info: string;
}

/** Teks dan status satu kartu (gabungan beberapa slot berurutan atau satu slot). */
function rujuk(k: Konteks, pk: Peta, slots: Slot[]): Rujukan | null {
  const s0 = slots[0];
  const b = s0 ? pk.beban.get(s0.bebanId) : undefined;
  if (!s0 || !b) return null;
  const mapel = pk.mapel.get(b.mapelId) ?? '?';
  const guru = [b.guruId, ...b.timGuruIds].map((g) => pk.guru.get(g) ?? '?').join('+');
  const rombel = pk.rombel.get(b.rombelId) ?? '?';
  const ruang = [...new Set(slots.map((s) => pk.ruang.get(s.ruangId) ?? '—'))];
  const ms = slots.flatMap((s) => k.turunan.peta.get(s.id) ?? []);
  const wajib = ms.filter((m) => m.kategori === 'bentrok' || m.kategori === 'aturan');
  const [kedua, lencana] =
    k.ui.mode === 'rombel' ? [guru, ruang.join('·')] : k.ui.mode === 'guru' ? [rombel, ruang.join('·')] : [rombel, guru];
  const diterima = [...new Set(slots.flatMap((s) => k.turunan.diterimaPeta.get(s.id) ?? []).map((m) => m.diterima as string))];
  const judul = ms.length ? [...new Set(ms.map((m) => m.pesan))].join('\n') : `${rombel} · ${mapel} · ${guru} · ${ruang.join('/')}${diterima.length ? `\nInfo: ${diterima.join('; ')}` : ''}`;
  return {
    mapel, guru, rombel, ruang, kedua, lencana,
    warna: warnaMapel(mapel),
    cls: wajib.length ? 'bermasalah' : ms.length ? 'peringatan' : '',
    judul,
    tanda: wajib.length > 0,
    info: diterima.join('; '),
  };
}

const atrSeret = (slots: Slot[]): string =>
  `draggable="true" data-seret="slot" data-slot-id="${esc(slots[0]?.id ?? '')}" data-slot-ids="${esc(slots.map((s) => s.id).join(','))}"`;

/** Kartu kecil untuk satu slot (dipakai di tampungan). */
function chipSederhana(k: Konteks, pk: Peta, s: Slot): string {
  const r = rujuk(k, pk, [s]);
  if (!r) return '';
  return `<div class="chip ${r.cls}" style="--bg:${r.warna.bg};--garis:${r.warna.garis}" title="${esc(r.judul)}" data-aksi="slotDetail" data-slot="${esc(s.id)}" ${atrSeret([s])}>
    <b>${esc(r.mapel)}</b><span class="text-slate-600">${esc(r.kedua)}</span><span class="lencana-ruang ml-auto">${esc(r.lencana)}</span></div>`;
}

export function sisaJp(slots: Slot[], b: Beban): number {
  return b.jp - slots.filter((s) => s.bebanId === b.id).length;
}

function kartuBeban(pk: Peta, b: Beban, sisa: number): string {
  const mapel = pk.mapel.get(b.mapelId) ?? '?';
  const w = warnaMapel(mapel);
  const guru = [b.guruId, ...b.timGuruIds].map((g) => pk.guru.get(g) ?? '?').join('+');
  const rombel = pk.rombel.get(b.rombelId) ?? '?';
  const seret = sisa > 0 && !b.nonTatapMuka;
  return `<div class="chip !mb-1 !px-2 !py-1 !text-xs ${seret ? '' : 'opacity-60'}" style="--bg:${w.bg};--garis:${w.garis}" ${seret ? `draggable="true" data-seret="beban" data-beban-id="${esc(b.id)}"` : ''}>
    <b>${esc(mapel)}</b><span class="text-slate-600">${esc(rombel)} · ${esc(guru)}${b.paralel ? ` · paralel ${esc(b.paralel)}` : ''}</span>
    <span class="ml-auto rounded bg-white/80 px-1 font-semibold">${b.nonTatapMuka ? 'non-tatap-muka' : `sisa ${sisa}`}</span></div>`;
}

interface InfoHari {
  skema: Skema | undefined;
  baris: BarisHitung[];
  kap: number;
  /** nomor pelajaran -> waktu */
  waktu: Map<number, { mulai: string; selesai: string; kegiatan: string }>;
  /** istirahat yang jatuh setelah nomor pelajaran tertentu (0 = sebelum pelajaran pertama) */
  istirahat: Map<number, { kegiatan: string; mulai: string; selesai: string }>;
}

function infoHari(k: Konteks): InfoHari[] {
  const skemaById = new Map(k.p.skema.map((s) => [s.id, s]));
  return k.turunan.hari.map((_h, i) => {
    const id = diLuar(k, i) ? (k.turunan.luar?.skema[i] ?? null) : k.turunan.skemaGrid[i];
    const skema = id ? skemaById.get(id) : undefined;
    const baris = skema ? hitungSkema(skema) : [];
    const waktu: InfoHari['waktu'] = new Map();
    const istirahat: InfoHari['istirahat'] = new Map();
    let terakhir = 0;
    for (const b of baris) {
      if (b.nomorKbm === null) istirahat.set(terakhir, { kegiatan: b.baris.kegiatan, mulai: b.mulai, selesai: b.selesai });
      else {
        waktu.set(b.nomorKbm, { mulai: b.mulai, selesai: b.selesai, kegiatan: b.baris.kegiatan });
        terakhir = b.nomorKbm;
      }
    }
    return { skema, baris, kap: skema ? kapasitasKbm(skema) : 0, waktu, istirahat };
  });
}

/** Penanda kecil hari libur di kepala kolom grid admin; jadwal reguler tetap tampil karena berlaku sepanjang semester. */
function tandaLibur(nama?: string): string {
  return `<span class="ml-1 rounded bg-white/90 px-1 py-px text-[9px] font-bold uppercase tracking-wide text-red-700" title="Libur: ${esc(nama ?? '')}. Tidak ada KBM pada tanggal ini (halaman publik menandainya libur); kartu tetap tampil karena jadwal reguler berlaku sepanjang semester.">libur</span>`;
}

function kepalaHari(k: Konteks, i: number, ih: InfoHari): string {
  const isi = kepalaHariIsi(k, i, ih);
  return diLuar(k, i) ? `${isi}${labelLuar(k, i)}` : isi;
}

function kepalaHariIsi(k: Konteks, i: number, ih: InfoHari): string {
  const h = k.turunan.hari[i];
  if (!h) return '';
  const nama = `${NAMA_HARI[i]} <span class="text-xs font-normal opacity-80">${tanggalPendek(h.tgl)}</span>`;
  if (!ih.skema) {
    const alasan = h.info.alasan === 'libur' ? `Libur: ${esc(h.info.kegiatanLibur ?? '')}` : 'Tidak ada KBM';
    return `<div class="font-semibold">${nama}</div><div class="text-xs opacity-90">${alasan}</div>`;
  }
  if (h.info.alasan === 'libur') return `<div class="font-semibold">${nama} ${tandaLibur(h.info.kegiatanLibur)}</div><div class="text-xs opacity-90">${esc(ih.skema.nama)}</div>`;
  return `<div class="font-semibold">${nama}</div><div class="text-xs opacity-90">${esc(ih.skema.nama)} · ${LABEL_SUMBER[h.info.sumber ?? 'reguler']}</div>`;
}

const H_JAM = 60;
const H_ISTIRAHAT = 26;
const H_PAGI = 34;

/**
 * Tampilan satu entitas: kolom = hari. Baris pelajaran sejajar antar hari; istirahat punya baris sendiri
 * (hanya hari yang beristirahat di titik itu yang menampilkannya). Kartu = satu beban pada satu hari dengan JP berurutan;
 * bila terpotong istirahat, kartu tampil terpisah di kedua sisi istirahat.
 */
function tabelPekan(k: Konteks, pk: Peta, milik: Slot[]): string {
  const ih = infoHari(k);
  const maks = Math.max(0, ...ih.map((x) => x.kap));
  const adaNol = ih.some((x) => x.waktu.has(0));
  const awal = adaNol ? 0 : 1;
  const rombelMode = k.ui.mode === 'rombel';

  // geometri baris bersama
  const top = new Map<number, number>();
  const tinggi = new Map<number, number>();
  const topIst = new Map<number, number>();
  const labelBaris: string[] = [];
  let y = 0;
  for (let n = awal; n <= maks; n++) {
    const h = n === 0 ? H_PAGI : H_JAM;
    top.set(n, y);
    tinggi.set(n, h);
    labelBaris.push(`<div class="label-jam" style="top:${y}px;height:${h}px">${n === 0 ? 'Pagi' : `Jam ${n}`}</div>`);
    y += h;
    if (ih.some((x) => x.istirahat.has(n) && n < x.kap)) {
      topIst.set(n, y);
      labelBaris.push(`<div class="label-istirahat" style="top:${y}px;height:${H_ISTIRAHAT}px">Istirahat</div>`);
      y += H_ISTIRAHAT;
    }
  }
  const total = y;
  const batas = (n: number) => (top.get(n) ?? 0) + (tinggi.get(n) ?? 0);

  const kepala = ih
    .map((x, i) => `<div class="px-2 py-2 text-white ${diLuar(k, i) ? 'opacity-60' : ''}" style="background:${esc(x.skema?.warna ?? '#64748b')}">${kepalaHari(k, i, x)}</div>`)
    .join('');

  const kolom = ih
    .map((x, i) => {
      if (!x.skema) return `<div class="relative bg-slate-100 p-3 text-sm text-slate-500" style="height:${total}px">Tidak ada KBM</div>`;
      const lapis: string[] = [];
      // sel pelajaran (sasaran lepas) dan baris istirahat
      for (let n = awal; n <= maks; n++) {
        const t = top.get(n) ?? 0;
        const h = tinggi.get(n) ?? 0;
        const w = x.waktu.get(n);
        if (n > x.kap) lapis.push(`<div class="absolute inset-x-0 bg-slate-50" style="top:${t}px;height:${h}px"></div>`);
        else if (n === 0) lapis.push(`<div class="absolute inset-x-0 px-2 pt-1 text-xs italic text-slate-500" style="top:${t}px;height:${h}px;background:${esc(x.skema.warna)}12">${w ? `${w.mulai}–${w.selesai} · ${esc(w.kegiatan)}` : ''}</div>`);
        else if (diLuar(k, i)) lapis.push(`<div class="absolute inset-x-0 border-b border-slate-200 bg-slate-100/70" style="top:${t}px;height:${h}px"></div>`);
        else {
          const kosongKlik = rombelMode;
          lapis.push(`<div class="sel ${kosongKlik ? 'sel-kosong' : ''}" style="top:${t}px;height:${h}px" data-sel="1" data-hari="${i}" data-jam="${n}" ${kosongKlik ? 'data-aksi="selKosong"' : ''}><span class="waktu-sel">${w ? `${w.mulai}–${w.selesai}` : ''}</span>${kosongKlik ? '<span class="plus">＋</span>' : ''}</div>`);
        }
        const ist = x.istirahat.get(n);
        const ty = topIst.get(n);
        if (ist && ty !== undefined && n < x.kap) lapis.push(`<div class="strip-istirahat" style="top:${ty}px;height:${H_ISTIRAHAT}px">${esc(ist.kegiatan)} · ${ist.mulai}–${ist.selesai}</div>`);
      }
      // kelas berstatus Kegiatan (di sekolah tanpa pelajaran): satu bar sepanjang hari
      const bar = rombelMode ? barDiSekolah(k, k.ui.entitasId, i) : undefined;
      if (bar) lapis.push(`<div class="absolute inset-x-1 top-1 rounded-lg bg-teal-100 p-2 text-center text-xs font-bold text-teal-900 ${diLuar(k, i) ? 'opacity-60' : ''}">${esc(bar)}</div>`);
      // kartu
      const terkunci = diLuar(k, i);
      const bagian: { a: number; b: number; blok: Blok; ke: number; dari: number }[] = [];
      for (const blok of susunBlok(milik.filter((s) => s.hari === i && s.jam >= 1 && s.jam <= x.kap))) {
        const pot = [{ a: blok.jamAwal, b: blok.jamAkhir }]; // istirahat tidak memutus kartu
        pot.forEach((q, ke) => bagian.push({ a: q.a, b: q.b, blok, ke, dari: pot.length }));
      }
      bagian.sort((p1, p2) => p1.a - p2.a || p2.b - p1.b);
      // jalur: bagian yang tumpang tindih berdampingan
      const jalur = new Map<(typeof bagian)[number], [number, number]>();
      let gugus: (typeof bagian)[number][] = [];
      let akhirJalur: number[] = [];
      let maksB = -1;
      const tutup = () => {
        for (const g of gugus) jalur.set(g, [jalur.get(g)?.[0] ?? 0, akhirJalur.length]);
        gugus = [];
        akhirJalur = [];
        maksB = -1;
      };
      for (const b of bagian) {
        if (gugus.length && b.a > maksB) tutup();
        let l = akhirJalur.findIndex((e) => e < b.a);
        if (l < 0) {
          l = akhirJalur.length;
          akhirJalur.push(b.b);
        } else akhirJalur[l] = b.b;
        maksB = Math.max(maksB, b.b);
        gugus.push(b);
        jalur.set(b, [l, 0]);
      }
      tutup();
      for (const b of bagian) {
        const slotsB = b.blok.slots.filter((s) => s.jam >= b.a && s.jam <= b.b);
        const r = rujuk(k, pk, slotsB);
        if (!r) continue;
        const [l, n] = jalur.get(b) ?? [0, 1];
        const t = top.get(b.a) ?? 0;
        const tinggiKartu = batas(b.b) - t;
        const wa = x.waktu.get(b.a);
        const wb = x.waktu.get(b.b);
        const jp = slotsB.length;
        const info = `${jp} JP${b.dari > 1 ? ` · bagian ${b.ke + 1}/${b.dari}` : ''}`;
        lapis.push(`<div class="chip chip-besar kartu-slot ${terkunci ? 'opacity-50' : r.cls}" style="--bg:${r.warna.bg};--garis:${r.warna.garis};top:${t + 2}px;height:${tinggiKartu - 4}px;left:calc(${(l * 100) / n}% + 2px);width:calc(${100 / n}% - 4px)" title="${terkunci ? 'Di luar kegiatan ini (hanya dilihat). ' : ''}${esc(r.judul)}${b.dari > 1 && !terkunci ? '\nTerpotong istirahat; seret untuk memindah seluruh blok.' : ''}" ${terkunci ? '' : `data-aksi="slotDetail" data-slot="${esc(slotsB[0]?.id ?? '')}" ${atrSeret(b.blok.slots)}`}>
          <div class="flex w-full items-center justify-between gap-1"><b class="text-[13px]">${esc(r.mapel)}</b>${r.tanda ? '<span class="text-red-600">⚠</span>' : r.info ? '<span class="text-sky-600" title="Diterima (keputusan lapangan)">ℹ</span>' : ''}<span class="lencana-ruang">${esc(r.lencana)}</span></div>
          <div class="truncate text-[11px] text-slate-600">${esc(r.kedua)}</div>
          <div class="text-[10px] text-slate-500">${info}${wa && wb ? ` · ${wa.mulai}–${wb.selesai}` : ''}</div></div>`);
      }
      return `<div class="relative border-l border-slate-200" style="height:${total}px">${lapis.join('')}</div>`;
    })
    .join('');

  return `<div class="kartu overflow-x-auto" data-gulir="hari"><div class="min-w-[820px]">
    <div class="grid" style="grid-template-columns:64px repeat(${k.turunan.hari.length},minmax(0,1fr))"><div class="bg-slate-800 px-2 py-2 text-xs font-semibold text-white">Jam ke-</div>${kepala}</div>
    <div class="grid" style="grid-template-columns:64px repeat(${k.turunan.hari.length},minmax(0,1fr))"><div class="relative bg-slate-50" style="height:${total}px">${labelBaris.join('')}</div>${kolom}</div></div></div>`;
}

/** Tampilan semua sekaligus: baris = semua rombel/guru/ruang, kolom = hari × pelajaran (istirahat punya kolom sendiri). */
function tabelSemua(k: Konteks, pk: Peta, entitas: { id: string; label: string }[]): string {
  const ih = infoHari(k);
  const peta = new Map<string, Slot[]>();
  const taruh = (id: string, s: Slot) => {
    const key = `${id}|${s.hari}`;
    const l = peta.get(key);
    if (l) l.push(s);
    else peta.set(key, [s]);
  };
  for (const s of slotTampil(k)) {
    const b = pk.beban.get(s.bebanId);
    if (!b) continue;
    if (k.ui.mode === 'rombel') taruh(b.rombelId, s);
    else if (k.ui.mode === 'guru') [b.guruId, ...b.timGuruIds].forEach((g) => taruh(g, s));
    else taruh(s.ruangId, s);
  }
  // kolom tiap hari: pelajaran dan istirahat
  type Kol = { jenis: 'jam'; n: number } | { jenis: 'ist'; setelah: number };
  const kolHari: Kol[][] = ih.map((x) => {
    const daftar: Kol[] = [];
    if (x.istirahat.has(0)) daftar.push({ jenis: 'ist', setelah: 0 });
    for (let n = 1; n <= x.kap; n++) {
      daftar.push({ jenis: 'jam', n });
      if (n < x.kap && x.istirahat.has(n)) daftar.push({ jenis: 'ist', setelah: n });
    }
    return daftar;
  });

  const kepala1 = ih
    .map((x, i) => {
      const h = k.turunan.hari[i];
      const libur = h?.info.alasan === 'libur';
      const teks = x.skema ? `${NAMA_HARI[i]} ${h ? tanggalPendek(h.tgl) : ''}${libur ? ` ${tandaLibur(h?.info.kegiatanLibur)}` : ''}` : `${NAMA_HARI[i]} · ${libur ? 'libur' : 'tanpa KBM'}`;
      return `<th colspan="${Math.max(1, kolHari[i]?.length ?? 1)}" class="sticky top-0 z-20 border-l-2 border-white px-2 py-1 text-left text-xs font-semibold text-white ${diLuar(k, i) ? 'opacity-70' : ''}" style="background:${esc(x.skema?.warna ?? '#64748b')}">${teks}${diLuar(k, i) ? labelLuar(k, i) : ''}</th>`;
    })
    .join('');
  const kepala2 = ih
    .map((x, i) =>
      x.kap === 0
        ? `<th class="sticky top-[26px] z-20 border-l-2 border-white bg-slate-200"></th>`
        : (kolHari[i] ?? [])
            .map((c, j) =>
              c.jenis === 'jam'
                ? `<th class="sticky top-[26px] z-20 bg-slate-100 text-[10px] font-semibold text-slate-600 ${j === 0 ? 'border-l-2 border-white' : ''}">${c.n}</th>`
                : `<th class="sticky top-[26px] z-20 w-[8px] min-w-[8px] bg-amber-200 text-[8px] font-medium text-amber-800" title="Istirahat"></th>`,
            )
            .join(''),
    )
    .join('');

  const g = k.turunan.periode;
  const warisan = k.ui.mode === 'rombel' && !!g && modelWarisan(g) && !fokusInduk(k.ui.fokus);
  const tanda = (id: string): string => {
    if (k.ui.mode !== 'rombel') return '';
    if (k.turunan.rombelTidakAktif.has(id)) return ' <span class="text-[9px] font-normal text-slate-400" title="Tidak aktif pada kegiatan ini">off</span>';
    if (warisan && terdampak(g, id)) return ' <span class="text-[9px] font-bold text-amber-600" title="Jadwal khusus kegiatan ini">●</span>';
    return '';
  };
  const satuBaris = (e: { id: string; label: string }): string => {
      const fokus = false;
      const sel = ih
        .map((x, i) => {
          if (x.kap === 0) return `<td class="border-l-2 border-white bg-slate-100"></td>`;
          const terkunci = diLuar(k, i);
          const bar = k.ui.mode === 'rombel' ? barDiSekolah(k, e.id, i) : undefined;
          if (bar) return `<td colspan="${Math.max(1, kolHari[i]?.length ?? 1)}" class="border-l-2 border-white bg-teal-100 text-center text-xs font-bold text-teal-900 ${terkunci ? 'opacity-60' : ''}">${esc(bar)}</td>`;
          const bloks = susunBlok(peta.get(`${e.id}|${i}`) ?? []);
          const mulaiBlok = new Map<number, Blok>(); // jam -> blok (untuk slot tunggal per jam)
          for (const b of bloks) for (const s of b.slots) mulaiBlok.set(s.jam, b);
          const perJam = (n: number) => (peta.get(`${e.id}|${i}`) ?? []).filter((s) => s.jam === n);
          const kol = kolHari[i] ?? [];
          const out: string[] = [];
          for (let j = 0; j < kol.length; j++) {
            const c = kol[j];
            if (!c) continue;
            const pertama = j === 0 ? 'border-l-2 border-slate-300' : 'border-l border-slate-100';
            if (c.jenis === 'ist') {
              out.push(`<td class="w-[8px] min-w-[8px] max-w-[8px] bg-amber-100"></td>`);
              continue;
            }
            const isi = perJam(c.n);
            const s0 = isi.length === 1 ? isi[0] : undefined;
            // gabungkan jam berurutan untuk beban yang sama; kolom istirahat di tengahnya ikut tertutup
            let lebar = 1;
            const jamKartu: number[] = [c.n];
            if (s0) {
              for (let m = j + 1; m < kol.length; m++) {
                const cm = kol[m];
                if (!cm) break;
                if (cm.jenis === 'ist') {
                  const sesudah = kol[m + 1];
                  if (!sesudah || sesudah.jenis !== 'jam') break;
                  const ss = perJam(sesudah.n);
                  if (ss.length === 1 && ss[0]?.bebanId === s0.bebanId) {
                    lebar += 2;
                    jamKartu.push(sesudah.n);
                    m += 1;
                    continue;
                  }
                  break;
                }
                const sm = perJam(cm.n);
                if (sm.length === 1 && sm[0]?.bebanId === s0.bebanId) {
                  lebar += 1;
                  jamKartu.push(cm.n);
                } else break;
              }
            }
            const blok = s0 ? mulaiBlok.get(s0.jam) : undefined;
            const slotsKartu = s0 && jamKartu.length > 1 ? jamKartu.flatMap((jm) => perJam(jm)) : isi;
            const bagian = (s0 && blok ? blok.slots : isi);
            const chips = (s0 ? [slotsKartu] : isi.map((s) => [s]))
              .map((grup) => {
                const r = rujuk(k, pk, grup);
                if (!r) return '';
                if (terkunci) return `<div class="chip chip-mini opacity-50" style="--bg:${r.warna.bg};--garis:${r.warna.garis}" title="Di luar kegiatan ini (hanya dilihat). ${esc(r.judul)}"><b>${esc(r.mapel)}</b><span>${esc(r.kedua)}</span><span class="text-slate-500">${esc(r.lencana)}</span></div>`;
                return `<div class="chip chip-mini ${r.cls}" style="--bg:${r.warna.bg};--garis:${r.warna.garis}" title="${esc(r.judul)}" data-aksi="slotDetail" data-slot="${esc(grup[0]?.id ?? '')}" ${atrSeret(s0 && blok ? bagian : grup)}><b>${esc(r.mapel)}</b><span>${k.ui.mode === 'rombel' ? esc(r.kedua) : namaKelas(k.p, r.kedua, r.kedua, true)}</span><span class="text-slate-500">${esc(r.lencana)}</span>${r.tanda ? '<span class="text-red-600">⚠</span>' : r.info ? '<span class="text-sky-600" title="Diterima (keputusan lapangan)">ℹ</span>' : ''}</div>`;
              })
              .join('');
            out.push(`<td ${lebar > 1 ? `colspan="${lebar}"` : ''} class="sel-mx ${pertama} ${terkunci ? 'bg-slate-100/70' : ''}" ${lebar > 1 ? 'style="max-width:none;width:auto"' : ''} ${terkunci ? '' : `data-sel="1" data-hari="${i}" data-jam="${c.n}" data-baris="${esc(e.id)}"`}>${chips}</td>`);
            j += lebar - 1;
          }
          return out.join('');
        })
        .join('');
      return `<tr class="border-t border-slate-200 ${fokus ? 'bg-sky-50' : ''}"><th class="label-baris ${fokus ? '!bg-sky-100' : ''}" data-aksi="fokus" data-id="${esc(e.id)}" title="Klik untuk membuka tampilan per ${NAMA_ENTITAS[k.ui.mode].per} ini" data-buka="1">${k.ui.mode === 'rombel' ? namaKelas(k.p, e.label) : esc(e.label)}${tanda(e.id)}</th>${sel}</tr>`;
    };
  // baris guru dikelompokkan menurut kategori mapel
  const petaGuru = k.ui.mode === 'guru' ? new Map(k.p.master.guru.map((x) => [x.id, x])) : null;
  const barisHtml = petaGuru
    ? perGrup(k.p, entitas, (e) => grupUtamaGuru(k.p, petaGuru.get(e.id)!)).map((gr) => `<tr><th class="label-baris !bg-slate-100 text-navy-800">${esc(gr.nama)}</th><td colspan="200" class="bg-slate-100"></td></tr>${gr.isi.map(satuBaris).join('')}`).join('')
    : entitas.map(satuBaris).join('');
  return `<div class="kartu max-h-[72vh] overflow-auto" data-gulir="matriks"><table class="border-collapse">
    <thead><tr><th rowspan="2" class="sticky left-0 top-0 z-30 bg-slate-800 px-2 text-left text-xs font-semibold text-white">${MODE.find((m) => m.id === k.ui.mode)?.label}</th>${kepala1}</tr><tr>${kepala2}</tr></thead>
    <tbody>${barisHtml}</tbody></table></div>`;
}

export function renderGrid(k: Konteks): string {
  const p = k.p;
  const t = k.turunan;
  const pk = petaKode(p);
  const skemaById = new Map(p.skema.map((s) => [s.id, s]));
  const entitas = daftarEntitas(p, k.ui.mode);
  const milik = slotMilik(k, pk);
  const rombelMode = k.ui.mode === 'rombel';
  const semua = k.ui.tata === 'semua';
  const idxEntitas = entitas.findIndex((e) => e.id === k.ui.entitasId);

  const kontrol = `<div class="mb-3 flex flex-wrap items-center gap-x-2 gap-y-2 sm:gap-x-4">
    <div class="inline-flex rounded-lg border border-slate-300 bg-white p-0.5">${MODE.map((m) => `<button class="rounded-md px-3 py-1 text-sm font-medium ${m.id === k.ui.mode ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}" data-aksi="mode" data-mode="${m.id}" title="Lihat per ${m.label.toLowerCase()}">${denganIkon(m.id === 'rombel' ? 'kelas' : m.id === 'guru' ? 'guru' : 'ruang', m.label, 14)}</button>`).join('')}</div>
    ${rencanaKosongkan(k.p, k.ui.fokus) ? `<button class="tombol !px-2 !text-red-600" data-aksi="kosongkanGrid" aria-label="Kosongkan jadwal" title="Kosongkan jadwal…: menghapus semua kartu jadwal sasaran ini (semester atau kegiatan yang dipilih di pohon) untuk mulai menyusun dari awal. Beban, aturan, kantong, dan periode lain tidak berubah. Bisa diurungkan.">${ikon('sampah', 16)}</button>` : ''}
    <div class="inline-flex rounded-lg border border-slate-300 bg-white p-0.5" title="Pilih cara melihat jadwal">${(
      [['hari', `Per ${NAMA_ENTITAS[k.ui.mode].per}`], ['semua', 'Semua']] as const
    ).map(([id, label]) => `<button class="rounded-md px-2 py-1 text-sm font-medium sm:px-3 ${id === k.ui.tata ? 'bg-sky-600 text-white' : 'text-slate-600 hover:bg-slate-100'}" data-aksi="tata" data-tata="${id}">${denganIkon(id === 'semua' ? 'semua' : k.ui.mode === 'rombel' ? 'kelas' : k.ui.mode === 'guru' ? 'guru' : 'ruang', label, 14, 'hidden sm:block')}</button>`).join('')}</div>
    ${kontrolPekan(k, t.senin)}
    ${semua ? '' : `<div class="flex items-center gap-1"><span class="text-sm text-slate-600">${NAMA_ENTITAS[k.ui.mode].judul}</span>
      <button class="tombol !px-2" data-aksi="geserEntitas" data-arah="-1" ${idxEntitas <= 0 ? 'disabled' : ''} title="${NAMA_ENTITAS[k.ui.mode].judul} sebelumnya">◀</button>
      <select id="entitas" class="isian min-w-44">${opsi(entitas, k.ui.entitasId, (e) => e.id, (e) => e.label)}</select>
      <button class="tombol !px-2" data-aksi="geserEntitas" data-arah="1" ${idxEntitas < 0 || idxEntitas >= entitas.length - 1 ? 'disabled' : ''} title="${NAMA_ENTITAS[k.ui.mode].judul} berikutnya">▶</button></div>`}
    <label class="flex items-center gap-1.5 text-sm text-slate-600" title="Sel merah tetap menerima kartu yang diseret (juga bisa dengan menahan Shift saat melepas). Bentroknya muncul di Inspector."><input type="checkbox" data-aksi="tempelPaksa" ${k.ui.tempelPaksa ? 'checked' : ''}>${denganIkon('paksa', 'Tempel paksa', 14, 'hidden sm:block')}</label>
    <label class="flex items-center gap-1.5 text-sm text-slate-600" title="Menyeret kartu hanya memindah satu JP (jam yang dipegang), bukan seluruh blok. Bisa juga dengan menahan Alt saat mulai menyeret. Melepas di atas pelajaran lain kelas yang sama = tukar; dengan Tempel paksa boleh menumpuk."><input type="checkbox" data-aksi="geserPerJp" ${k.ui.geserPerJp ? 'checked' : ''}>${denganIkon('geser', 'Geser per 1 JP', 14, 'hidden sm:block')}</label>
  </div>`;

  const kapPekan = t.skemaPerHari.map((id) => (id && skemaById.get(id) ? kapasitasKbm(skemaById.get(id)!) : 0));
  const total = kapPekan.reduce((a, b) => a + b, 0);
  const lencana: string[] = [`<span class="lencana bg-slate-200 text-slate-700">Kapasitas pekan ini ${kapPekan.join('+')} = <b>${total} JP</b>${t.hari.some((h) => h.info.alasan === 'libur') ? ' · hari libur dihitung 0' : ''}</span>`];

  // daftar beban yang masih perlu ditempatkan (rombel atau guru yang sedang dipilih)
  const bebanFokus =
    k.ui.mode === 'rombel' ? t.beban.filter((b) => b.rombelId === k.ui.entitasId)
    : k.ui.mode === 'guru' ? t.beban.filter((b) => b.guruId === k.ui.entitasId)
    : [];
  if (rombelMode && !semua) {
    const rombel = p.master.rombel.find((r) => r.id === k.ui.entitasId);
    const butuh = jpRombel(bebanFokus);
    const jadi = new Set(milik.map((s) => { const par = pk.beban.get(s.bebanId)?.paralel; return par ? `${par}|${s.hari}|${s.jam}` : s.id; })).size;
    lencana.push(`<span class="lencana ${jadi >= butuh ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">Terjadwal ${jadi} dari ${butuh} JP</span>`);
    const g = t.periode;
    if (rombel && g && modelWarisan(g) && !fokusInduk(k.ui.fokus)) {
      lencana.push(t.rombelTidakAktif.has(rombel.id)
        ? '<span class="lencana bg-slate-200 text-slate-600">Tidak aktif pada kegiatan ini</span>'
        : terdampak(g, rombel.id)
          ? '<span class="lencana bg-amber-100 text-amber-800" title="Jadwal dan beban khusus kegiatan ini; atur di sub-tab Kelas">● Jadwal khusus kegiatan ini</span>'
          : '<span class="lencana bg-slate-100 text-slate-600" title="Jadwal diambil langsung dari induk. Mengubahnya di sini membuat salinan khusus kegiatan ini.">Ikut jadwal induk</span>');
    }
    if (rombel) for (const s of selisihKapasitas([rombel], { perHari: kapPekan, total })) {
      lencana.push(`<span class="lencana bg-red-100 text-red-800" title="Kebutuhan menurut data sumber dibanding kapasitas pekan ini; diputuskan manual">Sumber: butuh ${s.butuh} JP, kapasitas ${s.kapasitas} → ${s.selisih > 0 ? `kurang ${s.selisih}` : `lebih ${-s.selisih}`}</span>`);
    }
  }

  let aside = '';
  if (k.ui.mode !== 'ruang') {
    const diKantong = new Map<string, number>();
    for (const it of t.versi?.kantong ?? []) diKantong.set(it.bebanId, (diKantong.get(it.bebanId) ?? 0) + it.jp);
    /** JP yang masih bebas (JP di kantong tidak dihitung ganda) */
    const sisaBebas = (b: Beban) => Math.max(0, sisaJp(t.slots, b) - (diKantong.get(b.id) ?? 0));
    const kartuGrup = (daftar: Beban[]) => daftar.map((b) => kartuBeban(pk, b, sisaBebas(b))).join('');
    let isiBelum: string;
    if (semua) {
      // semua beban aktif yang belum penuh, dikelompokkan per rombel (atau per guru)
      const perlu = t.beban.filter((b) => !b.nonTatapMuka && !t.rombelTidakAktif.has(b.rombelId) && sisaBebas(b) > 0);
      const grup = new Map<string, Beban[]>();
      for (const b of perlu) {
        const kunci = rombelMode ? b.rombelId : b.guruId;
        const l = grup.get(kunci);
        if (l) l.push(b);
        else grup.set(kunci, [b]);
      }
      const nama = (id: string) => (rombelMode ? pk.rombel.get(id) : pk.guru.get(id)) ?? '?';
      const totalSisa = perlu.reduce((a, b) => a + sisaBebas(b), 0);
      isiBelum = perlu.length
        ? `<div class="mb-2 text-xs text-slate-500">${totalSisa} JP belum terjadwal di ${grup.size} ${rombelMode ? 'kelas' : 'guru'}. Seret ke baris pemiliknya di grid: hijau = aman, merah = bentrok.</div>
          <div class="max-h-[40vh] space-y-2 overflow-auto pr-1">${[...grup]
            .map(([id, daftar]) => `<div><div class="mb-1 text-[11px] font-semibold text-slate-600">${esc(nama(id))} <span class="font-normal text-slate-400">· sisa ${daftar.reduce((a, b) => a + sisaBebas(b), 0)} JP</span></div><div class="grid gap-x-2 sm:grid-cols-2 lg:grid-cols-3">${kartuGrup(daftar)}</div></div>`)
            .join('')}</div>`
        : '<div class="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800">Semua beban sudah terjadwal penuh.</div>';
    } else {
      const belum = bebanFokus.filter((b) => sisaBebas(b) > 0 || b.nonTatapMuka);
      isiBelum = `<div class="mb-2 text-xs text-slate-500">Seret ke sel di grid: hijau = aman, merah = bentrok (arahkan kursor untuk alasan).${rombelMode ? ' Bisa juga klik sel kosong.' : ''}</div>
        ${belum.length ? kartuGrup(belum) : '<div class="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800">Semua beban sudah terjadwal penuh.</div>'}`;
    }
    const tamp = rombelMode
      ? (semua ? t.slots : milik).filter((s) => {
          const id = t.skemaGrid[s.hari];
          const sk = id ? skemaById.get(id) : undefined;
          return !(sk && s.jam >= 1 && s.jam <= kapasitasKbm(sk));
        })
      : [];
    aside = `<aside class="${semua ? 'mt-3 grid gap-3 lg:grid-cols-[2fr_1fr]' : 'space-y-3'}">
      ${semua ? '<div class="space-y-3">' : ''}${panelKantong(k, pk)}<div class="kartu p-3"><div class="mb-1 text-sm font-semibold">Belum terjadwal</div>${isiBelum}</div>${semua ? '</div>' : ''}
      ${tamp.length ? `<div class="kartu border-amber-300 bg-amber-50 p-3"><div class="mb-1 text-sm font-semibold">Tampungan (${tamp.length})</div>
        <div class="mb-2 text-xs text-slate-600">Tidak muat pada skema pekan ini. Seret ke sel yang tersedia, atau ganti skema mingguan pekan ini.</div>
        ${tamp.map((s) => `<div class="mb-1 text-[11px] text-slate-500">${NAMA_HARI[s.hari]}, pelajaran ke-${s.jam}</div>${chipSederhana(k, pk, s)}`).join('')}</div>` : ''}
    </aside>`;
  }

  const kosong = entitas.length === 0 ? '<div class="kartu p-6 text-center text-sm text-slate-500">Belum ada data. Tambahkan di tab Master Data.</div>' : '';
  const badan = semua ? tabelSemua(k, pk, entitas) : tabelPekan(k, pk, milik);
  const sisi = semua ? "" : aside;
  return `${kontrol}<div class="mb-3 flex flex-wrap gap-2">${lencana.join('')}</div>${kosong}
    <div class="grid items-start gap-3 ${sisi ? 'xl:grid-cols-[1fr_260px]' : ''}">${badan}${sisi}</div>${semua ? aside : ''}`;
}

// ------------------------------------------------------------------ seret & lepas

export interface HasilSel {
  ok: boolean;
  alasan: string[];
  /** tidak aman, tetapi bisa ditempel paksa (bentrok akan muncul di Inspector) */
  paksa?: boolean;
}
export interface PetaSel {
  sel: Map<string, HasilSel>;
  /** Apakah baris (rombel/guru) di tampilan "semua sekaligus" boleh menampung benda yang diseret. */
  pemilik: (barisId: string) => boolean;
}
export const PETA_KOSONG: PetaSel = { sel: new Map(), pemilik: () => true };
export interface Seret {
  bebanId?: string;
  slotId?: string;
  /** seluruh slot satu blok (beberapa JP berurutan) yang diseret bersama */
  slotIds?: string[];
  /** blok dari kantong sementara (semua JP-nya ikut) */
  kantongId?: string;
}

const kantongDi = (k: Konteks, id: string | undefined): KantongItem | undefined => (id ? k.turunan.versi?.kantong?.find((i) => i.id === id) : undefined);

function rencanaSeret(k: Konteks, seret: Seret, hari: number, jam: number): RencanaPindah {
  const pd = denganAturan(k.p, k.turunan.periode, k.turunan.semester);
  const item = kantongDi(k, seret.kantongId);
  if (seret.kantongId) {
    return item
      ? rencanaDariKantong(pd, k.turunan.slots, item, hari, jam, k.turunan.aturan)
      : { ok: false, alasan: ['Kartu kantong tidak ditemukan.'], ubahan: [], tukar: false };
  }
  return rencanaPindah(pd, k.turunan.slots, seret, hari, jam, k.turunan.aturan);
}

/** Menghitung keabsahan tiap sel pekan ini untuk benda yang sedang diseret. */
export function siapkanSeret(k: Konteks, seret: Seret): PetaSel {
  const sel = new Map<string, HasilSel>();
  const skemaById = new Map(k.p.skema.map((s) => [s.id, s]));
  k.turunan.skemaGrid.forEach((id, hari) => {
    const sk = id ? skemaById.get(id) : undefined;
    if (!sk) return;
    const kap = kapasitasKbm(sk);
    const n = kantongDi(k, seret.kantongId)?.jp ?? seret.slotIds?.length ?? 1;
    for (let jam = 1; jam <= kap; jam++) {
      if (jam + n - 1 > kap) {
        sel.set(`${hari}:${jam}`, { ok: false, alasan: [`Tidak muat: ${n} JP berurutan dari pelajaran ke-${jam} melewati jam terakhir hari itu.`] });
        continue;
      }
      const r = rencanaSeret(k, seret, hari, jam);
      sel.set(`${hari}:${jam}`, { ok: r.ok, alasan: r.alasan, ...(!r.ok && r.ubahanPaksa ? { paksa: true } : {}) });
    }
  });
  const asal = seret.slotId ? k.turunan.slots.find((s) => s.id === seret.slotId) : undefined;
  const b = k.p.beban.find((x) => x.id === (asal ? asal.bebanId : (kantongDi(k, seret.kantongId)?.bebanId ?? seret.bebanId)));
  const mode = k.ui.mode;
  const pemilik = (id: string): boolean => {
    if (!b) return true;
    if (mode === 'rombel') return b.rombelId === id;
    if (mode === 'guru') return b.guruId === id || b.timGuruIds.includes(id);
    return true;
  };
  return { sel, pemilik };
}

/** Hasil untuk satu sel di layar (memperhitungkan baris pada tampilan "semua sekaligus"). */
export function hasilSel(ps: PetaSel, el: HTMLElement): HasilSel | undefined {
  const h = ps.sel.get(`${el.dataset.hari}:${el.dataset.jam}`);
  if (!h) return undefined;
  const baris = el.dataset.baris;
  if (baris && !ps.pemilik(baris)) return { ok: false, alasan: ['Baris ini bukan milik pelajaran yang diseret.'] };
  return h;
}

export function lepas(k: Konteks, seret: Seret, hari: number, jam: number, paksa = false): boolean {
  const r = rencanaSeret(k, seret, hari, jam);
  const dipaksa = !r.ok && paksa && !!r.ubahanPaksa;
  if (!r.ok && !dipaksa) {
    k.lapor(r.alasan[0] ?? 'Penempatan ditolak.');
    return false;
  }
  const rencana: RencanaPindah = dipaksa ? { ...r, ubahan: r.ubahanPaksa ?? [] } : r;
  const idKantong = seret.kantongId;
  if (idKantong) {
    if (!k.ubahKantong((items) => items.filter((i) => i.id !== idKantong), (slots) => terapkanRencana(slots, rencana))) return false;
  } else k.ubahSlots((slots) => terapkanRencana(slots, rencana));
  if (rencana.tukar) k.lapor('Dua pelajaran bertukar posisi.');
  else if (dipaksa) k.lapor(`Ditempel paksa. Bentrok: ${r.alasan[0] ?? ''} Atur ulang (misalnya ruang) lewat Inspector atau klik kartunya.`);
  return true;
}

let urutKantong = 0;
/**
 * Memarkir blok ke kantong sementara: bawaan seluruh blok (semua JP berurutan satu pertemuan); `bagian` = hanya sebagian blok
 * ('satu' = jam ini saja, 'sisa' = jam ini sampai akhir blok), untuk memecah kartu.
 */
export function parkirKeKantong(k: Konteks, slotId: string, bagian: 'semua' | 'satu' | 'sisa' = 'semua'): boolean {
  const s = k.turunan.slots.find((x) => x.id === slotId);
  if (!s) return false;
  const penuh = blokSlot(k.turunan.slots, s);
  const blok = bagian === 'satu' ? [s] : bagian === 'sisa' ? penuh.filter((x) => x.jam >= s.jam) : penuh;
  const ids = new Set(blok.map((x) => x.id));
  const item: KantongItem = { id: `kt-${Date.now().toString(36)}${(urutKantong++).toString(36)}${Math.random().toString(36).slice(2, 5)}`, bebanId: s.bebanId, jp: blok.length, ...(s.ruangId ? { ruangId: s.ruangId } : {}) };
  return k.ubahKantong((items) => [...items, item], (slots) => slots.filter((x) => !ids.has(x.id)));
}

function kantongTampil(k: Konteks): KantongItem[] {
  const beban = new Map(k.turunan.beban.map((b) => [b.id, b]));
  return (k.turunan.versi?.kantong ?? []).filter((it) => {
    const b = beban.get(it.bebanId);
    if (!b) return false;
    if (k.ui.tata === 'semua') return true;
    if (k.ui.mode === 'rombel') return b.rombelId === k.ui.entitasId;
    if (k.ui.mode === 'guru') return b.guruId === k.ui.entitasId || b.timGuruIds.includes(k.ui.entitasId);
    return true;
  });
}

function panelKantong(k: Konteks, pk: Peta): string {
  const daftar = kantongTampil(k);
  const kartu = daftar
    .map((it) => {
      const b = k.turunan.beban.find((x) => x.id === it.bebanId);
      if (!b) return '';
      const mapel = pk.mapel.get(b.mapelId) ?? '?';
      const w = warnaMapel(mapel);
      const guru = [b.guruId, ...b.timGuruIds].map((g) => pk.guru.get(g) ?? '?').join('+');
      const lain = (k.turunan.versi?.kantong ?? []).filter((x) => x.id !== it.id && x.bebanId === b.id).reduce((a, x) => a + x.jp, 0);
      const maks = Math.max(1, sisaJp(k.turunan.slots, b) - lain);
      return `<div class="mb-1.5 rounded-lg border p-1.5 text-xs" style="background:${w.bg};border-color:${w.garis}">
        <div class="flex cursor-grab items-center gap-1" draggable="true" data-seret="kantong" data-item-id="${esc(it.id)}" title="Seret seluruh blok ke sel jadwal">
          <span class="text-slate-500">⠿</span><b class="truncate">${esc(mapel)}</b><span class="truncate text-slate-600">${esc(pk.rombel.get(b.rombelId) ?? '?')} · ${esc(guru)}</span>
          <span class="ml-auto shrink-0 rounded bg-white/80 px-1 font-semibold">${it.jp} JP</span></div>
        <div class="mt-1 flex flex-wrap items-center gap-1">
          <select class="isian !py-0 !text-xs" data-aksi="ruangKantong" data-item="${esc(it.id)}" title="Ruang yang dibawa saat ditempatkan">${opsi(k.p.master.ruang, it.ruangId ?? '', (r) => r.id, (r) => r.kode, '— ruang otomatis —')}</select>
          <button class="tombol !px-1.5 !py-0" data-aksi="jpKantong" data-item="${esc(it.id)}" data-arah="-1" ${it.jp <= 1 ? 'disabled' : ''} title="Kurangi 1 JP">−</button>
          <button class="tombol !px-1.5 !py-0" data-aksi="jpKantong" data-item="${esc(it.id)}" data-arah="1" ${it.jp >= maks ? 'disabled' : ''} title="Tambah 1 JP">+</button>
          <button class="tombol !px-1.5 !py-0 !text-red-700" data-aksi="buangKantong" data-item="${esc(it.id)}" title="Keluarkan dari kantong (kembali ke Belum terjadwal)">Keluarkan</button></div></div>`;
    })
    .join('');
  return `<div class="kartu border-sky-300 p-3" data-kantong-zona>
    <div class="mb-1 flex items-center justify-between text-sm font-semibold">Kantong sementara${daftar.length ? ` (${daftar.length})` : ''}</div>
    <div class="mb-2 text-xs text-slate-500">Seret kartu jadwal ke sini untuk memarkir <b>seluruh blok</b>; seret kembali ke sel jadwal untuk menempatkannya. Ruang dan jumlah JP bisa diubah di sini.</div>
    ${kartu || '<div class="rounded-lg border border-dashed border-sky-300 p-3 text-center text-xs text-slate-400">Kosong</div>'}</div>`;
}

// ------------------------------------------------------------------ modal & klik

function labelWaktu(k: Konteks, hari: number, jam: number): string {
  const id = k.turunan.skemaGrid[hari];
  const sk = k.p.skema.find((s) => s.id === id);
  const baris = sk ? hitungSkema(sk).find((b) => b.nomorKbm === jam) : undefined;
  return `${NAMA_HARI[hari]} · pelajaran ke-${jam}${baris ? ` · jam ${baris.label} (${baris.mulai}–${baris.selesai})` : ''}`;
}

/** Pecah kartu: sebagian blok dipindah ke kantong sementara sehingga kartu terbelah dan celahnya bisa diisi pelajaran lain. */
function tombolPecah(k: Konteks, s: Slot): string {
  const blok = blokSlot(k.turunan.slots, s).sort((a, b) => a.jam - b.jam);
  const awal = blok[0]?.jam ?? s.jam;
  const akhir = blok[blok.length - 1]?.jam ?? s.jam;
  const sisa = blok.filter((x) => x.jam >= s.jam).length;
  return `<div class="mt-3 rounded-lg border border-dashed border-slate-300 p-2 text-xs text-slate-600"><div class="mb-1.5 font-semibold text-slate-700">Pecah kartu (${blok.length} JP, jam ${awal}–${akhir})</div>
    <div class="flex flex-wrap gap-2"><button class="tombol !px-2 !py-0.5 !text-xs" data-aksi="parkirSlot" data-bagian="satu" data-slot="${esc(s.id)}" title="Jam ini keluar ke kantong; kartu terbelah di jam ini">Jam ${s.jam} saja ke kantong (1 JP)</button>
    ${s.jam > awal && sisa > 1 ? `<button class="tombol !px-2 !py-0.5 !text-xs" data-aksi="parkirSlot" data-bagian="sisa" data-slot="${esc(s.id)}" title="Jam ini sampai akhir kartu keluar ke kantong sebagai satu blok">Jam ${s.jam}–${akhir} ke kantong (${sisa} JP)</button>` : ''}</div>
    <div class="mt-1 text-[11px] text-slate-500">Bagian di kantong diseret kembali ke sel mana pun (hari lain boleh). Untuk menyisipkan pelajaran lain, bisa juga seret kartunya ke jam ini: bila sah keduanya bertukar.</div></div>`;
}

function namaRuang(k: Konteks, id: string): string {
  const r = k.p.master.ruang.find((x) => x.id === id);
  return r ? `${r.kode} · ${r.nama}` : '— belum ada ruang —';
}

/** Jam yang ikut berpindah ruang bila ruang slot ini diganti: seluruh pertemuan berurutan, kecuali "hanya jam ini". */
function blokGantiRuang(k: Konteks, s: Slot): Slot[] {
  return k.ui.ruangSatuJam ? [s] : blokSlot(k.turunan.slots, s);
}

/**
 * Pemilih ruang berupa kartu (per jenis, kategori, gedung). Tiap kartu menandai apakah ruang itu sudah terisi pada jam-jam
 * kartu jadwal ini (beserta kelas dan mapel pemakainya), terlarang bagi pelajaran ini, atau masih kosong.
 */
export function pemilihRuangSlot(k: Konteks, s: Slot): string {
  const pk = petaKode(k.p);
  const b = pk.beban.get(s.bebanId);
  if (!b) return '';
  const blok = blokGantiRuang(k, s);
  const ids = new Set(blok.map((x) => x.id));
  const jam = new Set(blok.map((x) => x.jam));
  const pakai = new Map<string, { jam: Set<number>; label: Set<string> }>();
  for (const o of k.turunan.slots) {
    if (ids.has(o.id) || o.hari !== s.hari || !jam.has(o.jam) || !o.ruangId) continue;
    const ob = pk.beban.get(o.bebanId);
    const label = ob ? `${pk.rombel.get(ob.rombelId) ?? '?'} ${pk.mapel.get(ob.mapelId) ?? '?'}` : '?';
    const l = pakai.get(o.ruangId) ?? { jam: new Set<number>(), label: new Set<string>() };
    l.jam.add(o.jam);
    l.label.add(label);
    pakai.set(o.ruangId, l);
  }
  const larang = ruangDilarang(denganAturan(k.p, k.turunan.periode, k.turunan.semester), b);
  const ruang = k.p.master.ruang.filter((r) => ruangDijadwalkan(r) || r.id === s.ruangId);
  const jamTeks = blok.length > 1 ? `jam ${Math.min(...jam)}–${Math.max(...jam)}` : `jam ${s.jam}`;
  const kartu = (r: (typeof ruang)[number]) => {
    const aktif = r.id === s.ruangId;
    const isi = pakai.get(r.id);
    const terisi = !!isi && !r.bersama;
    const penuh = terisi && (isi?.jam.size ?? 0) >= jam.size;
    const dilarang = larang.has(r.id);
    const gaya = aktif ? 'border-navy-700 bg-navy-700 text-white' : penuh ? 'border-red-200 bg-red-50 text-red-900 hover:border-red-400' : terisi ? 'border-amber-200 bg-amber-50 text-amber-900 hover:border-amber-400' : dilarang ? 'border-slate-200 bg-slate-100 text-slate-400 hover:border-slate-400' : 'border-emerald-200 bg-white text-slate-800 hover:border-emerald-500 hover:bg-emerald-50';
    const siapa = [...(isi?.label ?? [])].join(', ');
    const status = aktif ? 'dipakai sekarang' : penuh ? siapa : terisi ? `${isi?.jam.size}/${jam.size} jam: ${siapa}` : dilarang ? 'terlarang' : r.bersama && isi ? `bersama: ${siapa}` : 'kosong';
    return `<button type="button" class="w-[6.4rem] min-w-0 rounded-lg border px-1.5 py-1 text-left ${gaya}" data-aksi="pilihRuang" data-slot="${esc(s.id)}" data-ruang="${esc(r.id)}" title="${esc(`${r.kode} · ${r.nama} — ${status}`)}">
      <span class="block font-mono text-[12px] font-bold">${esc(r.kode)}</span><span class="block truncate text-[10px] ${aktif ? 'text-white/85' : 'opacity-75'}">${esc(r.nama)}</span><span class="block truncate text-[10px] font-semibold ${aktif ? 'text-white' : penuh ? 'text-red-700' : terisi ? 'text-amber-800' : dilarang ? '' : 'text-emerald-700'}">${esc(status)}</span></button>`;
  };
  return `<div class="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-2">
    <div class="mb-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">Status pada ${esc(NAMA_HARI[s.hari] ?? '')} ${jamTeks}:
      <span class="rounded border border-emerald-300 bg-white px-1.5">kosong</span><span class="rounded border border-amber-200 bg-amber-50 px-1.5 text-amber-900">terisi sebagian jam</span><span class="rounded border border-red-200 bg-red-50 px-1.5 text-red-800">terisi (kelas mapel)</span><span class="rounded bg-slate-100 px-1.5 text-slate-400">terlarang</span>
      ${s.ruangId ? `<button type="button" class="tombol ml-auto !px-2 !py-0 !text-[11px]" data-aksi="pilihRuang" data-slot="${esc(s.id)}" data-ruang="">Kosongkan ruang</button>` : ''}</div>
    <div class="max-h-[45vh] overflow-y-auto pr-1">${kelompokRuangHtml(ruang, kartu)}</div></div>`;
}

export function renderModal(k: Konteks): string {
  const m = k.ui.modal;
  if (!m) return '';
  const pk = petaKode(k.p);
  const tutup = `<button class="tombol" data-aksi="tutupModal">Tutup</button>`;
  if (m.jenis === 'sel') {
    const bebanR = k.turunan.beban.filter((b) => b.rombelId === k.ui.entitasId && !b.nonTatapMuka && sisaJp(k.turunan.slots, b) > 0);
    const baris = bebanR
      .map((b) => {
        const r = rencanaPindah(denganAturan(k.p, k.turunan.periode, k.turunan.semester), k.turunan.slots, { bebanId: b.id }, m.hari, m.jam, k.turunan.aturan);
        const mapel = k.p.master.mapel.find((x) => x.id === b.mapelId)?.nama ?? '?';
        const guru = [b.guruId, ...b.timGuruIds].map((g) => pk.guru.get(g) ?? '?').join('+');
        const kiri = `<div class="min-w-0"><div class="truncate text-sm font-medium">${esc(mapel)}</div><div class="text-xs text-slate-500">Guru ${esc(guru)} · sisa ${sisaJp(k.turunan.slots, b)} JP</div></div>`;
        return r.ok
          ? `<div class="flex items-center justify-between gap-3 rounded-lg border border-emerald-300 bg-emerald-50 p-2">${kiri}<button class="tombol-utama shrink-0" data-aksi="tempatkan" data-beban="${esc(b.id)}" data-hari="${m.hari}" data-jam="${m.jam}">Tempatkan${r.ubahan[0]?.ruangId ? ` · ${esc(pk.ruang.get(r.ubahan[0].ruangId) ?? '')}` : ''}</button></div>`
          : `<div class="rounded-lg border border-slate-200 bg-slate-50 p-2">${kiri}<div class="mt-1 text-xs text-red-700">${esc(r.alasan[0] ?? '')}</div></div>`;
      })
      .join('');
    return `<div class="modal-latar" data-aksi="tutupModal"><div class="modal-isi" data-aksi="diam">
      <div class="mb-1 text-lg font-semibold">Isi sel jadwal</div><div class="mb-3 text-sm text-slate-500">${esc(labelWaktu(k, m.hari, m.jam))}</div>
      <div class="space-y-2">${baris || '<div class="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">Semua beban rombel ini sudah terjadwal penuh.</div>'}</div>
      <div class="mt-4 text-right">${tutup}</div></div></div>`;
  }
  const s = k.turunan.slots.find((x) => x.id === m.slotId);
  const b = s ? pk.beban.get(s.bebanId) : undefined;
  if (!s || !b) return '';
  const mapel = k.p.master.mapel.find((x) => x.id === b.mapelId)?.nama ?? '?';
  const rombel = pk.rombel.get(b.rombelId) ?? '?';
  const guru = [b.guruId, ...b.timGuruIds].map((g) => k.p.master.guru.find((x) => x.id === g)?.nama ?? '?').join(', ');
  const ms = k.turunan.peta.get(s.id) ?? [];
  const dt = k.turunan.diterimaPeta.get(s.id) ?? [];
  return `<div class="modal-latar" data-aksi="tutupModal"><div class="modal-isi ${k.ui.pilihRuangBuka ? '!max-w-3xl' : ''}" data-aksi="diam">
    <div class="mb-1 text-lg font-semibold">${esc(mapel)} <span class="text-slate-500">· ${esc(rombel)}</span></div>
    <div class="mb-3 text-sm text-slate-500">${esc(labelWaktu(k, s.hari, s.jam))}</div>
    <div class="mb-3 text-sm">Guru: ${esc(guru)}${b.paralel ? ` · kelompok paralel ${esc(b.paralel)}` : ''}</div>
    <div class="mb-1 flex flex-wrap items-center gap-2 text-sm">Ruang <b>${esc(namaRuang(k, s.ruangId))}</b>
      <button class="tombol !py-0.5 !text-xs" data-aksi="bukaPilihRuang">${k.ui.pilihRuangBuka ? 'Tutup pilihan ruang' : 'Ganti ruang…'}</button></div>
    ${blokSlot(k.turunan.slots, s).length > 1 ? `<label class="mb-3 flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" data-aksi="ruangSatuJam" ${k.ui.ruangSatuJam ? 'checked' : ''}>Hanya jam ini (bukan seluruh ${blokSlot(k.turunan.slots, s).length} jam berurutan)</label>` : '<div class="mb-3"></div>'}
    <label class="mb-3 flex items-center gap-2 text-xs text-slate-600" title="Ruang tetap dipindah walau dipakai kelas lain atau melanggar aturan. Bentroknya muncul di Inspector dan di kartu ini."><input type="checkbox" data-aksi="ruangPaksa" ${k.ui.ruangPaksa ? 'checked' : ''}>Paksa pindah ruang walau bentrok</label>
    ${k.ui.pilihRuangBuka ? pemilihRuangSlot(k, s) : ''}
    ${ms.length ? `<div class="mb-3 space-y-1">${ms.map((x) => `<div class="flex items-start justify-between gap-2 rounded-lg ${x.kategori === 'bentrok' || x.kategori === 'aturan' ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-800'} p-2 text-xs"><span>${esc(x.pesan)}</span>${tombolTerima(x).replace('class="tombol shrink-0"', 'class="tombol shrink-0 !px-2 !py-0.5 !text-xs"')}</div>`).join('')}</div>` : dt.length ? '' : '<div class="mb-3 rounded-lg bg-emerald-50 p-2 text-xs text-emerald-800">Tidak ada masalah pada slot ini.</div>'}
    ${dt.length ? `<div class="mb-3 space-y-1">${dt.map((x) => `<div class="flex items-start justify-between gap-2 rounded-lg bg-sky-50 p-2 text-xs text-sky-900"><span><b>ℹ Diterima:</b> ${esc(x.diterima ?? '')}<br><span class="text-sky-700">${esc(x.pesan)}</span></span>${tombolTerima(x).replace('class="tombol shrink-0"', 'class="tombol shrink-0 !px-2 !py-0.5 !text-xs"')}</div>`).join('')}</div>` : ''}
    <div class="flex items-center justify-between">${k.ui.mode === 'rombel' ? `<span class="flex flex-wrap gap-2"><button class="tombol !border-sky-300 !text-sky-700" data-aksi="parkirSlot" data-slot="${esc(s.id)}" title="Pindahkan seluruh blok (semua JP berurutan) ke kantong sementara">Ke kantong${blokSlot(k.turunan.slots, s).length > 1 ? ` (${blokSlot(k.turunan.slots, s).length} JP)` : ''}</button><button class="tombol !border-red-300 !text-red-700" data-aksi="lepasSlot" data-slot="${esc(s.id)}" title="Hanya jam ini; kembali ke Belum terjadwal">Lepas 1 JP</button></span>` : '<span></span>'}${tutup}</div>
    ${k.ui.mode === 'rombel' && blokSlot(k.turunan.slots, s).length > 1 ? tombolPecah(k, s) : ''}</div></div>`;
}

/** Mengganti ruang slot (seluruh pertemuan berurutan, kecuali "hanya jam ini"); bentrok ditolak kecuali "Paksa pindah ruang". */
export function gantiRuang(k: Konteks, slotId: string, ruangId: string): void {
  const s = k.turunan.slots.find((x) => x.id === slotId);
  if (!s) return;
  const blok = blokGantiRuang(k, s);
  const id = new Set(blok.map((x) => x.id));
  const baru: Slot[] = blok.map((x) => ({ ...x, ruangId }));
  const alasan = cekPenempatan(denganAturan(k.p, k.turunan.periode, k.turunan.semester), k.turunan.slots, baru, k.turunan.aturan);
  if (alasan.length && !k.ui.ruangPaksa) {
    k.lapor(`${alasan[0] ?? 'Ruang ditolak.'} Centang "Paksa pindah ruang walau bentrok" bila tetap ingin memindahkan.`);
    k.gambar();
    return;
  }
  k.ubahSlots((slots) => slots.map((x) => (id.has(x.id) ? { ...x, ruangId } : x)));
  if (alasan.length) k.lapor(`Ruang dipindahkan paksa (${blok.length} jam). Masih bermasalah: ${alasan[0] ?? ''}`);
  else if (blok.length > 1) k.lapor(`Ruang ${blok.length} jam berurutan dipindahkan bersama.`);
}

/** Penangan klik tab Grid. Mengembalikan true bila aksi dikenali. */
export function klikGrid(k: Konteks, el: HTMLElement): boolean {
  const d = el.dataset;
  switch (d.aksi) {
    case 'diam':
      return true;
    case 'kosongkanGrid': {
      const r = rencanaKosongkan(k.p, k.ui.fokus);
      if (!r) return true;
      if (!r.hapus) {
        k.lapor(`Jadwal ${r.nama} sudah kosong.`);
        return true;
      }
      const kegiatan = r.nama.startsWith('kegiatan ');
      if (!confirm(`Kosongkan seluruh jadwal ${r.nama}?\n\n${r.hapus} slot (semua pekan, semua kelas${kegiatan ? ' berjadwal khusus; kelas yang ikut induk tidak berubah' : ''}) akan dihapus. Beban, aturan, kantong, dan periode lain tidak berubah.\n\nBisa dibatalkan dengan Urungkan (Ctrl+Z).`)) return true;
      let n = 0;
      k.ubah((p) => {
        n = kosongkanJadwal(p, k.ui.fokus);
      });
      k.lapor(`Jadwal ${r.nama} dikosongkan (${n} slot dihapus). Susun ulang lewat Susun Otomatis atau seret dari daftar Belum terjadwal.`);
      return true;
    }
    case 'mode':
      k.ui.mode = d.mode as ModeLihat;
      k.ui.entitasId = daftarEntitas(k.p, k.ui.mode)[0]?.id ?? '';
      k.gambar();
      return true;
    case 'tata':
      k.ui.tata = d.tata === 'semua' ? 'semua' : 'hari';
      k.gambar();
      return true;
    case 'fokus':
      k.ui.entitasId = d.id ?? k.ui.entitasId;
      if (d.buka) k.ui.tata = 'hari';
      k.gambar();
      return true;
    case 'geserEntitas': {
      const daftar = daftarEntitas(k.p, k.ui.mode);
      const i = daftar.findIndex((e) => e.id === k.ui.entitasId);
      const baru = daftar[i + Number(d.arah)];
      if (baru) k.ui.entitasId = baru.id;
      k.gambar();
      return true;
    }
    case 'bukaTanggal': {
      const el = document.getElementById('tanggal') as HTMLInputElement | null;
      if (el && typeof el.showPicker === 'function') el.showPicker();
      else el?.focus();
      return true;
    }
    case 'pekan':
      k.ui.tanggal = jepitTanggal(k, d.tgl ?? k.ui.tanggal);
      k.gambar();
      return true;
    case 'selKosong':
      k.ui.modal = { jenis: 'sel', hari: Number(d.hari), jam: Number(d.jam) };
      k.gambar();
      return true;
    case 'slotDetail':
      k.ui.modal = { jenis: 'slot', slotId: d.slot ?? '' };
      k.gambar();
      return true;
    case 'tempatkan':
      k.ui.modal = null;
      lepas(k, { bebanId: d.beban }, Number(d.hari), Number(d.jam));
      return true;
    case 'parkirSlot':
      k.ui.modal = null;
      parkirKeKantong(k, d.slot ?? '', d.bagian === 'satu' || d.bagian === 'sisa' ? d.bagian : 'semua');
      return true;
    case 'buangKantong':
      k.ubahKantong((items) => items.filter((i) => i.id !== d.item));
      return true;
    case 'jpKantong': {
      const arah = Number(d.arah);
      k.ubahKantong((items) => items.map((i) => (i.id === d.item ? { ...i, jp: Math.max(1, i.jp + arah) } : i)));
      return true;
    }
    case 'bukaPilihRuang':
      k.ui.pilihRuangBuka = !k.ui.pilihRuangBuka;
      k.gambar();
      return true;
    case 'pilihRuang':
      gantiRuang(k, d.slot ?? '', d.ruang ?? '');
      return true;
    case 'lepasSlot':
      k.ui.modal = null;
      k.ubahSlots((slots) => slots.filter((s) => s.id !== d.slot));
      return true;
    case 'tutupModal':
      k.ui.modal = null;
      k.gambar();
      return true;
  }
  return false;
}

export function ubahGrid(k: Konteks, el: HTMLInputElement & HTMLSelectElement): boolean {
  if (el.dataset.aksi === 'tempelPaksa') {
    k.ui.tempelPaksa = el.checked;
    k.gambar();
    return true;
  }
  if (el.dataset.aksi === 'ruangKantong') {
    k.ubahKantong((items) => items.map((i) => {
      if (i.id !== el.dataset.item) return i;
      const { ruangId: _r, ...sisa } = i;
      return el.value ? { ...sisa, ruangId: el.value } : sisa;
    }));
    return true;
  }
  if (el.dataset.aksi === 'ruangPaksa') {
    k.ui.ruangPaksa = el.checked;
    return true;
  }
  if (el.dataset.aksi === 'ruangSatuJam') {
    k.ui.ruangSatuJam = el.checked;
    if (k.ui.pilihRuangBuka) k.gambar();
    return true;
  }
  if (el.dataset.aksi === 'geserPerJp') {
    k.ui.geserPerJp = el.checked;
    return true;
  }
  if (el.id === 'tanggal') {
    if (el.value) k.ui.tanggal = jepitTanggal(k, el.value);
    k.gambar();
    return true;
  }
  if (el.id === 'entitas') {
    k.ui.entitasId = el.value;
    k.gambar();
    return true;
  }
  return false;
}
