// Menyimpan berkas terbit ke repo lewat GitHub REST API (Contents). Token fine-grained milik admin, hanya di memori saat dipakai.

export interface TargetRepo {
  pemilik: string;
  repo: string;
  cabang: string;
  berkas: string;
}

export const TARGET_BAWAAN: TargetRepo = { pemilik: 'butoCakil', repo: 'app-jadwal-sekolah', cabang: 'main', berkas: 'data/terbit/jadwal.json' };

export type KodeGalat = 'token' | 'izin' | 'tidakAda' | 'bentrok' | 'batas' | 'jaringan' | 'lain';

/** Kegagalan yang bisa ditampilkan langsung ke admin. `teknis` = jejak percobaan dan keadaan jaringan, untuk dilaporkan (tanpa token). */
export type Gagal = { ok: false; kode: KodeGalat; galat: string; teknis?: string };

export type HasilTerapkan =
  | { ok: true; status: 'dibuat' | 'diperbarui' | 'tanpaPerubahan'; urlCommit?: string; shaCommit?: string }
  | Gagal;

const enc = new TextEncoder();

/** Base64 untuk teks UTF-8 (btoa saja gagal pada karakter di luar Latin-1). */
export function keBase64Utf8(teks: string): string {
  return keBase64(enc.encode(teks));
}

export function keBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Kebalikan keBase64Utf8; GitHub menyisipkan baris baru di dalam base64. */
export function dariBase64Utf8(b64: string): string {
  const t = atob(b64.replace(/\s/g, ''));
  const u = new Uint8Array(t.length);
  for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i);
  return new TextDecoder().decode(u);
}

/** SHA git sebuah berkas (blob): SHA-1 dari "blob <panjang>\0<isi>". Dipakai untuk mengenali isi yang tidak berubah tanpa mengunduhnya. */
export async function shaBlobGit(teks: string): Promise<string> {
  return shaBlobBita(enc.encode(teks));
}

