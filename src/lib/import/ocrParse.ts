import { parsePdfLines, reconstructLines, detectAmountColumns, type AmountColumns, type PdfTextItem } from './pdf';
import type { Transaction } from './types';

/** Mot reconnu par l'OCR, avec sa boîte englobante en pixels (origine en haut à gauche). */
export interface OcrWord {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Confiance 0-100 (indicatif). */
  confidence?: number;
}

const MINUS_RE = /[−–—‐‑]/g;

/** Mots OCR → items positionnés (y inversé : « plus haut » = y plus grand, comme pdf.js). */
export function ocrWordsToItems(words: OcrWord[]): PdfTextItem[] {
  const items: PdfTextItem[] = [];
  for (const w of words) {
    const str = w.text.replace(MINUS_RE, '-').replace(/^[_|¦]+|[_|¦]+$/g, '').trim();
    // Les traits de tableau lus comme « | » ne portent aucune information.
    if (str === '' || /^[|¦_\\/]+$/.test(str)) continue;
    items.push({ str, x: w.x0, y: -(w.y0 + w.y1) / 2, width: Math.max(0, w.x1 - w.x0) });
  }
  return items;
}

/** Tolérance verticale pour regrouper les mots d'une même ligne : la moitié de la hauteur médiane des mots. */
export function lineTolerance(words: OcrWord[]): number {
  const heights = words.map((w) => w.y1 - w.y0).filter((h) => h > 0).sort((a, b) => a - b);
  const median = heights[Math.floor(heights.length / 2)] ?? 10;
  return Math.max(3, median * 0.5);
}

/** Mots OCR d'une page → lignes de texte (haut en bas, gauche à droite). */
export function ocrPageToLines(words: OcrWord[], columns?: AmountColumns | null): string[] {
  const items = ocrWordsToItems(words);
  return reconstructLines(items, lineTolerance(words), columns === undefined ? {} : { columns });
}

/** Pages de mots OCR → transactions (mêmes règles que les PDF texte : date, libellé, montant ; colonnes Débit/Crédit). */
export function parseOcrPages(pages: OcrWord[][]): Transaction[] {
  let columns: AmountColumns | null = null;
  const lines = pages.flatMap((words) => {
    columns = detectAmountColumns(ocrWordsToItems(words)) ?? columns;
    return ocrPageToLines(words, columns);
  });
  return parsePdfLines(lines);
}
