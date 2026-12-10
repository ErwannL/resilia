/**
 * Bases juridiques utilisables dans la lettre.
 *
 * RÈGLE ABSOLUE : un texte de loi n'est cité dans la lettre que si `certain`
 * vaut `true`. Sinon la lettre indique « Base légale : À vérifier ».
 * Ne passer une entrée à `certain: true` que si elle est exacte à 100 % et
 * vérifiable sur la source indiquée. Par défaut : `certain: false`.
 */

export type ContractType = 'online' | 'gym' | 'telecom' | 'press' | 'insurance' | 'other';

export const CONTRACT_TYPE_LABELS: Record<ContractType, string> = {
  online: 'Abonnement en ligne / streaming',
  gym: 'Salle de sport',
  telecom: 'Box internet / télécom',
  press: 'Presse',
  insurance: 'Assurance',
  other: 'Autre',
};

export const CONTRACT_TYPES = Object.keys(CONTRACT_TYPE_LABELS) as ContractType[];

export interface LegalBasis {
  /** Vrai uniquement si le texte est certain et vérifiable. */
  certain: boolean;
  /** Référence citée dans la lettre (utilisée seulement si `certain`). */
  citation: string;
  /** Source pour vérifier. */
  source: string;
}

const LEGIFRANCE = 'https://www.legifrance.gouv.fr (Code de la consommation)';
/** Pages officielles consultées et vérifiées le 10/12/2026 (Légifrance refuse les accès automatisés). */
const SP_RESILIATION_EN_LIGNE = 'https://www.service-public.gouv.fr/particuliers/actualites/A16599';
const ARCEP_RESILIATION =
  'https://www.arcep.fr/mes-demarches-et-services/consommateurs/fiches-pratiques/quelles-sont-les-conditions-et-consequences-de-la-resiliation-du-contrat-par-le-consommateur.html';

/** Une entrée par type de contrat. Tout est « à vérifier » sauf ce qui est certain. */
export const LEGAL_BY_TYPE: Record<ContractType, LegalBasis> = {
  online: {
    certain: true,
    citation:
      'article L215-1-1 du Code de la consommation (loi n° 2022-1158 du 16 août 2022, résiliation en ligne, applicable depuis le 1er juin 2023 aux contrats conclus par voie électronique)',
    source: SP_RESILIATION_EN_LIGNE,
  },
  gym: { certain: false, citation: '', source: 'À vérifier sur Légifrance' },
  telecom: {
    certain: true,
    citation:
      "article L224-39 du Code de la consommation (le préavis de résiliation ne peut excéder dix jours à compter de la réception de la demande par l'opérateur)",
    source: ARCEP_RESILIATION,
  },
  press: { certain: false, citation: '', source: 'À vérifier sur Légifrance' },
  // Loi Hamon (art. L113-15-2 du Code des assurances) : non confirmée par une source officielle consultable ici.
  insurance: { certain: false, citation: '', source: 'À vérifier sur Légifrance' },
  other: { certain: false, citation: '', source: 'À vérifier sur Légifrance' },
};

/** Loi Chatel : information sur la reconduction tacite, pour les contrats concernés. */
export const TACIT_RENEWAL: LegalBasis = {
  certain: true,
  citation: 'article L215-1 du Code de la consommation (information sur la reconduction tacite du contrat)',
  source: LEGIFRANCE,
};
