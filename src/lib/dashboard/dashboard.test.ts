import { describe, expect, it } from 'vitest';
import type { DetectionResult, Signal, Subscription } from '../detect';
import { buildRows, computeSavings, computeTotals, formatEuro, letterHref, round2 } from './dashboard';

function sub(id: string, merchant: string, monthly: number, confidence = 90, signals: Signal[] = [], period: Subscription['period'] = 'monthly'): Subscription {
  return {
    id, merchant, period, averageAmount: monthly, lastAmount: monthly, monthlyCost: monthly,
    yearlyCost: round2(monthly * 12), occurrences: 6, amountKind: 'fixed', nextDate: '2025-12-01', confidence, reasons: [], signals,
  };
}
const result = (subscriptions: Subscription[]): DetectionResult => ({ subscriptions, alerts: [] });

describe('dashboard', () => {
  const increase: Signal = { type: 'price_increase', oldAmount: 13.49, newAmount: 15.99, percent: 18.5, date: '2025-10-01' };
  const dup: Signal = { type: 'duplicate', date: '2025-10-02', amount: 10.99, originalDate: '2025-10-01' };
  const data = result([
    sub('a', 'GymPlus', 29.9),
    sub('b', 'StreamFlix', 15.99, 80, [increase]),
    sub('c', 'MusicBox', 10.99, 70, [dup]),
    sub('d', 'Faible', 99, 30),
  ]);

  it('totaux : ignore la confiance < 50', () => {
    expect(computeTotals(data)).toEqual({ monthly: 56.88, yearly: 682.56 });
  });

  it('lignes triées par coût annuel, barres relatives', () => {
    const rows = buildRows(data);
    expect(rows.map((r) => r.merchant)).toEqual(['GymPlus', 'StreamFlix', 'MusicBox']);
    expect(rows[0]?.barPercent).toBe(100);
    expect(rows[2]?.barPercent).toBe(37);
  });

  it('économies sans case cochée : doublons + surcoût annuel', () => {
    const s = computeSavings(data, new Set());
    expect(s).toEqual({ duplicates: 10.99, priceIncreases: 30, cancelled: 0, total: 40.99 });
  });

  it('économies avec cases cochées, sans double compte', () => {
    expect(computeSavings(data, new Set(['a'])).total).toBe(399.79);
    const s = computeSavings(data, new Set(['b']));
    expect(s.priceIncreases).toBe(0);
    expect(s.cancelled).toBe(191.88);
    expect(s.total).toBe(202.87);
  });

  it('un abonnement peu fiable coché est ignoré', () => {
    expect(computeSavings(data, new Set(['d'])).cancelled).toBe(0);
  });

  it('formate en euros fr-FR', () => {
    expect(formatEuro(1234.5).replace(/\s/g, ' ')).toBe('1 234,50 €');
    expect(formatEuro(0.1 + 0.2).replace(/\s/g, ' ')).toBe('0,30 €');
  });

  it('IBAN jamais affiché en clair dans les libellés', () => {
    const iban = 'VIR M. EXEMPLE FR7630004000031234567890143';
    const rows = buildRows(result([sub('x', iban, 12), sub('y', 'PAIEMENT CB*1234 CLOUD', 3)]));
    for (const r of rows) {
      expect(r.merchant).not.toMatch(/FR76\s?3000/);
      expect(r.merchant).not.toContain('1234567890143');
      expect(r.merchant).not.toContain('CB*1234');
    }
    expect(rows.some((r) => r.merchant.includes('0143'))).toBe(true);
  });

  it('lien lettre encodé', () => {
    expect(letterHref('Stream & Flix')).toBe('#/lettre?merchant=Stream%20%26%20Flix');
  });
});
