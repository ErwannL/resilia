import type { Transaction } from '../import/types';
import { addDays, addMonths, daysBetween, formatFrDate } from './dates';
import { normalizeMerchant } from './merchant';
import {
  MIN_CONFIDENCE,
  type Alert,
  type DetectionResult,
  type AmountKind,
  type Period,
  type Signal,
  type Subscription,
} from './types';

/** Fenêtres (en jours) d'un intervalle « normal » pour chaque périodicité. */
const PERIOD_RANGES: Record<Period, [min: number, max: number]> = {
  weekly: [5, 9],
  monthly: [26, 35],
  quarterly: [80, 102],
  yearly: [350, 380],
};
const PERIOD_ORDER: Period[] = ['weekly', 'monthly', 'quarterly', 'yearly'];
/** Part minimale d'intervalles réguliers pour retenir une périodicité. */
const MIN_REGULARITY = 0.6;
/** Écart maximal (jours) pour considérer deux paiements identiques comme un doublon. */
const DUPLICATE_WINDOW_DAYS = 3;
/** Paiement de test / essai : montant inférieur ou égal à 1 €. */
const TRIAL_MAX = 1;
const EPS = 0.005;
/** Montants variables : coefficient de variation maximal et régularité minimale des dates. */
const VARIABLE_MAX_CV = 0.35;
const VARIABLE_MIN_REGULARITY = 0.8;
/** Sous ce coefficient de variation, le montant est considéré comme fixe. */
const FIXED_MAX_CV = 0.05;

interface Debit {
  id: string;
  date: string;
  /** Montant absolu (≥ 0). */
  amount: number;
}

const r2 = (n: number): number => Math.round(n * 100) / 100;
const eur = (n: number): string => `${n.toFixed(2).replace('.', ',')} €`;

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  if (s.length === 0) return 0;
  return s.length % 2 ? (s[mid] as number) : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
}

function classifyPeriod(dates: string[]): { period: Period; regularity: number; medianDays: number } | null {
  if (dates.length < 2) return null;
  const intervals: number[] = [];
  for (let i = 1; i < dates.length; i++) intervals.push(daysBetween(dates[i - 1] as string, dates[i] as string));
  const med = median(intervals);
  const period = PERIOD_ORDER.find((p) => {
    const [lo, hi] = PERIOD_RANGES[p];
    return med >= lo && med <= hi;
  });
  if (!period) return null;
  const [lo, hi] = PERIOD_RANGES[period];
  const regular = intervals.filter((d) => d >= lo && d <= hi).length;
  const regularity = regular / intervals.length;
  if (regularity < MIN_REGULARITY) return null;
  return { period, regularity, medianDays: med };
}

/** Retire les doublons (même montant, ≤ 3 jours d'écart) ; renvoie la série propre et les doublons. */
function splitDuplicates(debits: Debit[]): { series: Debit[]; duplicates: Array<{ dup: Debit; original: Debit }> } {
  const series: Debit[] = [];
  const duplicates: Array<{ dup: Debit; original: Debit }> = [];
  for (const d of debits) {
    const original =
      d.amount > EPS
        ? series.find((k) => Math.abs(k.amount - d.amount) < EPS && Math.abs(daysBetween(k.date, d.date)) <= DUPLICATE_WINDOW_DAYS)
        : undefined;
    if (original) duplicates.push({ dup: d, original });
    else series.push(d);
  }
  return { series, duplicates };
}

function nextDate(last: string, period: Period): string {
  switch (period) {
    case 'weekly':
      return addDays(last, 7);
    case 'monthly':
      return addMonths(last, 1);
    case 'quarterly':
      return addMonths(last, 3);
    case 'yearly':
      return addMonths(last, 12);
  }
}

const MONTHLY_FACTOR: Record<Period, number> = { weekly: 52 / 12, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12 };

/** Dernier changement de prix à la hausse, si l'ancien prix était stable (≥ 2 paiements identiques). */
function findPriceIncrease(paid: Debit[]): Extract<Signal, { type: 'price_increase' }> | null {
  const n = paid.length;
  if (n < 3) return null;
  const last = paid[n - 1] as Debit;
  let start = n - 1;
  while (start > 0 && Math.abs((paid[start - 1] as Debit).amount - last.amount) < EPS) start--;
  if (start < 2) return null; // il faut au moins 2 anciens paiements
  const prev = paid[start - 1] as Debit;
  if (Math.abs((paid[start - 2] as Debit).amount - prev.amount) >= EPS) return null; // ancien prix non stable
  if (last.amount <= prev.amount + EPS) return null;
  const percent = Math.round(((last.amount - prev.amount) / prev.amount) * 1000) / 10;
  if (percent < 1) return null;
  return {
    type: 'price_increase',
    oldAmount: r2(prev.amount),
    newAmount: r2(last.amount),
    percent,
    date: (paid[start] as Debit).date,
  };
}

