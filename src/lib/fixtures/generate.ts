/**
 * Générateur de relevés FICTIFS (déterministe via une graine).
 * Marques inventées : StreamFlix, MusicBox, CloudDrive+, GymPlus, NewsDaily, BoxInternet,
 * ÉnergieVerte (montant variable mensuel) et AntiVirusPro (abonnement annuel).
 * Aucune donnée réelle. Un fichier par format décrit dans docs/formats-bancaires.md : structure
 * reconstituée d'après des sources publiques, non validée sur de vrais exports (voir profiles.ts).
 */
export interface RawTx {
  date: string; // ISO
  label: string;
  amount: number;
}

export interface FixtureFile {
  name: string;
  bytes: Uint8Array;
}

export const FICTIVE_BANNER = 'RELEVÉ FICTIF - données inventées, aucune valeur réelle';
export const FICTIVE_IBAN = 'FR7630004000031234567890143';
export const DEFAULT_SEED = 309;

/** PRNG mulberry32 */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r2 = (n: number): number => Math.round(n * 100) / 100;
const pad = (n: number): string => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number): string => `${y}-${pad(m)}-${pad(d)}`;

/** 13 mois d'historique (sept. 2025 → sept. 2026) : assez pour voir un abonnement annuel deux fois. */
const MONTHS: Array<[number, number]> = Array.from({ length: 13 }, (_, i) => [2025 + Math.floor((8 + i) / 12), ((8 + i) % 12) + 1]);
export const FIXTURE_PERIOD = { from: '2025-09-01', to: '2026-09-30' };

/** Transactions de base communes à tous les profils. */
export function baseTransactions(seed = DEFAULT_SEED): RawTx[] {
  const rng = makeRng(seed);
  // Flux séparé : ajouter ces lignes ne décale pas le bruit (courses, essence).
  const energyRng = makeRng(seed + 1);
  const out: RawTx[] = [];
  MONTHS.forEach(([y, m], idx) => {
    out.push({ date: iso(y, m, 1), label: 'VIR SEPA SALAIRE ACME FICTIVE', amount: 2150 });
    out.push({ date: iso(y, m, 3), label: 'PRLV SEPA GYMPLUS ABONNEMENT', amount: -29.9 });
    // Hausse de prix silencieuse : 13,49 puis 15,99 à partir du 3e mois.
    out.push({ date: iso(y, m, 5), label: 'PRLV SEPA STREAMFLIX', amount: idx < 2 ? -13.49 : -15.99 });
    out.push({ date: iso(y, m, 12), label: 'PAIEMENT CB MUSICBOX PREMIUM', amount: -10.99 });
    // Doublon : MusicBox débité deux fois le même jour au 3e mois.
    if (idx === 2) out.push({ date: iso(y, m, 12), label: 'PAIEMENT CB MUSICBOX PREMIUM', amount: -10.99 });
    out.push({ date: iso(y, m, 20), label: 'PAIEMENT CB*1234 CLOUDDRIVE+', amount: -2.99 });
    // Essai gratuit à 0 € devenu payant.
    out.push({ date: iso(y, m, 22), label: 'PAIEMENT CB NEWSDAILY', amount: idx === 0 ? 0 : -7.99 });
    out.push({ date: iso(y, m, 28), label: 'PRLV SEPA BOXINTERNET', amount: -29.99 });
    // Fournisseur d'énergie fictif : date fixe, montant variable (saisonnalité + aléa), environ 45 à 95 €.
    const season = Math.cos(((m - 1) / 12) * 2 * Math.PI);
    out.push({
      date: iso(y, m, 8),
      label: 'PRLV SEPA ÉNERGIEVERTE FACTURE',
      amount: -r2(70 + 18 * season + (energyRng() - 0.5) * 12),
    });
    // Abonnement annuel fictif : débité à l'ouverture de l'historique, puis un an plus tard.
    if (idx === 0 || idx === 12) out.push({ date: iso(y, m, 17), label: 'PAIEMENT CB ANTIVIRUSPRO RENOUVELLEMENT', amount: -39.99 });
    // Bruit : courses et essence.
    for (let i = 0; i < 6; i++) {
      const shops = ['CARREFOUR CITY', 'MARCHE BIO DU CENTRE', 'BOULANGERIE DU COIN', 'SUPERMARCHE LECLAIR'];
      out.push({
        date: iso(y, m, 2 + Math.floor(rng() * 26)),
        label: `PAIEMENT CB ${shops[Math.floor(rng() * shops.length)] ?? 'COURSES'}`,
        amount: -r2(8 + rng() * 82),
      });
    }
    for (let i = 0; i < 2; i++) {
      out.push({
        date: iso(y, m, 4 + Math.floor(rng() * 24)),
        label: 'PAIEMENT CB STATION ESSENCE TOTALPLUS',
        amount: -r2(35 + rng() * 30),
      });
    }
  });
  // Libellé contenant un IBAN : doit être masqué à l'import.
  out.push({ date: iso(2025, 10, 15), label: `VIR SEPA M. EXEMPLE ${FICTIVE_IBAN}`, amount: -120 });
  return out
    .map((t, i) => ({ t, i }))
    .sort((a, b) => a.t.date.localeCompare(b.t.date) || a.i - b.i)
    .map(({ t }) => t);
}

