import { decodeBytes, detectDelimiter, isLegacyExcel, tokenizeCsv } from './csv';
import { maskSensitive } from './mask';
import { normalizeHeader, parseAmount, parseDate } from './normalize';
import { matchBankProfile, matchGenericHeader, matchHeaderlessProfile, type ColumnMap, type HeaderMatch } from './profiles';
import { ImportError, type ImportResult, type Transaction } from './types';

/** Message affiché quand un classeur Excel (.xls, .xlsx) est déposé à la place d'un CSV. */
export const XLS_MESSAGE =
  'Les fichiers Excel (.xls, .xlsx) ne sont pas lus. Export BNP en .xls : réenregistrez-le en CSV (Enregistrer sous… > CSV), puis déposez le CSV.';
export const xlsError = (): ImportError => new ImportError('FORMAT_XLS', XLS_MESSAGE);

const GENERIC_NAME = 'Format générique (détection par le contenu)';

/** Repli quand aucun en-tête n'est reconnu : devine les colonnes à partir des valeurs. */
function inferColumnsFromContent(rows: string[][]): ColumnMap | null {
  const width = Math.max(0, ...rows.map((r) => r.length));
  const sample = rows.slice(0, 200);
  const ratio = (col: number, test: (v: string) => boolean): number => {
    const vals = sample.map((r) => (r[col] ?? '').trim()).filter((v) => v !== '');
    if (vals.length < 2) return 0;
    return vals.filter(test).length / vals.length;
  };
  let date = -1;
  let amount = -1;
  for (let c = 0; c < width; c++) {
    if (date < 0 && ratio(c, (v) => parseDate(v) !== null) >= 0.6) date = c;
  }
  for (let c = 0; c < width; c++) {
    if (c !== date && amount < 0 && ratio(c, (v) => parseAmount(v) !== null) >= 0.6) amount = c;
  }
  if (date < 0 || amount < 0) return null;
  let label = -1;
  let bestLen = 0;
  for (let c = 0; c < width; c++) {
    if (c === date || c === amount) continue;
    const vals = sample.map((r) => (r[c] ?? '').trim()).filter((v) => v !== '' && parseAmount(v) === null);
    if (vals.length === 0) continue;
    const avg = vals.reduce((s, v) => s + v.length, 0) / vals.length;
    if (avg > bestLen) {
      bestLen = avg;
      label = c;
    }
  }
  if (label < 0) return null;
  return { date, label, amount };
}

/** Nombre de lignes non vides parcourues pour trouver l'en-tête (le reste est préambule ou données). */
const HEADER_WINDOW = 15;

/** Ligne de solde (« Solde au… », « SOLDE DEBUT »…) : jamais une transaction. */
const isBalanceLabel = (label: string): boolean => /^solde\b/.test(normalizeHeader(label));

function extractTransactions(rows: string[][], cols: ColumnMap): Transaction[] {
  const out: Array<{ date: string; label: string; amount: number }> = [];
  const cell = (row: string[], i: number | undefined): string => (i === undefined ? '' : (row[i] ?? ''));
  for (const row of rows) {
    if (cols.minWidth !== undefined && row.length < cols.minWidth) continue;
    if (cols.status && !cols.status.ok.includes(normalizeHeader(cell(row, cols.status.col)))) continue;
    const rawDate = cell(row, cols.date);
    const date = parseDate(rawDate);
    const label =
      [cols.label, ...(cols.labelFallback ?? [])].map((i) => cell(row, i).replace(/\s+/g, ' ').trim()).find((l) => l !== '') ?? '';
    if (!date) {
      // Société Générale pro : date vide = suite du libellé de la ligne précédente (sans montant).
      const last = out[out.length - 1];
      const hasAmount = [cols.amount, cols.debit, cols.credit].some((i) => parseAmount(cell(row, i)) !== null);
      if (cols.continuation && last && rawDate.trim() === '' && label !== '' && !hasAmount) last.label += ` ${label}`;
      continue; // lignes de total, de solde, de pied de page…
    }
    if (isBalanceLabel(label)) continue;
    let amount: number | null = null;
    if (cols.amount !== undefined) {
      amount = parseAmount(cell(row, cols.amount));
    }
    if (amount === null && (cols.debit !== undefined || cols.credit !== undefined)) {
      const debit = cols.debit !== undefined ? parseAmount(cell(row, cols.debit)) : null;
      const credit = cols.credit !== undefined ? parseAmount(cell(row, cols.credit)) : null;
      // Un débit est toujours négatif, qu'il soit écrit « 46,24 » (Crédit Agricole) ou « -46,24 ».
      if (debit !== null && debit !== 0) amount = -Math.abs(debit);
      else if (credit !== null && credit !== 0) amount = Math.abs(credit);
      else if (debit === 0 || credit === 0) amount = 0;
    }
    if (amount === null) continue;
    if (cols.fee !== undefined) amount = Math.round((amount - (parseAmount(cell(row, cols.fee)) ?? 0)) * 100) / 100;
    out.push({ date, label, amount: amount === 0 ? 0 : amount });
  }
  // Le masquage vient après les concaténations de lignes de continuation (un IBAN peut être coupé).
  return out.map((t, i) => ({ id: `tx-${i + 1}`, date: t.date, label: maskSensitive(t.label), amount: t.amount }));
}

export function parseCsvText(text: string): ImportResult {
  if (text.trim() === '') {
    throw new ImportError('FICHIER_VIDE', 'Le fichier est vide.');
  }
  const delimiter = detectDelimiter(text);
  const rows = tokenizeCsv(text, delimiter).filter((r) => r.some((c) => c.trim() !== ''));

  // L'en-tête se cherche dans les premières lignes non vides : ce qui précède (titulaire, compte,
  // IBAN, solde…) est ignoré et ne sort jamais du parseur.
  const head = rows.slice(0, HEADER_WINDOW);
  let match: HeaderMatch | null = null;
  let headerIndex = -1;
  for (const [i, row] of head.entries()) {
    match = matchBankProfile(row);
    if (match) {
      headerIndex = i;
      break;
    }
  }
  for (const [i, row] of head.entries()) {
    if (match) break;
    match = matchGenericHeader(row);
    if (match) headerIndex = i;
  }
  const headerless = match ? null : matchHeaderlessProfile(rows);

  let profileId: string;
  let profileName: string;
  let columns: ColumnMap;
  let dataRows: string[][];
  if (match) {
    ({ profileId, profileName, columns } = match);
    dataRows = rows.slice(headerIndex + 1);
  } else if (headerless) {
    ({ profileId, profileName, columns } = headerless);
    dataRows = rows;
  } else {
    const inferred = inferColumnsFromContent(rows);
    if (!inferred) {
      throw new ImportError(
        'COLONNES_INTROUVABLES',
        'Colonnes introuvables : impossible de repérer la date, le libellé et le montant dans ce fichier.',
      );
    }
    profileId = 'generique';
    profileName = GENERIC_NAME;
    columns = inferred;
    dataRows = rows;
  }

  const transactions = extractTransactions(dataRows, columns);
  if (transactions.length === 0) {
    throw new ImportError('AUCUNE_TRANSACTION', 'Aucune transaction lisible n’a été trouvée dans ce fichier.');
  }
  return { transactions, profile: profileId, profileName };
}

export function parseCsvBytes(bytes: Uint8Array): ImportResult {
  if (bytes.length === 0) throw new ImportError('FICHIER_VIDE', 'Le fichier est vide.');
  if (isLegacyExcel(bytes)) throw xlsError();
  return parseCsvText(decodeBytes(bytes));
}
