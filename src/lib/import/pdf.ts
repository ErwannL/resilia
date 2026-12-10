import { maskSensitive } from './mask';
import { parseAmount, parseDate } from './normalize';
import { ImportError, type ImportOptions, type ImportResult, type Transaction } from './types';

export interface PdfTextItem {
  str: string;
  /** Position horizontale (origine PDF : gauche) */
  x: number;
  /** Position verticale (origine PDF : bas ; y plus grand = plus haut dans la page) */
  y: number;
  /** Largeur du texte, si connue (permet de centrer les colonnes de montants). */
  width?: number;
}

/** Positions horizontales (centres) des colonnes « Débit » et « Crédit » d'un relevé. */
export interface AmountColumns {
  debitX: number;
  creditX: number;
}

const centerX = (i: PdfTextItem): number => i.x + (i.width ?? 0) / 2;

const stripAccents = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

const COLUMN_HEADER_RE = /^(?:montant\s+)?(debit|credit)s?(?:\s*\(?\s*(?:€|eur|euros?)\s*\)?)?$/;

/**
 * Repère les en-têtes « Débit » / « Crédit » d'une page et renvoie leur position horizontale.
 * Renvoie null si l'une des deux colonnes manque (le montant doit alors porter son signe).
 */
export function detectAmountColumns(items: PdfTextItem[]): AmountColumns | null {
  let debitX: number | undefined;
  let creditX: number | undefined;
  for (const it of items) {
    const m = COLUMN_HEADER_RE.exec(stripAccents(it.str.trim().toLowerCase()));
    if (!m) continue;
    if (m[1] === 'debit' && debitX === undefined) debitX = centerX(it);
    if (m[1] === 'credit' && creditX === undefined) creditX = centerX(it);
  }
  if (debitX === undefined || creditX === undefined || Math.abs(debitX - creditX) < 10) return null;
  return { debitX, creditX };
}

const AMOUNT_TOKEN_RE = /^[-+]?\s?(?:\d{1,3}(?:[ \u00a0\u202f.]\d{3})*|\d+),\d{2}\s*(?:€|EUR)?$/i;

/** Fusionne « 1 » + « 234,56 » (milliers séparés par pdf.js) quand ils sont collés l'un à l'autre. */
function mergeThousands(row: PdfTextItem[]): PdfTextItem[] {
  const out: PdfTextItem[] = [];
  for (const it of row) {
    const prev = out[out.length - 1];
    if (
      prev &&
      prev.width !== undefined &&
      it.width !== undefined &&
      /^[-+]?\d{1,3}$/.test(prev.str.trim()) &&
      /^\d{3},\d{2}$/.test(it.str.trim()) &&
      it.x - (prev.x + prev.width) <= 8
    ) {
      out[out.length - 1] = { str: `${prev.str.trim()} ${it.str.trim()}`, x: prev.x, y: prev.y, width: it.x + it.width - prev.x };
    } else {
      out.push(it);
    }
  }
  return out;
}

/** Applique les colonnes Débit/Crédit : un montant sous « Débit » devient négatif, ceux des autres colonnes (solde) sont écartés. */
function applyColumns(row: PdfTextItem[], cols: AmountColumns): PdfTextItem[] {
  const tol = Math.max(15, Math.abs(cols.creditX - cols.debitX) * 0.45);
  const rightLimit = Math.max(cols.debitX, cols.creditX) + tol;
  const out: PdfTextItem[] = [];
  for (const it of mergeThousands(row)) {
    const text = it.str.trim();
    if (!AMOUNT_TOKEN_RE.test(text)) {
      out.push(it);
      continue;
    }
    const c = centerX(it);
    const dDebit = Math.abs(c - cols.debitX);
    const dCredit = Math.abs(c - cols.creditX);
    if (Math.min(dDebit, dCredit) > tol) {
      if (c > rightLimit) continue; // colonne « Solde » ou autre : ignorée
      out.push(it);
      continue;
    }
    const unsigned = text.replace(/^[-+]\s?/, '');
    out.push({ ...it, str: dDebit <= dCredit ? `-${unsigned}` : unsigned });
  }
  return out;
}

export interface ReconstructOptions {
  /** Colonnes Débit/Crédit connues (par ex. repérées sur la page précédente). Sinon détectées sur la page. */
  columns?: AmountColumns | null;
}

/**
 * Reconstruit les lignes d'une page : regroupe les items dont l'ordonnée est proche
 * (tolérance en unités PDF), du haut vers le bas, puis trie chaque ligne de gauche à droite.
 * Si la page porte des colonnes « Débit » / « Crédit », le signe du montant est déduit de sa colonne.
 */
export function reconstructLines(items: PdfTextItem[], yTolerance = 3, options: ReconstructOptions = {}): string[] {
  const clean = items.filter((i) => i.str.trim() !== '');
  const cols = options.columns === undefined ? detectAmountColumns(clean) : options.columns;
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
  return groups.map((g) => {
    const row = [...g].sort((a, b) => a.x - b.x);
    return (cols ? applyColumns(row, cols) : row)
      .map((i) => i.str.trim())
      .join(' ')
      .replace(/\s+/g, ' ');
  });
}

const AMOUNT = String.raw`[-+]?\s?\d{1,3}(?:[ \u00a0\u202f.]\d{3})*,\d{2}|[-+]?\s?\d+,\d{2}`;
const LINE_RE = new RegExp(
  String.raw`^(\d{2}/\d{2}(?:/\d{2,4})?)\s+(.+?)\s+(${AMOUNT})\s*(?:€|EUR)?$`,
  'i',
);