interface Score {
  confidence: number;
  reasons: string[];
  amountKind: AmountKind;
  /** Coefficient de variation des montants. */
  cv: number;
}

function amountStats(amounts: number[]): { mean: number; cv: number; changes: number } {
  let changes = 0;
  for (let i = 1; i < amounts.length; i++) if (Math.abs((amounts[i] as number) - (amounts[i - 1] as number)) >= EPS) changes++;
  const mean = amounts.reduce((a, b) => a + b, 0) / (amounts.length || 1);
  const sd = Math.sqrt(amounts.reduce((a, b) => a + (b - mean) ** 2, 0) / (amounts.length || 1));
  return { mean, cv: mean > 0 ? sd / mean : 0, changes };
}

/** Série variable : dates très régulières, montants qui bougent mais dans une fourchette raisonnable. */
function isVariable(amounts: number[], regularity: number): boolean {
  const { cv, changes } = amountStats(amounts);
  if (amounts.length < 3 || regularity < VARIABLE_MIN_REGULARITY) return false;
  if (changes <= 1 || cv < FIXED_MAX_CV) return false;
  return cv <= VARIABLE_MAX_CV;
}

function score(args: {
  occurrences: number;
  regularity: number;
  medianDays: number;
  amounts: number[];
  known: boolean;
  period: Period;
}): Score {
  const { occurrences: n, regularity, medianDays, amounts, known, period } = args;
  const reasons: string[] = [];
  let total = 0;

  const occPts = n >= 6 ? 35 : n === 5 ? 32 : n === 4 ? 28 : n === 3 ? 20 : 10;
  total += occPts;
  reasons.push(`${n} paiements détectés chez ce marchand.`);

  total += Math.round(regularity * 30);
  reasons.push(
    regularity === 1
      ? `Intervalles réguliers entre les paiements (environ ${Math.round(medianDays)} jours).`
      : `Intervalles plutôt réguliers (${Math.round(regularity * 100)} % des écarts, environ ${Math.round(medianDays)} jours).`,
  );

  // Stabilité du montant.
  const { cv, changes } = amountStats(amounts);
  const variable = isVariable(amounts, regularity);
  let stabPts: number;
  if (variable) {
    stabPts = 5;
    reasons.push(`Dates très régulières, montant variable (±${Math.round(cv * 100)} %) : typique d’une facture d’énergie ou de téléphone.`);
  } else if (changes === 0) {
    stabPts = 20;
    reasons.push('Montant identique à chaque paiement.');
  } else if (changes === 1 && amounts.length >= 3) {
    stabPts = 16;
    reasons.push('Montant stable, avec une seule évolution de prix.');
  } else if (cv < 0.05) {
    stabPts = 15;
    reasons.push('Montant quasi identique d’un paiement à l’autre.');
  } else if (cv < 0.15) {
    stabPts = 8;
    reasons.push('Montant assez stable, avec de légères variations.');
  } else {
    stabPts = 0;
    reasons.push('Montant très variable : peu typique d’un abonnement.');
  }
  total += stabPts;

  if (known) {
    total += 15;
    reasons.push('Marchand ou libellé reconnu comme service par abonnement.');
  }

  let confidence = Math.min(100, total);
  if (n === 2 && period === 'yearly' && known && stabPts === 20) {
    // Un abonnement annuel ne peut pas avoir 3 paiements sur un historique d'un an : 2 suffisent si le marchand est reconnu.
    confidence = Math.min(confidence, MIN_CONFIDENCE);
    reasons.push('Abonnement annuel : 2 paiements identiques à un an d’intervalle chez un marchand reconnu.');
  } else if (n === 2) {
    confidence = Math.min(confidence, 45);
    reasons.push('Seulement 2 occurrences : confiance limitée tant qu’un 3e paiement n’est pas observé.');
  }
  if (stabPts === 0) confidence = Math.min(confidence, 40);
  if (variable && n < 4 && !known) confidence = Math.min(confidence, 45);
  return { confidence, reasons, amountKind: variable ? 'variable' : 'fixed', cv };
}

function slug(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'inconnu';
}

