import { normalizeHeader } from './normalize';

/**
 * PROFILS DE BANQUE : ce sont des APPROXIMATIONS plausibles des en-têtes d'export CSV.
 * Les formats exacts ne sont pas documentés publiquement de façon certaine et varient
 * selon l'espace client, la date et le type de compte. À valider sur de vrais exports
 * avant toute affirmation de compatibilité. En cas d'échec, le profil « générique »
 * (heuristique sur les en-têtes puis sur le contenu) prend le relais.
 *
 * Les noms de colonnes sont comparés après normalisation (minuscules, sans accents).
 */
export interface ColumnMap {
  date: number;
  label: number;
  amount?: number;
  debit?: number;
  credit?: number;
}

export interface BankProfile {
  id: string;
  name: string;
  /** En-têtes (normalisés) qui doivent TOUS être présents pour reconnaître le profil. */
  required: string[];
  /** Candidats par champ, par ordre de préférence. */
  columns: {
    date: string[];
    label: string[];
    amount?: string[];
    debit?: string[];
    credit?: string[];
  };
}

export const BANK_PROFILES: BankProfile[] = [
  {
    id: 'bnp',
    name: 'BNP Paribas (profil approximatif)',
    required: ['date operation', 'libelle simplifie', 'libelle operation', 'montant'],
    columns: {
      date: ['date operation'],
      label: ['libelle operation', 'libelle simplifie'],
      amount: ['montant'],
    },
  },
  {
    id: 'sg',
    name: 'Société Générale (profil approximatif)',
    required: ["date de l'operation", 'libelle', "detail de l'ecriture", "montant de l'operation"],
    columns: {
      date: ["date de l'operation"],
      label: ["detail de l'ecriture", 'libelle'],
      amount: ["montant de l'operation"],
    },
  },
  {
    id: 'ca',
    name: 'Crédit Agricole (profil approximatif)',
    required: ['date', 'libelle', 'debit euros', 'credit euros'],
    columns: {
      date: ['date'],
      label: ['libelle'],
      debit: ['debit euros'],
      credit: ['credit euros'],
    },
  },
  {
    id: 'lcl',
    name: 'LCL (profil approximatif)',
    required: ['date', 'montant', 'libelle', 'categorie'],
    columns: { date: ['date'], label: ['libelle'], amount: ['montant'] },
  },
  {
    id: 'boursorama',
    name: 'Boursorama / BoursoBank (profil approximatif)',
    required: ['dateop', 'dateval', 'label', 'amount'],
    columns: { date: ['dateop'], label: ['label'], amount: ['amount'] },
  },
  {
    id: 'cm-cic',
    name: 'Crédit Mutuel / CIC (profil approximatif)',
    required: ['date', 'date de valeur', 'debit', 'credit', 'libelle'],
    columns: { date: ['date'], label: ['libelle'], debit: ['debit'], credit: ['credit'] },
  },
];

function findIndex(headers: string[], candidates: string[] | undefined): number | undefined {
  if (!candidates) return undefined;
  for (const c of candidates) {
    const i = headers.indexOf(c);
    if (i >= 0) return i;
  }
  return undefined;
}

function toColumnMap(
  headers: string[],
  cols: BankProfile['columns'],
): ColumnMap | null {
  const date = findIndex(headers, cols.date);
  const label = findIndex(headers, cols.label);
  const amount = findIndex(headers, cols.amount);
  const debit = findIndex(headers, cols.debit);
  const credit = findIndex(headers, cols.credit);
  if (date === undefined || label === undefined) return null;
  if (amount === undefined && debit === undefined && credit === undefined) return null;
  return { date, label, amount, debit, credit };
}

export interface HeaderMatch {
  profileId: string;
  profileName: string;
  columns: ColumnMap;
}

/** Cherche un profil de banque (le plus spécifique d'abord) dont les en-têtes sont tous présents. */
export function matchBankProfile(rawHeaderRow: string[]): HeaderMatch | null {
  const headers = rawHeaderRow.map(normalizeHeader);
  const sorted = [...BANK_PROFILES].sort((a, b) => b.required.length - a.required.length);
  for (const p of sorted) {
    if (!p.required.every((h) => headers.includes(h))) continue;
    const columns = toColumnMap(headers, p.columns);
    if (columns) return { profileId: p.id, profileName: p.name, columns };
  }
  return null;
}

/** Profil générique : heuristique sur les noms d'en-têtes (date / libellé / montant ou débit-crédit). */
export function matchGenericHeader(rawHeaderRow: string[]): HeaderMatch | null {
  const headers = rawHeaderRow.map(normalizeHeader);
  const firstIdx = (pred: (h: string) => boolean): number | undefined => {
    const i = headers.findIndex(pred);
    return i >= 0 ? i : undefined;
  };
  const date =
    firstIdx((h) => /^date/.test(h) && !/valeur|value/.test(h)) ?? firstIdx((h) => /^date/.test(h));
  const label = firstIdx((h) => !/^date/.test(h) && /libelle|label|description|intitule|detail|motif|operation$/.test(h));
  const amount = firstIdx((h) => /^(montant|amount|somme|valeur)/.test(h));
  const debit = firstIdx((h) => /^(debit|retrait)/.test(h));
  const credit = firstIdx((h) => /^(credit|depot)/.test(h));
  if (date === undefined || label === undefined || date === label) return null;
  if (amount === undefined && debit === undefined && credit === undefined) return null;
  return {
    profileId: 'generique',
    profileName: 'Format générique (détection heuristique)',
    columns: { date, label, amount, debit, credit },
  };
}
