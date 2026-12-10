/**
 * Normalisation du marchand depuis un libellé bancaire.
 * Retire dates, préfixes (PRLV SEPA, CB, CARTE…), numéros, masques et références,
 * puis regroupe les variantes d'un même marchand sous une clé unique.
 */

export interface MerchantInfo {
  /** Clé de regroupement (majuscules, sans accents). Vide si le libellé n'est pas exploitable. */
  key: string;
  /** Nom affichable. */
  name: string;
  /** Marchand connu comme service par abonnement. */
  known: boolean;
}

/** Marques connues (les 6 premières sont fictives, utilisées par les relevés de démonstration). */
const BRANDS: Array<[compact: string, name: string]> = [
  ['STREAMFLIX', 'StreamFlix'],
  ['MUSICBOX', 'MusicBox'],
  ['CLOUDDRIVE', 'CloudDrive+'],
  ['GYMPLUS', 'GymPlus'],
  ['NEWSDAILY', 'NewsDaily'],
  ['BOXINTERNET', 'BoxInternet'],
  ['NETFLIX', 'Netflix'],
  ['SPOTIFY', 'Spotify'],
  ['DEEZER', 'Deezer'],
  ['DISNEY', 'Disney+'],
  ['CANAL', 'Canal+'],
  ['PRIMEVIDEO', 'Prime Video'],
  ['AMAZONPRIME', 'Amazon Prime'],
  ['APPLEMUSIC', 'Apple Music'],
  ['ICLOUD', 'iCloud'],
  ['GOOGLEONE', 'Google One'],
  ['YOUTUBEPREMIUM', 'YouTube Premium'],
  ['DROPBOX', 'Dropbox'],
  ['ADOBE', 'Adobe'],
  ['MICROSOFT', 'Microsoft'],
  ['OPENAI', 'OpenAI'],
  ['CHATGPT', 'ChatGPT'],
  ['BASICFIT', 'Basic-Fit'],
  ['FITNESSPARK', 'Fitness Park'],
  ['FREEMOBILE', 'Free Mobile'],
  ['FREEBOX', 'Freebox'],
  ['BOUYGUES', 'Bouygues Telecom'],
  ['SFR', 'SFR'],
  ['ORANGE', 'Orange'],
  ['DAZN', 'DAZN'],
  ['NORDVPN', 'NordVPN'],
  ['LEMONDE', 'Le Monde'],
  ['LEFIGARO', 'Le Figaro'],
];

const LABEL_KEYWORDS = /\b(ABONNEMENT|ABO|SUBSCRIPTION|MEMBERSHIP)\b/;

const STOP_TOKENS = new Set([
  'PRLV', 'PRELEVEMENT', 'PRELEVT', 'SEPA', 'PAIEMENT', 'PAIEMT', 'PAIE', 'CB', 'CARTE', 'PAR', 'ACHAT',
  'VIR', 'VIREMENT', 'TIP', 'REF', 'REFERENCE', 'MANDAT', 'ECH', 'ECHEANCE', 'FACTURE', 'FACT', 'ABONNEMENT',
  'ABO', 'COM', 'FR', 'WWW', 'HTTPS', 'HTTP', 'EUR', 'DU', 'LE', 'LA', 'DE', 'ET', 'SA', 'SAS', 'SARL',
]);

function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function titleCase(token: string): string {
  return token.charAt(0) + token.slice(1).toLowerCase();
}

export function normalizeMerchant(label: string): MerchantInfo {
  let s = stripAccents(label).toUpperCase();
  const hasKeyword = LABEL_KEYWORDS.test(s);

  // Dates : 12/11/2025, 12-11-25, 12.11, 2025-11-12.
  s = s.replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ').replace(/\b\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?\b/g, ' ');
  // Masques et numéros de carte : « CB*•••• », « CARTE X1234 ».
  s = s.replace(/\b(?:CB|CARTE)\s*[*X]?\s*[•*X\d]{3,}/g, ' ');
  s = s.replace(/[•*#]+/g, ' ');
  // IBAN restant éventuel.
  s = s.replace(/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{2,4}){3,}\b/g, ' ');
  // Ponctuation (on garde « + » : CloudDrive+, Canal+).
  s = s.replace(/[^A-Z0-9+ ]/g, ' ');

  const tokens = s
    .split(/\s+/)
    .filter((t) => t.length > 1 && t.replace(/\+/g, '').length > 0)
    .filter((t) => !/\d/.test(t))
    .filter((t) => !STOP_TOKENS.has(t));
  if (tokens.length === 0) return { key: '', name: '', known: false };

  const bare = tokens.map((t) => t.replace(/\+/g, ''));
  const compact = bare.join('');
  const brand = BRANDS.find(([c]) => bare.includes(c) || (c.length >= 7 && compact.startsWith(c)));
  if (brand) return { key: brand[0], name: brand[1], known: true };

  const kept = tokens.slice(0, 3);
  return {
    key: kept.join(' '),
    name: kept.map(titleCase).join(' '),
    known: hasKeyword,
  };
}