/** Sama dengan shaBlobGit, dari bita mentah (persis seperti yang dikirim GitHub). */
export async function shaBlobBita(isi: Uint8Array): Promise<string> {
  const kepala = enc.encode(`blob ${isi.length}\0`);
  const semua = new Uint8Array(kepala.length + isi.length);
  semua.set(kepala, 0);
  semua.set(isi, kepala.length);
  const h = new Uint8Array(await crypto.subtle.digest('SHA-1', semua));
  return [...h].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export const alamat = (t: TargetRepo): string => `https://api.github.com/repos/${encodeURIComponent(t.pemilik)}/${encodeURIComponent(t.repo)}/contents/${t.berkas.split('/').map(encodeURIComponent).join('/')}`;

export const kepala = (token: string): Record<string, string> => ({ Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' });

// ------------------------------------------------------------------ jaringan yang tahan sinyal tersendat
//
// Semua permintaan ke GitHub lewat `minta`: ada batas waktu (AbortController), badan jawaban dibaca utuh di dalam batas
// waktu yang sama (jawaban yang terpotong di tengah ikut dianggap putus), dan permintaan baca diulang otomatis dengan jeda.
// Permintaan tulis (PUT) tidak diulang membabi buta: setelah putus, isi repo diperiksa dulu (lihat `kirimBerkas`).

/** Setelan jaringan; bisa diubah oleh uji (jeda 0). */
export const setelJaringan = { batasBacaMs: 45_000, batasTulisMs: 120_000, cobaBaca: 3, jedaUlangMs: [1_500, 4_000] as number[] };

let pengabar: ((teks: string) => void) | undefined;
/** UI mendaftarkan fungsi untuk menampilkan tahap yang sedang berjalan (mis. "mencoba lagi 2 dari 3"). */
export function aturKabarGitHub(f: ((teks: string) => void) | undefined): void {
  pengabar = f;
}
const kabar = (teks: string): void => {
  try {
    pengabar?.(teks);
  } catch {
    /* tampilan gagal tidak boleh menggagalkan pengiriman */
  }
};

type JenisPutus = 'waktuHabis' | 'putus' | 'luring';

class GalatSambungan extends Error {
  /** true bila tanda-tandanya Chrome memblokir lewat izin "Jaringan lokal" */
  izinLokal = false;
  constructor(readonly jenis: JenisPutus, readonly percobaan: number, readonly batasMs: number) {
    super(jenis);
  }
}

interface Jawaban {
  status: number;
  ok: boolean;
  bita: Uint8Array;
}

/** Catatan teknis satu operasi (baca/kirim). Tidak pernah memuat token. */
class Jejak {
  readonly baris: string[] = [];
  sudahDiperiksa = false;
  izinLokal = false;
  private readonly mulai = Date.now();
  tambah(s: string): void {
    this.baris.push(`[+${((Date.now() - this.mulai) / 1000).toFixed(1)} dtk] ${s}`);
  }
  teks(): string {
    return [...this.baris, lingkungan()].join('\n');
  }
}

const luring = (): boolean => (globalThis.navigator as { onLine?: boolean } | undefined)?.onLine === false;

/** Keadaan jaringan menurut peramban (Network Information API; tersedia di Chrome Android). */
function lingkungan(): string {
  const n = globalThis.navigator as (Navigator & { connection?: { type?: string; effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean } }) | undefined;
  const c = n?.connection;
  const jar = c ? `jenis=${c.type ?? '?'}, efektif=${c.effectiveType ?? '?'}, downlink=${c.downlink ?? '?'} Mbps, rtt=${c.rtt ?? '?'} ms${c.saveData ? ', hemat data AKTIF' : ''}` : 'tidak dilaporkan peramban';
  const host = (globalThis as { location?: { host?: string } }).location?.host ?? '-';
  return `Keadaan: daring=${n?.onLine ?? '?'}; jaringan: ${jar}; alamat=${host}; waktu=${new Date().toISOString()}\nPeramban: ${n?.userAgent ?? '?'}`;
}

/**
 * Peramban hanya memberi "Failed to fetch" tanpa sebab. Setelah semua percobaan putus, beberapa alamat dicoba sekali
 * (tanpa token) supaya Detail teknis menunjukkan bagian mana yang tidak bisa dihubungi.
 */
export async function periksaSambungan(ambil: typeof fetch, asal: string, batasMs = 8_000): Promise<string[]> {
  const unik = `u=${Date.now()}`;
  const sasaran: [string, string, RequestInit][] = [
    ['api.github.com biasa', `https://api.github.com/rate_limit?${unik}`, {}],
    ['api.github.com dengan header aplikasi (preflight)', `https://api.github.com/rate_limit?h&${unik}`, { headers: kepalaBaca('') }],
    ['api.github.com tanpa CORS', `https://api.github.com/rate_limit?n&${unik}`, { mode: 'no-cors' }],
    ['raw.githubusercontent.com', `https://raw.githubusercontent.com/${TARGET_BAWAAN.pemilik}/${TARGET_BAWAAN.repo}/${TARGET_BAWAAN.cabang}/README.md?${unik}`, {}],
    ['situs aplikasi ini', `${asal}/api/v1/meta.json?${unik}`, {}],
  ];
  return Promise.all(
    sasaran.map(async ([nama, url, init]) => {
      const ac = new AbortController();
      const pewaktu = setTimeout(() => ac.abort(), batasMs);
      const t0 = Date.now();
      try {
        const r = await ambil(url, { ...init, cache: 'no-store', signal: ac.signal });
        return `Periksa ${nama}: tersambung${r.type === 'opaque' ? '' : ` (HTTP ${r.status})`}, ${Date.now() - t0} ms`;
      } catch (e) {
        return `Periksa ${nama}: GAGAL (${namaGalat(e)}), ${Date.now() - t0} ms`;
      } finally {
        clearTimeout(pewaktu);
      }
    }),
  );
}

/**
 * Sebagian jaringan seluler memberi GitHub alamat yang oleh Chrome dianggap "jaringan lokal" (DNS64 berawalan fd00),
 * sehingga permintaan dari situs ini ditolak selama izin Jaringan lokal belum diberikan.
 */
async function izinJaringanLokal(): Promise<string> {
  try {
    const p = (globalThis.navigator as Navigator | undefined)?.permissions;
    return p ? (await p.query({ name: 'local-network' as PermissionName })).state : '';
  } catch {
    return ''; // peramban tanpa izin ini
  }
}

export const PETUNJUK_IZIN =
  ' Kemungkinan Chrome memblokirnya: ketuk ikon di kiri alamat situs, pilih Izin, nyalakan Jaringan lokal, muat ulang halaman, lalu coba lagi.';

const namaGalat = (e: unknown): string => (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).slice(0, 200);
const tunda = (ms: number): Promise<void> => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());
const STATUS_ULANG = new Set([500, 502, 503, 504]);
const kB = (n: number): string => `${Math.max(1, Math.round(n / 1024)).toLocaleString('id-ID')} kB`;

async function minta(ambil: typeof fetch, url: string, init: RequestInit, o: { batasMs: number; coba: number; label: string; jejak: Jejak; nomorAwal?: number }): Promise<Jawaban> {
  let akhir = new GalatSambungan('putus', 0, o.batasMs);
  for (let i = 1; i <= o.coba; i++) {
    if (i > 1) {
      kabar(`${o.label}: gagal, mencoba lagi (${i} dari ${o.coba})…`);
      await tunda(setelJaringan.jedaUlangMs[i - 2] ?? setelJaringan.jedaUlangMs.at(-1) ?? 0);
    }
    if (luring()) {
      o.jejak.tambah(`${o.label} #${i}: perangkat luring (navigator.onLine=false)`);
      throw new GalatSambungan('luring', i, o.batasMs);
    }
    const ac = new AbortController();
    let habis = false;
    const pewaktu = setTimeout(() => {
      habis = true;
      ac.abort();
    }, o.batasMs);
    const t0 = Date.now();
    const no = (o.nomorAwal ?? 1) + i - 1;
    try {
      const r = await ambil(url, { ...init, signal: ac.signal });
      const bita = new Uint8Array(await r.arrayBuffer());
      o.jejak.tambah(`${o.label} #${no}: HTTP ${r.status}, ${bita.length.toLocaleString('id-ID')} bita, ${Date.now() - t0} ms`);
      if (i < o.coba && STATUS_ULANG.has(r.status)) continue;
      return { status: r.status, ok: r.ok, bita };
    } catch (e) {
      const jenis: JenisPutus = habis ? 'waktuHabis' : luring() ? 'luring' : 'putus';
      o.jejak.tambah(`${o.label} #${no}: ${jenis === 'waktuHabis' ? `tidak selesai dalam ${o.batasMs / 1000} dtk` : jenis} (${namaGalat(e)}) setelah ${Date.now() - t0} ms`);
      akhir = new GalatSambungan(jenis, i, o.batasMs);
      if (jenis === 'luring') break;
    } finally {
      clearTimeout(pewaktu);
    }
  }
  const asal = (globalThis as { location?: { origin?: string } }).location?.origin;
  if (akhir.jenis === 'putus' && asal && !o.jejak.sudahDiperiksa) {
    o.jejak.sudahDiperiksa = true;
    kabar('Memeriksa sambungan…');
    const hasil = await periksaSambungan(ambil, asal);
    for (const b of hasil) o.jejak.tambah(b);
    const izin = await izinJaringanLokal();
    if (izin) o.jejak.tambah(`Izin Jaringan lokal: ${izin}`);
    const gagal = (nama: string) => hasil.some((b) => b.startsWith(`Periksa ${nama}: GAGAL`));
    // ditolak, atau belum diizinkan padahal hanya GitHub yang tidak terjangkau
    o.jejak.izinLokal = izin === 'denied' || (izin === 'prompt' && gagal('api.github.com tanpa CORS') && !gagal('situs aplikasi ini'));
  }
  akhir.izinLokal = o.jejak.izinLokal;
  throw akhir;
}

const teksDari = (b: Uint8Array): string => new TextDecoder().decode(b);
function jsonDari(b: Uint8Array): unknown {
  try {
    return JSON.parse(teksDari(b));
  } catch {
    return undefined;
  }
}
const pesanDari = (b: Uint8Array): string => {
  const j = jsonDari(b) as { message?: unknown } | undefined;
  return typeof j?.message === 'string' ? j.message : '';
};

const SARAN = ' Tekan Coba lagi. Bila terus gagal, buka "Detail teknis" di bawah pesan ini, salin, lalu kirimkan ke pengelola aplikasi.';

function pesanPutus(g: GalatSambungan, apa: string): string {
  if (g.jenis === 'luring') return 'Perangkat sedang tidak tersambung ke internet. Nyalakan data seluler atau WiFi, lalu tekan Coba lagi.';
  const kali = g.percobaan > 1 ? ` (sudah dicoba ${g.percobaan} kali)` : '';
  if (g.jenis === 'waktuHabis') return `GitHub tidak selesai menjawab dalam ${g.batasMs / 1000} detik saat ${apa}${kali}. Sinyal kemungkinan tersendat.${SARAN}`;
  return `Sambungan ke GitHub terputus saat ${apa}${kali}.${g.izinLokal ? PETUNJUK_IZIN : ''}${SARAN}`;
}

const gagalPutus = (g: unknown, apa: string, jejak: Jejak): Gagal => {
  if (!(g instanceof GalatSambungan)) jejak.tambah(`galat tak terduga: ${namaGalat(g)}`);
  const galat = g instanceof GalatSambungan ? pesanPutus(g, apa) : `Terjadi galat tak terduga saat ${apa}.${SARAN}`;
  return { ok: false, kode: 'jaringan', galat, teknis: jejak.teks() };
};

export function petakanGalat(status: number, pesan: string, tahap: 'baca' | 'tulis'): { kode: KodeGalat; galat: string } {
  if (status === 401) return { kode: 'token', galat: 'Token ditolak GitHub (salah, kedaluwarsa, atau dicabut). Buat token baru lalu simpan di brankas.' };
  if (status === 403 && /rate limit/i.test(pesan)) return { kode: 'batas', galat: 'Batas permintaan GitHub tercapai. Coba lagi beberapa menit lagi.' };
  if (status === 403) return { kode: 'izin', galat: 'Token tidak punya izin menulis. Token fine-grained harus punya Contents: Read and write untuk repo ini.' };
  if (status === 404) return { kode: 'tidakAda', galat: 'Repo atau cabang tidak ditemukan, atau token tidak punya akses ke repo ini (GitHub menjawab 404 pada kedua kasus).' };
  if (status === 409 || status === 422) return { kode: 'bentrok', galat: 'Berkas di repo berubah saat disimpan. Coba Terapkan sekali lagi.' };
  if (status >= 500) return { kode: 'lain', galat: `GitHub sedang gangguan (HTTP ${status}) saat ${tahap === 'baca' ? 'membaca' : 'menyimpan'} berkas. Coba lagi beberapa menit lagi; status GitHub bisa dilihat di githubstatus.com.` };
  return { kode: 'lain', galat: `GitHub menjawab ${status} saat ${tahap === 'baca' ? 'membaca' : 'menyimpan'} berkas${pesan ? `: ${pesan}` : ''}.` };
}

const gagalHttp = (r: Jawaban, tahap: 'baca' | 'tulis', jejak: Jejak): Gagal => {
  const pesan = pesanDari(r.bita);
  jejak.tambah(`jawaban GitHub: ${pesan || '(tanpa pesan)'}`);
  return { ok: false, ...petakanGalat(r.status, pesan, tahap), teknis: jejak.teks() };
};

const kepalaBaca = (token: string): Record<string, string> => (token ? kepala(token) : { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' });

type HasilMentah = { ok: true; ada: false } | { ok: true; ada: true; bita: Uint8Array; sha: string } | Gagal;

/**
 * Membaca isi berkas dalam bentuk mentah (media type raw), bukan JSON base64: unduhan ±25% lebih kecil, tanpa batas 1 MB API JSON,
 * dan sha blob dihitung sendiri dari bita yang diterima (sama persis dengan sha di GitHub).
 */
async function bacaMentah(ambil: typeof fetch, target: TargetRepo, token: string, jejak: Jejak): Promise<HasilMentah> {
  const url = `${alamat(target)}?ref=${encodeURIComponent(target.cabang)}`;
  kabar(`Membaca ${target.berkas} dari GitHub…`);
  try {
    const r = await minta(ambil, url, { headers: { ...kepalaBaca(token), Accept: 'application/vnd.github.raw+json' }, cache: 'no-store' }, { batasMs: setelJaringan.batasBacaMs, coba: setelJaringan.cobaBaca, label: `Baca ${target.berkas}`, jejak });
    if (r.status === 404) return { ok: true, ada: false };
    if (!r.ok) return gagalHttp(r, 'baca', jejak);
    return { ok: true, ada: true, bita: r.bita, sha: await shaBlobBita(r.bita) };
  } catch (e) {
    return gagalPutus(e, 'membaca berkas', jejak);
  }
}

/** sha berkas saat ini lewat daftar isi folder (jawaban kecil, beberapa kB). null = berkas tidak ada. */
async function shaSekarang(ambil: typeof fetch, target: TargetRepo, token: string, jejak: Jejak): Promise<{ ok: true; sha: string | null } | Gagal> {
  const bagian = target.berkas.split('/');
  const nama = bagian.pop() ?? '';
  const url = `https://api.github.com/repos/${encodeURIComponent(target.pemilik)}/${encodeURIComponent(target.repo)}/contents/${bagian.map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(target.cabang)}`;
  try {
    const r = await minta(ambil, url, { headers: kepalaBaca(token), cache: 'no-store' }, { batasMs: setelJaringan.batasBacaMs, coba: setelJaringan.cobaBaca, label: 'Periksa isi repo', jejak });
    if (r.status === 404) return { ok: true, sha: null };
    if (!r.ok) return gagalHttp(r, 'baca', jejak);
    const daftar = jsonDari(r.bita);
    if (!Array.isArray(daftar)) return { ok: false, kode: 'lain', galat: 'Jawaban GitHub saat memeriksa isi repo tidak terbaca.', teknis: jejak.teks() };
    const b = (daftar as { name?: unknown; sha?: unknown }[]).find((x) => x.name === nama);
    return { ok: true, sha: typeof b?.sha === 'string' ? b.sha : null };
  } catch (e) {
    return gagalPutus(e, 'memeriksa isi repo', jejak);
  }
}

type HasilKirimBerkas = { ok: true; dibuat: boolean; sha: string; urlCommit?: string; shaCommit?: string } | Gagal;

/**
 * PUT berkas dengan sha yang diharapkan. Bila sambungan putus atau GitHub gangguan (5xx), hasilnya tidak diketahui; maka isi repo
 * diperiksa dulu: sha sudah sama dengan isi baru = berhasil; masih sha lama = belum tersimpan, dikirim ulang sekali; lainnya = bentrok.
 */
async function kirimBerkas(ambil: typeof fetch, o: { target: TargetRepo; token: string; isi: string | Uint8Array; pesan: string; shaDiharapkan?: string; jejak: Jejak }): Promise<HasilKirimBerkas> {
  const badan = JSON.stringify({ message: o.pesan, content: typeof o.isi === 'string' ? keBase64Utf8(o.isi) : keBase64(o.isi), branch: o.target.cabang, ...(o.shaDiharapkan ? { sha: o.shaDiharapkan } : {}) });
  const ukuran = kB(badan.length);
  const shaBaru = typeof o.isi === 'string' ? await shaBlobGit(o.isi) : await shaBlobBita(o.isi);
  const KALI = 2;
  let terakhir: unknown;
  for (let kali = 1; kali <= KALI; kali++) {
    kabar(kali === 1 ? `Mengirim ${o.target.berkas} (±${ukuran})…` : `Mengirim ulang ${o.target.berkas} (±${ukuran})…`);
    try {
      const r = await minta(ambil, alamat(o.target), { method: 'PUT', headers: { ...kepala(o.token), 'Content-Type': 'application/json' }, body: badan }, { batasMs: setelJaringan.batasTulisMs, coba: 1, label: `Kirim ±${ukuran}`, jejak: o.jejak, nomorAwal: kali });
      if (r.ok) {
        // status 2xx = commit sudah dibuat; jawaban yang tidak terbaca tidak mengubah itu
        const j = jsonDari(r.bita) as { content?: { sha?: unknown }; commit?: { sha?: unknown; html_url?: unknown } } | undefined;
        return {
          ok: true,
          dibuat: r.status === 201 || !o.shaDiharapkan,
          sha: typeof j?.content?.sha === 'string' ? j.content.sha : shaBaru,
          ...(typeof j?.commit?.html_url === 'string' ? { urlCommit: j.commit.html_url } : {}),
          ...(typeof j?.commit?.sha === 'string' ? { shaCommit: j.commit.sha } : {}),
        };
      }
      if (!STATUS_ULANG.has(r.status)) return gagalHttp(r, 'tulis', o.jejak);
      terakhir = r;
    } catch (e) {
      if (e instanceof GalatSambungan && e.jenis === 'luring') return gagalPutus(e, 'mengirim berkas', o.jejak);
      terakhir = e;
    }
    kabar('Sambungan terputus. Memeriksa apakah berkas sudah tersimpan di GitHub…');
    const s = await shaSekarang(ambil, o.target, o.token, o.jejak);
    if (!s.ok) return { ...s, galat: `Sambungan terputus saat mengirim berkas, dan isi repo tidak bisa diperiksa. Buka Sinkron atau Terapkan lagi setelah sinyal pulih; tidak ada data yang ditimpa tanpa pemeriksaan.${o.jejak.izinLokal ? PETUNJUK_IZIN : ''}${SARAN}` };
    o.jejak.tambah(`sha di repo: ${s.sha ?? '(tidak ada)'}; sha isi baru: ${shaBaru}; sha diharapkan: ${o.shaDiharapkan ?? '(berkas baru)'}`);
    if (s.sha === shaBaru) return { ok: true, dibuat: !o.shaDiharapkan, sha: shaBaru };
    if (s.sha !== (o.shaDiharapkan ?? null)) return { ok: false, ...petakanGalat(409, '', 'tulis'), teknis: o.jejak.teks() };
    // repo belum berubah: aman dikirim ulang
  }
  if (terakhir instanceof GalatSambungan) {
    const g = gagalPutus(terakhir, `mengirim berkas (±${ukuran})`, o.jejak);
    return { ...g, galat: `${g.galat.replace(SARAN, '')} Sudah diperiksa: berkas di GitHub belum berubah, jadi aman untuk dicoba lagi.${SARAN}` };
  }
  return gagalHttp(terakhir as Jawaban, 'tulis', o.jejak);
}

/**
 * Menyimpan `isi` sebagai `target.berkas`. Bila isinya sama dengan yang ada di repo, tidak membuat commit.
 * Galat dikembalikan sebagai hasil (bukan dilempar) dengan pesan yang bisa ditampilkan langsung ke admin.
 */
export async function terapkanKeRepo(opsi: { token: string; target?: TargetRepo; isi: string; pesan: string; samaDengan?: (isiLama: string) => boolean }, ambil: typeof fetch = fetch): Promise<HasilTerapkan> {
  const target = opsi.target ?? TARGET_BAWAAN;
  if (!opsi.token.trim()) return { ok: false, kode: 'token', galat: 'Token GitHub belum diisi.' };
  const jejak = new Jejak();
  try {
    const lama = await bacaMentah(ambil, target, opsi.token, jejak);
    if (!lama.ok) return lama;
    const shaLama = lama.ada ? lama.sha : undefined;
    if (lama.ada) {
      if (shaLama === (await shaBlobGit(opsi.isi))) return { ok: true, status: 'tanpaPerubahan' };
      // bila dianggap sama oleh pemanggil (mis. beda hanya di waktu penerapan), tidak perlu commit
      if (opsi.samaDengan) {
        try {
          if (opsi.samaDengan(teksDari(lama.bita))) return { ok: true, status: 'tanpaPerubahan' };
        } catch {
          /* isi lama tidak terbaca: lanjut menyimpan */
        }
      }
    }
    const w = await kirimBerkas(ambil, { target, token: opsi.token, isi: opsi.isi, pesan: opsi.pesan, ...(shaLama ? { shaDiharapkan: shaLama } : {}), jejak });
    if (!w.ok) return w;
    return { ok: true, status: shaLama ? 'diperbarui' : 'dibuat', ...(w.urlCommit ? { urlCommit: w.urlCommit } : {}), ...(w.shaCommit ? { shaCommit: w.shaCommit } : {}) };
  } catch (e) {
    return gagalPutus(e, 'menerapkan', jejak);
  } finally {
    kabar('');
  }
}

export const TARGET_ADMIN: TargetRepo = { ...TARGET_BAWAAN, berkas: 'data/admin/proyek.json' };

export type HasilBaca = { ok: true; ada: false } | { ok: true; ada: true; isi: string; sha: string } | Gagal;

/** Membaca satu berkas repo beserta sha-nya (sha dihitung dari bita mentah). Token opsional (repo publik). */
export async function bacaDariRepo(opsi: { token?: string; target?: TargetRepo }, ambil: typeof fetch = fetch): Promise<HasilBaca> {
  const jejak = new Jejak();
  try {
    const r = await bacaMentah(ambil, opsi.target ?? TARGET_ADMIN, opsi.token?.trim() ?? '', jejak);
    if (!r.ok || !r.ada) return r;
    return { ok: true, ada: true, isi: teksDari(r.bita), sha: r.sha };
  } finally {
    kabar('');
  }
}

export type HasilTulis = { ok: true; sha: string; urlCommit?: string } | Gagal;

/**
 * Menulis berkas dengan sha yang diharapkan (sha berkas pada saat dibaca). Bila repo sudah berubah sejak itu, GitHub menolak (409) dan
 * hasilnya `bentrok`, jadi data orang lain tidak pernah tertimpa diam-diam. `shaDiharapkan` kosong = berkas belum ada.
 */
export async function tulisKeRepo(opsi: { token: string; target?: TargetRepo; isi: string; pesan: string; shaDiharapkan?: string }, ambil: typeof fetch = fetch): Promise<HasilTulis> {
  const target = opsi.target ?? TARGET_ADMIN;
  if (!opsi.token.trim()) return { ok: false, kode: 'token', galat: 'Token GitHub belum diisi.' };
  const jejak = new Jejak();
  try {
    const w = await kirimBerkas(ambil, { target, token: opsi.token, isi: opsi.isi, pesan: opsi.pesan, ...(opsi.shaDiharapkan ? { shaDiharapkan: opsi.shaDiharapkan } : {}), jejak });
    if (!w.ok) return w;
    return { ok: true, sha: w.sha, ...(w.urlCommit ? { urlCommit: w.urlCommit } : {}) };
  } catch (e) {
    return gagalPutus(e, 'mengirim berkas', jejak);
  } finally {
    kabar('');
  }
}

/**
 * Mengunggah berkas biner yang namanya memuat sidik isinya (mis. denah). Bila berkas itu sudah ada dengan isi sama,
 * tidak membuat commit.
 */
export async function unggahKeRepo(opsi: { token: string; berkas: string; isi: Uint8Array; pesan: string }, ambil: typeof fetch = fetch): Promise<HasilTulis> {
  const target: TargetRepo = { ...TARGET_BAWAAN, berkas: opsi.berkas };
  if (!opsi.token.trim()) return { ok: false, kode: 'token', galat: 'Token GitHub belum diisi.' };
  const jejak = new Jejak();
  try {
    const ada = await shaSekarang(ambil, target, opsi.token, jejak);
    if (!ada.ok) return ada;
    const baru = await shaBlobBita(opsi.isi);
    if (ada.sha === baru) return { ok: true, sha: baru };
    const w = await kirimBerkas(ambil, { target, token: opsi.token, isi: opsi.isi, pesan: opsi.pesan, ...(ada.sha ? { shaDiharapkan: ada.sha } : {}), jejak });
    if (!w.ok) return w;
    return { ok: true, sha: w.sha, ...(w.urlCommit ? { urlCommit: w.urlCommit } : {}) };
  } catch (e) {
    return gagalPutus(e, 'mengunggah berkas', jejak);
  } finally {
    kabar('');
  }
}
