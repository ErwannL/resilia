/** Polices Inter lues sur disque pour les tests unitaires (Node) ; jamais importé par l'application. */
import { readFileSync } from 'node:fs';
import type { PdfFontBytes } from './fonts';

export function loadTestFonts(): PdfFontBytes {
  const read = (weight: 400 | 700) =>
    new Uint8Array(readFileSync(new URL(`../../../node_modules/@fontsource/inter/files/inter-latin-${weight}-normal.woff`, import.meta.url)));
  return { regular: read(400), bold: read(700) };
}
