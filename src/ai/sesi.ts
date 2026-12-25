import type { Proyek } from '../model/tipe';
import type { Lampiran, PermintaanAi, PesanAi } from './klien';
import { blokTabel, type TabelLampiran } from './lampiran';
import type { HasilRotasi } from './rotasi';
import { rencanakan, uraiBalasan, type BalasanAi, type HasilTerapkan, type KonteksInstruksi } from './instruksi';
import { isiNama, memuatNama, tandaiNama } from './namaGuru';
import { ambilPotret, bandingkanPotret, INSTRUKSI_SISTEM, ringkasData, type Potret } from './prompt';

/**
 * Sesi percakapan dengan asisten AI. Memori sesi = riwayat teks admin dan AI (tanpa data, supaya ringkas); data terbaru selalu
 * disisipkan pada pesan terakhir. Yang terjadi di luar percakapan (admin menerapkan atau menolak usulan, mengubah data sendiri,
 * hasil penyusunan) dikirim ke AI sebagai "[Catatan sistem]" pada pesan berikutnya, sehingga AI selalu tahu keadaan terbaru.
 * AI hanya mengusulkan; tidak ada yang berubah sebelum admin menerapkan.
 */

export type StatusRencana = 'menunggu' | 'diterapkan' | 'ditolak' | 'diurungkan';

export interface Rencana {
  balasan: BalasanAi;
  hasil: HasilTerapkan;
  status: StatusRencana;
  /** waktu admin menerapkan atau menolak (ms) */
  diputuskan?: number;
  /** nomor instruksi yang tidak diterapkan (admin memilih sebagian) */
  dikecualikan?: number[];
  /** ringkasan hasil penyusunan otomatis yang dijalankan dari usulan ini */
  susunRingkas?: string;
  /** keputusan admin atas hasil penyusunan */
  susunStatus?: 'diterapkan' | 'dibuang' | 'diurungkan';
  susunDiputuskan?: number;
}

export interface Giliran {
  id: number;
  peran: 'admin' | 'ai' | 'sistem';
  teks: string;
  /** galat penguraian atau validasi yang tersisa */
  galat: string[];
  pertanyaan?: string;
  tidakBisa?: string[];
  rencana?: Rencana;
  /** model dan kunci yang menjawab */
  sumber?: string;
  /** waktu giliran dibuat (ms) */
  waktu?: number;
  /** nama berkas yang dilampirkan admin (isinya tidak disimpan) */
  lampiran?: string[];
}

export interface PemanggilAi {
  panggil(req: PermintaanAi): Promise<HasilRotasi>;
}

/** Perbaikan otomatis: bila validator menolak usulan, AI diberi satu kesempatan memperbaiki sebelum admin melihatnya. */
export const MAKS_PERBAIKAN = 1;

/** Tanggal hari ini menurut jam perangkat, "YYYY-MM-DD". */
export function tanggalLokal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Model kecil cenderung meniru jawaban lamanya sendiri. Jawaban lama yang hanya berisi penolakan ("tidakBisa", tanpa instruksi)
 * diganti ringkasan netral supaya fitur yang baru ditambahkan tidak ikut ditolak. Riwayat tersimpan tidak diubah.
 */
export function bersihkanPenolakan(riwayat: PesanAi[]): { riwayat: PesanAi[]; ditolakLama: boolean } {
  let ada = false;
  const hasil = riwayat.map((m) => {
    if (m.peran !== 'model') return m;
    const b = uraiBalasan(m.teks);
    if (b.instruksi.length === 0 && memuatNama(b.jawaban || m.teks)) {
      return { ...m, teks: JSON.stringify({ jawaban: '(jawaban lama dihapus dari ingatan: nama orang tidak boleh ditulis model, pakai token)', instruksi: [] }) };
    }
    if (b.instruksi.length === 0 && b.tidakBisa.length > 0) {
      ada = true;
      return { ...m, teks: JSON.stringify({ jawaban: '(jawaban lama dihapus dari ingatan: permintaan itu pernah belum didukung)', instruksi: [] }) };
    }
    return m;
  });
  return { riwayat: hasil, ditolakLama: ada };
}

export class SesiAi {
  readonly riwayat: PesanAi[] = [];
  readonly tampil: Giliran[] = [];
  private catatan: string[] = [];
  private potret: Potret | null = null;
  private urut = 0;

  /** `hariIni` dipakai AI sebagai acuan "besok" atau "pekan depan"; diberikan dari luar agar tes tetap deterministik. */
  constructor(
    private readonly pemanggil: PemanggilAi,
    private readonly hariIni: () => string = tanggalLokal,
  ) {}

