// Ikon Feedback (form dan tombol di Panduan).

import type { JenisFeedback } from '../model/umpanBalik';

const svg = (isi: string, ukuran: number): string =>
  `<svg width="${ukuran}" height="${ukuran}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${isi}</svg>`;

export const IKON_FEEDBACK = svg('<path d="M4 5.5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>', 16);

const JENIS: Record<JenisFeedback, string> = {
  'Kritik & Saran': '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5.9 1.2.9 2V16h5.2v-.1c0-.8.3-1.5.9-2A6 6 0 0 0 12 3z"/>',
  Komentar: '<path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2.1-5.2A8.4 8.4 0 1 1 21 11.5z"/>',
  'Laporkan Masalah': '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
};

export const ikonJenis = (j: JenisFeedback): string => svg(JENIS[j], 22);
