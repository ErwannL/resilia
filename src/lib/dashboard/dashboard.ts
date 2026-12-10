import { ALERT_LABELS, MIN_CONFIDENCE, type DetectionResult, type Period, type Subscription } from '../detect';
import { maskSensitive } from '../import';

const eurFormat = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

/** Arrondi au centime. */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Formate un montant en euros, à la française (ex. « 1 234,50 € »). */
export function formatEuro(n: number): string {
  return eurFormat.format(round2(n));
}

const PAYMENTS_PER_YEAR: Record<Period, number> = { weekly: 52, monthly: 12, quarterly: 4, yearly: 1 };

/** Abonnements retenus : confiance ≥ seuil, triés par coût annuel décroissant. */
export function likelySubscriptions(result: DetectionResult): Subscription[] {
  return result.subscriptions
    .filter((s) => s.confidence >= MIN_CONFIDENCE)
    .sort((a, b) => b.yearlyCost - a.yearlyCost || a.merchant.localeCompare(b.merchant, 'fr'));
}

export interface DashboardRow {
  id: string;
  /** Libellé affichable, toujours passé par maskSensitive. */
  merchant: string;
  period: Period;
  monthlyCost: number;
  yearlyCost: number;
  /** Part du coût annuel maximal, 0 à 100 (pour les barres). */
  barPercent: number;
  confidence: number;
  /** Dernier montant prélevé (euros). */
  lastAmount: number;
  /** Prochaine échéance estimée (ISO AAAA-MM-JJ). */
  nextDate: string;
  /** Libellés des alertes (hausse de prix, doublon, essai payant). */
  alerts: string[];
}

export function buildRows(result: DetectionResult): DashboardRow[] {
  const subs = likelySubscriptions(result);
  const max = subs.reduce((m, s) => Math.max(m, s.yearlyCost), 0);
  return subs.map((s) => ({
    id: s.id,
    merchant: maskSensitive(s.merchant),
    period: s.period,
    monthlyCost: round2(s.monthlyCost),
    yearlyCost: round2(s.yearlyCost),
    barPercent: max > 0 ? Math.max(2, Math.round((s.yearlyCost / max) * 100)) : 0,
    confidence: s.confidence,
    lastAmount: round2(s.lastAmount),
    nextDate: s.nextDate,
    alerts: [...new Set(s.signals.flatMap((sig) => (sig.type === 'subscription' ? [] : [ALERT_LABELS[sig.type]])))],
  }));
}

export interface Totals {
  monthly: number;
  yearly: number;
}

export function computeTotals(result: DetectionResult): Totals {
  const subs = likelySubscriptions(result);
  return {
    monthly: round2(subs.reduce((t, s) => t + s.monthlyCost, 0)),
    yearly: round2(subs.reduce((t, s) => t + s.yearlyCost, 0)),
  };
}

export interface Savings {
  /** Montants prélevés en double, remboursables (somme des doublons détectés). */
  duplicates: number;
  /** Surcoût annuel des hausses de prix, hors abonnements cochés (déjà comptés en entier). */
  priceIncreases: number;
  /** Coût annuel des abonnements cochés « à résilier ». */
  cancelled: number;
  total: number;
}

/**
 * Économies possibles = doublons remboursables + surcoût annuel des hausses
 * + coût annuel des abonnements cochés. Un abonnement coché n'est pas compté
 * deux fois : sa hausse est déjà incluse dans son coût annuel.
 */
export function computeSavings(result: DetectionResult, toCancel: ReadonlySet<string>): Savings {
  let duplicates = 0;
  let priceIncreases = 0;
  let cancelled = 0;
  for (const s of likelySubscriptions(result)) {
    for (const sig of s.signals) {
      if (sig.type === 'duplicate') duplicates += sig.amount;
      if (sig.type === 'price_increase' && !toCancel.has(s.id)) {
        priceIncreases += (sig.newAmount - sig.oldAmount) * PAYMENTS_PER_YEAR[s.period];
      }
    }
    if (toCancel.has(s.id)) cancelled += s.yearlyCost;
  }
  const d = round2(duplicates);
  const p = round2(priceIncreases);
  const c = round2(cancelled);
  return { duplicates: d, priceIncreases: p, cancelled: c, total: round2(d + p + c) };
}

/** Lien vers le générateur de lettre pour un marchand. */
export function letterHref(merchant: string): string {
  return `#/lettre?merchant=${encodeURIComponent(merchant)}`;
}
