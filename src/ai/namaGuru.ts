import type { Guru, Proyek } from '../model/tipe';
import { namaInti } from './masterAi';

/**
 * Nama guru tidak pernah diminta dari model AI (model hanya menerima kode, sehingga nama dari model pasti karangan).
 * Semua penerjemahan nama ↔ kode dikerjakan di perangkat ini dari Master Data:
 * - tandaiNama: nama yang diketik admin diberi kode sebelum dikirim, supaya model tidak menebak;
 * - isiNama: token {{...}} di jawaban diganti data asli, dan nama karangan dibetulkan atau ditandai.
 */

/** Entri pengisi seperti "Wali kelas" bukan nama orang, jadi tidak dicocokkan di teks. */
const orang = (g: Guru) => !['', 'wali kelas'].includes(namaInti(g.nama));
const lolos = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** gelar sesudah koma: ", S.Pd., M.Pd." atau ", ST." */
const GELAR = String.raw`(?:\s*,\s*(?:(?:S|M|A|Dr|Gr)\.\s?[A-Za-z][A-Za-z.]*|S[TE]\b\.?|MT\b\.?)\.?)*`;
const PUNYA_GELAR = /,\s*(?:(?:S|M|A)\.\s?[A-Z]|S[TE]\b)|\b(?:Drs|Dra)\.\s/;

/** Menambahkan " [kode XXX]" sesudah tiap nama guru yang dikenali. Teks lain tidak diubah. */
export function tandaiNama(teks: string, p: Proyek): string {
  const urut = p.master.guru.filter(orang).sort((a, b) => namaInti(b.nama).length - namaInti(a.nama).length);
  const kali = new Map<string, number>();
  for (const g of urut) kali.set(namaInti(g.nama), (kali.get(namaInti(g.nama)) ?? 0) + 1);
  let hasil = teks;
  for (const g of urut) {
    const inti = namaInti(g.nama);
    // nama kembar dibiarkan: model menyalin namanya dan validator meminta kode
    if ((kali.get(inti) ?? 0) > 1) continue;
    const pola = inti.split(' ').map(lolos).join(String.raw`[\s.]+`);
    const re = new RegExp(String.raw`(?<![\p{L}])${pola}(?![\p{L}])${GELAR}`, 'giu');
    // sudah bertanda (teks ditandai dua kali): biarkan
    hasil = hasil.replace(re, (m: string, di: number, asal: string) => (/^[A-Za-z.]*\s*\[kode /.test(asal.slice(di + m.length)) ? m : `${m} [kode ${g.kode}]`));
  }
  return hasil;
}

const baris = (g: Guru) => `- ${g.kode}: ${g.nama}`;

function daftarToken(nama: string, p: Proyek): string | null {
  const g = (id?: string) => p.master.guru.find((x) => x.id === id);
  const label = (id: string) => {
    const x = g(id);
    return x ? `${x.nama} (${x.kode})` : '?';
  };
  if (nama === 'daftarGuru') return p.master.guru.map(baris).join('\n');
  if (nama === 'daftarMapel') return p.master.mapel.map((m) => `- ${m.kode}: ${m.nama}`).join('\n');
  if (nama === 'daftarRuang') return p.master.ruang.map((r) => `- ${r.kode}: ${r.nama}`).join('\n');
  if (nama === 'daftarWaliKelas') return p.master.rombel.map((r) => `- ${r.kode}: ${r.waliKelasId ? label(r.waliKelasId) : 'belum diisi'}`).join('\n');
  if (nama === 'daftarGuruWali') return p.master.rombel.map((r) => `- ${r.kode}: ${r.guruWaliIds?.length ? r.guruWaliIds.map(label).join('; ') : 'belum diisi'}`).join('\n');
  return null;
}

const BARIS_KODE = /^(\s*(?:(?:[-*•]|\d+[.)])\s*)?)\**([A-Z]{2,4})\**(\s*[:=–—]\s*)(.+)$/;

/**
 * Mengisi token {{guru:KODE}} dan {{daftar...}} dari Master Data, lalu membetulkan daftar "KODE: nama" karangan model.
 * `peringatan` berisi nama bergelar yang tetap tidak ada di Master Data dan tidak diketik admin.
 */
