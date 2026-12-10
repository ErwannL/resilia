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

describe('marques connues étendues', () => {
  const cases: Array<[label: string, name: string]> = [
    ['PRLV SEPA NETFLIX.COM', 'Netflix'],
    ['CB SPOTIFY P1234 12/11', 'Spotify'],
    ['FREE MOBILE', 'Free Mobile'],
    ['PRLV SEPA FREE MOBILE 12345', 'Free Mobile'],
    ['PAIEMENT CB BASIC FIT 12/11', 'Basic-Fit'],
    ['PRLV SEPA BASIC-FIT FRANCE', 'Basic-Fit'],
    ['PRLV SEPA LE MONDE ABONNEMENT', 'Le Monde'],
    ['CB AMAZON PRIME VIDEO LUXEMBOURG', 'Prime Video'],
    ['PRLV SEPA ORANGE SA 0123456789', 'Orange'],
    ['PRLV SEPA SFR', 'SFR'],
    ['CARTE X1234 GOOGLE ONE 05/11', 'Google One'],
    ['PAIEMENT CB APPLE MUSIC', 'Apple Music'],
    ['PRLV SEPA CANAL+ FRANCE', 'Canal+'],
    ['CB PARAMOUNT+ 11/11', 'Paramount+'],
    ['PRLV SEPA MAIF ASSURANCE HABITATION', 'MAIF'],
    ['PRLV SEPA ENGIE', 'Engie'],
    ['PRLV SEPA EDF CLIENTS PARTICULIERS', 'EDF'],
    ['PAIEMENT CB GITHUB.COM', 'GitHub'],
    ['PAIEMENT CB PLAYSTATION NETWORK', 'PlayStation'],
    ['PAIEMENT CB NORDVPN.COM', 'NordVPN'],
    ['CB HELLOFRESH 04/11', 'HelloFresh'],
    ['PRLV SEPA ORANGE BLEUE LYON', 'L’Orange Bleue'],
  ];
  for (const [label, name] of cases) {
    it(`${label} → ${name}`, () => {
      const m = normalizeMerchant(label);
      expect(m.name).toBe(name);
      expect(m.known).toBe(true);
    });
  }

  it('regroupe les alias d’une même marque sous une seule clé', () => {
    expect(normalizeMerchant('AMAZON PRIME VIDEO').key).toBe(normalizeMerchant('PRLV PRIME VIDEO').key);
  });

  it('ne traite pas un commerce ordinaire comme une marque', () => {
    expect(normalizeMerchant('PAIEMENT CB BOULANGERIE DU COIN').known).toBe(false);
    expect(normalizeMerchant('PAIEMENT CB DISNEYLAND PARIS').known).toBe(false);
  });
});
