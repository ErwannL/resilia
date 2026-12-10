import { describe, expect, it } from 'vitest';
import { lineTolerance, ocrPageToLines, ocrWordsToItems, parseOcrPages, type OcrWord } from './ocrParse';

/** Construit un mot OCR (origine en haut à gauche) de 20 px de haut. */
const w = (text: string, x0: number, y: number, width = text.length * 11): OcrWord => ({
  text,
  x0,
  x1: x0 + width,
  y0: y,
  y1: y + 20,
  confidence: 90,
});

describe('ocrWordsToItems', () => {
  it('inverse y, ignore les mots vides et les traits de tableau, normalise le moins typographique', () => {
    const items = ocrWordsToItems([w('−15,99', 500, 100), w('|', 10, 100), w('  ', 20, 100), w('_PRLV', 120, 100)]);
    expect(items.map((i) => i.str)).toEqual(['-15,99', 'PRLV']);
    expect(items[0]?.y).toBe(-110);
  });
});

describe('lineTolerance', () => {
  it('vaut la moitié de la hauteur médiane (au moins 3 px)', () => {
    expect(lineTolerance([w('a', 0, 0), w('b', 0, 50)])).toBe(10);
    expect(lineTolerance([])).toBe(5);
  });
});

describe('ocrPageToLines', () => {
  it('regroupe les mots légèrement décalés en lignes, de haut en bas puis de gauche à droite', () => {
    const lines = ocrPageToLines([
      w('-13,49', 800, 203),
      w('05/09/2026', 60, 200),
      w('STREAMFLIX', 300, 198),
      w('PRLV', 220, 201),
      w('Titre', 60, 100),
      w('12/09/2026', 60, 240),
      w('CAFE', 300, 241),
      w('-3,50', 800, 239),
    ]);
    expect(lines).toEqual(['Titre', '05/09/2026 PRLV STREAMFLIX -13,49', '12/09/2026 CAFE -3,50']);
  });
});

describe('parseOcrPages', () => {
  it('mots OCR → transactions (date, libellé, montant signé)', () => {
    const txs = parseOcrPages([
      [
        w('Date', 60, 40),
        w('Libellé', 300, 40),
        w('Montant', 800, 40),
        w('05/09/2026', 60, 100),
        w('PRLV', 220, 100),
        w('SEPA', 280, 100),
        w('STREAMFLIX', 340, 100),
        w('-15,99', 800, 100),
        w('€', 880, 100),
        w('06/09/2026', 60, 140),
        w('VIR', 220, 140),
        w('SALAIRE', 280, 140),
        w('2', 780, 140, 11),
        w('150,00', 800, 140),
      ],
    ]);
    expect(txs).toEqual([
      { id: 'tx-1', date: '2026-09-05', label: 'PRLV SEPA STREAMFLIX', amount: -15.99 },
      { id: 'tx-2', date: '2026-09-06', label: 'VIR SALAIRE', amount: 2150 },
    ]);
  });

  it('colonnes Débit/Crédit : le signe vient de la colonne, la colonne Solde est ignorée, et elles survivent à la page suivante', () => {
    const header = [w('Date', 40, 40), w('Libellé', 150, 40), w('Débit', 560, 40, 55), w('Crédit', 680, 40, 66), w('Solde', 820, 40, 55)];
    const page1 = [...header, w('16/12/2025', 40, 100), w('PRLV', 150, 100), w('STREAMFLIX', 220, 100), w('15,99', 565, 100, 55), w('984,01', 820, 100, 66)];
    const page2 = [
      w('18/12/2025', 40, 100),
      w('VIR', 150, 100),
      w('SALAIRE', 200, 100),
      w('2150,00', 665, 100, 66),
      w('3134,01', 820, 100, 66),
    ];
    const txs = parseOcrPages([page1, page2]);
    expect(txs.map((t) => [t.date, t.amount])).toEqual([
      ['2025-12-16', -15.99],
      ['2025-12-18', 2150],
    ]);
  });

  it('applique le masquage des numéros sensibles comme les autres imports', () => {
    const txs = parseOcrPages([
      [w('05/09/2026', 60, 100), w('PRLV', 220, 100), w('FR7630004000031234567890143', 280, 100, 290), w('-9,99', 800, 100)],
    ]);
    expect(txs).toHaveLength(1);
    expect(txs[0]?.label).not.toContain('30004000031234567890143');
  });

  it('aucune ligne reconnaissable : liste vide', () => {
    expect(parseOcrPages([[w('bruit', 10, 10)]])).toEqual([]);
  });
});
