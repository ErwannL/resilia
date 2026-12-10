import { describe, expect, it } from 'vitest';
import { detectSubscriptions } from '../detect/detect';
import { MIN_CONFIDENCE } from '../detect/types';
import { FICTIVE_IBAN, baseTransactions } from './generate';
import { buildSampleTransactions } from './sample';

describe('buildSampleTransactions', () => {
  it('est déterministe et lu par le parseur CSV (même nombre de lignes que le générateur)', () => {
    const a = buildSampleTransactions();
    const b = buildSampleTransactions();
    expect(a).toEqual(b);
    expect(a).toHaveLength(baseTransactions().length);
    expect(a[0]).toMatchObject({ id: 'tx-1' });
  });

  it('masque l’IBAN fictif comme un vrai import', () => {
    const labels = buildSampleTransactions().map((t) => t.label);
    expect(labels.some((l) => l.includes(FICTIVE_IBAN))).toBe(false);
    expect(labels.some((l) => l.includes('FR76 •••• •••• 0143'))).toBe(true);
  });

  it('permet de démontrer abonnements, hausse, doublon, essai, montant variable et annuel', () => {
    const res = detectSubscriptions(buildSampleTransactions());
    const likely = res.subscriptions.filter((s) => s.confidence >= MIN_CONFIDENCE);
    expect(likely.length).toBeGreaterThanOrEqual(8);
    expect(new Set(res.alerts.map((a) => a.type))).toEqual(new Set(['price_increase', 'duplicate', 'trial_converted']));
    expect(likely.some((s) => s.amountKind === 'variable')).toBe(true);
    expect(likely.some((s) => s.period === 'yearly')).toBe(true);
  });
});