export function isiNama(teks: string, p: Proyek, pesanAdmin = ''): { teks: string; peringatan: string[] } {
  const guru = new Map(p.master.guru.map((g) => [g.kode.toUpperCase(), g]));
  let hasil = teks
    .replace(/\{\{\s*guru\s*:\s*([A-Za-z]+)\s*\}\}/g, (_m, k: string) => guru.get(k.toUpperCase())?.nama ?? k)
    .replace(/\{\{\s*(daftar[A-Za-z]+)\s*\}\}/g, (m: string, n: string) => {
      const d = daftarToken(n, p);
      return d === null ? m : `\n${d}\n`;
    });

  const isi = hasil.split('\n');
  const cocok = isi.map((b) => {
    const m = BARIS_KODE.exec(b);
    if (!m) return null;
    const kode = (m[2] as string).toUpperCase();
    const sisa = (m[4] as string).replace(/\*+/g, '').trim();
    // hanya baris yang tampak sebagai "kode: nama orang" (bergelar, atau kode diulang)
    if (!(PUNYA_GELAR.test(sisa) || sisa.toUpperCase() === kode)) return null;
    return { awal: m[1] as string, kode, pisah: m[3] as string };
  });
  const daftar = cocok.filter((x) => x !== null);
  if (daftar.length >= 3 && daftar.some((x) => !guru.has(x.kode))) {
    // daftar berisi kode yang tidak ada: seluruh daftar karangan, ganti dengan Master Data
    const pertama = cocok.findIndex((x) => x !== null);
    const sisaBaris = isi.filter((_, i) => i < pertama || cocok[i] === null);
    sisaBaris.splice(pertama, 0, '(Daftar di bawah diambil langsung dari Master Data.)', ...p.master.guru.map(baris));
    hasil = sisaBaris.join('\n');
  } else {
    hasil = isi
      .map((b, i) => {
        const x = cocok[i];
        if (!x) return b;
        return `${x.awal}${x.kode}${x.pisah}${guru.get(x.kode)?.nama ?? '(kode tidak ada di Master Data)'}`;
      })
      .join('\n');
  }

  const dikenal = new Set(p.master.guru.map((g) => namaInti(g.nama)));
  const ketikan = pesanAdmin.toLowerCase();
  const asing = new Set<string>();
  const kandidat = /(?<![\p{L}])((?:\p{Lu}[\p{Ll}']+)(?:[ \t]+\p{Lu}[\p{Ll}']*){0,5})\s*,\s*(?:(?:S|M|A)\.\s?[A-Z]|S[TE]\b)/gu;
  for (const m of hasil.matchAll(kandidat)) {
    const n = (m[1] as string).trim();
    const inti = namaInti(n);
    if (!inti || dikenal.has(inti) || ketikan.includes(n.toLowerCase())) continue;
    // nama asli yang didahului kata lain, mis. "Bapak Budiman, S.Pd"
    if ([...dikenal].some((d) => d && inti.endsWith(` ${d}`))) continue;
    asing.add(n);
  }
  return {
    teks: hasil.trim(),
    peringatan: asing.size ? [`Nama berikut tidak ada di Master Data, jangan dipakai: ${[...asing].slice(0, 10).join('; ')}.`] : [],
  };
}

/** Apakah jawaban lama model memuat nama orang (kemungkinan karangan) sehingga tidak boleh ditiru lagi. */
export const memuatNama = (teks: string): boolean => PUNYA_GELAR.test(teks);

/** Baris perubahan data guru diberi nama di layar ("NLW" → "NLW · Nur Laila Wahyuni, S.P"), supaya salah orang terlihat. */
export function beriNama(teks: string, p: Proyek): string {
  const m = /^((?:Wali kelas|Guru wali) [^:]+: )(.*)$/.exec(teks);
  if (!m) return teks;
  const sisi = (m[2] as string).split(' → ').map((s) =>
    s.split(', ').map((k) => {
      const g = p.master.guru.find((x) => x.kode === k);
      return g ? `${k} · ${g.nama}` : k;
    }).join('; '),
  );
  return `${m[1]}${sisi.join(' → ')}`;
}
