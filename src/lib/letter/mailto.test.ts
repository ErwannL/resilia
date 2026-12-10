import { describe, expect, it } from 'vitest';
import { buildMailto, isPlausibleEmail, MAILTO_MAX_LENGTH, mailtoSubject } from './mailto';

describe('buildMailto', () => {
  it('encode sujet et corps (accents, &, =, ?, retours CRLF) ; destinataire lisible', () => {
    const { href, truncated } = buildMailto({ to: 'service@exemple.fr', subject: 'Résiliation & suite = ?', body: 'Bonjour,\nÀ très vite €' });
    expect(truncated).toBe(false);
    expect(href.startsWith('mailto:service@exemple.fr?subject=')).toBe(true);
    const url = new URL(href);
    expect(url.pathname).toBe('service@exemple.fr');
    expect(url.searchParams.get('subject')).toBe('Résiliation & suite = ?');
    expect(url.searchParams.get('body')).toBe('Bonjour,\r\nÀ très vite €');
    expect(href).not.toMatch(/[\s"<>]/);
    expect(href.match(/\?/g)).toHaveLength(1);
  });

  it('sans adresse : mailto:?subject=…', () => {
    const r = buildMailto({ subject: 'S', body: 'B' });
    expect(r.href).toBe('mailto:?subject=S&body=B');
    expect(r.invalidAddress).toBe(false);
  });

  it('adresse invalide ou injection d’en-têtes : ignorée et signalée', () => {
    for (const bad of ['pas une adresse', 'a@b.fr,autre@x.fr', 'a@b.fr?bcc=x@y.fr']) {
      const r = buildMailto({ to: bad, subject: 'S', body: 'B' });
      expect(r.invalidAddress).toBe(true);
      expect(r.href.startsWith('mailto:?subject=')).toBe(true);
    }
    expect(isPlausibleEmail('a.b+c@exemple.fr')).toBe(true);
  });

  it('corps trop long : raccourci sous la limite et signalé', () => {
    const body = 'Résiliation de mon contrat. '.repeat(300);
    const r = buildMailto({ to: 'a@b.fr', subject: 'Sujet', body });
    expect(r.truncated).toBe(true);
    expect(r.href.length).toBeLessThanOrEqual(MAILTO_MAX_LENGTH);
    expect(new URL(r.href).searchParams.get('body')).toContain('raccourcie');
  });
});

describe('mailtoSubject', () => {
  it('inclut le marchand et la référence', () => {
    expect(mailtoSubject(' StreamFlix ', '42')).toBe('Résiliation de mon contrat StreamFlix n° 42');
    expect(mailtoSubject('StreamFlix')).toBe('Résiliation de mon contrat StreamFlix');
  });
});
