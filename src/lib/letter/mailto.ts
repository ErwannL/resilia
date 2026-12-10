/** Lien `mailto:` (RFC 6068) : l'application de messagerie de l'utilisateur s'ouvre, rien ne transite par nos serveurs. */

/** Longueur maximale prudente d'une URL (certains clients de messagerie refusent au-delà d'environ 2000 caractères). */
export const MAILTO_MAX_LENGTH = 1900;

export interface MailtoInput {
  /** Adresse du destinataire (facultative). */
  to?: string;
  subject: string;
  body: string;
}

export interface MailtoResult {
  href: string;
  /** Le corps a dû être raccourci pour tenir dans la limite. */
  truncated: boolean;
  /** L'adresse saisie n'est pas valide : elle a été ignorée. */
  invalidAddress: boolean;
}

const TRUNCATION_NOTE = '\n[… lettre raccourcie : copiez la lettre complète depuis RÉSILIA …]';

/** Vérification volontairement simple : une seule arobase, pas d'espace, un point dans le domaine. */
export function isPlausibleEmail(s: string): boolean {
  return /^[^\s@,;<>()"]+@[^\s@,;<>()"]+\.[^\s@,;<>()"]{2,}$/.test(s);
}

function encode(s: string): string {
  // Retours à la ligne en CRLF (RFC 6068), puis encodage pour-cent.
  return encodeURIComponent(s.replace(/\r\n|\r|\n/g, '\r\n'));
}

function compose(to: string, subject: string, body: string): string {
  // L'adresse du destinataire garde « @ » lisible ; le reste est encodé.
  return `mailto:${to ? encodeURIComponent(to).replace(/%40/g, '@') : ''}?subject=${encode(subject)}&body=${encode(body)}`;
}

export function buildMailto(input: MailtoInput, maxLength: number = MAILTO_MAX_LENGTH): MailtoResult {
  const rawTo = input.to?.trim() ?? '';
  const invalidAddress = rawTo !== '' && !isPlausibleEmail(rawTo);
  const to = rawTo !== '' && !invalidAddress ? rawTo : '';
  const full = compose(to, input.subject, input.body);
  if (full.length <= maxLength) return { href: full, truncated: false, invalidAddress };

  // Raccourcit le corps (par points de code) jusqu'à tenir dans la limite.
  const chars = [...input.body];
  let lo = 0;
  let hi = chars.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (compose(to, input.subject, chars.slice(0, mid).join('').trimEnd() + TRUNCATION_NOTE).length <= maxLength) lo = mid;
    else hi = mid - 1;
  }
  const body = chars.slice(0, lo).join('').trimEnd() + TRUNCATION_NOTE;
  return { href: compose(to, input.subject, body), truncated: true, invalidAddress };
}

/** Objet de l'e-mail de résiliation. */
export function mailtoSubject(merchant: string, customerRef?: string): string {
  const ref = customerRef?.trim();
  return `Résiliation de mon contrat ${merchant.trim()}${ref ? ` n° ${ref}` : ''}`;
}
