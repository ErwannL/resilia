import { parseCsvBytes } from './parseCsv';
import { parsePdfBytes } from './pdf';
import { ImportError, type ImportResult } from './types';

export * from './types';
export { maskSensitive } from './mask';

/** Point d'entrée : lit un fichier choisi par l'utilisateur, sans aucun accès réseau. */
export async function importFile(file: File): Promise<ImportResult> {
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

function startsWithPdfMagic(b: Uint8Array): boolean {
  return b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;
}

/** Importe plusieurs relevés et les fusionne (version provisoire, remplacée par la carte #320). */
export async function importFiles(files: File[]): Promise<ImportResult> {
  const results = [];
  for (const f of files) results.push(await importFile(f));
  const first = results[0];
  if (!first) throw new ImportError('FICHIER_VIDE', 'Aucun fichier sélectionné.');
  if (results.length === 1) return first;
  return { ...first, transactions: results.flatMap((r) => r.transactions).sort((a, b) => a.date.localeCompare(b.date)) };
}
