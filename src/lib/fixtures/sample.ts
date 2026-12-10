/**
 * Relevé FICTIF de démonstration pour le bouton « Essayer avec un relevé fictif ».
 * Déterministe (graine fixe) : mêmes données à chaque appel, aucune donnée réelle.
 * À charger par import dynamique côté UI : ce module embarque le générateur de fixtures.
 */
import { parseCsvBytes } from '../import/parseCsv';
import type { Transaction } from '../import/types';
import { baseTransactions, CSV_FORMATTERS } from './generate';

/**
 * Génère le relevé fictif au format d'un export bancaire (CSV « BNP »), puis le relit avec le même
 * parseur que les vrais fichiers : l'IBAN fictif du libellé est donc masqué comme dans un vrai import.
 */
export function buildSampleTransactions(): Transaction[] {
  const file = CSV_FORMATTERS['bnp']?.(baseTransactions());
  if (!file) throw new Error('Format de relevé fictif introuvable.');
  return parseCsvBytes(file.bytes).transactions;
}
