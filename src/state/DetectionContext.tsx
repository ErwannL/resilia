import { createContext, useContext } from 'react';
import type { DetectionResult } from '../lib/detect';

/**
 * Résultat de la détection, en mémoire uniquement (jamais localStorage,
 * jamais envoyé). `null` tant qu'aucun relevé n'est importé.
 */
export const DetectionContext = createContext<DetectionResult | null>(null);

export function useDetection(): DetectionResult | null {
  return useContext(DetectionContext);
}
