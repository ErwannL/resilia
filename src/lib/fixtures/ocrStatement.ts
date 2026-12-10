/**
 * Relevés FICTIFS pour l'OCR : données et mise en page HTML (rendue en image par scripts/generate-ocr-fixtures.ts).
 * Marques inventées uniquement ; aucune donnée réelle.
 */
import { formatFrAmount, toFr, type RawTx } from './generate';

const pad = (n: number): string => String(n).padStart(2, '0');

/** Six mois (juin → novembre 2026) : salaire, 4 abonnements, 2 achats courants par mois. */
export function ocrStatementTransactions(): RawTx[] {
  const out: RawTx[] = [];
  const shops = ['PAIEMENT CB CARREFOUR CITY', 'PAIEMENT CB BOULANGERIE DU COIN'];
  const shopAmounts = [-42.35, -12.8, -57.1, -9.65, -33.2, -21.45, -64.9, -15.3, -48.75, -11.2, -37.6, -26.85];
  for (let i = 0; i < 6; i++) {
    const m = 6 + i;
    const d = (day: number): string => `2026-${pad(m)}-${pad(day)}`;
    out.push({ date: d(1), label: 'VIR SEPA SALAIRE ACME FICTIVE', amount: 2150 });
    out.push({ date: d(3), label: 'PRLV SEPA GYMPLUS ABONNEMENT', amount: -29.9 });
    out.push({ date: d(5), label: 'PRLV SEPA STREAMFLIX', amount: i < 3 ? -13.49 : -15.99 });
    out.push({ date: d(9), label: shops[0] as string, amount: shopAmounts[i * 2] as number });
    out.push({ date: d(12), label: 'PAIEMENT CB MUSICBOX PREMIUM', amount: -10.99 });
    out.push({ date: d(18), label: shops[1] as string, amount: shopAmounts[i * 2 + 1] as number });
    out.push({ date: d(28), label: 'PRLV SEPA BOXINTERNET', amount: -29.99 });
  }
  return out;
}

/** Photo fictive : quatre mois, uniquement les prélèvements récurrents (une seule page). */
export function ocrPhotoTransactions(): RawTx[] {
  return ocrStatementTransactions()
    .filter((t) => t.date >= '2026-08-01' && !t.label.includes('CARREFOUR') && !t.label.includes('BOULANGERIE') && !t.label.includes('SALAIRE'));
}

/** Page HTML d'un relevé (fond papier, texte noir net) : une page = 1190 × 1684 px (A4 à 144 dpi). */
export function statementPageHtml(rows: RawTx[], pageLabel: string, size = { width: 1190, height: 1684 }): string {
  const body = rows
    .map(
      (t) =>
        `<tr><td>${toFr(t.date)}</td><td>${t.label}</td><td class="amt">${formatFrAmount(t.amount)}</td></tr>`,
    )
    .join('');
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>
body{margin:0;width:${size.width}px;height:${size.height}px;background:#fbfbf8;color:#111;font-family:Arial,Helvetica,sans-serif;box-sizing:border-box;padding:70px 60px}
h1{font-size:30px;margin:0 0 6px}
p{font-size:20px;margin:4px 0}
.banner{font-weight:bold;font-size:24px;margin:0 0 18px}
table{width:100%;border-collapse:collapse;margin-top:34px;font-size:23px}
th{text-align:left;border-bottom:2px solid #111;padding:8px 6px;font-size:21px}
th.amt,td.amt{text-align:right}
td{padding:11px 6px}
</style></head><body>
<p class="banner">RELEVÉ FICTIF - données inventées, aucune valeur réelle</p>
<h1>Banque Imaginaire - Relevé de compte</h1>
<p>Relevé du 01/06/2026 au 30/11/2026</p>
<p>${pageLabel}</p>
<table><thead><tr><th>Date</th><th>Libellé</th><th class="amt">Montant (€)</th></tr></thead><tbody>${body}</tbody></table>
</body></html>`;
}