export const toFr = (iso_: string): string => `${iso_.slice(8, 10)}/${iso_.slice(5, 7)}/${iso_.slice(0, 4)}`;

export function formatFrAmount(n: number, forceSign = false): string {
  const [int = '0', dec = '00'] = Math.abs(n).toFixed(2).split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const sign = n < 0 ? '-' : forceSign && n > 0 ? '+' : '';
  return `${sign}${grouped},${dec}`;
}

const quote = (s: string): string => `"${s.replace(/"/g, '""')}"`;

/** Encodeur windows-1252 minimal (Latin-1 + €). */
export function encodeWindows1252(s: string): Uint8Array {
  const bytes: number[] = [];
  for (const ch of s) {
    const c = ch.codePointAt(0) ?? 63;
    if (ch === '€') bytes.push(0x80);
    else if (c < 256) bytes.push(c);
    else bytes.push(63);
  }
  return Uint8Array.from(bytes);
}

const encodeUtf8 = (s: string, bom = false): Uint8Array => {
  const body = new TextEncoder().encode(s);
  return bom ? Uint8Array.from([0xef, 0xbb, 0xbf, ...body]) : body;
};

export interface CsvFixture extends FixtureFile {
  /** Identifiant de profil que le parseur doit détecter sur ce fichier. */
  profile: string;
}

type Formatter = (txs: RawTx[]) => CsvFixture;

interface AmountOptions {
  /** Séparateur de milliers (espace, espace insécable ou rien). */
  group?: ' ' | ' ' | '';
  /** Signe + explicite sur les montants positifs. */
  plus?: boolean;
  /** Décimales non complétées : « -6,4 », « 300 ». */
  trim?: boolean;
  /** Point décimal plutôt que virgule. */
  dot?: boolean;
}

/** Montant formaté à la manière d'un export bancaire (valeur absolue ou signée selon `abs`). */
function fmt(n: number, o: AmountOptions = {}, abs = false): string {
  const v = abs ? Math.abs(n) : n;
  const [int = '0', rawDec = '00'] = Math.abs(v).toFixed(2).split('.');
  const dec = o.trim ? rawDec.replace(/0+$/, '') : rawDec;
  const grouped = o.group ? int.replace(/\B(?=(\d{3})+(?!\d))/g, o.group) : int;
  const sign = v < 0 ? '-' : o.plus && v > 0 ? '+' : '';
  return `${sign}${grouped}${dec ? (o.dot ? '.' : ',') + dec : ''}`;
}

const toFrDash = (iso_: string): string => `${iso_.slice(8, 10)}-${iso_.slice(5, 7)}-${iso_.slice(0, 4)}`;
const toFr2 = (iso_: string): string => `${iso_.slice(8, 10)}/${iso_.slice(5, 7)}/${iso_.slice(2, 4)}`;
const words = (label: string, n: number): string => label.split(' ').slice(0, n).join(' ');
const joinLines = (lines: string[], eol = '\r\n'): string => lines.join(eol) + eol;
/** Entoure de guillemets seulement si le champ contient le séparateur, un guillemet ou un retour ligne. */
const q = (s: string, delimiter: string): string => (new RegExp(`[${delimiter}"\\n]`).test(s) ? quote(s) : s);

const kindOf = (label: string): string =>
  label.startsWith('PAIEMENT CB') ? 'Carte' : label.startsWith('PRLV') ? 'Prélèvement' : label.startsWith('VIR') ? 'Virement' : '';

