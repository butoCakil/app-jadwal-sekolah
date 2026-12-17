import { bacaAi, hapusAi, tulisAi } from '../io/simpan';
import { bukaDenganKunci, buatBrankasBaru, kunciDenganKunci, turunkanKunci, type BrankasTersimpan } from '../ai/brankas';
import type { KunciAi } from '../ai/rotasi';

/**
 * Penyimpanan rahasia di peramban admin (tidak pernah masuk repo):
 *
 * - Kunci API Gemini (Asisten AI) TANPA PIN: disimpan di IndexedDB, dienkripsi dengan kunci perangkat AES-GCM acak yang
 *   tidak bisa diekspor. Ini hanya menyamarkan isi penyimpanan; siapa pun yang memakai peramban yang sama bisa memakai
 *   asisten. Untuk komputer bersama ada "Hapus kunci dari perangkat ini". Keputusan Benny 17 Des 2026.
 * - Token GitHub (Terapkan, Sinkron) OPSIONAL dan tetap di brankas ber-PIN. Tanpa token, data tetap bisa dibaca dari GitHub
 *   (repo publik) tetapi tidak bisa ditulis; riwayat asisten hanya tersimpan lokal.
 *
 * Agar PIN tidak diminta berulang, setelah PIN benar perangkat ini boleh "mengingat" brankas selama beberapa hari: yang disimpan
 * adalah kunci turunan PIN sebagai CryptoKey yang TIDAK BISA DIEKSPOR (bukan PIN, bukan isi brankas), terikat pada garam brankas
 * dan punya batas waktu. Kunci sekarang atau mengganti PIN menghapusnya.
 *
 * Brankas lama (sebelum 17 Des 2026) juga berisi kunci API; begitu dibuka (PIN atau ingatan perangkat), kunci itu dipindahkan
 * ke penyimpanan tanpa PIN dan brankas disimpan ulang hanya berisi token.
 */
export interface SesiBrankas {
  dimuat: boolean;
  brankas: BrankasTersimpan | null;
  terbuka: boolean;
  /** PIN hanya di memori selama tab terbuka dan hanya bila dimasukkan di tab ini (bukan saat dibuka otomatis). */
  pin: string;
  /** Kunci API Gemini; tidak bergantung pada PIN. */
  kunci: KunciAi[];
  /** Token GitHub; hanya terisi bila brankas terbuka. */
  token: string;
  /** Kunci turunan PIN untuk menyimpan ulang brankas. */
  kunciKripto: CryptoKey | null;
  /** Brankas lama mungkin masih menyimpan kunci API (belum pernah dibuka sejak pemisahan); buka dengan PIN untuk memindahkannya. */
  kunciLamaMungkin: boolean;
  /** Lama perangkat ini mengingat brankas, dalam hari (0 = tidak diingat). */
  ingatHari: number;
  /** Batas waktu ingatan yang sedang berlaku (ms), bila ada. */
  ingatSampai: number | null;
}

export const INGAT_BAWAAN_HARI = 7;
export const PILIHAN_INGAT_HARI = [0, 1, 7, 30] as const;

export const brankasSesi: SesiBrankas = { dimuat: false, brankas: null, terbuka: false, pin: '', kunci: [], token: '', kunciKripto: null, kunciLamaMungkin: false, ingatHari: INGAT_BAWAAN_HARI, ingatSampai: null };

interface Ingat {
  kunci: CryptoKey;
  garam: string;
  sampai: number;
}

const HARI = 86_400_000;
const sekarang = () => Date.now();

// ------------------------------------------------------------------ kunci API tanpa PIN

interface KunciTersimpan {
  v: 1;
  iv: string;
  data: string;
}

const enc = new TextEncoder();
const dec = new TextDecoder();
const keB64 = (u: Uint8Array): string => {
  let s = '';
  for (const x of u) s += String.fromCharCode(x);
  return btoa(s);
};
const dariB64 = (s: string): Uint8Array<ArrayBuffer> => {
  const t = atob(s);
  const u = new Uint8Array(new ArrayBuffer(t.length));
  for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i);
  return u;
};

/** Kunci perangkat: AES-GCM acak, tidak bisa diekspor, dibuat sekali per peramban. */
async function kunciPerangkat(): Promise<CryptoKey> {
  const ada = await bacaAi<CryptoKey>('kunciPerangkat').catch(() => undefined);
  if (ada) return ada;
  const baru = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  await tulisAi('kunciPerangkat', baru);
  return baru;
}

