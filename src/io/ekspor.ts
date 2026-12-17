import type { Proyek } from '../model/tipe';
import { barHari, barisKotak } from '../publik/kotak';
import { matriksP, type HariP, type ItemP, type KolomP, type MatriksP, type ModeP } from '../publik/tampil';
import { warnaMapel } from '../ui/util';
import { GAYA, type LembarTulis, type SelTulis } from './tulisXlsx';

const NAMA_MODE: Record<ModeP, string> = { rombel: 'Kelas', guru: 'Guru', ruang: 'Ruang' };
/** Warna CSS (#RRGGBB atau hsl(h s% l%)) menjadi RRGGBB untuk Excel; format lain = undefined. */
export function warnaHex(css: string): string | undefined {
  if (/^#[0-9a-f]{6}$/i.test(css)) return css.slice(1).toUpperCase();
  const m = /^hsl\(\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%\s*\)$/i.exec(css);
  if (!m) return undefined;
  const h = Number(m[1]) % 360;
  const sat = Number(m[2]) / 100;
  const l = Number(m[3]) / 100;
  const a = sat * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, '0');
  };
  return `${f(0)}${f(8)}${f(4)}`.toUpperCase();
}
const tglPanjang = (iso: string): string => new Date(`${iso}T00:00:00Z`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Kolom yang diwakili sebuah hari pada lembar matriks: hari biasa = satu kolom per baris skema, selain itu satu kolom. */
const jumlahKolom = (h: HariP): number => (h.status === 'normal' ? h.kolom.length : 1);

/** Isi kotak: tiga baris kode sesuai mode; kelompok paralel digabung per anggota. */
function isiKotak(mode: ModeP, item: ItemP[]): string {
  return item.map((x) => barisKotak(mode, x, false).filter(Boolean).join(' ')).join('\n');
}

function lembarMatriks(p: Proyek, m: MatriksP, mode: ModeP, pekan: string): LembarTulis {
  const awal = 1; // kolom pertama = nama baris
  const baris: LembarTulis['baris'] = [];
  const gabung: [number, number, number, number][] = [];
  baris.push([{ v: `Jadwal ${NAMA_MODE[mode]} · ${pekan} · ${p.nama}`, s: GAYA.judul }]);
  baris.push([]);
  // kepala 1: hari; kepala 2: jam
  const k1: SelTulis[] = [{ v: NAMA_MODE[mode], s: GAYA.kepala }];
  const k2: SelTulis[] = [{ v: null, s: GAYA.kepala }];
  const lebar: number[] = [mode === 'rombel' ? 11 : 9];
  let c = awal;
  for (const h of m.hari) {
    const n = jumlahKolom(h);
    k1.push({ v: `${h.hari} ${Number(h.tanggal.slice(8))}${h.status === 'normal' && h.skema ? ` · ${h.skema}` : h.status === 'libur' ? ' · libur' : ''}`, s: GAYA.kepala });
    for (let i = 1; i < n; i++) k1.push({ v: null, s: GAYA.kepala });
    if (n > 1) gabung.push([2, c, 2, c + n - 1]);
    if (h.status === 'normal') {
      for (const kol of h.kolom) {
        k2.push({ v: kol.tipe === 'istirahat' ? 'Ist' : `${kol.label}\n${kol.mulai}`, s: GAYA.kepala2 });
        lebar.push(kol.tipe === 'istirahat' ? 4 : 9);
      }
    } else {
      k2.push({ v: h.status === 'libur' ? 'libur' : '–', s: GAYA.kepala2 });
      lebar.push(9);
    }
    c += n;
  }
  baris.push(k1, k2);
  const barisAwal = baris.length;
  for (const b of m.baris) {
    const r = baris.length;
    const sel: (SelTulis | null)[] = [{ v: b.label, s: GAYA.labelBaris }];
    b.hari.forEach((h, hi) => {
      // lebar hari pada kepala; baris yang tidak belajar (PKL, ujian) mengisi seluruh lebar itu dengan satu sel gabungan
      const n = jumlahKolom(m.hari[hi] as HariP);
      if (h.status !== 'normal' || n === 1) {
        const dari = sel.length;
        sel.push(h.status === 'tidakAktif' ? { v: h.alasan?.kode ?? 'TA', s: GAYA.abu } : h.status === 'diSekolah' ? { v: barHari(h)?.teks ?? h.keterangan, s: GAYA.abu } : { v: null, s: GAYA.abu });
        for (let i = 1; i < n; i++) sel.push({ v: null, s: GAYA.abu });
        if (n > 1) gabung.push([r, dari, r, dari + n - 1]);
        return;
      }
      for (const e of h.elemen) {
        const dari = sel.length;
        if (e.jenis === 'istirahat') sel.push({ v: null, s: GAYA.istirahat });
        else if (e.jenis === 'nonKbm') sel.push({ v: e.kode, s: GAYA.abu });
        else if (e.jenis === 'kosong') {
          for (let i = 0; i < e.jp; i++) sel.push({ v: null, s: GAYA.isi });
        } else {
          const w = warnaHex(warnaMapel((e.item[0] as ItemP).mapel.kode).bg);
          sel.push({ v: isiKotak(mode, e.item), ...(w ? { warna: w } : { s: GAYA.isi }) });
          for (let i = 1; i < e.jp; i++) sel.push({ v: null, ...(w ? { warna: w } : { s: GAYA.isi }) });
          if (e.jp > 1) gabung.push([r, dari, r, dari + e.jp - 1]);
        }
      }
    });
    baris.push(sel);
  }
  const tinggiBaris: Record<number, number> = { 3: 26 };
  for (let r = barisAwal; r < baris.length; r++) tinggiBaris[r] = 40;
  return { nama: NAMA_MODE[mode], baris, lebarKolom: lebar, gabung, beku: { baris: 4, kolom: 1 }, tinggiBaris };
}

function lembarDaftar(p: Proyek, m: MatriksP): LembarTulis {
  const kepala = ['Hari', 'Tanggal', 'Jam ke', 'Waktu', 'JP', 'Kelas', 'Kode mapel', 'Mapel', 'Kode guru', 'Guru', 'Ruang'];
  const baris: LembarTulis['baris'] = [kepala.map((v) => ({ v, s: GAYA.kepala }))];
  for (const b of m.baris) {
    b.hari.forEach((h, i) => {
      if (h.status !== 'normal') return;
      for (const e of h.elemen) {
        if (e.jenis !== 'blok') continue;
        for (const x of e.item) {
          const jam = e.dari === e.sampai ? e.dari : `${e.dari}–${e.sampai}`;
          baris.push([
            { v: (m.hari[i] as HariP).hari, s: GAYA.teks },
            { v: (m.hari[i] as HariP).tanggal, s: GAYA.teks },
            { v: jam, s: GAYA.teks },
            { v: `${e.mulai}–${e.selesai}`, s: GAYA.teks },
            { v: e.jp, s: GAYA.teks },
            { v: x.rombel, s: GAYA.teks },
            { v: x.mapel.kode, s: GAYA.teks },
            { v: x.mapel.nama, s: GAYA.teks },
            { v: x.guru.map((g) => g.kode).join('/'), s: GAYA.teks },
            { v: x.guru.map((g) => g.nama).join(' & '), s: GAYA.teks },
            { v: x.ruang, s: GAYA.teks },
          ]);
        }
      }
    });
  }
  void p;
  return { nama: 'Daftar', baris, lebarKolom: [9, 12, 8, 13, 5, 11, 10, 34, 10, 34, 9], beku: { baris: 1 } };
}

function lembarBebanGuru(p: Proyek, m: MatriksP): LembarTulis {
  const nama = new Map(p.master.guru.map((g) => [g.kode, g.nama]));
  const kepala = ['Kode', 'Nama guru', ...m.hari.map((h) => h.hari), 'Total JP pekan ini'];
  const baris: LembarTulis['baris'] = [kepala.map((v) => ({ v, s: GAYA.kepala }))];
  for (const b of m.baris) {
    const per = b.hari.map((h) => h.totalJp);
    baris.push([{ v: b.label, s: GAYA.labelBaris }, { v: nama.get(b.label) ?? '', s: GAYA.teks }, ...per.map((x) => ({ v: x, s: GAYA.isi })), { v: per.reduce((a, x) => a + x, 0), s: GAYA.isi }]);
  }
  return { nama: 'Beban guru', baris, lebarKolom: [8, 34, ...m.hari.map(() => 9), 14], beku: { baris: 1 } };
}

function lembarKode(p: Proyek): LembarTulis {
  const mapel = p.master.mapel.filter((x) => !x.induk);
  const n = Math.max(mapel.length, p.master.guru.length, p.master.ruang.length);
  const baris: LembarTulis['baris'] = [[...['Kode mapel', 'Mapel', null, 'Kode guru', 'Guru', null, 'Kode ruang', 'Ruang'].map((v) => (v === null ? null : { v, s: GAYA.kepala }))]];
  const sel = (v: string | undefined): SelTulis => ({ v: v ?? null, s: GAYA.teks });
  for (let i = 0; i < n; i++) {
    const a = mapel[i];
    const g = p.master.guru[i];
    const r = p.master.ruang[i];
    baris.push([sel(a?.kode), sel(a?.nama), null, sel(g?.kode), sel(g?.nama), null, sel(r?.kode), sel(r?.nama)]);
  }
  return { nama: 'Kode', baris, lebarKolom: [11, 34, 3, 10, 34, 3, 11, 30], beku: { baris: 1 } };
}

/**
 * Lembar-lembar ekspor Excel untuk satu pekan (pekan yang memuat `tanggal`): matriks Kelas, Guru, Ruang, daftar pertemuan satu baris
 * per kelas, beban guru, dan daftar kode. Isinya sama dengan yang tampil di halaman publik pada pekan itu.
 */
export function lembarEkspor(p: Proyek, tanggal: string): { lembar: LembarTulis[]; senin: string; akhir: string } {
  const mk = matriksP(p, tanggal, 'rombel');
  const mg = matriksP(p, tanggal, 'guru');
  const mr = matriksP(p, tanggal, 'ruang');
  const akhir = (mk.hari[mk.hari.length - 1] as HariP).tanggal;
  const pekan = `${tglPanjang(mk.senin)} – ${tglPanjang(akhir)}`;
  return {
    lembar: [lembarMatriks(p, mk, 'rombel', pekan), lembarMatriks(p, mg, 'guru', pekan), lembarMatriks(p, mr, 'ruang', pekan), lembarDaftar(p, mk), lembarBebanGuru(p, mg), lembarKode(p)],
    senin: mk.senin,
    akhir,
  };
}

export type { KolomP };
