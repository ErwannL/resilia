export interface Transaction {
  id: string;
  /** Date ISO YYYY-MM-DD */
  date: string;
  label: string;
  /** Négatif = débit */
  amount: number;
}

export type ImportErrorCode =
  | 'FICHIER_VIDE'
  | 'FORMAT_NON_SUPPORTE'
  | 'FORMAT_XLS'
  | 'COLONNES_INTROUVABLES'
  | 'AUCUNE_TRANSACTION'
  | 'PDF_SCANNE'
  | 'PDF_ILLISIBLE'
  | 'OCR_AUCUNE_TRANSACTION'
  | 'OCR_INDISPONIBLE'
  | 'FICHIER_TROP_GROS'
  | 'TROP_DE_FICHIERS';

/** Erreur d'import typée, avec un message en français affichable à l'utilisateur. */
export class ImportError extends Error {
  readonly code: ImportErrorCode;
  constructor(code: ImportErrorCode, message: string) {
    super(message);
    this.name = 'ImportError';
    this.code = code;
  }
}

/** Progression d'un import (utile surtout pour l'OCR, qui prend plusieurs secondes). */
export interface ImportProgress {
  /** Libellé français de l'étape en cours. */
  stage: string;
  /** Avancement global entre 0 et 1. */
  ratio: number;
}

export interface ImportOptions {
  onProgress?: (p: ImportProgress) => void;
}

export interface ImportResult {
  transactions: Transaction[];
  /** Identifiant du profil détecté (ex. « bnp », « generique », « pdf »). */
  profile: string;
  profileName: string;
}