export interface ParsePdfLinesOptions {
  /** Année utilisée pour les dates JJ/MM sans année (sinon déduite de l'en-tête, des lignes, sinon année courante). */
  defaultYear?: number;
}

const HEADER_PERIOD_RE = /(\d{2}\/\d{2}\/\d{4})\D{1,20}?(\d{2}\/\d{2}\/\d{4})/;

/** Période « du JJ/MM/AAAA au JJ/MM/AAAA » d'un en-tête de relevé, si présente et cohérente (≤ 400 jours). */
function findHeaderPeriod(lines: string[]): { from: string; to: string } | null {
  for (const l of lines) {
    if (LINE_RE.test(l.trim())) continue;
    const m = HEADER_PERIOD_RE.exec(l);
    if (!m?.[1] || !m[2]) continue;
    const from = parseDate(m[1]);
    const to = parseDate(m[2]);
    if (!from || !to || from > to) continue;
    if ((Date.parse(to) - Date.parse(from)) / 86_400_000 > 400) continue;
    return { from, to };
  }
  return null;
}

/**
 * Lignes `JJ/MM(/AAAA)? libellé montant` → transactions.
 * Années manquantes : déduites de la période de l'en-tête (« du … au … »), sinon de l'ordre
 * des lignes (passage décembre → janvier, ou janvier → décembre pour un relevé du plus récent au plus ancien).
 * Le montant doit porter son signe, sauf si `reconstructLines` l'a déduit des colonnes Débit/Crédit.
 */
export function parsePdfLines(lines: string[], options: ParsePdfLinesOptions = {}): Transaction[] {
  const period = options.defaultYear === undefined ? findHeaderPeriod(lines) : null;
  let anchor = options.defaultYear ?? (period ? Number(period.from.slice(0, 4)) : undefined);
  if (anchor === undefined) {
    for (const l of lines) {
      const m = /\b\d{2}\/\d{2}\/(\d{4})\b/.exec(l);
      if (m?.[1]) {
        anchor = Number(m[1]);
        break;
      }
    }
  }
  anchor ??= new Date().getFullYear();

  let seqYear = anchor;
  let prevMonth: number | null = null;
  const out: Transaction[] = [];
  for (const line of lines) {
    const m = LINE_RE.exec(line.trim());
    if (!m) continue;
    const [, rawDate, rawLabel, rawAmount] = m;
    if (!rawDate || !rawLabel || !rawAmount) continue;
    let date: string | null;
    if (rawDate.length <= 5) {
      const month = Number(rawDate.slice(3, 5));
      let year: number;
      if (period) {
        // Relevé à cheval sur deux années : on retient l'année pour laquelle la date tombe dans la période.
        const years = [Number(period.from.slice(0, 4)), Number(period.to.slice(0, 4))];
        year =
          years.find((y) => {
            const d = parseDate(`${rawDate}/${y}`);
            return d !== null && d >= period.from && d <= period.to;
          }) ??
          years[0] ??
          seqYear;
      } else {
        if (prevMonth !== null && prevMonth - month > 6) seqYear += 1; // décembre → janvier
        else if (prevMonth !== null && month - prevMonth > 6) seqYear -= 1; // ordre décroissant : janvier → décembre
        year = seqYear;
      }
      prevMonth = month;
      date = parseDate(`${rawDate}/${year}`);
    } else {
      date = parseDate(rawDate);
    }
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
        const width = 'width' in it && typeof it.width === 'number' ? it.width : undefined;
        items.push({ str: it.str, x: t[4] ?? 0, y: t[5] ?? 0, ...(width !== undefined ? { width } : {}) });
      }
      pages.push(items);
    }
  } catch {
    throw new ImportError('PDF_ILLISIBLE', 'Ce PDF est illisible ou protégé.');
  }

  if (pages.every((p) => p.every((i) => i.str.trim() === ''))) {
    throw new ImportError('PDF_SCANNE', 'PDF scanné non pris en charge : aucun texte n’a pu être extrait.');
  }
  // Les colonnes Débit/Crédit ne sont souvent écrites qu'en page 1 : on les réutilise sur les pages suivantes.
  let columns: AmountColumns | null = null;
  const lines = pages.flatMap((p) => {
    columns = detectAmountColumns(p) ?? columns;
    return reconstructLines(p, 3, { columns });
  });
  const transactions = parsePdfLines(lines);
  if (transactions.length === 0) {
    throw new ImportError(
      'AUCUNE_TRANSACTION',
      'Aucune ligne de transaction reconnue dans ce PDF (format attendu : date, libellé, montant).',
    );
  }
  return { transactions, profile: 'pdf', profileName: 'PDF texte (JJ/MM libellé montant)' };
}

/**
 * Version navigateur : charge pdf.js à la demande avec son worker empaqueté par Vite.
 * Un PDF sans texte (scan) bascule sur l'OCR local, chargé lui aussi à la demande.
 */
export async function parsePdfBytes(bytes: Uint8Array, options: ImportOptions = {}): Promise<ImportResult> {
  if (bytes.length === 0) throw new ImportError('FICHIER_VIDE', 'Le fichier est vide.');
  const [lib, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  lib.GlobalWorkerOptions.workerSrc = worker.default;
  try {
    return await parsePdfWith(lib as unknown as PdfJsLike, bytes);
  } catch (e) {
    if (!(e instanceof ImportError) || e.code !== 'PDF_SCANNE') throw e;
    const { ocrPdf } = await import('./ocr');
    return ocrPdf(lib as unknown as import('./ocr').PdfRenderLib, bytes, options);
  }
}
