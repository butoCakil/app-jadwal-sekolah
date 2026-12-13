// GitHub palsu di memori untuk uji: Contents API (GET raw, GET daftar folder, PUT dengan sha) dengan sha blob git asli,
// plus gangguan jaringan yang bisa diatur (putus sebelum/sesudah server menyimpan, jawaban 5xx, macet sampai batas waktu).
import { dariBase64Utf8, shaBlobGit } from '../../src/terbit/github';

export type Gangguan =
  | 'putus' // fetch gagal sebelum sampai server (TypeError: Failed to fetch)
  | 'putusSetelahSimpan' // PUT sampai dan tersimpan, tetapi jawabannya hilang
  | 'macet' // tidak pernah menjawab; hanya berhenti bila dibatalkan (AbortSignal)
  | 503;

export function githubPalsu(berkasAwal: Record<string, string> = {}) {
  const berkas = new Map(Object.entries(berkasAwal));
  const catatan: string[] = [];
  /** gangguan untuk permintaan berikutnya, diambil satu per satu (undefined = normal) */
  const antre: (Gangguan | undefined)[] = [];
  let tulis = 0;
  let tabrakanSekali = false;

  const jawab = (status: number, badan: unknown) => new Response(JSON.stringify(badan), { status });
  const jalur = (url: string) => decodeURIComponent(new URL(url).pathname.replace(/^\/repos\/[^/]+\/[^/]+\/contents\/?/, ''));

  const f = (async (masukan: RequestInfo | URL, init?: RequestInit) => {
    const url = String(masukan);
    const metode = init?.method ?? 'GET';
    const p = jalur(url);
    catatan.push(`${metode} ${p}`);
    const g = antre.shift();
    if (g === 'putus') throw new TypeError('Failed to fetch');
    if (g === 'macet') {
      return new Promise<Response>((_, tolak) => {
        init?.signal?.addEventListener('abort', () => tolak(new DOMException('The operation was aborted.', 'AbortError')));
      });
    }
    if (g === 503) return jawab(503, { message: 'Service Unavailable' });
    if (metode === 'GET') {
      if (berkas.has(p)) {
        const accept = new Headers(init?.headers).get('Accept') ?? '';
        if (!/raw/.test(accept)) throw new Error('uji: berkas harus dibaca lewat media type raw');
        return new Response(berkas.get(p)!, { status: 200 });
      }
      const awalan = p ? `${p}/` : '';
      const isi = [...berkas.keys()].filter((k) => k.startsWith(awalan) && !k.slice(awalan.length).includes('/'));
      if (!isi.length) return jawab(404, { message: 'Not Found' });
      return jawab(200, await Promise.all(isi.map(async (k) => ({ name: k.slice(awalan.length), path: k, type: 'file', sha: await shaBlobGit(berkas.get(k)!) }))));
    }
    const b = JSON.parse(String(init?.body)) as { content: string; sha?: string };
    if (tabrakanSekali) {
      tabrakanSekali = false;
      return jawab(409, { message: 'conflict' });
    }
    const ada = berkas.get(p);
    if (ada !== undefined && b.sha !== (await shaBlobGit(ada))) return jawab(409, { message: 'sha mismatch' });
    if (ada === undefined && b.sha) return jawab(422, { message: 'sha not expected' });
    const baru = dariBase64Utf8(b.content);
    berkas.set(p, baru);
    tulis++;
    if (g === 'putusSetelahSimpan') throw new TypeError('Failed to fetch');
    return jawab(ada === undefined ? 201 : 200, { content: { sha: await shaBlobGit(baru) }, commit: { sha: `c${tulis}`, html_url: `https://github.test/commit/c${tulis}` } });
  }) as unknown as typeof fetch;

  return {
    f,
    catatan,
    isi: (p: string) => berkas.get(p),
    ubahDiLuar: (p: string, x: string) => berkas.set(p, x),
    ganggu: (...g: (Gangguan | undefined)[]) => antre.push(...g),
    tabrakan: () => (tabrakanSekali = true),
    get tulis() {
      return tulis;
    },
  };
}
