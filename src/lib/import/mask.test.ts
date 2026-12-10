import { describe, expect, it } from 'vitest';
import { maskSensitive } from './mask';

describe('maskSensitive', () => {
  it('masque un IBAN en gardant les 4 derniers caractères', () => {
    expect(maskSensitive('VIR M. X FR7630004000031234567890143')).toBe('VIR M. X FR76 •••• •••• 0143');
    expect(maskSensitive('FR76 3000 4000 0312 3456 7890 143')).toBe('FR76 •••• •••• 0143');
  });
  it('masque CB*1234', () => {
    expect(maskSensitive('PAIEMENT CB*1234 CLOUDDRIVE+')).toBe('PAIEMENT CB*•••• CLOUDDRIVE+');
    expect(maskSensitive('CARTE X5678 SHOP')).not.toContain('5678');
  });
  it('masque les numéros de carte groupés', () => {
    expect(maskSensitive('ACHAT 4970 1234 5678 9012')).toBe('ACHAT •••• •••• •••• 9012');
  });
  it('masque 10 chiffres ou plus consécutifs', () => {
    expect(maskSensitive('REF 12345678901234')).toBe('REF ••••1234');
  });
  it('laisse intacts les libellés ordinaires et les montants courts', () => {
    expect(maskSensitive('PRLV SEPA STREAMFLIX 13,49')).toBe('PRLV SEPA STREAMFLIX 13,49');
    expect(maskSensitive('FACTURE 2025-09 N 123456')).toBe('FACTURE 2025-09 N 123456');
  });
});
