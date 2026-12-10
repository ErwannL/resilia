import { describe, expect, it } from 'vitest';
import { generateCsvFixtures } from '../fixtures/generate';
import { importFile, importFiles, MAX_FILE_BYTES, MAX_FILES } from './index';
import { ImportError } from './types';

const csv = (name: string, rows: string[]): File =>
  new File([`date,description,amount\n${rows.join('\n')}\n`], name, { type: 'text/csv' });

const STREAM_SEP = '2025-09-05,"PRLV SEPA STREAMFLIX",-13.49';
const STREAM_OCT = '2025-10-05,"PRLV SEPA STREAMFLIX",-13.49';
const STREAM_NOV = '2025-11-05,"PRLV SEPA STREAMFLIX",-15.99';
const MUSIC_DUP = ['2025-11-12,"PAIEMENT CB MUSICBOX PREMIUM",-10.99', '2025-11-12,"PAIEMENT CB MUSICBOX PREMIUM",-10.99'];

describe('importFiles', () => {
  it('fusionne plusieurs relevés et trie par date, quel que soit l’ordre des fichiers', async () => {
    const res = await importFiles([csv('nov.csv', [STREAM_NOV]), csv('sept.csv', [STREAM_SEP]), csv('oct.csv', [STREAM_OCT])]);
    expect(res.transactions.map((t) => t.date)).toEqual(['2025-09-05', '2025-10-05', '2025-11-05']);
    expect(res.transactions.map((t) => t.id)).toEqual(['tx-1', 'tx-2', 'tx-3']);
    expect(res.profile).toBe('generique');
  });

  it('supprime les transactions identiques importées deux fois (relevés qui se chevauchent)', async () => {
    const res = await importFiles([csv('a.csv', [STREAM_SEP, STREAM_OCT]), csv('b.csv', [STREAM_OCT, STREAM_NOV])]);
    expect(res.transactions.map((t) => t.date)).toEqual(['2025-09-05', '2025-10-05', '2025-11-05']);
  });

  it('importer deux fois le même fichier ne double rien', async () => {
    const f = csv('a.csv', [STREAM_SEP, STREAM_OCT, ...MUSIC_DUP]);
    const once = await importFiles([f]);
    const twice = await importFiles([f, csv('copie.csv', [STREAM_SEP, STREAM_OCT, ...MUSIC_DUP])]);
    expect(twice.transactions).toHaveLength(once.transactions.length);
    expect(twice.transactions).toHaveLength(4);
  });

  it('conserve un vrai doublon de paiement présent dans un même relevé', async () => {
    const res = await importFiles([csv('a.csv', MUSIC_DUP), csv('b.csv', [MUSIC_DUP[0] as string, STREAM_OCT])]);
    expect(res.transactions.filter((t) => t.label.includes('MUSICBOX'))).toHaveLength(2);
  });

  it('la comparaison du libellé ignore casse, accents et espaces multiples', async () => {
    const res = await importFiles([
      csv('a.csv', ['2025-10-05,"PRLV SEPA  café  CLUB",-9.00']),
      csv('b.csv', ['2025-10-05,"prlv sepa CAFE club",-9.00']),
    ]);
    expect(res.transactions).toHaveLength(1);
  });

  it('garde deux transactions de même libellé et date mais de montant différent', async () => {
    const res = await importFiles([csv('a.csv', ['2025-10-05,"X",-9.00']), csv('b.csv', ['2025-10-05,"X",-9.50'])]);
    expect(res.transactions).toHaveLength(2);
  });

  it('mélange de formats : profil « multiple »', async () => {
    const fx = generateCsvFixtures();
    const bnp = fx.find((f) => f.profile === 'bnp');
    const lcl = fx.find((f) => f.profile === 'lcl');
    if (!bnp || !lcl) throw new Error('fixtures manquantes');
    const single = await importFile(new File([new Uint8Array(bnp.bytes)], 'bnp.csv', { type: 'text/csv' }));
    const res = await importFiles([
      new File([new Uint8Array(bnp.bytes)], 'bnp.csv', { type: 'text/csv' }),
      new File([new Uint8Array(lcl.bytes)], 'lcl.csv', { type: 'text/csv' }),
    ]);
    expect(res.profile).toBe('multiple');
    // Mêmes transactions dans deux formats : la fusion ne garde qu'un exemplaire de chacune.
    expect(res.transactions).toHaveLength(single.transactions.length);
  });

  it('refuse un fichier de plus de 10 Mo avec FICHIER_TROP_GROS (avant de le lire)', async () => {
    const big = new File([new Uint8Array(MAX_FILE_BYTES + 1)], 'gros.csv', { type: 'text/csv' });
    const err = await importFiles([csv('ok.csv', [STREAM_SEP]), big]).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ImportError);
    expect(err).toMatchObject({ code: 'FICHIER_TROP_GROS' });
    expect((err as ImportError).message).toContain('gros.csv');
    expect((err as ImportError).message).toContain('10 Mo');
    await expect(importFile(big)).rejects.toMatchObject({ code: 'FICHIER_TROP_GROS' });
  });

  it('accepte exactement 20 fichiers, refuse le 21e', async () => {
    const mk = (n: number): File[] =>
      Array.from({ length: n }, (_, i) => csv(`m${i}.csv`, [`2025-01-${String((i % 28) + 1).padStart(2, '0')},"ACHAT ${i}",-${i + 1}.00`]));
    const ok = await importFiles(mk(MAX_FILES));
    expect(ok.transactions).toHaveLength(MAX_FILES);
    await expect(importFiles(mk(MAX_FILES + 1))).rejects.toMatchObject({ code: 'TROP_DE_FICHIERS' });
  });

  it('aucun fichier : erreur typée', async () => {
    await expect(importFiles([])).rejects.toMatchObject({ code: 'FICHIER_VIDE' });
  });

  it('indique quel fichier est en cause quand l’un échoue', async () => {
    const err = await importFiles([csv('ok.csv', [STREAM_SEP]), new File(['x'], 'animation.gif', { type: 'image/gif' })]).catch(
      (e: unknown) => e,
    );
    expect(err).toMatchObject({ code: 'FORMAT_NON_SUPPORTE' });
    expect((err as ImportError).message).toContain('animation.gif');
  });

  it('un seul fichier : le message d’erreur reste inchangé', async () => {
    const err = await importFiles([new File(['x'], 'animation.gif', { type: 'image/gif' })]).catch((e: unknown) => e);
    expect((err as ImportError).message).toBe('Format non pris en charge : choisissez un fichier .csv, .pdf ou une image (.jpg, .png, .webp).');
  });
});