  private tambah(g: Omit<Giliran, 'id'>): Giliran {
    const baru: Giliran = { ...g, id: ++this.urut, waktu: Date.now() };
    this.tampil.push(baru);
    return baru;
  }

  /** Isi sesi untuk disimpan sebagai bagian dari riwayat percakapan. */
  ekspor(): { riwayat: PesanAi[]; tampil: Giliran[]; urut: number; catatan: string[] } {
    return { riwayat: structuredClone(this.riwayat), tampil: structuredClone(this.tampil), urut: this.urut, catatan: [...this.catatan] };
  }

  /** Memulihkan sesi dari riwayat tersimpan. Potret data tidak ikut (AI selalu menerima data terbaru). */
  pulihkan(d: { riwayat: PesanAi[]; tampil: Giliran[]; urut: number; catatan?: string[] }): void {
    this.riwayat.length = 0;
    this.riwayat.push(...structuredClone(d.riwayat));
    this.tampil.length = 0;
    this.tampil.push(...structuredClone(d.tampil));
    this.urut = Math.max(d.urut, ...d.tampil.map((g) => g.id), 0);
    this.catatan = [...(d.catatan ?? [])];
    this.potret = null;
  }

  /**
   * Bila pertukaran terakhir gagal (pesan admin lalu pemberitahuan sistem), membuangnya dan mengembalikan teks admin agar bisa
   * dikirim ulang tanpa menggandakan pesan. Selain itu mengembalikan null dan tidak mengubah apa pun.
   */
  batalkanGagal(): string | null {
    const a = this.tampil.at(-1);
    const b = this.tampil.at(-2);
    if (a?.peran !== 'sistem' || b?.peran !== 'admin') return null;
    this.tampil.length -= 2;
    return b.teks;
  }

  /** Mengosongkan percakapan (memori sesi dihapus). */
  reset(): void {
    this.riwayat.length = 0;
    this.tampil.length = 0;
    this.catatan = [];
    this.potret = null;
  }

  /** Menandai data saat ini sebagai yang sudah diketahui AI (dipanggil setelah usulan diterapkan). */
  segarkanPotret(p: Proyek, ktx: KonteksInstruksi): void {
    this.potret = ambilPotret(p, ktx);
  }

  catatDiterapkan(g: Giliran, hasil: HasilTerapkan, dikecualikan: number[] = []): void {
    if (g.rencana) {
      g.rencana.status = 'diterapkan';
      g.rencana.diputuskan = Date.now();
      if (dikecualikan.length) g.rencana.dikecualikan = dikecualikan;
    }
    this.catatan.push(`[Catatan sistem] Admin MENERAPKAN usulan Anda. Perubahan: ${hasil.perubahan.map((x) => x.teks).join(' | ') || '(tidak ada perubahan data)'}${hasil.susun ? ' | Penyusunan jadwal dijalankan.' : ''}`);
  }

  catatDitolak(g: Giliran): void {
    if (g.rencana) {
      g.rencana.status = 'ditolak';
      g.rencana.diputuskan = Date.now();
    }
    this.catatan.push('[Catatan sistem] Admin MENOLAK usulan Anda sebelumnya; tidak ada yang diubah.');
  }

  catatDiurungkan(g: Giliran): void {
    if (g.rencana) {
      g.rencana.status = 'diurungkan';
      g.rencana.diputuskan = Date.now();
    }
    this.catatan.push('[Catatan sistem] Admin MENGURUNGKAN perubahan dari usulan Anda sebelumnya; data kembali seperti sebelum diterapkan.');
  }

  /** Catatan sistem bebas untuk AI pada pesan berikutnya (mis. hasil penyusunan diterapkan atau diurungkan). */
  catatSistem(teks: string): void {
    this.catatan.push(`[Catatan sistem] ${teks}`);
  }

  catatHasilSusun(ringkas: string): void {
    this.catatan.push(`[Catatan sistem] Hasil penyusunan otomatis: ${ringkas}`);
  }

