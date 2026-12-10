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
  | 'COLONNES_INTROUVABLES'
  | 'AUCUNE_TRANSACTION'
  | 'PDF_SCANNE'
  | 'PDF_ILLISIBLE'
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

export interface ImportResult {
  transactions: Transaction[];
  /** Identifiant du profil détecté (ex. « bnp », « generique », « pdf »). */
  profile: string;
  profileName: string;
}
