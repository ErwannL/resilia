/** Génération de fichiers iCalendar (RFC 5545). Fonctions pures, aucun accès réseau ni stockage. */

export const REMINDER_LEAD_DAYS = [1, 3, 7] as const;
export const DEFAULT_LEAD_DAYS = 3;
/** Heures de rappel proposées (heure locale de l'agenda, format HH:MM). */
export const REMINDER_TIMES = ['08:00', '09:00', '12:00', '18:00'] as const;
export const DEFAULT_REMINDER_TIME = '09:00';
/** Durée de l'événement, en minutes. */
export const EVENT_MINUTES = 15;

export interface ReminderEvent {
  /** Identifiant stable de l'abonnement (sert à l'UID). */
  id: string;
  merchant: string;
  /** Date d'échéance estimée, AAAA-MM-JJ. */
  date: string;
  /** Montant estimé, déjà formaté pour l'affichage (optionnel). */
  amountLabel?: string;
}

export interface IcsOptions {
  /** Nombre de jours avant l'échéance pour l'alarme. */
  leadDays: number;
  /** Heure du rappel (HH:MM, heure locale flottante). Défaut : 09:00. */
  time?: string;
  /** Horodatage de création, injectable pour les tests. */
  now?: Date;
}

/** Échappe un texte iCalendar : \ ; , et retours à la ligne. */
export function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

const encoder = new TextEncoder();

/** Plie une ligne à 75 octets maximum (UTF-8, sans couper un caractère) ; suite = CRLF + espace. */
export function foldLine(line: string): string {
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = '';
  let bytes = 0;
  let limit = 75;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    if (bytes + size > limit) {
      parts.push(current);
      current = '';
      bytes = 0;
      limit = 74; // l'espace de continuation compte dans les 75 octets
    }
    current += ch;
    bytes += size;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

function compactDate(iso: string): string {
  return iso.replace(/-/g, '');
}

/** Date AAAA-MM-JJ + n jours, en UTC (pas de dérive d'heure d'été). */
export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + days));
  return dt.toISOString().slice(0, 10);
}

function utcStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

/** UID déterministe : le même abonnement et la même date donnent le même UID. */
export function eventUid(ev: ReminderEvent): string {
  const safeId = ev.id.replace(/[^A-Za-z0-9_-]/g, '-');
  return `resilia-${safeId}-${compactDate(ev.date)}@resilia.local`;
}

function normalizeLead(n: number): number {
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : DEFAULT_LEAD_DAYS;
}

function normalizeTime(t: string | undefined): { h: number; m: number } {
  const match = /^(\d{2}):(\d{2})$/.exec(t ?? '');
  const h = Number(match?.[1]);
  const m = Number(match?.[2]);
  if (match && h < 24 && m < 60) return { h, m };
  return { h: 9, m: 0 };
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Date-heure locale flottante (sans fuseau ni « Z ») : AAAAMMJJTHHMMSS, + `plusMinutes` (peut passer minuit). */
function floatingDateTime(iso: string, h: number, m: number, plusMinutes = 0): string {
  const total = h * 60 + m + plusMinutes;
  const day = addDays(iso, Math.floor(total / 1440));
  const rest = total % 1440;
  return `${compactDate(day)}T${pad2(Math.floor(rest / 60))}${pad2(rest % 60)}00`;
}

function vevent(ev: ReminderEvent, leadDays: number, time: { h: number; m: number }, stamp: string): string[] {
  const summary = `Renouvellement ${ev.merchant}`;
  const amount = ev.amountLabel ? ` d’environ ${ev.amountLabel}` : '';
  const description = `Prélèvement${amount} estimé le ${ev.date} pour ${ev.merchant}. Date estimée à partir de votre relevé : à vérifier.`;
  return [
    'BEGIN:VEVENT',
    `UID:${eventUid(ev)}`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${floatingDateTime(ev.date, time.h, time.m)}`,
    `DTEND:${floatingDateTime(ev.date, time.h, time.m, EVENT_MINUTES)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`Dans ${leadDays} jour${leadDays > 1 ? 's' : ''} : ${summary}`)}`,
    `TRIGGER:-P${leadDays}D`,
    'END:VALARM',
    'END:VEVENT',
  ];
}

/** Construit un calendrier iCalendar complet (lignes séparées par CRLF, CRLF final). */
export function buildIcs(events: readonly ReminderEvent[], options: IcsOptions): string {
  const leadDays = normalizeLead(options.leadDays);
  const time = normalizeTime(options.time);
  const stamp = utcStamp(options.now ?? new Date());
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//RESILIA//Rappels de renouvellement//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...events.flatMap((ev) => vevent(ev, leadDays, time, stamp)),
    'END:VCALENDAR',
  ];
  return lines.map(foldLine).join('\r\n') + '\r\n';
}