/** Menyimpan daftar kunci API sekarang (tanpa PIN). Daftar kosong tetap disimpan sebagai tanda pemisahan sudah dilakukan. */
export async function simpanKunci(): Promise<void> {
  const kp = await kunciPerangkat();
  const iv = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(12)));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, kp, enc.encode(JSON.stringify(brankasSesi.kunci))));
  await tulisAi('kunciAi', { v: 1, iv: keB64(iv), data: keB64(data) } satisfies KunciTersimpan);
}

async function bacaKunci(): Promise<KunciAi[] | undefined> {
  const t = await bacaAi<KunciTersimpan>('kunciAi');
  if (!t) return undefined;
  try {
    const kp = await kunciPerangkat();
    const isi = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: dariB64(t.iv) }, kp, dariB64(t.data)))) as unknown;
    return Array.isArray(isi) ? (isi as KunciAi[]) : [];
  } catch {
    return [];
  }
}

/** Menghapus semua kunci API dari perangkat ini (mis. komputer bersama). Brankas token tidak tersentuh. */
export async function hapusKunciPerangkat(): Promise<void> {
  brankasSesi.kunci = [];
  await simpanKunci();
  await hapusAi('status');
}

/** Kunci API dari brankas lama dipindahkan ke penyimpanan tanpa PIN; brankas disimpan ulang hanya berisi token. */
async function pindahkanKunciLama(lama: KunciAi[]): Promise<void> {
  const v = brankasSesi;
  if (lama.length) {
    const ada = new Set(v.kunci.map((x) => x.nilai));
    v.kunci = [...v.kunci, ...lama.filter((x) => !ada.has(x.nilai))];
    await simpanKunci();
    if (v.brankas && v.kunciKripto) {
      v.brankas = await kunciDenganKunci(v.kunciKripto, v.brankas, { kunci: [], token: v.token });
      await tulisAi('brankas', v.brankas);
    }
  } else await simpanKunci();
  await tandaiDipindah();
}

async function tandaiDipindah(): Promise<void> {
  const v = brankasSesi;
  if (v.brankas) await tulisAi('brankasDipindah', v.brankas.garam);
  v.kunciLamaMungkin = false;
}

// ------------------------------------------------------------------ brankas token ber-PIN

async function simpanIngat(): Promise<void> {
  const v = brankasSesi;
  if (!v.brankas || !v.kunciKripto || v.ingatHari <= 0) {
    await hapusAi('ingat');
    v.ingatSampai = null;
    return;
  }
  const sampai = sekarang() + v.ingatHari * HARI;
  const rekam: Ingat = { kunci: v.kunciKripto, garam: v.brankas.garam, sampai };
  await tulisAi('ingat', rekam);
  v.ingatSampai = sampai;
}

const pendengar = new Set<() => void>();
/** Dipanggil setiap keadaan brankas berubah (dimuat, dibuka, dikunci, dihapus): mis. bilah atas menggambar ulang penanda Lokal/Repo. */
export function dengarBrankas(f: () => void): void {
  pendengar.add(f);
}
function kabariBrankas(): void {
  pendengar.forEach((f) => f());
}

let muatBerjalan: Promise<void> | null = null;

/**
 * Membaca brankas tersimpan (terenkripsi) dan, bila perangkat ini masih mengingatnya, membukanya tanpa PIN. Pemanggilan yang
 * bersamaan (bilah atas, asisten, Sinkron) berbagi satu proses baca.
 */
export function muatBrankas(): Promise<void> {
  muatBerjalan ??= muatBrankasInti().finally(() => {
    muatBerjalan = null;
  });
  return muatBerjalan;
}

async function muatBrankasInti(): Promise<void> {
  const v = brankasSesi;
  const kunci = await bacaKunci().catch(() => undefined);
  v.kunci = kunci ?? [];
  v.brankas = (await bacaAi<BrankasTersimpan>('brankas')) ?? null;
  // brankas yang belum pernah dibuka sejak pemisahan (termasuk brankas dari Impor JSON) mungkin masih berisi kunci API
  const dipindah = await bacaAi<string>('brankasDipindah').catch(() => undefined);
  v.kunciLamaMungkin = !!v.brankas && dipindah !== v.brankas.garam;
  const hari = await bacaAi<number>('ingatHari').catch(() => undefined);
  if (typeof hari === 'number' && hari >= 0) v.ingatHari = hari;
  if (v.brankas && !v.terbuka) {
    try {
      const ingat = await bacaAi<Ingat>('ingat');
      if (ingat && ingat.garam === v.brankas.garam && ingat.sampai > sekarang() && v.ingatHari > 0) {
        const isi = await bukaDenganKunci(ingat.kunci, v.brankas);
        v.kunciKripto = ingat.kunci;
        v.token = isi.token ?? '';
        v.terbuka = true;
        v.ingatSampai = ingat.sampai;
        await pindahkanKunciLama(isi.kunci);
      } else if (ingat) await hapusAi('ingat');
    } catch {
      await hapusAi('ingat').catch(() => undefined);
    }
  }
  v.dimuat = true;
  kabariBrankas();
}

