import { describe, expect, it } from 'vitest';
import { bukaDlgKegiatan, klikKalender } from '../src/ui/kalenderTab';
import { proyekSekolah } from '../src/model/sekolahData';
import type { Konteks } from '../src/ui/konteks';

// Agenda kalender akademik (mis. Remedial) yang diubah menjadi kegiatan harus punya versi jadwal sendiri;
// tanpa itu Terapkan hasil penyusunan ditolak dengan "Hari itu di luar kegiatan ini".
describe('agenda dijadikan kegiatan', () => {
  it('menyimpan agenda tanpa centang agenda membuat versi jadwal sendiri', () => {
    const p = structuredClone(proyekSekolah('tahun'));
    const a = p.kalender.find((g) => g.agenda && g.jenis === 'lain' && !g.versiId);
    expect(a).toBeTruthy();
    const id = (a as { id: string }).id;
    const jumlahVersi = p.versi.length;
    const k = { p, ui: { dlg: null, fokus: 'auto', tanggal: '', kalTanggal: '', kalBulan: '', tab: 'kalender' }, ubah: (f: (x: typeof p) => void) => f(p), gambar: () => undefined, lapor: () => undefined } as unknown as Konteks;
    bukaDlgKegiatan(k, { id });
    (k.ui.dlg as { agenda: boolean }).agenda = false;
    const el = { dataset: { aksi: 'dkSimpan' } } as unknown as HTMLElement;
    klikKalender(k, el);
    const g = p.kalender.find((x) => x.id === id);
    expect(g?.agenda).toBeUndefined();
    expect(g?.versiId).toBeTruthy();
    expect((g?.rombelTerdampak ?? []).length).toBeGreaterThan(0);
    for (const id2 of g?.rombelTerdampak ?? []) expect(g?.rombelTidakAktif).not.toContain(id2);
    expect(p.versi.length).toBe(jumlahVersi + 1);
    expect(p.versi.find((v) => v.id === g?.versiId)?.slots).toEqual([]);
  });
});
