import { decodeBytes, detectDelimiter, tokenizeCsv } from './csv';
import { maskSensitive } from './mask';
import { parseAmount, parseDate } from './normalize';
import { matchBankProfile, matchGenericHeader, type ColumnMap, type HeaderMatch } from './profiles';
import { ImportError, type ImportResult, type Transaction } from './types';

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

function extractTransactions(rows: string[][], cols: ColumnMap): Transaction[] {
  const out: Transaction[] = [];
  for (const row of rows) {
    const date = parseDate(row[cols.date] ?? '');
    if (!date) continue; // lignes de total, de solde, de pied de page…
    let amount: number | null = null;
    if (cols.amount !== undefined) {
      amount = parseAmount(row[cols.amount] ?? '');
    }
    if (amount === null && (cols.debit !== undefined || cols.credit !== undefined)) {
      const debit = cols.debit !== undefined ? parseAmount(row[cols.debit] ?? '') : null;
      const credit = cols.credit !== undefined ? parseAmount(row[cols.credit] ?? '') : null;
      if (debit !== null && debit !== 0) amount = -Math.abs(debit);
      else if (credit !== null && credit !== 0) amount = Math.abs(credit);
      else if (debit === 0 || credit === 0) amount = 0;
    }
    if (amount === null) continue;
    const label = maskSensitive((row[cols.label] ?? '').replace(/\s+/g, ' ').trim());
    out.push({ id: `tx-${out.length + 1}`, date, label, amount: amount === 0 ? 0 : amount });
  }
  return out;
}

export function parseCsvText(text: string): ImportResult {
  if (text.trim() === '') {
    throw new ImportError('FICHIER_VIDE', 'Le fichier est vide.');
  }
  const delimiter = detectDelimiter(text);
  const rows = tokenizeCsv(text, delimiter).filter((r) => r.some((c) => c.trim() !== ''));

  let match: HeaderMatch | null = null;
  let headerIndex = -1;
  for (let i = 0; i < rows.length && i < 100 && !match; i++) {
    const row = rows[i];
    if (!row) continue;
    match = matchBankProfile(row);
    if (match) headerIndex = i;
  }
  for (let i = 0; i < rows.length && i < 100 && !match; i++) {
    const row = rows[i];
    if (!row) continue;
    match = matchGenericHeader(row);
    if (match) headerIndex = i;
  }

  let profileId: string;
  let profileName: string;
  let columns: ColumnMap;
  let dataRows: string[][];
  if (match) {
    ({ profileId, profileName, columns } = match);
    dataRows = rows.slice(headerIndex + 1);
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
  return parseCsvText(decodeBytes(bytes));
}
