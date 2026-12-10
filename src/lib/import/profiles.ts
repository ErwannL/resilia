import { normalizeHeader, parseAmount, parseDate } from './normalize';

/**
 * PROFILS DE BANQUE : un profil par format d'export décrit dans docs/formats-bancaires.md
 * (carte Orqea #325). Ces formats sont RECONSTITUÉS d'après des sources publiques (dépôts
 * d'outils d'import, pages d'aide des banques) : ils n'ont PAS été validés sur de vrais
 * exports de clients, et une banque peut les changer à tout moment. En cas d'échec, le
 * profil « générique » (heuristique sur les en-têtes puis sur le contenu) prend le relais.
 * Qonto n'est pas pris en charge, et l'export BNP en .xls doit être réenregistré en CSV.
 *
 * Les noms de colonnes sont comparés après normalisation (minuscules, sans accents).
 * Les fichiers sans en-tête (BNP ancien, LCL) sont reconnus par la forme de leurs colonnes.
 */
export interface ColumnMap {
  date: number;
  label: number;
  /** Colonnes de libellé à utiliser si `label` est vide sur la ligne. */
  labelFallback?: number[];
  amount?: number;
  debit?: number;
  credit?: number;
  /** Frais retranchés du montant (Revolut). */
  fee?: number;
  /** Colonne d'état et valeurs (normalisées) acceptées ; les autres lignes sont ignorées. */
  status?: { col: number; ok: string[] };
  /** Date vide = suite du libellé de la ligne précédente (Société Générale pro). */
  continuation?: boolean;
  /** Les lignes plus courtes sont ignorées (soldes de début et de fin du LCL). */
  minWidth?: number;
}

export interface BankProfile {
  id: string;
  name: string;
  /** En-têtes (normalisés) qui doivent TOUS être présents pour reconnaître le profil. */
  required: string[];
  /** Candidats par champ, par ordre de préférence (le premier trouvé est la colonne principale). */
  columns: {
    date: string[];
    label: string[];
    amount?: string[];
    debit?: string[];
    credit?: string[];
    fee?: string[];
    status?: string[];
  };
  okStatuses?: string[];
  continuation?: boolean;
}

