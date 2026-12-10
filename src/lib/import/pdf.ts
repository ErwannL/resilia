import { maskSensitive } from './mask';
import { parseAmount, parseDate } from './normalize';
import { ImportError, type ImportResult, type Transaction } from './types';

export interface PdfTextItem {
  str: string;
  /** Position horizontale (origine PDF : gauche) */
  x: number;
  /** Position verticale (origine PDF : bas ; y plus grand = plus haut dans la page) */
  y: number;
}

/**
 * Reconstruit les lignes d'une page : regroupe les items dont l'ordonnée est proche
 * (tolérance en unités PDF), du haut vers le bas, puis trie chaque ligne de gauche à droite.
 */
export function reconstructLines(items: PdfTextItem[], yTolerance = 3): string[] {
  const clean = items.filter((i) => i.str.trim() !== '');
  const sorted = [...clean].sort((a, b) => b.y - a.y || a.x - b.x);
  const groups: PdfTextItem[][] = [];
  let currentY = Number.NaN;
  for (const item of sorted) {
    const last = groups[groups.length - 1];
    if (last && Math.abs(currentY - item.y) <= yTolerance) {
      last.push(item);
    } else {
      groups.push([item]);
      currentY = item.y;
    }
  }
  return groups.map((g) =>
    [...g]
      .sort((a, b) => a.x - b.x)
      .map((i) => i.str.trim())
      .join(' ')
      .replace(/\s+/g, ' '),
  );
}

const AMOUNT = String.raw`[-+]?\s?\d{1,3}(?:[ \u00a0\u202f.]\d{3})*,\d{2}|[-+]?\s?\d+,\d{2}`;
const LINE_RE = new RegExp(
  String.raw`^(\d{2}/\d{2}(?:/\d{2,4})?)\s+(.+?)\s+(${AMOUNT})\s*(?:€|EUR)?$`,
  'i',
);

export interface ParsePdfLinesOptions {
  /** Année utilisée pour les dates JJ/MM sans année (sinon déduite des lignes, sinon année courante). */
  defaultYear?: number;
}

/**
 * Lignes `JJ/MM(/AAAA)? libellé montant` → transactions.
 * Limite : le montant doit porter son signe (pas de colonnes Débit/Crédit séparées en PDF).
 */
export function parsePdfLines(lines: string[], options: ParsePdfLinesOptions = {}): Transaction[] {
  let year = options.defaultYear;
  if (year === undefined) {
    for (const l of lines) {
      const m = /\b\d{2}\/\d{2}\/(\d{4})\b/.exec(l);
      if (m?.[1]) {
        year = Number(m[1]);
        break;
      }
    }
  }
  year ??= new Date().getFullYear();

  const out: Transaction[] = [];
  for (const line of lines) {
    const m = LINE_RE.exec(line.trim());
    if (!m) continue;
    const [, rawDate, rawLabel, rawAmount] = m;
    if (!rawDate || !rawLabel || !rawAmount) continue;
    const date = parseDate(rawDate.length <= 5 ? `${rawDate}/${year}` : rawDate);
    const amount = parseAmount(rawAmount);
    if (!date || amount === null) continue;
    out.push({ id: `tx-${out.length + 1}`, date, label: maskSensitive(rawLabel.trim()), amount });
  }
  return out;
}

/** Sous-ensemble de l'API pdf.js utilisé ici (permet d'injecter le build navigateur ou « legacy »). */
export interface PdfJsLike {
  getDocument(src: { data: Uint8Array }): {
    promise: Promise<{
      numPages: number;
      getPage(n: number): Promise<{
        getTextContent(): Promise<{ items: ReadonlyArray<object> }>;
      }>;
    }>;
  };
}

export async function parsePdfWith(lib: PdfJsLike, data: Uint8Array): Promise<ImportResult> {
  let numPages: number;
  const pages: PdfTextItem[][] = [];
  try {
    // pdf.js transfère le buffer : on lui donne une copie.
    const doc = await lib.getDocument({ data: data.slice() }).promise;
    numPages = doc.numPages;
    for (let n = 1; n <= numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      const items: PdfTextItem[] = [];
      for (const it of content.items) {
        if (!('str' in it) || typeof it.str !== 'string') continue;
        const t = 'transform' in it && Array.isArray(it.transform) ? (it.transform as number[]) : [];
        items.push({ str: it.str, x: t[4] ?? 0, y: t[5] ?? 0 });
      }
      pages.push(items);
    }
  } catch {
    throw new ImportError('PDF_ILLISIBLE', 'Ce PDF est illisible ou protégé.');
  }

  if (pages.every((p) => p.every((i) => i.str.trim() === ''))) {
    throw new ImportError('PDF_SCANNE', 'PDF scanné non pris en charge : aucun texte n’a pu être extrait.');
  }
  const lines = pages.flatMap((p) => reconstructLines(p));
  const transactions = parsePdfLines(lines);
  if (transactions.length === 0) {
    throw new ImportError(
      'AUCUNE_TRANSACTION',
      'Aucune ligne de transaction reconnue dans ce PDF (format attendu : date, libellé, montant).',
    );
  }
  return { transactions, profile: 'pdf', profileName: 'PDF texte (JJ/MM libellé montant)' };
}

/** Version navigateur : charge pdf.js à la demande avec son worker empaqueté par Vite. */
export async function parsePdfBytes(bytes: Uint8Array): Promise<ImportResult> {
  if (bytes.length === 0) throw new ImportError('FICHIER_VIDE', 'Le fichier est vide.');
  const [lib, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  lib.GlobalWorkerOptions.workerSrc = worker.default;
  return parsePdfWith(lib as unknown as PdfJsLike, bytes);
}