const ACCOUNT = '00040123456';


// ---------------------------------------------------------------------------------------------
// Un formateur par format décrit dans docs/formats-bancaires.md. Structure fidèle (préambule,
// encodage, guillemets, « ; » final, absence d'en-tête…), contenu entièrement inventé.
// ---------------------------------------------------------------------------------------------

/** BNP Paribas, export actuel (CSV réenregistré depuis le .xls) : préambule + ligne vide, dates à tirets. */
const bnp: Formatter = (txs) => ({
  name: 'releve-bnp.csv',
  profile: 'bnp',
  bytes: encodeWindows1252(
    joinLines([
      'Compte de chèques ****1234 FICTIF;Solde au 30/09/2026;1234,56',
      '',
      'Date operation;Categorie operation;Sous Categorie operation;Libelle operation;Montant operation;Pointage operation;Commentaire operation',
      ...txs.map((t) => `${toFrDash(t.date)};${t.amount >= 0 ? 'Revenus' : 'Dépenses'};Divers;${t.label};${fmt(t.amount)};;`),
    ]),
  ),
});

/** BNP Paribas, CSV de 2018 : séparateur « , », point décimal, pas de « Sous Categorie ». */
const bnp2018: Formatter = (txs) => ({
  name: 'releve-bnp-2018.csv',
  profile: 'bnp',
  bytes: encodeWindows1252(
    joinLines(
      [
        'Compte de chèques ****1234 FICTIF,Solde au 30/09/2026,1234.56',
        '',
        'Date operation,Categorie operation,Libelle operation,Montant operation,Pointage operation,Commentaire operation',
        ...txs.map((t) => `${toFrDash(t.date)},Divers,${q(t.label, ',')},${fmt(t.amount, { dot: true })},,`),
      ],
      '\n',
    ),
  ),
});

/** BNP Paribas, ancien export `E<chiffres>.csv` : ISO-8859-1, AUCUN en-tête, première ligne de solde. */
const bnpAncien: Formatter = (txs) => ({
  name: 'releve-bnp-ancien.csv',
  profile: 'bnp-ancien',
  bytes: encodeWindows1252(
    joinLines([
      '31/08/2025;;;SOLDE;1 234,56',
      ...txs.map((t) => `${toFr(t.date)};Divers;Divers;${t.label};${fmt(t.amount, { group: ' ' })}`),
    ]),
  ),
});

/** Société Générale particuliers : préambule de compte (`="…"`), ligne vide, Windows-1252. */
const sg: Formatter = (txs) => ({
  name: 'releve-societe-generale.csv',
  profile: 'sg',
  bytes: encodeWindows1252(
    joinLines([
      `="${ACCOUNT}";01/09/2025;30/09/2026;${txs.length};30/09/2026;1234,37 EUR`,
      '',
      "Date de l'opération;Libellé;Détail de l'écriture;Montant de l'opération;Devise",
      ...txs.map(
        (t) => `${toFr(t.date)};${quote(words(t.label, 2))};${quote(t.label)};${quote(fmt(t.amount, { group: ' ' }))};EUR`,
      ),
    ]),
  ),
});

/** Société Générale professionnels : 5 lignes de préambule (dont un IBAN), Débit/Crédit, lignes de continuation. */
const sgPro: Formatter = (txs) => {
  const rows: string[] = [];
  txs.forEach((t, i) => {
    const split = i % 5 === 0 && t.label.split(' ').length >= 4;
    const nature = split ? words(t.label, 3) : t.label;
    const debit = t.amount < 0 ? fmt(t.amount, { group: ' ' }) : '';
    const credit = t.amount >= 0 ? fmt(t.amount, { group: ' ' }) : '';
    const f = [toFr(t.date), nature, debit, credit, 'EUR', toFr(t.date), ''];
    rows.push(f.map(quote).join(';'));
    if (split) rows.push(['', t.label.split(' ').slice(3).join(' '), '', '', '', '', ''].map(quote).join(';'));
  });
  return {
    name: 'releve-societe-generale-pro.csv',
    profile: 'sg-pro',
    bytes: encodeWindows1252(
      joinLines([
        'Agence;00000 AGENCE FICTIVE',
        `Compte;${FICTIVE_IBAN}`,
        'Type de compte;Compte courant professionnel FICTIF',
        'Solde au;30/09/2026',
        'Solde;1234,37',
        'Date;Nature de l\'opération;Débit;Crédit;Devise;Date de valeur;Libellé interbancaire',
        ...rows,
      ]),
    ),
  };
};

