import { describe, expect, it } from 'vitest';
import { decodeBytes, detectDelimiter, tokenizeCsv } from './csv';

describe('tokenizeCsv', () => {
  it('gère guillemets, guillemets doublés et retours ligne', () => {
    const rows = tokenizeCsv('a;"b;c";"d ""e"""\r\n"x\ny";2;3\n', ';');
    expect(rows).toEqual([
      ['a', 'b;c', 'd "e"'],
      ['x\ny', '2', '3'],
    ]);
  });
});

describe('detectDelimiter', () => {
  it('détecte ; , et tabulation', () => {
    expect(detectDelimiter('a;b;c\n1;2,5;3\n4;5;6')).toBe(';');
    expect(detectDelimiter('a,b,c\n1,2,3\n4,5,6')).toBe(',');
    expect(detectDelimiter('a\tb\tc\n1\t2,5\t3\n4\t5\t6')).toBe('\t');
  });
});

describe('decodeBytes', () => {
  it('décode UTF-8, retire le BOM', () => {
    const b = Uint8Array.from([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('é')]);
    expect(decodeBytes(b)).toBe('é');
  });
  it('replie sur windows-1252 si UTF-8 invalide', () => {
    expect(decodeBytes(Uint8Array.from([0x52, 0xc9, 0x20, 0x80]))).toBe('RÉ €');
  });
});
