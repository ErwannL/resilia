import { describe, expect, it } from 'vitest';
import { sanitizeText, wrapText } from './text';

const latinOnly = (cp: number) => (cp >= 0x20 && cp <= 0x7e) || (cp >= 0xa1 && cp <= 0xff) || cp === 0x20ac || cp === 0x2019 || cp === 0x2022;
const mono = { widthOfTextAtSize: (t: string, size: number) => [...t].length * size };

describe('sanitizeText', () => {
  it('normalise les espaces typographiques, garde €, • et les accents', () => {
    expect(sanitizeText('1 234,50 € • Éàç', latinOnly)).toBe('1 234,50 € • Éàç');
  });
  it('remplace par un équivalent lisible, jamais « ? »', () => {
    expect(sanitizeText('a → b ≤ c ✓', latinOnly)).toBe('a -> b <= c OK');
    expect(sanitizeText('Łódź', latinOnly)).toBe('Lódz');
  });
  it('suite de caractères inconnus : une seule marque […]', () => {
    expect(sanitizeText('日本語 ok', latinOnly)).toBe('[…] ok');
  });
  it('ignore contrôles et largeur nulle, conserve les \\n', () => {
    expect(sanitizeText('a​b\u0007\r\nc', latinOnly)).toBe('ab\nc');
  });
  it('si le caractère de remplacement n’est pas dans la police : marque […]', () => {
    expect(sanitizeText('→', (cp) => cp === 0x2d)).toBe('[…]');
  });
});

describe('wrapText', () => {
  it('retour aux espaces, lignes vides conservées', () => {
    expect(wrapText(mono, 'aaa bbb ccc\n\nd', 1, 7)).toEqual(['aaa bbb', 'ccc', '', 'd']);
  });
  it('coupe un mot trop long sans rien perdre', () => {
    const lines = wrapText(mono, 'x'.repeat(25), 1, 10);
    expect(lines).toEqual(['x'.repeat(10), 'x'.repeat(10), 'x'.repeat(5)]);
  });
});