/** Crédit Agricole : préambule d'une dizaine de lignes, débits POSITIFS, libellés sur plusieurs lignes, « ; » final. */
const ca: Formatter = (txs) => ({
  name: 'releve-credit-agricole.csv',
  profile: 'ca',
  bytes: encodeWindows1252(
    joinLines([
      'Téléchargement du 10/12/2026;',
      'M. EXEMPLE FICTIF;',
      '',
      `CCHQ no ${ACCOUNT};`,
      'Solde au 30/09/26 : 1 234,56 EUR;',
      '',
      `Liste des opérations du compte entre le 01/09/2025 et le 30/09/2026;`,
      '',
      '',
      'Date;Libellé;Débit euros;Crédit euros;',
      ...txs.map((t, i) => {
        const label = i % 4 === 0 && t.label.includes(' ') ? `${words(t.label, 2)}\n      ${t.label.split(' ').slice(2).join(' ')}` : t.label;
        const debit = t.amount < 0 ? fmt(t.amount, { group: ' ' }, true) : '';
        const credit = t.amount >= 0 ? fmt(t.amount, { group: ' ' }) : '';
        return `${toFr(t.date)};${quote(label)};${debit};${credit};`;
      }),
    ]),
  ),
});

/** LCL : AUCUN en-tête, colonnes par position, lignes de solde à 4 champs au début et à la fin, montants sans décimales. */
const lcl: Formatter = (txs) => ({
  name: 'releve-lcl.csv',
  profile: 'lcl',
  bytes: encodeWindows1252(
    joinLines(
      [
        `31/08/2025;1234,56;;${ACCOUNT}`,
        ...txs.map((t) => {
          const [debitLabel, creditLabel] = t.amount < 0 ? [t.label, ''] : ['', t.label];
          return [toFr(t.date), fmt(t.amount, { trim: true }), kindOf(t.label), '', debitLabel, creditLabel, '', t.amount < 0 ? 'Dépense' : 'Revenu'].join(';');
        }),
        `30/09/2026;1234,37;;${ACCOUNT}`,
      ],
      '\n',
    ),
  ),
});

type BoursoVariant = '2019' | '2022' | '2024';
const BOURSO_HEADERS: Record<BoursoVariant, string> = {
  '2019': 'dateOp;dateVal;label;category;categoryParent;amount;accountNum;accountLabel;accountbalance',
  '2022': 'dateOp;dateVal;label;category;categoryParent;amount;comment;accountNum;accountLabel;accountbalance',
  '2024': 'dateOp;dateVal;label;category;categoryParent;supplierFound;amount;comment;accountNum;accountLabel;accountbalance',
};

/** Boursorama (anglais) : dates ISO, montant à virgule, solde à point, plus récentes d'abord. */
const boursorama =
  (variant: BoursoVariant, name: string): Formatter =>
  (txs) => ({
    name,
    profile: 'boursorama',
    bytes: encodeUtf8(
      joinLines(
        [
          BOURSO_HEADERS[variant],
          ...[...txs].reverse().map((t) => {
            const amount = quote(fmt(t.amount, { group: ' ' }));
            const tail = [ACCOUNT, 'COMPTE FICTIF', '1000.00'];
            const head = [t.date, t.date, quote(t.label), 'Divers', 'Divers'];
            const mid = variant === '2019' ? [amount] : variant === '2022' ? [amount, ''] : ['', amount, ''];
            return [...head, ...mid, ...tail].join(';');
          }),
        ],
        '\n',
      ),
      variant !== '2019',
    ),
  });

/** Boursorama, variante française de 2026 : deux colonnes « Solde » (la PREMIÈRE est le montant). */
const boursoramaFr: Formatter = (txs) => ({
  name: 'releve-boursorama-fr.csv',
  profile: 'boursorama-fr',
  bytes: encodeUtf8(
    joinLines(
      [
        '"Date Opération";"Date Valeur";Libellé;"Libellé Suggéré";Catégorie;"Catégorie Parente";Solde;Commentaire;"Numéro Compte";"Libellé Compte";Solde;Pointage',
        ...[...txs].reverse().map((t) =>
          [t.date, t.date, quote(t.label), quote(words(t.label, 3)), 'Divers', 'Divers', quote(fmt(t.amount, { group: ' ', plus: true })), '', ACCOUNT, 'COMPTE FICTIF', quote('1 000,00'), ''].join(';'),
        ),
      ],
      '\n',
    ),
    true,
  ),
});

