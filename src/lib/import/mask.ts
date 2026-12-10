const DOT = '•';

/** Longueur totale d'un IBAN par pays (registre SWIFT, pays les plus courants + reste de l'Europe). */
const IBAN_LENGTHS: Record<string, number> = {
  AD: 24, AE: 23, AL: 28, AT: 20, AZ: 28, BA: 20, BE: 16, BG: 22, BH: 22, BR: 29, BY: 28, CH: 21, CR: 22,
  CY: 28, CZ: 24, DE: 22, DK: 18, DO: 28, EE: 20, EG: 29, ES: 24, FI: 18, FO: 18, FR: 27, GB: 22, GE: 22,
  GI: 23, GL: 18, GR: 27, GT: 28, HR: 21, HU: 28, IE: 22, IL: 23, IQ: 23, IS: 26, IT: 27, JO: 30, KW: 30,
  KZ: 20, LB: 28, LC: 32, LI: 21, LT: 20, LU: 20, LV: 21, MC: 27, MD: 24, ME: 22, MK: 19, MR: 27, MT: 31,
  MU: 30, NL: 18, NO: 15, PK: 24, PL: 28, PS: 29, PT: 25, QA: 29, RO: 24, RS: 22, SA: 24, SE: 24, SI: 19,
  SK: 24, SM: 27, TN: 24, TR: 26, UA: 29, VA: 22, VG: 24, XK: 20,
};

const IBAN_START = /\b([A-Za-z]{2})(\d{2})(?=[ -]?[A-Za-z0-9])/g;
const isAlnum = (c: string | undefined): boolean => c !== undefined && /[A-Za-z0-9]/.test(c);

/**
 * Masque les IBAN : majuscules ou minuscules, groupés de façon régulière ou non (espaces, tirets),
 * français ou étrangers. Pays + clé et 4 derniers caractères sont conservés.
 */
function maskIbans(input: string): string {
  let out = '';
  let last = 0;
  IBAN_START.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = IBAN_START.exec(input)) !== null) {
    const cc = (m[1] as string).toUpperCase();
    const total = IBAN_LENGTHS[cc];
    if (total === undefined) continue;
    let need = total - 4;
    let pos = m.index + 4;
    let bban = '';
    let ok = true;
    while (need > 0) {
      // Au plus un séparateur (espace ou tiret) entre deux groupes.
      if ((input[pos] === ' ' || input[pos] === '-') && isAlnum(input[pos + 1])) pos++;
      let run = '';
      while (isAlnum(input[pos]) && run.length < need) run += input[pos++];
      if (run === '') {
        ok = false;
        break;
      }
      bban += run;
      need -= run.length;
    }
    // Le dernier groupe doit se terminer au bord d'un mot (sinon c'est un mot plus long, pas un IBAN).
    if (!ok || need !== 0 || isAlnum(input[pos])) continue;
    out += input.slice(last, m.index) + `${cc}${m[2]} ${DOT.repeat(4)} ${DOT.repeat(4)} ${bban.slice(-4).toUpperCase()}`;
    last = pos;
    IBAN_START.lastIndex = pos;
  }
  return out + input.slice(last);
}

/**
 * Masque les données sensibles d'un libellé : IBAN, numéros de carte,
 * numéros de compte / longues suites de chiffres, « CB*1234 ».
 * On ne conserve au plus que les 4 derniers caractères. Dates et montants ne sont pas touchés.
 */
export function maskSensitive(label: string): string {
  let out = maskIbans(label);

  // Carte : « CB*1234 », « CB 1234 », « CARTE X1234 » : les 4 chiffres sont masqués.
  out = out.replace(/\b(CB|CARTE)(\s?[*xX]?\s?)\d{4}\b/gi, (_m, p: string) => `${p}*${DOT.repeat(4)}`);

  const maskCard = (digits: string): string => `${DOT.repeat(4)} ${DOT.repeat(4)} ${DOT.repeat(4)} ${digits.slice(-4)}`;

  // Numéro de carte groupé par 4 (4 groupes ou plus), ou 4-6-5 (American Express).
  out = out.replace(/\b\d{4}(?:[ -]\d{4}){3,4}\b/g, (m) => maskCard(m.replace(/\D/g, '')));
  out = out.replace(/\b\d{4}[ -]\d{6}[ -]\d{5}\b/g, (m) => maskCard(m.replace(/\D/g, '')));

  // Numéro de carte de 15 ou 16 chiffres collés.
  out = out.replace(/(?<![\d,.])\d{15,16}(?![\d]|[,.]\d)/g, (m) => maskCard(m));

  // Toute suite de 10 chiffres ou plus (numéro de compte, référence).
  out = out.replace(/\d{10,}/g, (m) => `${DOT.repeat(4)}${m.slice(-4)}`);

  return out;
}