/** Menyimpan ulang brankas dengan token sekarang memakai kunci turunan sesi. */
export async function simpanBrankas(): Promise<void> {
  const v = brankasSesi;
  if (!v.brankas || !v.kunciKripto) throw new Error('Brankas belum terbuka.');
  v.brankas = await kunciDenganKunci(v.kunciKripto, v.brankas, { kunci: [], token: v.token });
  await tulisAi('brankas', v.brankas);
  kabariBrankas();
}

/** Membuka brankas dengan PIN; PIN salah melempar galat. */
export async function bukaDenganPin(pin: string): Promise<void> {
  const v = brankasSesi;
  if (!v.brankas) throw new Error('Brankas belum dibuat.');
  let kunci: CryptoKey;
  try {
    kunci = await turunkanKunci(pin, v.brankas);
  } catch {
    throw new Error('PIN salah atau data brankas rusak.');
  }
  let isi;
  try {
    isi = await bukaDenganKunci(kunci, v.brankas);
  } catch {
    throw new Error('PIN salah atau data brankas rusak.');
  }
  v.pin = pin;
  v.kunciKripto = kunci;
  v.token = isi.token ?? '';
  v.terbuka = true;
  await pindahkanKunciLama(isi.kunci);
  await simpanIngat();
  kabariBrankas();
}

/** Membuat brankas token baru dengan PIN, lalu membukanya. Kunci API (bila diberikan) disimpan tanpa PIN. */
export async function buatBrankas(pin: string, isi: { kunci?: KunciAi[]; token?: string }): Promise<void> {
  const v = brankasSesi;
  const baru = await buatBrankasBaru(pin, { kunci: [], token: isi.token ?? '' });
  if (isi.kunci?.length) {
    v.kunci = isi.kunci;
    await simpanKunci();
  }
  v.brankas = baru.brankas;
  v.kunciKripto = baru.kunci;
  v.pin = pin;
  v.token = isi.token ?? '';
  await tulisAi('brankas', v.brankas);
  await tandaiDipindah();
  v.terbuka = true;
  await simpanIngat();
  kabariBrankas();
}

/** Mengganti PIN: garam baru, isi dienkripsi ulang, ingatan lama diganti dengan yang baru. */
export async function gantiPin(pinBaru: string): Promise<void> {
  const v = brankasSesi;
  if (!v.terbuka) throw new Error('Brankas belum terbuka.');
  const baru = await buatBrankasBaru(pinBaru, { kunci: [], token: v.token });
  v.brankas = baru.brankas;
  v.kunciKripto = baru.kunci;
  v.pin = pinBaru;
  await tulisAi('brankas', v.brankas);
  await tandaiDipindah();
  await simpanIngat();
}

/** Mengatur lama perangkat ini mengingat brankas (0 = tidak). Berlaku mulai sekarang bila brankas sedang terbuka. */
export async function aturIngat(hari: number): Promise<void> {
  const v = brankasSesi;
  v.ingatHari = hari;
  await tulisAi('ingatHari', hari);
  if (v.terbuka) await simpanIngat();
  else if (hari <= 0) {
    await hapusAi('ingat');
    v.ingatSampai = null;
  }
}

/** Mengunci brankas token: token dibuang dari memori dan ingatan perangkat dihapus; brankas terenkripsi tetap tersimpan.
 *  Kunci API tidak ikut terkunci. */
export function kunciSesi(): void {
  const v = brankasSesi;
  v.terbuka = false;
  v.pin = '';
  v.token = '';
  v.kunciKripto = null;
  v.ingatSampai = null;
  void hapusAi('ingat').catch(() => undefined);
  kabariBrankas();
}

/** Menghapus brankas token (lupa PIN atau tidak ingin menyimpan token lagi). Kunci API tidak ikut terhapus. */
export async function hapusBrankasSesi(): Promise<void> {
  await hapusAi('brankas');
  await hapusAi('ingat');
  await hapusAi('brankasDipindah');
  brankasSesi.brankas = null;
  brankasSesi.kunciLamaMungkin = false;
  kunciSesi();
  kabariBrankas();
}
