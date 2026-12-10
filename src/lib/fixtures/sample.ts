import { parseCsvBytes } from '../import/parseCsv';
import type { Transaction } from '../import/types';
import { generateCsvFixtures } from './generate';

/** Relevé FICTIF déterministe, lu par le même parseur que les vrais fichiers. */
export function buildSampleTransactions(): Transaction[] {
  const file = generateCsvFixtures().find((f) => f.profile === 'bnp') ?? generateCsvFixtures()[0];
  if (!file) return [];
  return parseCsvBytes(file.bytes).transactions;
}