  /** Mengirim pesan admin; mengembalikan giliran jawaban AI (atau giliran sistem bila gagal). */
  async kirim(teks: string, p: Proyek, ktx: KonteksInstruksi, lampiran: Lampiran[] = [], tabel: TabelLampiran[] = []): Promise<Giliran> {
    const namaLampiran = [...lampiran.map((l) => l.nama), ...tabel.map((t) => t.nama)];
    this.tambah({ peran: 'admin', teks, galat: [], ...(namaLampiran.length ? { lampiran: namaLampiran } : {}) });
    const kini = ambilPotret(p, ktx);
    if (this.potret) {
      const beda = bandingkanPotret(this.potret, kini);
      if (beda.length) this.catatan.push(`[Catatan sistem] Admin mengubah data di luar percakapan: ${beda.slice(0, 30).join(' | ')}${beda.length > 30 ? ` | …dan ${beda.length - 30} perubahan lain` : ''}`);
    }
    const pengantar = this.catatan.length ? `${this.catatan.join('\n')}\n\n` : '';
    const { riwayat: dasar, ditolakLama } = bersihkanPenolakan(this.riwayat);
    const catatanLama = ditolakLama ? '[Catatan sistem] Kemampuan asisten sudah diperbarui sejak penolakan di riwayat ini. Abaikan penolakan lama: periksa ulang daftar OPERASI dan kerjakan permintaan bila ada operasi yang cocok.\n\n' : '';
    const pesanAdmin = `${pengantar}${tandaiNama(teks, p)}`;
    let kirimKe: PesanAi[] = [...dasar, { peran: 'user', ...(lampiran.length ? { lampiran } : {}), teks: `${catatanLama}${pesanAdmin}${tandaiNama(blokTabel(tabel), p)}\n\nDATA (terbaru):\n${ringkasData(p, ktx, this.hariIni())}` }];

    let balasan: BalasanAi | null = null;
    let hasil: (HasilTerapkan & { proyek?: Proyek }) | null = null;
    let mentah = '';
    let sumber = '';
    for (let percobaan = 0; percobaan <= MAKS_PERBAIKAN; percobaan++) {
      const r = await this.pemanggil.panggil({ sistem: INSTRUKSI_SISTEM, pesan: kirimKe });
      if (!r.ok) return this.tambah({ peran: 'sistem', teks: r.pesan, galat: [] });
      mentah = r.teks;
      sumber = `${r.model} · ${r.kunciLabel}`;
      balasan = uraiBalasan(r.teks);
      hasil = balasan.instruksi.length && balasan.galat.length === 0 ? rencanakan(p, ktx, balasan.instruksi) : null;
      const bermasalah = balasan.galat.length > 0 || (hasil !== null && !hasil.ok);
      if (!bermasalah || percobaan === MAKS_PERBAIKAN) break;
      const alasan = [...balasan.galat, ...(hasil && !hasil.ok ? hasil.galat : [])].join('\n- ');
      kirimKe = [...kirimKe, { peran: 'model', teks: r.teks }, { peran: 'user', teks: `[Catatan sistem] Validator menolak usulan Anda:\n- ${alasan}\nPerbaiki dan kirim ulang JSON lengkap. Bila tidak bisa dipenuhi, kosongkan "instruksi" dan jelaskan di "jawaban" atau "tidakBisa".` }];
    }
    // memori sesi: hanya teks admin dan jawaban akhir AI (data tidak ikut)
    this.riwayat.push({ peran: 'user', teks: namaLampiran.length ? `${pesanAdmin}\n[Lampiran: ${namaLampiran.join(', ')}; isinya dibaca pada giliran ini dan tidak disimpan, pakai tabel yang Anda tulis di jawaban]` : pesanAdmin }, { peran: 'model', teks: mentah });
    this.catatan = [];
    this.potret = kini;
    const b = balasan as BalasanAi;
    // token nama diisi dan nama karangan dibetulkan di perangkat ini; riwayat untuk AI tetap berisi balasan mentah
    const jawab = isiNama(b.jawaban, p, teks);
    const galat = [...b.galat, ...(hasil && !hasil.ok ? hasil.galat : [])];
    const teksJawab = [jawab.teks, ...jawab.peringatan.map((x) => `⚠ ${x}`)].filter(Boolean).join('\n\n');
    // salinan proyek hasil pratinjau tidak ikut disimpan (0,7 MB per usulan); penerapan memeriksa ulang pada data terbaru
    const { proyek: _salinan, ...hasilRingan } = hasil ?? ({} as HasilTerapkan & { proyek?: Proyek });
    const rencana: Rencana | undefined = hasil?.ok ? { balasan: b, hasil: hasilRingan as HasilTerapkan, status: 'menunggu' } : undefined;
    return this.tambah({
      peran: 'ai',
      teks: teksJawab || (rencana ? 'Usulan perubahan siap ditinjau.' : mentah),
      galat,
      ...(b.pertanyaan ? { pertanyaan: isiNama(b.pertanyaan, p, teks).teks } : {}),
      ...(b.tidakBisa.length ? { tidakBisa: b.tidakBisa } : {}),
      ...(rencana ? { rencana } : {}),
      sumber,
    });
  }
}
