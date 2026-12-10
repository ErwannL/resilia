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
  it('masque un IBAN en minuscules', () => {
    expect(maskSensitive('vir m. x fr7630004000031234567890143')).toBe('vir m. x FR76 •••• •••• 0143');
    expect(maskSensitive('fr76 3000 4000 0312 3456 7890 143')).toBe('FR76 •••• •••• 0143');
  });
  it('masque un IBAN aux espacements irréguliers ou avec tirets', () => {
    expect(maskSensitive('VIR FR76 30004 00003 12345678901 43')).toBe('VIR FR76 •••• •••• 0143');
    expect(maskSensitive('VIR FR76-3000-4000-0312-3456-7890-143 MOTIF')).toBe('VIR FR76 •••• •••• 0143 MOTIF');
    expect(maskSensitive('VIR FR76 30 00 40 00 03 12 34 56 78 90 143')).toBe('VIR FR76 •••• •••• 0143');
    expect(maskSensitive('FR7630004 0000312345 67890143')).toBe('FR76 •••• •••• 0143');
  });
  it('masque les IBAN étrangers', () => {
    expect(maskSensitive('VIR DE89 3704 0044 0532 0130 00')).toBe('VIR DE89 •••• •••• 3000');
    expect(maskSensitive('VIR GB29NWBK60161331926819 LOYER')).toBe('VIR GB29 •••• •••• 6819 LOYER');
    expect(maskSensitive('es9121000418450200051332')).toBe('ES91 •••• •••• 1332');
    expect(maskSensitive('BE68 5390 0754 7034')).toBe('BE68 •••• •••• 7034');
  });
  it('ne confond pas un mot ou un IBAN tronqué avec un IBAN complet', () => {
    expect(maskSensitive('FR76 EXEMPLE DE LIBELLE')).toBe('FR76 EXEMPLE DE LIBELLE');
    expect(maskSensitive('FR7630004000031234567890143EXTRA')).not.toContain('FR76 ••••');
    // Code pays inconnu : pas traité comme IBAN (les groupes de 4 chiffres restent masqués comme une carte).
    expect(maskSensitive('XX12 AB')).toBe('XX12 AB');
  });
  it('masque un numéro de carte de 15 ou 16 chiffres sans espaces', () => {
    expect(maskSensitive('ACHAT 4970123456789012 SHOP')).toBe('ACHAT •••• •••• •••• 9012 SHOP');
    expect(maskSensitive('ACHAT 378282246310005')).toBe('ACHAT •••• •••• •••• 0005');
    expect(maskSensitive('AMEX 3782 822463 10005')).toBe('AMEX •••• •••• •••• 0005');
    expect(maskSensitive('VISA 4970-1234-5678-9012')).toBe('VISA •••• •••• •••• 9012');
  });
  it('ne masque ni les dates ni les montants', () => {
    for (const s of [
      'PRLV 12/11/2025 -1 234,56',
      'VIR 2025-11-12 2 150,00 EUR',
      'ACHAT 20251112 12345,67',
      'FACTURE 12.11.2025 13,49',
      '1234567,89',
    ]) {
      expect(maskSensitive(s)).toBe(s);
    }
  });
  it('laisse intacts les libellés ordinaires et les montants courts', () => {
    expect(maskSensitive('PRLV SEPA STREAMFLIX 13,49')).toBe('PRLV SEPA STREAMFLIX 13,49');
    expect(maskSensitive('FACTURE 2025-09 N 123456')).toBe('FACTURE 2025-09 N 123456');
  });
});
