import { describe, expect, it } from 'vitest';
import { baseTransactions, generateCsvFixtures } from '../fixtures/generate';
import { parseCsvBytes } from '../import/parseCsv';
import type { Transaction } from '../import/types';
import { detectSubscriptions } from './detect';
import { MIN_CONFIDENCE, type DetectionResult } from './types';

const fromRaw = (): Transaction[] => baseTransactions().map((t, i) => ({ id: `t${i}`, ...t }));

function check(res: DetectionResult) {
  const get = (name: string) => res.subscriptions.find((s) => s.merchant === name);
  for (const name of ['StreamFlix', 'MusicBox', 'CloudDrive+', 'GymPlus', 'NewsDaily', 'BoxInternet', 'ÉnergieVerte']) {
    const s = get(name);
    expect(s, name).toBeDefined();
    expect(s?.period).toBe('monthly');
    expect(s?.confidence).toBeGreaterThanOrEqual(MIN_CONFIDENCE);
    expect(s?.reasons.length).toBeGreaterThan(2);
    expect(s?.signals[0]?.type).toBe('subscription');
  }

  const stream = get('StreamFlix');
  expect(stream?.lastAmount).toBe(15.99);
  expect(stream?.monthlyCost).toBe(15.99);
  expect(stream?.yearlyCost).toBe(191.88);
  expect(stream?.nextDate).toBe('2026-10-05');
  const inc = res.alerts.find((a) => a.type === 'price_increase');
  expect(inc?.merchant).toBe('StreamFlix');
  expect(inc?.signal).toMatchObject({ oldAmount: 13.49, newAmount: 15.99, percent: 18.5, date: '2025-11-05' });
  expect(res.alerts.filter((a) => a.type === 'price_increase')).toHaveLength(1);

  const dup = res.alerts.filter((a) => a.type === 'duplicate');
  expect(dup).toHaveLength(1);
  expect(dup[0]?.merchant).toBe('MusicBox');
  expect(dup[0]?.signal).toMatchObject({ date: '2025-11-12', amount: 10.99 });
  expect(get('MusicBox')?.occurrences).toBe(13);

  const trial = res.alerts.filter((a) => a.type === 'trial_converted');
  expect(trial).toHaveLength(1);
  expect(trial[0]?.merchant).toBe('NewsDaily');
  expect(trial[0]?.signal).toMatchObject({ trialAmount: 0, paidAmount: 7.99, firstPaidDate: '2025-10-22' });

  // Énergie : montant variable, pas de hausse de prix, coût basé sur la moyenne.
  const energy = get('ÉnergieVerte');
  expect(energy?.amountKind).toBe('variable');
  expect(energy?.occurrences).toBe(13);
  expect(energy?.reasons.some((r) => /montant variable \(±\d+ %\)/.test(r))).toBe(true);
  expect(energy?.monthlyCost).toBe(energy?.averageAmount);
  expect(res.alerts.some((a) => a.merchant === 'ÉnergieVerte')).toBe(false);
  expect(stream?.amountKind).toBe('fixed');

  // Antivirus annuel : 2 paiements à un an d'intervalle.
  const av = get('AntiVirusPro');
  expect(av).toMatchObject({ period: 'yearly', occurrences: 2, lastAmount: 39.99, yearlyCost: 39.99, amountKind: 'fixed' });
  expect(av?.confidence).toBeGreaterThanOrEqual(MIN_CONFIDENCE);
  expect(av?.nextDate).toBe('2027-09-17');

  // Courses / essence : jamais présentés comme abonnements.
  const likely = res.subscriptions.filter((s) => s.confidence >= MIN_CONFIDENCE).map((s) => s.merchant).sort();
  expect(likely).toEqual(['AntiVirusPro', 'BoxInternet', 'CloudDrive+', 'GymPlus', 'MusicBox', 'NewsDaily', 'StreamFlix', 'ÉnergieVerte'].sort());
  for (const s of res.subscriptions) {
    expect(s.merchant).not.toMatch(/carrefour|marche|boulangerie|supermarche|station|essence/i);
  }
  for (const a of res.alerts) expect(a.message.length).toBeGreaterThan(10);
}

describe('detectSubscriptions sur les relevés fictifs', () => {
  it('transactions brutes du générateur', () => check(detectSubscriptions(fromRaw())));

  for (const f of generateCsvFixtures()) {
    it(`fixture CSV ${f.profile}`, () => {
      check(detectSubscriptions(parseCsvBytes(f.bytes).transactions));
    });
  }

  it('ignore les crédits (salaire mensuel non détecté)', () => {
    const res = detectSubscriptions(fromRaw());
    expect(res.subscriptions.find((s) => /salaire|acme/i.test(s.merchant))).toBeUndefined();
    const credits = fromRaw().filter((t) => t.amount > 0);
    expect(detectSubscriptions(credits).subscriptions).toEqual([]);
  });
});

