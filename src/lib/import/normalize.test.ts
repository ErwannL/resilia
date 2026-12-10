import { describe, expect, it } from 'vitest';
import { parseAmount, parseDate } from './normalize';

describe('parseDate', () => {
  it('lit JJ/MM/AAAA et AAAA-MM-JJ', () => {
    expect(parseDate('05/09/2025')).toBe('2025-09-05');
    expect(parseDate('2025-09-05')).toBe('2025-09-05');
    expect(parseDate('5.9.25')).toBe('2025-09-05');
  });
  it('rejette les dates invalides', () => {
    expect(parseDate('31/02/2025')).toBeNull();
    expect(parseDate('abc')).toBeNull();
  });
});

describe('parseAmount', () => {
  it('lit les montants français', () => {
    expect(parseAmount('1 234,56')).toBe(1234.56);
    expect(parseAmount('1 234,56')).toBe(1234.56);
    expect(parseAmount('-12,50')).toBe(-12.5);
    expect(parseAmount('12,50-')).toBe(-12.5);
    expect(parseAmount('+3,00 €')).toBe(3);
  });
  it('lit les montants à point décimal', () => {
    expect(parseAmount('-13.49')).toBe(-13.49);
    expect(parseAmount('1,234.56')).toBe(1234.56);
    expect(parseAmount('1.234,56')).toBe(1234.56);
  });
  it('retourne null si illisible', () => {
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
  });
});