export const BANK_PROFILES: BankProfile[] = [
  {
    // Export actuel (CSV réenregistré depuis le .xls) et CSV de 2018 : « Sous Categorie » facultative.
    id: 'bnp',
    name: 'BNP Paribas / Hello bank! (CSV)',
    required: ['date operation', 'libelle operation', 'montant operation'],
    columns: { date: ['date operation'], label: ['libelle operation'], amount: ['montant operation'] },
  },
  {
    id: 'sg',
    name: 'Société Générale particuliers (CSV)',
    required: ["date de l'operation", 'libelle', "detail de l'ecriture", "montant de l'operation"],
    columns: {
      date: ["date de l'operation"],
      label: ["detail de l'ecriture", 'libelle'],
      amount: ["montant de l'operation"],
    },
  },
  {
    id: 'sg-pro',
    name: 'Société Générale professionnels (CSV)',
    required: ['date', "nature de l'operation", 'debit', 'credit'],
    columns: {
      date: ['date'],
      label: ["nature de l'operation", 'libelle interbancaire'],
      debit: ['debit'],
      credit: ['credit'],
    },
    continuation: true,
  },
  {
    id: 'ca',
    name: 'Crédit Agricole (CSV)',
    required: ['date', 'libelle', 'debit euros', 'credit euros'],
    columns: { date: ['date'], label: ['libelle'], debit: ['debit euros'], credit: ['credit euros'] },
  },
  {
    // Trois variantes anglaises (2019, 2022, 2024-2026) : les colonnes sont retrouvées par nom.
    id: 'boursorama',
    name: 'Boursorama / BoursoBank (CSV)',
    required: ['dateop', 'dateval', 'label', 'amount', 'accountnum'],
    columns: { date: ['dateop'], label: ['label'], amount: ['amount'] },
  },
  {
    // Deux colonnes « Solde » : indexOf retient la PREMIÈRE, qui est le montant de l'opération.
    id: 'boursorama-fr',
    name: 'Boursorama / BoursoBank (CSV, colonnes en français)',
    required: ['date operation', 'date valeur', 'libelle', 'libelle suggere', 'solde', 'numero compte'],
    columns: { date: ['date operation'], label: ['libelle'], amount: ['solde'] },
  },
  {
    id: 'cm-cic',
    name: 'Crédit Mutuel / CIC (CSV)',
    required: ['date', 'date de valeur', 'debit', 'credit', 'libelle'],
    columns: { date: ['date'], label: ['libelle'], debit: ['debit'], credit: ['credit'] },
  },
  {
    id: 'cm-cic',
    name: 'Crédit Mutuel / CIC (CSV)',
    required: ['date', 'date de valeur', 'montant', 'libelle'],
    columns: { date: ['date'], label: ['libelle'], amount: ['montant'] },
  },
  {
    id: 'lbp',
    name: 'La Banque Postale (CSV)',
    required: ['date', 'libelle', 'montant(euros)'],
    columns: { date: ['date'], label: ['libelle'], amount: ['montant(euros)'] },
  },
  {
    id: 'bpce',
    name: "Caisse d'Épargne / Banque Populaire (CSV)",
    required: ['date de comptabilisation', 'libelle operation', 'debit', 'credit'],
    columns: {
      date: ['date de comptabilisation'],
      label: ['libelle operation', 'libelle simplifie'],
      debit: ['debit'],
      credit: ['credit'],
    },
  },
  {
    id: 'bpce-ancien',
    name: "Caisse d'Épargne (ancien CSV)",
    required: ['date', "numero d'operation", 'libelle', 'debit', 'credit'],
    columns: { date: ['date'], label: ['libelle', 'detail'], debit: ['debit'], credit: ['credit'] },
  },
  {
    id: 'fortuneo',
    name: 'Fortuneo (CSV)',
    required: ['date operation', 'date valeur', 'libelle', 'debit', 'credit'],
    columns: { date: ['date operation'], label: ['libelle'], debit: ['debit'], credit: ['credit'] },
  },
  {
    id: 'revolut',
    name: 'Revolut (CSV)',
    required: ['type', 'product', 'started date', 'completed date', 'description', 'amount', 'fee', 'state'],
    columns: { date: ['completed date'], label: ['description'], amount: ['amount'], fee: ['fee'], status: ['state'] },
    okStatuses: ['completed'],
  },
  {
    id: 'revolut-fr',
    name: 'Revolut (CSV, en français)',
    required: ['type', 'produit', 'date de debut', 'date de fin', 'description', 'montant', 'frais', 'etat'],
    columns: { date: ['date de fin'], label: ['description'], amount: ['montant'], fee: ['frais'], status: ['etat'] },
    okStatuses: ['termine'],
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

function toColumnMap(headers: string[], p: BankProfile): ColumnMap | null {
  const cols = p.columns;
  const date = findIndex(headers, cols.date);
  const labels = cols.label.map((c) => headers.indexOf(c)).filter((i) => i >= 0);
  const label = labels[0];
  const amount = findIndex(headers, cols.amount);
  const debit = findIndex(headers, cols.debit);
  const credit = findIndex(headers, cols.credit);
  if (date === undefined || label === undefined) return null;
  if (amount === undefined && debit === undefined && credit === undefined) return null;
  const map: ColumnMap = { date, label, labelFallback: labels.slice(1), amount, debit, credit };
  const fee = findIndex(headers, cols.fee);
  if (fee !== undefined) map.fee = fee;
  const status = findIndex(headers, cols.status);
  if (status !== undefined && p.okStatuses) map.status = { col: status, ok: p.okStatuses };
  if (p.continuation) map.continuation = true;
  return map;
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
    const columns = toColumnMap(headers, p);
    if (columns) return { profileId: p.id, profileName: p.name, columns };
  }
  return null;
}

/** Retire les cellules vides en fin de ligne (« ; » final). */
function trimRow(row: string[]): string[] {
  let n = row.length;
  while (n > 0 && (row[n - 1] ?? '').trim() === '') n--;
  return row.slice(0, n);
}

const SHAPE_MIN_RATIO = 0.9;

/**
 * Formats SANS en-tête, reconnus par la forme des colonnes (jamais par un nom) :
 * - BNP ancien : `date;catégorie;sous-catégorie;libellé;montant` (5 champs) ;
 * - LCL : `date;montant;type;n°;libellé débit;libellé crédit;code;catégorie`, avec des lignes de
 *   solde à 4 champs au début et à la fin.
 * Seules les lignes datées comptent (préambule et soldes sans date ne pèsent pas), mais il faut
 * qu'une large majorité d'entre elles ait exactement la forme attendue, et que les lignes datées
 * soient la majorité du fichier.
 */
export function matchHeaderlessProfile(rows: string[][]): HeaderMatch | null {
  const dated = rows.filter((r) => parseDate(r[0] ?? '') !== null);
  if (dated.length < 2 || dated.length < rows.length * 0.6) return null;

  const isBnpAncien = (r: string[]): boolean => {
    const t = trimRow(r);
    return t.length === 5 && parseAmount(t[4] ?? '') !== null && (t[3] ?? '').trim() !== '' && parseAmount(t[3] ?? '') === null;
  };
  if (dated.filter(isBnpAncien).length / dated.length >= SHAPE_MIN_RATIO) {
    return {
      profileId: 'bnp-ancien',
      profileName: 'BNP Paribas (ancien CSV sans en-tête)',
      columns: { date: 0, label: 3, amount: 4 },
    };
  }

  // Les lignes de solde (4 champs, au plus deux : début et fin) sont écartées avant de juger la forme.
  const lclRows = dated.filter((r) => r.length >= 7);
  const isLcl = (r: string[]): boolean =>
    parseAmount(r[1] ?? '') !== null &&
    ((r[4] ?? '').trim() !== '' || (r[5] ?? '').trim() !== '') &&
    parseAmount(r[4] ?? '') === null;
  if (lclRows.length >= 2 && dated.length - lclRows.length <= 2 && lclRows.filter(isLcl).length / lclRows.length >= SHAPE_MIN_RATIO) {
    return {
      profileId: 'lcl',
      profileName: 'LCL (CSV sans en-tête)',
      columns: { date: 0, label: 4, labelFallback: [5], amount: 1, minWidth: 7 },
    };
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
