import { describe, expect, it } from 'vitest';
import { addDays, buildIcs, escapeIcsText, eventUid, foldLine } from './ics';

const NOW = new Date('2026-01-02T03:04:05.678Z');
const ev = { id: 'netflix', merchant: 'StreamFlix', date: '2026-01-31', amountLabel: '15,99 €' };
const bytes = (s: string) => new TextEncoder().encode(s).length;
const unfold = (lines: string[]) => lines.map((l, i) => (i ? l.slice(1) : l)).join('');

describe('escapeIcsText', () => {
  it('échappe \\ ; , et les retours à la ligne', () => {
    expect(escapeIcsText('a\\b;c,d\ne\r\nf')).toBe('a\\\\b\\;c\\,d\\ne\\nf');
  });
});

describe('foldLine', () => {
  it('ne touche pas une ligne courte', () => {
    expect(foldLine('SUMMARY:court')).toBe('SUMMARY:court');
  });
  it('plie à 75 octets maximum, suites préfixées par un espace', () => {
    const src = 'DESCRIPTION:' + 'x'.repeat(200);
    const lines = foldLine(src).split('\r\n');
    expect(lines.length).toBeGreaterThan(2);
    for (const l of lines) expect(bytes(l)).toBeLessThanOrEqual(75);
    for (const l of lines.slice(1)) expect(l.startsWith(' ')).toBe(true);
    expect(unfold(lines)).toBe(src);
  });
  it('ne coupe pas un caractère multi-octets', () => {
    const src = 'SUMMARY:' + 'é€'.repeat(60);
    const lines = foldLine(src).split('\r\n');
    for (const l of lines) expect(bytes(l)).toBeLessThanOrEqual(75);
    expect(unfold(lines)).toBe(src);
  });
});

describe('addDays', () => {
  it('passe les fins de mois et d’année', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2025-12-31', 1)).toBe('2026-01-01');
  });
});

describe('buildIcs', () => {
  const ics = buildIcs([ev], { leadDays: 7, now: NOW });
  it('structure RFC 5545 avec CRLF et CRLF final', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
  });
  it('VEVENT à la date estimée et VALARM N jours avant', () => {
    expect(ics).toContain('DTSTART:20260131T090000\r\n');
    expect(ics).toContain('DTEND:20260131T091500\r\n');
    expect(ics).toContain('TRIGGER:-P7D\r\n');
    expect(ics).toContain('ACTION:DISPLAY\r\n');
    expect(ics).toContain('SUMMARY:Renouvellement StreamFlix\r\n');
  });
  it('événement à heure fixe flottante : ni TZID, ni Z, ni VALUE=DATE', () => {
    expect(ics).not.toMatch(/DTSTART[;:][^\r]*(TZID|VALUE=DATE|Z\r)/);
    expect(ics).not.toContain('TZID');
    expect(ics).toMatch(/^DTSTART:\d{8}T\d{6}$/m);
  });
  it('heure du rappel choisie (08:00, 12:00, 18:00) ; alarme à la même heure, N jours avant', () => {
    for (const [t, hhmm] of [['08:00', '080000'], ['12:00', '120000'], ['18:00', '180000']] as const) {
      const out = buildIcs([ev], { leadDays: 1, time: t, now: NOW });
      expect(out).toContain(`DTSTART:20260131T${hhmm}\r\n`);
      expect(out).toContain('TRIGGER:-P1D\r\n');
      expect(out).not.toContain('TRIGGER;VALUE=DATE-TIME');
    }
  });
  it('heure invalide : retour à 09:00 ; un événement tardif franchit minuit proprement', () => {
    expect(buildIcs([ev], { leadDays: 3, time: '25:99', now: NOW })).toContain('DTSTART:20260131T090000');
    const late = buildIcs([ev], { leadDays: 3, time: '23:55', now: NOW });
    expect(late).toContain('DTSTART:20260131T235500');
    expect(late).toContain('DTEND:20260201T001000');
  });
  it('DTSTAMP injecté et UID déterministe', () => {
    expect(ics).toContain('DTSTAMP:20260102T030405Z\r\n');
    expect(ics).toBe(buildIcs([ev], { leadDays: 7, now: NOW }));
    expect(eventUid(ev)).toBe('resilia-netflix-20260131@resilia.local');
  });
  it('plusieurs événements, délai invalide ramené à 3 jours, texte échappé', () => {
    const out = buildIcs([ev, { id: 'a;b c', merchant: 'Café, Bar; Co', date: '2026-03-01' }], { leadDays: Number.NaN, now: NOW });
    expect(out.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(out).toContain('TRIGGER:-P3D');
    expect(out).toContain('SUMMARY:Renouvellement Café\\, Bar\\; Co');
    expect(out).toContain('UID:resilia-a-b-c-20260301@resilia.local');
  });
  it('aucune ligne ne dépasse 75 octets', () => {
    const long = buildIcs([{ ...ev, merchant: 'M'.repeat(150) }], { leadDays: 3, now: NOW });
    for (const l of long.split('\r\n')) expect(bytes(l)).toBeLessThanOrEqual(75);
  });
});