/** Crédit Mutuel / CIC, deux colonnes de montant : sans préambule, débit négatif. */
const cmcic: Formatter = (txs) => ({
  name: 'releve-credit-mutuel-cic.csv',
  profile: 'cm-cic',
  bytes: encodeWindows1252(
    joinLines([
      'Date;Date de valeur;Débit;Crédit;Libellé;Solde',
      ...txs.map((t) => `${toFr(t.date)};${toFr(t.date)};${t.amount < 0 ? fmt(t.amount) : ''};${t.amount >= 0 ? fmt(t.amount) : ''};${t.label};`),
    ]),
  ),
});

/** Crédit Mutuel / CIC, une colonne de montant, point décimal (format réglable au téléchargement). */
const cmcic1: Formatter = (txs) => ({
  name: 'releve-credit-mutuel-cic-1col.csv',
  profile: 'cm-cic',
  bytes: encodeWindows1252(
    joinLines([
      'Date;Date de valeur;Montant;Libellé;Solde',
      ...txs.map((t) => `${toFr(t.date)};${toFr(t.date)};${fmt(t.amount, { dot: true })};${t.label};`),
    ]),
  ),
});

/** La Banque Postale : préambule clé;valeur, libellés entre guillemets complétés d'espaces, plus récentes d'abord. */
const lbp: Formatter = (txs) => ({
  name: 'releve-la-banque-postale.csv',
  profile: 'lbp',
  bytes: encodeWindows1252(
    joinLines([
      'Numéro Compte ;0000000A000',
      'Type ;CCP',
      'Compte tenu en ;euros',
      'Date ;30/09/2026',
      'Solde (EUROS) ;78,01',
      '',
      'Date;Libellé;Montant(EUROS)',
      ...[...txs].reverse().map((t) => `${toFr(t.date)};${quote(t.label.padEnd(50))};${fmt(t.amount)}`),
    ]),
  ),
});

/** Caisse d'Épargne / Banque Populaire, format actuel : 13 colonnes, Debit négatif, Credit avec « + ». */
const bpce: Formatter = (txs) => ({
  name: 'releve-caisse-epargne.csv',
  profile: 'bpce',
  bytes: encodeWindows1252(
    joinLines([
      'Date de comptabilisation;Libelle simplifie;Libelle operation;Reference;Informations complementaires;Type operation;Categorie;Sous categorie;Debit;Credit;Date operation;Date de valeur;Pointage operation',
      ...txs.map((t, i) =>
        [
          toFr(t.date),
          words(t.label, 3),
          t.label,
          `REF${1000 + i}`,
          '',
          kindOf(t.label),
          'Divers',
          '',
          t.amount < 0 ? fmt(t.amount) : '',
          t.amount >= 0 ? fmt(t.amount, { plus: true }) : '',
          toFr(t.date),
          toFr(t.date),
          '',
        ].join(';'),
      ),
    ]),
  ),
});

/** Caisse d'Épargne, ancien format : 3 lignes de préambule, dates à 2 chiffres, solde de début en dernière ligne. */
const bpceAncien: Formatter = (txs) => ({
  name: 'releve-caisse-epargne-ancien.csv',
  profile: 'bpce-ancien',
  bytes: encodeWindows1252(
    joinLines([
      'Code banque : 12345;Code agence : 67890;',
      `Compte : ${ACCOUNT};;`,
      'Solde en fin de période : 1 234,56;;',
      "Date;Numéro d'opération;Libellé;Débit;Crédit;Détail;",
      ...txs.map(
        (t, i) => `${toFr2(t.date)};${1000 + i};${t.label};${t.amount < 0 ? fmt(t.amount, {}, true) : ''};${t.amount >= 0 ? fmt(t.amount) : ''};;`,
      ),
      '01/09/25;;SOLDE DEBUT;;1 234,56;;',
    ]),
  ),
});

