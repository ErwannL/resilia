import { describe, expect, it } from 'vitest';
import { normalizeMerchant } from './merchant';

describe('normalizeMerchant', () => {
  it('retire préfixes, dates, masques et références', () => {
    expect(normalizeMerchant('PRLV SEPA STREAMFLIX').name).toBe('StreamFlix');
    expect(normalizeMerchant('PAIEMENT CB*•••• CLOUDDRIVE+ 12/11').name).toBe('CloudDrive+');
    expect(normalizeMerchant('CARTE X1234 12/11/2025 NETFLIX.COM REF 998877').name).toBe('Netflix');
    expect(normalizeMerchant('PRLV SEPA GYMPLUS ABONNEMENT').key).toBe('GYMPLUS');
  });

  it('regroupe les variantes d’un même marchand', () => {
    const a = normalizeMerchant('PAIEMENT CB MUSICBOX PREMIUM');
    const b = normalizeMerchant('PRLV SEPA MUSICBOX 04/10 REF123456');
    expect(a.key).toBe(b.key);
    expect(a.known).toBe(true);
  });

  it('gère un marchand inconnu', () => {
    const m = normalizeMerchant('PAIEMENT CB 3105 BOULANGERIE DU COIN PARIS');
    expect(m.known).toBe(false);
    expect(m.key).toBe('BOULANGERIE COIN PARIS');
  });

  it('renvoie une clé vide si rien d’exploitable', () => {
    expect(normalizeMerchant('PRLV SEPA 12/11/2025 123456').key).toBe('');
  });
});