describe('cas limites', () => {
  it('liste vide', () => {
    expect(detectSubscriptions([])).toEqual({ subscriptions: [], alerts: [] });
  });

  it('une seule occurrence : pas d’abonnement', () => {
    const res = detectSubscriptions([{ id: '1', date: '2025-10-01', label: 'PRLV SEPA STREAMFLIX', amount: -13.49 }]);
    expect(res.subscriptions).toEqual([]);
  });

  it('2 occurrences seulement : confiance basse et aucune alerte', () => {
    const res = detectSubscriptions([
      { id: '1', date: '2025-10-01', label: 'PRLV SEPA STREAMFLIX', amount: -13.49 },
      { id: '2', date: '2025-11-01', label: 'PRLV SEPA STREAMFLIX', amount: -15.99 },
    ]);
    expect(res.subscriptions).toHaveLength(1);
    expect(res.subscriptions[0]?.confidence).toBeLessThan(MIN_CONFIDENCE);
    expect(res.alerts).toEqual([]);
  });

  it('montant variable : retenu si dates régulières et variation raisonnable', () => {
    const amounts = [82.4, 61.15, 48.9, 39.2, 41.75, 57.3];
    const res = detectSubscriptions(
      amounts.map((a, i) => ({ id: String(i), date: `2026-0${i + 1}-10`, label: 'PRLV SEPA FOURNISSEUR ELEC', amount: -a })),
    );
    const s = res.subscriptions[0];
    expect(s?.amountKind).toBe('variable');
    expect(s?.period).toBe('monthly');
    expect(s?.confidence).toBeGreaterThanOrEqual(MIN_CONFIDENCE);
    expect(s?.reasons.join(' ')).toMatch(/montant variable \(±\d+ %\)/);
    const mean = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    expect(s?.averageAmount).toBeCloseTo(mean, 2);
    expect(s?.monthlyCost).toBeCloseTo(mean, 2);
    expect(s?.yearlyCost).toBeCloseTo(mean * 12, 1);
    expect(s?.lastAmount).toBe(57.3);
    expect(s?.signals.some((x) => x.type === 'price_increase')).toBe(false);
  });

  it('montant variable : refusé si l’écart est trop grand ou les dates irrégulières', () => {
    const wild = detectSubscriptions(
      [10, 90, 15, 120, 8, 100].map((a, i) => ({ id: String(i), date: `2026-0${i + 1}-10`, label: 'PRLV SEPA FOO TRUC', amount: -a })),
    );
    expect(wild.subscriptions.every((s) => s.confidence < MIN_CONFIDENCE)).toBe(true);
    const irregular = detectSubscriptions(
      ['2026-01-03', '2026-01-29', '2026-02-02', '2026-03-30', '2026-04-04', '2026-05-27'].map((date, i) => ({
        id: String(i),
        date,
        label: 'PRLV SEPA BAR TRUC',
        amount: -[50, 62, 45, 58, 66, 53][i]!,
      })),
    );
    expect(irregular.subscriptions.filter((s) => s.amountKind === 'variable')).toEqual([]);
  });

  it('montant fixe : amountKind « fixed »', () => {
    const res = detectSubscriptions(
      ['2026-01-05', '2026-02-05', '2026-03-05', '2026-04-05'].map((date, i) => ({ id: String(i), date, label: 'PRLV SEPA FOOBOX', amount: -9.99 })),
    );
    expect(res.subscriptions[0]?.amountKind).toBe('fixed');
  });

  it('intervalles irréguliers : pas de périodicité', () => {
    const res = detectSubscriptions(
      ['2025-01-02', '2025-01-20', '2025-03-15', '2025-03-17', '2025-06-30'].map((date, i) => ({
        id: String(i),
        date,
        label: 'PAIEMENT CB BRASSERIE',
        amount: -12,
      })),
    );
    expect(res.subscriptions).toEqual([]);
  });

  it('détecte les périodicités hebdomadaire, trimestrielle et annuelle', () => {
    const mk = (label: string, dates: string[]): Transaction[] =>
      dates.map((date, i) => ({ id: `${label}${i}`, date, label, amount: -9.99 }));
    const res = detectSubscriptions([
      ...mk('PRLV SEPA HEBDOBOX', ['2025-01-01', '2025-01-08', '2025-01-15', '2025-01-22']),
      ...mk('PRLV SEPA TRIMBOX', ['2025-01-10', '2025-04-10', '2025-07-10', '2025-10-10']),
      ...mk('PRLV SEPA ANNUBOX', ['2023-03-15', '2024-03-15', '2025-03-15']),
    ]);
    const by = (m: string) => res.subscriptions.find((s) => s.merchant === m);
    expect(by('Hebdobox')?.period).toBe('weekly');
    expect(by('Hebdobox')?.monthlyCost).toBe(43.29);
    expect(by('Hebdobox')?.nextDate).toBe('2025-01-29');
    expect(by('Trimbox')?.period).toBe('quarterly');
    expect(by('Trimbox')?.monthlyCost).toBe(3.33);
    expect(by('Trimbox')?.nextDate).toBe('2026-01-10');
    expect(by('Annubox')?.period).toBe('yearly');
    expect(by('Annubox')?.yearlyCost).toBe(9.99);
    expect(by('Annubox')?.nextDate).toBe('2026-03-15');
  });

  it('fin de mois : 31 janvier + 1 mois = 28 février', () => {
    const res = detectSubscriptions(
      ['2025-11-30', '2025-12-31', '2026-01-31'].map((date, i) => ({ id: String(i), date, label: 'PRLV SEPA FOOBOX', amount: -5 })),
    );
    expect(res.subscriptions[0]?.nextDate).toBe('2026-02-28');
  });

  it('pas de hausse signalée si l’ancien prix n’était pas stable', () => {
    const res = detectSubscriptions(
      [
        ['2025-01-05', -10],
        ['2025-02-05', -12],
        ['2025-03-05', -15],
      ].map(([date, amount], i) => ({ id: String(i), date: date as string, label: 'PRLV SEPA FOOBOX', amount: amount as number })),
    );
    expect(res.alerts.filter((a) => a.type === 'price_increase')).toEqual([]);
  });
});
