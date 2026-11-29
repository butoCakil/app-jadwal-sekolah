import { describe, expect, it } from 'vitest';
import { batasi, geserSebesar, KALI_MAKS, persenZoom, skalaPas, tampilanPas, zoomDi, type Ukuran } from '../src/publik/zoomGeser';

const u: Ukuran = { vw: 400, vh: 800, iw: 2400, ih: 1359 };

describe('zoom dan geser gambar', () => {
  it('pas layar: gambar utuh dan di tengah bingkai', () => {
    const t = tampilanPas(u);
    expect(t.s).toBeCloseTo(400 / 2400, 6);
    expect(t.x).toBeCloseTo(0, 6);
    expect(t.y).toBeCloseTo((800 - 1359 * t.s) / 2, 6);
    expect(persenZoom(t, u)).toBe(100);
  });

  it('tidak bisa diperkecil melewati pas layar dan dibatasi perbesaran maksimum', () => {
    const t0 = tampilanPas(u);
    expect(zoomDi(t0, 0.1, 200, 400, u).s).toBeCloseTo(t0.s, 6);
    expect(zoomDi(t0, 1000, 200, 400, u).s).toBeCloseTo(Math.max(skalaPas(u) * KALI_MAKS, 1), 6);
  });

  it('zoom menjaga titik di bawah jari/tetikus tetap pada titik gambar yang sama', () => {
    const t0 = tampilanPas(u);
    const cx = 200;
    const cy = 400;
    const gx = (cx - t0.x) / t0.s;
    const gy = (cy - t0.y) / t0.s;
    const t1 = zoomDi(t0, 4, cx, cy, u);
    expect((cx - t1.x) / t1.s).toBeCloseTo(gx, 4);
    expect((cy - t1.y) / t1.s).toBeCloseTo(gy, 4);
  });

  it('geser dibatasi: gambar tidak keluar dari bingkai ke segala arah', () => {
    const besar = zoomDi(tampilanPas(u), 4, 200, 400, u);
    const kiri = geserSebesar(besar, -1e6, -1e6, u);
    expect(kiri.x).toBeCloseTo(u.vw - u.iw * besar.s, 6);
    expect(kiri.y).toBeLessThanOrEqual(0);
    const kanan = geserSebesar(besar, 1e6, 1e6, u);
    expect(kanan.x).toBe(0);
    expect(kanan.y).toBe(0);
  });

  it('gambar yang lebih kecil dari bingkai pada satu sumbu tetap di tengah sumbu itu', () => {
    const t = batasi({ s: tampilanPas(u).s * 2, x: 500, y: -500 }, u);
    // lebar gambar 2x pas = 800 > 400: tidak di tengah; tinggi 1359*s = 2*(1359/6)=453 < 800: di tengah
    expect(t.y).toBeCloseTo((800 - 1359 * t.s) / 2, 6);
    expect(t.x).toBe(0);
  });

  it('bingkai lebih lebar dari gambar (layar landscape) tetap muat dan terpusat', () => {
    const w: Ukuran = { vw: 1600, vh: 700, iw: 2400, ih: 1359 };
    const t = tampilanPas(w);
    expect(t.s).toBeCloseTo(700 / 1359, 6);
    expect(t.x).toBeGreaterThan(0);
    expect(t.y).toBeCloseTo(0, 6);
  });
});
