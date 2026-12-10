export type Period = 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export const PERIOD_LABELS: Record<Period, string> = {
  weekly: 'Hebdomadaire',
  monthly: 'Mensuelle',
  quarterly: 'Trimestrielle',
  yearly: 'Annuelle',
};

export type Signal =
  | { type: 'subscription'; period: Period; occurrences: number }
  | {
      type: 'price_increase';
      oldAmount: number;
      newAmount: number;
      /** Hausse en %, arrondie à 0,1. */
      percent: number;
      /** Date du premier prélèvement au nouveau prix. */
      date: string;
    }
  | { type: 'duplicate'; date: string; amount: number; originalDate: string }
  | {
      type: 'trial_converted';
      trialDate: string;
      trialAmount: number;
      firstPaidDate: string;
      paidAmount: number;
    };

export type AlertType = Exclude<Signal['type'], 'subscription'>;

export const ALERT_LABELS: Record<AlertType, string> = {
  price_increase: 'Hausse de prix',
  duplicate: 'Doublon',
  trial_converted: 'Essai devenu payant',
};

/** Montant fixe, ou variable (énergie, forfait téléphonique dépassé…). */
export type AmountKind = 'fixed' | 'variable';

export interface Subscription {
  id: string;
  /** Nom affichable du marchand. */
  merchant: string;
  period: Period;
  /** Montants en valeur absolue (euros). */
  averageAmount: number;
  lastAmount: number;
  monthlyCost: number;
  yearlyCost: number;
  occurrences: number;
  amountKind: AmountKind;
  /** Prochaine échéance estimée (ISO). */
  nextDate: string;
  /** Score 0 à 100. */
  confidence: number;
  /** Raisons du score, en français. */
  reasons: string[];
  signals: Signal[];
}

export interface Alert {
  id: string;
  type: AlertType;
  subscriptionId: string;
  merchant: string;
  date: string;
  message: string;
  signal: Signal;
}

export interface DetectionResult {
  /** Candidats à périodicité détectée, triés par confiance décroissante. */
  subscriptions: Subscription[];
  /** Alertes, uniquement pour les abonnements dont la confiance atteint MIN_CONFIDENCE. */
  alerts: Alert[];
}

/** Seuil de confiance à partir duquel un candidat est présenté comme abonnement. */
export const MIN_CONFIDENCE = 50;
