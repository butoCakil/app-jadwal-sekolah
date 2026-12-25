import { defineConfig, type Plugin } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { bacaTerbit } from './src/terbit/format';
import { bangunApi } from './src/api/bangun';
import { bangunPekanIni, JALUR_PEKAN_INI, tanggalWib } from './src/api/pekanIni';

const BERKAS_TERBIT = 'data/terbit/jadwal.json';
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

// base './' supaya jalan di GitHub Pages (subpath /app-jadwal-sekolah/) maupun lokal
export default defineConfig({
  base: './',
  define: { __BUILD_ID__: JSON.stringify(ID_BUILD) },
  plugins: [tailwindcss(), terbit()],
  test: { environment: 'node', include: ['test/**/*.test.ts'], testTimeout: 60_000 },
});