export function detectSubscriptions(tx: Transaction[]): DetectionResult {
  // Regroupement par marchand ; les crédits (montants positifs) sont ignorés.
  const groups = new Map<string, { name: string; known: boolean; debits: Debit[] }>();
  for (const t of tx) {
    if (!(t.amount <= 0) || !t.date) continue;
    const m = normalizeMerchant(t.label);
    if (!m.key) continue;
    let g = groups.get(m.key);
    if (!g) {
      g = { name: m.name, known: m.known, debits: [] };
      groups.set(m.key, g);
    }
    g.known = g.known || m.known;
    g.debits.push({ id: t.id, date: t.date, amount: Math.abs(t.amount) });
  }

  const subscriptions: Subscription[] = [];
  const alerts: Alert[] = [];

  for (const [key, g] of groups) {
    const debits = [...g.debits].sort((a, b) => a.date.localeCompare(b.date));
    const { series, duplicates } = splitDuplicates(debits);
    if (series.length < 2) continue;

    // Essai : paiements ≤ 1 € en tête de série, suivis d'au moins un paiement normal.
    let trialEnd = 0;
    while (trialEnd < series.length && (series[trialEnd] as Debit).amount <= TRIAL_MAX) trialEnd++;
    if (trialEnd === series.length) trialEnd = 0; // uniquement de petits montants : pas un essai
    const trials = series.slice(0, trialEnd);
    const paid = series.slice(trialEnd);
    if (paid.length === 0) continue;

    const cls = classifyPeriod(series.map((d) => d.date));
    if (!cls) continue;

    const amounts = paid.map((d) => d.amount);
    const { confidence, reasons, amountKind } = score({
      occurrences: series.length,
      regularity: cls.regularity,
      medianDays: cls.medianDays,
      amounts,
      known: g.known,
      period: cls.period,
    });

    const last = paid[paid.length - 1] as Debit;
    const lastOfSeries = series[series.length - 1] as Debit;
    const average = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    const variable = amountKind === 'variable';
    // Montant variable : le coût se base sur la moyenne, pas sur le dernier prélèvement.
    const basis = variable ? average : last.amount;
    const monthly = r2(basis * MONTHLY_FACTOR[cls.period]);
    const id = `sub-${slug(key)}`;

    const signals: Signal[] = [{ type: 'subscription', period: cls.period, occurrences: series.length }];
    const increase = variable ? null : findPriceIncrease(paid);
    if (increase) signals.push(increase);
    for (const { dup, original } of duplicates) {
      signals.push({ type: 'duplicate', date: dup.date, amount: r2(dup.amount), originalDate: original.date });
    }
    if (trials.length > 0) {
      const t = trials[0] as Debit;
      const p = paid[0] as Debit;
      signals.push({
        type: 'trial_converted',
        trialDate: t.date,
        trialAmount: r2(t.amount),
        firstPaidDate: p.date,
        paidAmount: r2(p.amount),
      });
    }

    subscriptions.push({
      id,
      merchant: g.name,
      period: cls.period,
      averageAmount: r2(average),
      lastAmount: r2(last.amount),
      monthlyCost: monthly,
      yearlyCost: r2(basis * MONTHLY_FACTOR[cls.period] * 12),
      amountKind,
      occurrences: series.length,
      nextDate: nextDate(lastOfSeries.date, cls.period),
      confidence,
      reasons,
      signals,
    });

    if (confidence >= MIN_CONFIDENCE) {
      for (const s of signals) {
        if (s.type === 'subscription') continue;
        alerts.push({ id: `${s.type}-${id}-${alertDate(s)}`, type: s.type, subscriptionId: id, merchant: g.name, date: alertDate(s), message: alertMessage(g.name, s), signal: s });
      }
    }
  }

  subscriptions.sort((a, b) => b.confidence - a.confidence || a.merchant.localeCompare(b.merchant));
  alerts.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  return { subscriptions, alerts };
}

function alertDate(s: Exclude<Signal, { type: 'subscription' }>): string {
  switch (s.type) {
    case 'price_increase':
      return s.date;
    case 'duplicate':
      return s.date;
    case 'trial_converted':
      return s.firstPaidDate;
  }
}

function alertMessage(merchant: string, s: Exclude<Signal, { type: 'subscription' }>): string {
  switch (s.type) {
    case 'price_increase':
      return `${merchant} : le prix passe de ${eur(s.oldAmount)} à ${eur(s.newAmount)} (+${String(s.percent).replace('.', ',')} %) depuis le ${formatFrDate(s.date)}.`;
    case 'duplicate':
      return `${merchant} : paiement de ${eur(s.amount)} en double le ${formatFrDate(s.date)} (déjà prélevé le ${formatFrDate(s.originalDate)}).`;
    case 'trial_converted':
      return `${merchant} : essai à ${eur(s.trialAmount)} le ${formatFrDate(s.trialDate)}, devenu payant (${eur(s.paidAmount)}) le ${formatFrDate(s.firstPaidDate)}.`;
  }
}
