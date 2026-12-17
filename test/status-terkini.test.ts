import { describe, expect, it } from 'vitest';
import { stabil } from '../src/ui/pratinjau';

describe('status "Terkini" (data sama dengan sinkron terakhir)', () => {
  it('serial stabil tidak peduli urutan kunci dan mengabaikan undefined', () => {
    expect(stabil({ b: 1, a: [{ y: 2, x: 1 }], c: undefined })).toBe(stabil({ a: [{ x: 1, y: 2 }], b: 1 }));
    expect(stabil({ a: 1 })).not.toBe(stabil({ a: 2 }));
  });
});
