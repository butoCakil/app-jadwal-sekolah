import { describe, expect, it } from 'vitest';
import { ukuranTampak } from '../src/publik/papanKetik';

describe('papan ketik HP', () => {
  it('tanpa papan ketik tidak ada geseran', () => {
    expect(ukuranTampak(800, { height: 800, offsetTop: 0 })).toEqual({ geser: 0, tinggi: 800, papan: 0 });
  });
  it('papan ketik mengurangi area terlihat dari bawah, juga bila halaman ikut tergulir', () => {
    expect(ukuranTampak(800, { height: 480, offsetTop: 0 })).toEqual({ geser: 0, tinggi: 480, papan: 320 });
    expect(ukuranTampak(800, { height: 480, offsetTop: 100 })).toEqual({ geser: 100, tinggi: 480, papan: 220 });
  });
});
