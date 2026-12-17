import type { Guru, Proyek, Rombel } from './tipe';

/** Peran wali satu guru: rombel yang diwalikan dan rombel tempat ia menjadi guru wali. */
export interface PeranWali {
  waliDi: Rombel[];
  guruWaliDi: Rombel[];
}

const kodeUrut = (a: Rombel, b: Rombel) => a.kode.localeCompare(b.kode, 'id', { numeric: true });

export function peranWali(p: Pick<Proyek, 'master'>, guruId: string): PeranWali {
  const r = p.master.rombel;
  return {
    waliDi: r.filter((x) => x.waliKelasId === guruId).sort(kodeUrut),
    guruWaliDi: r.filter((x) => x.guruWaliIds?.includes(guruId)).sort(kodeUrut),
  };
}

export function guruWaliRombel(p: Pick<Proyek, 'master'>, r: Rombel): Guru[] {
  return (r.guruWaliIds ?? []).map((id) => p.master.guru.find((g) => g.id === id)).filter((g): g is Guru => !!g);
}

export function waliKelasRombel(p: Pick<Proyek, 'master'>, r: Rombel): Guru | undefined {
  return r.waliKelasId ? p.master.guru.find((g) => g.id === r.waliKelasId) : undefined;
}

/** Peringatan lunak: satu guru menjadi wali kelas lebih dari satu rombel (diperbolehkan, tetapi biasanya tidak disengaja). */
export function waliKelasGanda(p: Pick<Proyek, 'master'>): Map<string, Rombel[]> {
  const m = new Map<string, Rombel[]>();
  for (const r of p.master.rombel) if (r.waliKelasId) m.set(r.waliKelasId, [...(m.get(r.waliKelasId) ?? []), r]);
  for (const [k, v] of [...m]) if (v.length < 2) m.delete(k);
  return m;
}