/** Fortuneo : « ; » final, débit déjà négatif, décimales non complétées. */
const fortuneo: Formatter = (txs) => ({
  name: 'releve-fortuneo.csv',
  profile: 'fortuneo',
  bytes: encodeWindows1252(
    joinLines([
      'Date opération;Date valeur;libellé;Débit;Crédit;',
      ...txs.map(
        (t) => `${toFr(t.date)};${toFr(t.date)};${t.label};${t.amount < 0 ? fmt(t.amount, { trim: true }) : ''};${t.amount >= 0 ? fmt(t.amount, { trim: true }) : ''};`,
      ),
    ]),
  ),
});

/** Revolut : un virement avec frais (montant − frais = débit réel) et des lignes non terminées à ignorer. */
const FEE_LABEL = 'VIR SEPA M. EXEMPLE';
function revolutRows(txs: RawTx[], fr: boolean): string[] {
  const state = fr
    ? { done: 'TERMINÉ', pending: 'EN ATTENTE', reverted: 'ANNULÉ', declined: 'REFUSÉ' }
    : { done: 'COMPLETED', pending: 'PENDING', reverted: 'REVERTED', declined: 'DECLINED' };
  const product = fr ? 'Actuel' : 'Current';
  const extras: Array<[string, string, string, string]> = [
    ['PAIEMENT CB EN ATTENTE', '-12.00', state.pending, ''],
    ['PAIEMENT CB ANNULE', '-25.00', state.reverted, 'x'],
    ['PAIEMENT CB REFUSE', '-60.00', state.declined, 'x'],
  ];
  const rows: string[] = [];
  txs.forEach((t, i) => {
    const fee = t.label.startsWith(FEE_LABEL) ? 0.5 : 0;
    const hh = pad(8 + (i % 10));
    const started = `${t.date} ${hh}:12:33`;
    const completed = `${t.date} ${pad(8 + (i % 10) + 1)}:02:11`;
    const type = t.amount >= 0 ? 'TRANSFER' : t.label.startsWith('PAIEMENT CB') ? 'CARD_PAYMENT' : 'TRANSFER';
    rows.push([type, product, started, completed, q(t.label, ','), fmt(t.amount + fee, { dot: true }), fmt(fee, { dot: true }), 'EUR', state.done, '1000.00'].join(','));
    const extra = extras[Math.floor(i / 40)];
    if (i % 40 === 20 && extra) {
      const [label, amount, st, done] = extra;
      rows.push(['CARD_PAYMENT', product, started, done ? completed : '', label, amount, '0.00', 'EUR', st, ''].join(','));
    }
  });
  return rows;
}

const revolut: Formatter = (txs) => ({
  name: 'releve-revolut.csv',
  profile: 'revolut',
  bytes: encodeUtf8(
    joinLines(['Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance', ...revolutRows(txs, false)], '\n'),
  ),
});

const revolutFr: Formatter = (txs) => ({
  name: 'releve-revolut-fr.csv',
  profile: 'revolut-fr',
  bytes: encodeUtf8(
    joinLines(['Type,Produit,Date de début,Date de fin,Description,Montant,Frais,Devise,État,Solde', ...revolutRows(txs, true)], '\n'),
  ),
});

/** Format maison (en-têtes anglais, dates ISO) : exerce le profil générique. */
const generic: Formatter = (txs) => ({
  name: 'releve-generique.csv',
  profile: 'generique',
  bytes: encodeUtf8(
    [FICTIVE_BANNER, 'date,description,amount', ...txs.map((t) => `${t.date},${quote(t.label)},${t.amount.toFixed(2)}`)].join('\n') + '\n',
  ),
});

export const CSV_FORMATTERS: Record<string, Formatter> = {
  bnp,
  'bnp-2018': bnp2018,
  'bnp-ancien': bnpAncien,
  sg,
  'sg-pro': sgPro,
  ca,
  lcl,
  boursorama: boursorama('2024', 'releve-boursorama.csv'),
  'boursorama-2022': boursorama('2022', 'releve-boursorama-2022.csv'),
  'boursorama-2019': boursorama('2019', 'releve-boursorama-2019.csv'),
  'boursorama-fr': boursoramaFr,
  'cm-cic': cmcic,
  'cm-cic-1col': cmcic1,
  lbp,
  bpce,
  'bpce-ancien': bpceAncien,
  fortuneo,
  revolut,
  'revolut-fr': revolutFr,
  generique: generic,
};

export function generateCsvFixtures(seed = DEFAULT_SEED): CsvFixture[] {
  const txs = baseTransactions(seed);
  return Object.values(CSV_FORMATTERS).map((f) => f(txs));
}
