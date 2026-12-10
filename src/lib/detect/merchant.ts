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

/** Marques connues (les 8 premières sont fictives, utilisées par les relevés de démonstration). */
const BRANDS: Array<[compact: string, name: string]> = [
  ['STREAMFLIX', 'StreamFlix'],
  ['MUSICBOX', 'MusicBox'],
  ['CLOUDDRIVE', 'CloudDrive+'],
  ['GYMPLUS', 'GymPlus'],
  ['NEWSDAILY', 'NewsDaily'],
  ['BOXINTERNET', 'BoxInternet'],
  ['ENERGIEVERTE', 'ÉnergieVerte'],
  ['ANTIVIRUSPRO', 'AntiVirusPro'],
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
  // Streaming vidéo / TV
  ['AMAZONPRIMEVIDEO', 'Prime Video'],
  ['APPLETV', 'Apple TV+'],
  ['PARAMOUNT', 'Paramount+'],
  ['CRUNCHYROLL', 'Crunchyroll'],
  ['MOLOTOV', 'Molotov'],
  ['OCS', 'OCS'],
  ['SALTO', 'Salto'],
  ['TWITCH', 'Twitch'],
  ['RMCSPORT', 'RMC Sport'],
  ['BEINSPORTS', 'beIN Sports'],
  ['BEIN', 'beIN Sports'],
  // Musique / audio
  ['TIDAL', 'Tidal'],
  ['QOBUZ', 'Qobuz'],
  ['AUDIBLE', 'Audible'],
  ['STORYTEL', 'Storytel'],
  ['KOBO', 'Kobo'],
  ['KINDLEUNLIMITED', 'Kindle Unlimited'],
  // Presse
  ['MEDIAPART', 'Mediapart'],
  ['LIBERATION', 'Libération'],
  ['LEPARISIEN', 'Le Parisien'],
  ['LESECHOS', 'Les Echos'],
  ['COURRIERINTERNATIONAL', 'Courrier international'],
  ['TELERAMA', 'Télérama'],
  ['NEWYORKTIMES', 'New York Times'],
  ['LEPOINT', 'Le Point'],
  ['CAIRN', 'Cairn'],
  ['SUBSTACK', 'Substack'],
  // Télécoms et box
  ['SOSH', 'Sosh'],
  ['REDBYSFR', 'RED by SFR'],
  ['BBOX', 'Bbox'],
  ['LIVEBOX', 'Livebox'],
  ['SFRBOX', 'SFR Box'],
  ['LAPOSTEMOBILE', 'La Poste Mobile'],
  ['LEBARA', 'Lebara'],
  ['CORIOLIS', 'Coriolis'],
  ['PRIXTEL', 'Prixtel'],
  ['NRJMOBILE', 'NRJ Mobile'],
  ['CDISCOUNTMOBILE', 'Cdiscount Mobile'],
  ['AUCHANTELECOM', 'Auchan Télécom'],
  ['OVH', 'OVHcloud'],
  ['OVHCLOUD', 'OVHcloud'],
  ['BOUYGUESTELECOM', 'Bouygues Telecom'],
  // Salles de sport
  ['NEONESS', 'Neoness'],
  ['KEEPCOOL', 'Keepcool'],
  ['ONAIR', 'On Air'],
  ['LAFITNESS', 'LA Fitness'],
  ['ORANGEBLEUE', 'L\u2019Orange Bleue'],
  ['CMGSPORTSCLUB', 'CMG Sports Club'],
  ['ELANCIA', 'Elancia'],
  ['MOVIDA', 'Movida'],
  ['GYMLIB', 'Gymlib'],
  ['WELLPASS', 'Wellpass'],
  ['CLASSPASS', 'ClassPass'],
  ['ALTOCLIMB', 'Climbing District'],
  ['CLIMBINGDISTRICT', 'Climbing District'],
  ['ARKOSE', 'Arkose'],
  ['STRAVA', 'Strava'],
  ['DECATHLONCLUB', 'Decathlon Club'],
  // Cloud, logiciels
  ['ONEDRIVE', 'OneDrive'],
  ['GITHUB', 'GitHub'],
  ['NOTION', 'Notion'],
  ['CANVA', 'Canva'],
  ['FIGMA', 'Figma'],
  ['SLACK', 'Slack'],
  ['ZOOM', 'Zoom'],
  ['EVERNOTE', 'Evernote'],
  ['LASTPASS', 'LastPass'],
  ['ONEPASSWORD', '1Password'],
  ['BITWARDEN', 'Bitwarden'],
  ['PROTON', 'Proton'],
  ['PROTONVPN', 'Proton VPN'],
  ['EXPRESSVPN', 'ExpressVPN'],
  ['SURFSHARK', 'Surfshark'],
  ['NORTON', 'Norton'],
  ['KASPERSKY', 'Kaspersky'],
  ['MCAFEE', 'McAfee'],
  ['BITDEFENDER', 'Bitdefender'],
  ['AVAST', 'Avast'],
  ['AVG', 'AVG'],
  ['GOOGLESTORAGE', 'Google One'],
  ['GOOGLEWORKSPACE', 'Google Workspace'],
  ['APPLECOMBILL', 'Apple'],
  ['APPLESERVICES', 'Apple'],
  ['GOOGLEPLAY', 'Google Play'],
  ['DUOLINGO', 'Duolingo'],
  ['BABBEL', 'Babbel'],
  ['COURSERA', 'Coursera'],
  ['OPENCLASSROOMS', 'OpenClassrooms'],
  ['SKILLSHARE', 'Skillshare'],
  ['LINKEDIN', 'LinkedIn'],
  ['MIDJOURNEY', 'Midjourney'],
  ['ANTHROPIC', 'Anthropic'],
  ['CLAUDEAI', 'Claude'],
  // Assurances et mutuelles
  ['AXA', 'AXA'],
  ['MAIF', 'MAIF'],
  ['MACIF', 'MACIF'],
  ['MAAF', 'MAAF'],
  ['MATMUT', 'Matmut'],
  ['GROUPAMA', 'Groupama'],
  ['ALLIANZ', 'Allianz'],
  ['GENERALI', 'Generali'],
  ['AVIVA', 'Aviva'],
  ['MMA', 'MMA'],
  ['DIRECTASSURANCE', 'Direct Assurance'],
  ['LEOCARE', 'Leocare'],
  ['LEMONADE', 'Lemonade'],
  ['HARMONIEMUTUELLE', 'Harmonie Mutuelle'],
  ['MGEN', 'MGEN'],
  ['MALAKOFF', 'Malakoff Humanis'],
  ['HISCOX', 'Hiscox'],
  // Livraison, repas, courses
  ['AMAZONPRIMEMEMBERSHIP', 'Amazon Prime'],
  ['UBERONE', 'Uber One'],
  ['DELIVEROO', 'Deliveroo Plus'],
  ['HELLOFRESH', 'HelloFresh'],
  ['GOUSTO', 'Gousto'],
  ['COOKIDOO', 'Cookidoo'],
  ['QUITOQUE', 'Quitoque'],
  // Jeux
  ['PLAYSTATION', 'PlayStation'],
  ['PSPLUS', 'PlayStation Plus'],
  ['XBOX', 'Xbox'],
  ['GAMEPASS', 'Xbox Game Pass'],
  ['NINTENDO', 'Nintendo'],
  ['STEAM', 'Steam'],
  ['EPICGAMES', 'Epic Games'],
  ['UBISOFT', 'Ubisoft'],
  ['EAPLAY', 'EA Play'],
  ['BLIZZARD', 'Blizzard'],
  ['RIOTGAMES', 'Riot Games'],
  ['GEFORCENOW', 'GeForce Now'],
  // Divers
  ['TINDER', 'Tinder'],
  ['MEETIC', 'Meetic'],
  ['PARSHIP', 'Parship'],
  ['BUMBLE', 'Bumble'],
  ['PATREON', 'Patreon'],
  ['TIPEEE', 'Tipeee'],
  ['TOOGOODTOGO', 'Too Good To Go'],
  ['NAVIGO', 'Navigo'],
  ['IDFMOBILITES', 'Île-de-France Mobilités'],
  ['TOTALENERGIES', 'TotalEnergies'],
  ['EDF', 'EDF'],
  ['ENGIE', 'Engie'],
  ['OHMEGA', 'Ohm Énergie'],
  ['MINTENERGIE', 'Mint Énergie'],
  ['ILEK', 'ilek'],
  ['VATTENFALL', 'Vattenfall'],
  ['VEOLIA', 'Veolia'],
  ['SUEZ', 'Suez'],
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
  // Fenêtres de 1 à 3 mots consécutifs, mots vides inclus : « LE MONDE », « BASIC FIT », « FREE MOBILE ».
  const rawBare = s
    .split(/\s+/)
    .map((t) => t.replace(/\+/g, ''))
    .filter((t) => t.length > 1 && !/\d/.test(t));
  const windows = new Set<string>();
  for (let i = 0; i < rawBare.length; i++) {
    let acc = '';
    for (let j = i; j < Math.min(i + 3, rawBare.length); j++) {
      acc += rawBare[j];
      windows.add(acc);
    }
  }
  const matches = BRANDS.filter(([c]) => bare.includes(c) || windows.has(c) || (c.length >= 7 && compact.startsWith(c)));
  // En cas de plusieurs correspondances, la marque la plus spécifique (clé la plus longue) l'emporte.
  const brand = matches.reduce<(typeof BRANDS)[number] | undefined>((best, b) => (!best || b[0].length > best[0].length ? b : best), undefined);
  if (brand) {
    // Alias d'une même marque : la première entrée portant ce nom donne la clé de regroupement.
    const canonical = BRANDS.find(([, n]) => n === brand[1]) ?? brand;
    return { key: canonical[0], name: brand[1], known: true };
  }

  const kept = tokens.slice(0, 3);
  return {
    key: kept.join(' '),
    name: kept.map(titleCase).join(' '),
    known: hasKeyword,
  };
}
