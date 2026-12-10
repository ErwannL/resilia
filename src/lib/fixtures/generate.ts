/**
 * Générateur de relevés FICTIFS (déterministe via une graine).
 * Marques inventées : StreamFlix, MusicBox, CloudDrive+, GymPlus, NewsDaily, BoxInternet,
 * ÉnergieVerte (montant variable mensuel) et AntiVirusPro (abonnement annuel).
 * Aucune donnée réelle. Les formats par banque sont des APPROXIMATIONS (voir profiles.ts).
 */
import { PDFDocument, StandardFonts } from 'pdf-lib';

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

const toFr = (iso_: string): string => `${iso_.slice(8, 10)}/${iso_.slice(5, 7)}/${iso_.slice(0, 4)}`;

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

type Formatter = (txs: RawTx[]) => FixtureFile;

const BANNER = FICTIVE_BANNER;

const bnp: Formatter = (txs) => ({
  name: 'releve-bnp.csv',
  bytes: encodeUtf8(
    [
      BANNER,
      `Compte;${FICTIVE_IBAN.replace(/(.{4})/g, '$1 ').trim()}`,
      '',
      'Date operation;Libelle simplifie;Libelle operation;Reference;Montant;Devise',
      ...txs.map(
        (t, i) =>
          `${toFr(t.date)};${t.label.split(' ').slice(0, 3).join(' ')};${t.label};REF${1000 + i};${formatFrAmount(t.amount)};EUR`,
      ),
    ].join('\r\n') + '\r\n',
    true,
  ),
});

const sg: Formatter = (txs) => ({
  name: 'releve-societe-generale.csv',
  bytes: encodeWindows1252(
    [
      BANNER,
      'Période : septembre 2025 à septembre 2026',
      '',
      "Date de l'opération;Libellé;Détail de l'écriture;Montant de l'opération;Devise",
      ...txs.map(
        (t) =>
          `${toFr(t.date)};${quote(t.label.split(' ').slice(0, 2).join(' '))};${quote(t.label)};${quote(formatFrAmount(t.amount))};EUR`,
      ),
    ].join('\r\n') + '\r\n',
  ),
});

const ca: Formatter = (txs) => ({
  name: 'releve-credit-agricole.csv',
  bytes: encodeWindows1252(
    [
      BANNER,
      'Compte courant fictif;',
      '',
      'Date;Libellé;Débit euros;Crédit euros',
      ...txs.map(
        (t) =>
          `${toFr(t.date)};${quote(t.label)};${t.amount < 0 ? formatFrAmount(-t.amount) : ''};${t.amount >= 0 ? formatFrAmount(t.amount) : ''}`,
      ),
    ].join('\r\n') + '\r\n',
  ),
});

const lcl: Formatter = (txs) => ({
  name: 'releve-lcl.csv',
  bytes: encodeUtf8(
    [
      BANNER,
      'Date;Montant;Libellé;Catégorie',
      ...txs.map((t) => `${toFr(t.date)};${formatFrAmount(t.amount)};${t.label};${t.amount < 0 ? 'Dépense' : 'Revenu'}`),
    ].join('\n') + '\n',
  ),
});

const boursorama: Formatter = (txs) => ({
  name: 'releve-boursorama.csv',
  bytes: encodeUtf8(
    [
      BANNER,
      'dateOp;dateVal;label;amount;category;categoryParent;supplierFound;accountNum;accountLabel;accountbalance',
      ...[...txs]
        .reverse()
        .map(
          (t) =>
            `${t.date};${t.date};${quote(t.label)};${quote(formatFrAmount(t.amount))};Divers;Divers;;00040123456;COMPTE FICTIF;"1 000,00"`,
        ),
    ].join('\n') + '\n',
  ),
});

const cmcic: Formatter = (txs) => ({
  name: 'releve-credit-mutuel-cic.csv',
  bytes: encodeWindows1252(
    [
      BANNER,
      'Date;Date de valeur;Débit;Crédit;Libellé;Solde',
      ...txs.map(
        (t) =>
          `${toFr(t.date)};${toFr(t.date)};${t.amount < 0 ? formatFrAmount(t.amount) : ''};${t.amount >= 0 ? formatFrAmount(t.amount) : ''};${t.label};`,
      ),
    ].join('\r\n') + '\r\n',
  ),
});

const generic: Formatter = (txs) => ({
  name: 'releve-generique.csv',
  bytes: encodeUtf8(
    [
      BANNER,
      'date,description,amount',
      ...txs.map((t) => `${t.date},${quote(t.label)},${t.amount.toFixed(2)}`),
    ].join('\n') + '\n',
  ),
});

export const CSV_FORMATTERS: Record<string, Formatter> = {
  bnp,
  sg,
  ca,
  lcl,
  boursorama,
  'cm-cic': cmcic,
  generique: generic,
};

export function generateCsvFixtures(seed = DEFAULT_SEED): Array<FixtureFile & { profile: string }> {
  const txs = baseTransactions(seed);
  return Object.entries(CSV_FORMATTERS).map(([profile, f]) => ({ profile, ...f(txs) }));
}

/** PDF texte (non scanné) : mêmes transactions que les CSV, dates JJ/MM/AAAA, montants signés. */
export async function generatePdfFixture(seed = DEFAULT_SEED): Promise<FixtureFile> {
  const txs = baseTransactions(seed);
  const doc = await PDFDocument.create();
  doc.setCreationDate(new Date('2026-01-01T00:00:00Z'));
  doc.setModificationDate(new Date('2026-01-01T00:00:00Z'));
  doc.setProducer('RESILIA fixtures');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const perPage = 40;
  for (let start = 0; start < txs.length; start += perPage) {
    const page = doc.addPage([595, 842]);
    let y = 800;
    page.drawText(FICTIVE_BANNER, { x: 40, y, size: 11, font });
    y -= 20;
    page.drawText('Releve du 01/09/2025 au 30/09/2026', { x: 40, y, size: 10, font });
    y -= 24;
    for (const t of txs.slice(start, start + perPage)) {
      page.drawText(toFr(t.date), { x: 40, y, size: 9, font });
      page.drawText(t.label, { x: 120, y, size: 9, font });
      const amt = formatFrAmount(t.amount);
      page.drawText(amt, { x: 540 - font.widthOfTextAtSize(amt, 9), y, size: 9, font });
      y -= 16;
    }
  }
  return { name: 'releve-fictif.pdf', bytes: await doc.save() };
}
