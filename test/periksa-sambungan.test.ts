import { afterEach, describe, expect, it, vi } from 'vitest';
import { bacaDariRepo, periksaSambungan, setelJaringan } from '../src/terbit/github';

afterEach(() => vi.unstubAllGlobals());

describe('periksa sambungan setelah semua percobaan putus', () => {
  it('melaporkan tiap alamat dan tidak mengirim token', async () => {
    const kepalaTerkirim: string[] = [];
    const ambil = (async (url: RequestInfo | URL, init?: RequestInit) => {
      kepalaTerkirim.push(JSON.stringify(init?.headers ?? {}));
      if (String(url).startsWith('https://api.github.com')) throw new TypeError('Failed to fetch');
      return new Response('ok', { status: 200 });
    }) as typeof fetch;
    const baris = await periksaSambungan(ambil, 'https://contoh.test');
    expect(baris).toHaveLength(5);
    expect(baris.filter((b) => b.includes('GAGAL'))).toHaveLength(3);
    expect(baris.at(-1)).toContain('tersambung (HTTP 200)');
    expect(kepalaTerkirim.join()).not.toContain('Authorization');
  });

  it('hasilnya masuk ke Detail teknis', async () => {
    vi.stubGlobal('location', { origin: 'https://contoh.test', host: 'contoh.test' });
    const jeda = setelJaringan.jedaUlangMs;
    setelJaringan.jedaUlangMs = [0];
    const ambil = (async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof fetch;
    const h = await bacaDariRepo({ token: 'rahasia' }, ambil);
    setelJaringan.jedaUlangMs = jeda;
    expect(h.ok).toBe(false);
    if (h.ok) return;
    expect(h.teknis).toContain('Periksa situs aplikasi ini: GAGAL');
    expect(h.teknis).not.toContain('rahasia');
  });

  it('menunjukkan cara memberi izin bila Jaringan lokal ditolak', async () => {
    vi.stubGlobal('location', { origin: 'https://contoh.test', host: 'contoh.test' });
    const jeda = setelJaringan.jedaUlangMs;
    setelJaringan.jedaUlangMs = [0];
    const ambil = (async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof fetch;
    for (const [state, ada] of [['denied', true], ['granted', false]] as const) {
      vi.stubGlobal('navigator', { onLine: true, permissions: { query: async () => ({ state }) } });
      const h = await bacaDariRepo({}, ambil);
      expect(!h.ok && h.galat.includes('Jaringan lokal')).toBe(ada);
    }
    setelJaringan.jedaUlangMs = jeda;
  });
});
