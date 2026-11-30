// Blok pertemuan: jam-jam berurutan pada hari yang sama untuk beban yang sama (satu pertemuan 2-4 jam). Dipakai agar mengubah ruang
// satu jam otomatis berlaku untuk seluruh pertemuannya.

import type { Slot } from './tipe';

/** Slot yang satu pertemuan dengan `s`: beban dan hari sama, nomor jam bersambung tanpa celah (istirahat tidak memutus karena nomor jam KBM tetap berurutan). */
export function blokSlot(slots: Slot[], s: Slot): Slot[] {
  const sama = slots.filter((x) => x.bebanId === s.bebanId && x.hari === s.hari).sort((a, b) => a.jam - b.jam);
  const i = sama.findIndex((x) => x.id === s.id);
  if (i < 0) return [s];
  let a = i;
  while (a > 0 && sama[a - 1]!.jam === sama[a]!.jam - 1) a--;
  let b = i;
  while (b < sama.length - 1 && sama[b + 1]!.jam === sama[b]!.jam + 1) b++;
  return sama.slice(a, b + 1);
}
