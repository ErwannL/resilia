import { CONTRACT_TYPE_LABELS, CONTRACT_TYPES, LEGAL_BY_TYPE, TACIT_RENEWAL, type ContractType } from './legal';

export interface LetterInput {
  merchant: string;
  fullName: string;
  address: string;
  /** Numéro de client ou de contrat (optionnel). */
  customerRef?: string;
  /** Adresse du service résiliation (optionnelle). */
  serviceAddress?: string;
  /** Date d'effet souhaitée, format AAAA-MM-JJ. */
  effectiveDate: string;
  /** Motif (optionnel). */
  reason?: string;
  contractType: ContractType;
  /** Le contrat est-il à reconduction tacite ? */
  tacitRenewal?: boolean;
  /** Date du jour AAAA-MM-JJ (injectable pour les tests). */
  today?: string;
}

export const UNCERTAIN_LEGAL_LINE = 'Base légale : À vérifier';
export const DISCLAIMER = "Ce modèle n'est pas un conseil juridique.";

export class LetterInputError extends Error {
  readonly errors: string[];
  constructor(errors: string[]) {
    super(`Champs invalides : ${errors.join(' ; ')}`);
    this.name = 'LetterInputError';
    this.errors = errors;
  }
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function isValidIsoDate(s: string): boolean {
  const m = ISO_DATE.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function lines(s: string): string[] {
  return s.split('\n').map((l) => l.trim()).filter(Boolean);
}

/** Liste des erreurs de saisie, en français ; tableau vide si valide. */
export function validateLetterInput(input: LetterInput): string[] {
  const errors: string[] = [];
  if (!input.merchant?.trim()) errors.push('Le nom du professionnel (marchand) est obligatoire.');
  if (!input.fullName?.trim()) errors.push('Votre nom est obligatoire.');
  if (!input.address?.trim()) errors.push('Votre adresse est obligatoire.');
  if (!input.effectiveDate || !isValidIsoDate(input.effectiveDate)) errors.push("La date d'effet est obligatoire (date valide).");
  if (!CONTRACT_TYPES.includes(input.contractType)) errors.push('Le type de contrat est obligatoire.');
  return errors;
}

/** Lignes « Base légale » de la lettre. Jamais de loi citée si non certaine. */
export function legalLines(type: ContractType, tacitRenewal: boolean): string[] {
  const out: string[] = [];
  const basis = LEGAL_BY_TYPE[type];
  out.push(basis.certain ? `Base légale : ${basis.citation}.` : `${UNCERTAIN_LEGAL_LINE}.`);
  if (tacitRenewal && TACIT_RENEWAL.certain) out.push(`Reconduction tacite : ${TACIT_RENEWAL.citation}.`);
  return out;
}

/** Construit le texte de la lettre. Lève `LetterInputError` si des champs manquent. */
export function buildLetter(input: LetterInput): string {
  const errors = validateLetterInput(input);
  if (errors.length > 0) throw new LetterInputError(errors);

  const today = input.today && isValidIsoDate(input.today) ? input.today : new Date().toISOString().slice(0, 10);
  const ref = input.customerRef?.trim();
  const reason = input.reason?.trim() || 'Je ne souhaite plus poursuivre ce contrat.';
  const typeLabel = CONTRACT_TYPE_LABELS[input.contractType].toLowerCase();
  const merchant = input.merchant.trim();
  const name = input.fullName.trim();

  return [
    name,
    ...lines(input.address),
    '',
    `À l'attention du service résiliation de ${merchant}`,
    ...lines(input.serviceAddress ?? ''),
    '',
    `Fait le ${formatDate(today)}`,
    '',
    `Objet : résiliation de mon contrat (${typeLabel})${ref ? ` n° ${ref}` : ''}`,
    '',
    'Madame, Monsieur,',
    '',
    `Je vous informe par la présente de ma décision de résilier le contrat${ref ? ` n° ${ref}` : ''} que j'ai souscrit auprès de ${merchant}, avec effet au ${formatDate(input.effectiveDate)}.`,
    '',
    `Motif : ${reason}`,
    '',
    ...legalLines(input.contractType, Boolean(input.tacitRenewal)),
    '',
    'Je vous demande de bien vouloir me confirmer par écrit la prise en compte de cette résiliation, ainsi que la date de fin effective du contrat, et de cesser tout prélèvement à compter de cette date.',
    '',
    'Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.',
    '',
    name,
  ].join('\n');
}
