import { parseCsvBytes } from './parseCsv';
import { parsePdfBytes } from './pdf';
import { ImportError, type ImportResult, type Transaction } from './types';

export * from './types';
export { maskSensitive } from './mask';

/** Taille maximale d'un fichier importé (10 Mo). */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** Nombre maximal de fichiers importés d'un coup. */
export const MAX_FILES = 20;

function checkSize(file: File): void {
  if (file.size > MAX_FILE_BYTES) {
    throw new ImportError(
      'FICHIER_TROP_GROS',
      `Le fichier « ${file.name} » dépasse 10 Mo : choisissez un relevé plus léger (une période plus courte, par exemple).`,
    );
  }
}

/** Point d'entrée : lit un fichier choisi par l'utilisateur, sans aucun accès réseau. */
export async function importFile(file: File): Promise<ImportResult> {
  checkSize(file);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length === 0) throw new ImportError('FICHIER_VIDE', 'Le fichier est vide.');
  const name = file.name.toLowerCase();
  const isPdf = name.endsWith('.pdf') || file.type === 'application/pdf' || startsWithPdfMagic(bytes);
  if (isPdf) return parsePdfBytes(bytes);
  if (name.endsWith('.csv') || name.endsWith('.txt') || file.type.startsWith('text/')) {
    return parseCsvBytes(bytes);
  }
  throw new ImportError('FORMAT_NON_SUPPORTE', 'Format non pris en charge : choisissez un fichier .csv ou .pdf.');
}

const normalizeLabel = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();

const txKey = (t: Transaction): string => `${t.date}|${t.amount.toFixed(2)}|${normalizeLabel(t.label)}`;

/**
 * Fusionne plusieurs relevés (mois ou comptes différents) en une seule liste triée par date.
 * Une transaction présente dans deux fichiers (relevés qui se chevauchent) n'est comptée qu'une fois :
 * pour chaque clé (date, montant, libellé normalisé), on garde le plus grand nombre d'occurrences vu dans
 * un même fichier, ce qui conserve les vrais doublons de paiement d'un même relevé.
 */
export function mergeImportResults(results: ImportResult[]): ImportResult {
  const kept = new Map<string, { count: number; txs: Transaction[] }>();
  for (const res of results) {
    const inFile = new Map<string, Transaction[]>();
    for (const t of res.transactions) {
      const k = txKey(t);
      const list = inFile.get(k);
      if (list) list.push(t);
      else inFile.set(k, [t]);
    }
    for (const [k, list] of inFile) {
      const entry = kept.get(k) ?? { count: 0, txs: [] };
      if (list.length > entry.count) {
        entry.txs.push(...list.slice(entry.count));
        entry.count = list.length;
      }
      kept.set(k, entry);
    }
  }
  const all = [...kept.values()].flatMap((e) => e.txs);
  const order = new Map(all.map((t, i) => [t, i] as const));
  all.sort((a, b) => a.date.localeCompare(b.date) || (order.get(a) ?? 0) - (order.get(b) ?? 0));
  const transactions = all.map((t, i) => ({ ...t, id: `tx-${i + 1}` }));

  const first = results[0];
  const sameProfile = first !== undefined && results.every((r) => r.profile === first.profile);
  return sameProfile
    ? { transactions, profile: first.profile, profileName: first.profileName }
    : { transactions, profile: 'multiple', profileName: `Plusieurs relevés (${results.length} fichiers)` };
}

/** Importe plusieurs relevés d'un coup et les fusionne (tri par date, doublons inter-fichiers supprimés). */
export async function importFiles(files: File[]): Promise<ImportResult> {
  if (files.length === 0) throw new ImportError('FICHIER_VIDE', 'Aucun fichier sélectionné.');
  if (files.length > MAX_FILES) {
    throw new ImportError('TROP_DE_FICHIERS', `Trop de fichiers : ${MAX_FILES} au maximum à la fois (${files.length} sélectionnés).`);
  }
  for (const f of files) checkSize(f);
  const results: ImportResult[] = [];
  for (const f of files) {
    try {
      results.push(await importFile(f));
    } catch (e) {
      if (e instanceof ImportError && files.length > 1) throw new ImportError(e.code, `${f.name} : ${e.message}`);
      throw e;
    }
  }
  return mergeImportResults(results);
}

function startsWithPdfMagic(b: Uint8Array): boolean {
  return b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;
}
