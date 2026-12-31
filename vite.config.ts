import { defineConfig, type Plugin } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { bacaTerbit } from './src/terbit/format';
import { bangunApi } from './src/api/bangun';
import { bangunPekanIni, JALUR_PEKAN_INI, tanggalWib } from './src/api/pekanIni';

/** Nomor versi aplikasi (kaki halaman publik); satu-satunya sumber: package.json. */
const VERSI = (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }).version;
const BERKAS_TERBIT = 'data/terbit/jadwal.json';
/** Berkas unggahan admin (denah): disalin ke `berkas/` di situs. */
const FOLDER_BERKAS = 'data/terbit/berkas';
const NAMA_BERKAS = /^[a-z0-9-]+\.(jpg|png|pdf)$/;
/**
 * Penanda versi build; halaman memeriksanya terhadap `versi.json` terbaru agar tidak terjebak cache lama.
 * Di GitHub Actions dipakai id commit, supaya bangun ulang harian (untuk api/pekan-ini.json) tidak memaksa halaman memuat ulang.
 */
const ID_BUILD = process.env.GITHUB_SHA?.slice(0, 12) ?? Date.now().toString(36);

/** Menyajikan data terbit sebagai `terbit/jadwal.json` (dev dan hasil build), yang dibaca halaman publik, dan membangun API `api/v1/` saat build. */
function terbit(): Plugin {
  return {
    name: 'terbit',
    configureServer(server) {
      server.middlewares.use('/berkas', (q, r, lanjut) => {
        const nama = (q.url ?? '').split('?')[0]!.replace(/^\//, '');
        if (!NAMA_BERKAS.test(nama) || !existsSync(`${FOLDER_BERKAS}/${nama}`)) return lanjut();
        r.setHeader('content-type', nama.endsWith('.pdf') ? 'application/pdf' : nama.endsWith('.png') ? 'image/png' : 'image/jpeg');
        r.end(readFileSync(`${FOLDER_BERKAS}/${nama}`));
      });
      server.middlewares.use('/terbit/jadwal.json', (_q, r) => {
        if (!existsSync(BERKAS_TERBIT)) {
          r.statusCode = 404;
          r.end();
          return;
        }
        r.setHeader('content-type', 'application/json');
        r.end(readFileSync(BERKAS_TERBIT));
      });
    },
    generateBundle() {
      if (existsSync(FOLDER_BERKAS))
        for (const nama of readdirSync(FOLDER_BERKAS).filter((n) => NAMA_BERKAS.test(n))) this.emitFile({ type: 'asset', fileName: `berkas/${nama}`, source: readFileSync(`${FOLDER_BERKAS}/${nama}`) });
      this.emitFile({ type: 'asset', fileName: 'versi.json', source: JSON.stringify({ id: ID_BUILD }) });
      if (!existsSync(BERKAS_TERBIT)) return;
      const teks = readFileSync(BERKAS_TERBIT, 'utf8');
      this.emitFile({ type: 'asset', fileName: 'terbit/jadwal.json', source: teks });
      // API baca-saja /api/v1 (docs/API.md): dihitung dari data terbit yang sama, jadi tiap Terapkan ikut memperbaruinya
      const t = bacaTerbit(teks);
      if (!t.ok) throw new Error(`Data terbit tidak terbaca: ${t.galat}`);
      const idTerbit = createHash('sha256').update(teks).digest('hex').slice(0, 12);
      for (const [jalur, isi] of bangunApi(t.terbit, idTerbit)) this.emitFile({ type: 'asset', fileName: jalur, source: JSON.stringify(isi) });
      // satu link "pekan ini": bergantung tanggal, jadi situs juga dibangun ulang terjadwal (.github/workflows/pages.yml)
      this.emitFile({ type: 'asset', fileName: JALUR_PEKAN_INI, source: JSON.stringify(bangunPekanIni(t.terbit, idTerbit, tanggalWib(new Date()), new Date())) });
    },
  };
}

/**
 * Content-Security-Policy untuk aplikasi (hanya hasil build; mode dev Vite butuh skrip sisipan). GitHub Pages tidak bisa mengirim
 * header, jadi dipasang sebagai meta. Layanan luar baru (fetch, gambar, skrip) harus ditambahkan di sini.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://raw.githubusercontent.com",
  "font-src 'self' data:",
  "connect-src 'self' data: blob: https://api.github.com https://raw.githubusercontent.com https://generativelanguage.googleapis.com https://script.google.com https://script.googleusercontent.com",
  "worker-src 'self' blob:",
  "frame-src 'self' blob:",
  "manifest-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

function csp(): Plugin {
  return {
    name: 'csp',
    apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
  };
}

// base './' supaya jalan di GitHub Pages (subpath /app-jadwal-sekolah/) maupun lokal
export default defineConfig({
  base: './',
  define: { __BUILD_ID__: JSON.stringify(ID_BUILD), __VERSI__: JSON.stringify(VERSI) },
  plugins: [tailwindcss(), terbit(), csp()],
  test: { environment: 'node', include: ['test/**/*.test.ts'], testTimeout: 60_000 },
});
