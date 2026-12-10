const DOT = '•';

/**
 * Masque les données sensibles d'un libellé : IBAN, numéros de carte,
 * numéros de compte / longues suites de chiffres, « CB*1234 ».
 * On ne conserve au plus que les 4 derniers caractères.
 */
export function maskSensitive(label: string): string {
  let out = label;

  // IBAN (ex. FR76 3000 4000 0312 3456 7890 143) : pays + clé conservés, 4 derniers caractères gardés.
  out = out.replace(
    /\b([A-Z]{2})(\d{2})((?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?)\b/g,
    (_m, cc: string, key: string, rest: string) => {
      const compact = rest.replace(/ /g, '');
      return `${cc}${key} ${DOT.repeat(4)} ${DOT.repeat(4)} ${compact.slice(-4)}`;
    },
  );

  // Carte : « CB*1234 », « CB 1234 », « CARTE X1234 » : les 4 chiffres sont masqués.
  out = out.replace(/\b(CB|CARTE)(\s?[*xX]?\s?)\d{4}\b/gi, (_m, p: string) => `${p}*${DOT.repeat(4)}`);

  // Numéro de carte groupé par 4 (4 groupes ou plus).
  out = out.replace(
    /\b\d{4}(?:[ -]\d{4}){3,4}\b/g,
    (m) => `${DOT.repeat(4)} ${DOT.repeat(4)} ${DOT.repeat(4)} ${m.replace(/\D/g, '').slice(-4)}`,
  );

  // Toute suite de 10 chiffres ou plus (numéro de compte, référence).
  out = out.replace(/\d{10,}/g, (m) => `${DOT.repeat(4)}${m.slice(-4)}`);

  return out;
}
