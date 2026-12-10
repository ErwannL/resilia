import { useEffect, useMemo, useState } from 'react';

export const ROUTES = [
  { path: '/', label: 'Analyse', nav: true },
  { path: '/tableau', label: 'Tableau de bord', nav: true },
  { path: '/lettre', label: 'Lettre de résiliation', nav: true },
  { path: '/mentions-legales', label: 'Mentions légales', nav: false },
  { path: '/confidentialite', label: 'Confidentialité', nav: false },
] as const;

export type RoutePath = (typeof ROUTES)[number]['path'];

export function parseHash(hash: string): RoutePath {
  // La partie « ?query » (ex. #/lettre?merchant=…) n'intervient pas dans le choix de la page.
  const p = (hash.replace(/^#/, '').split('?')[0] ?? '') || '/';
  return ROUTES.find((r) => r.path === p)?.path ?? '/';
}

export function useHashRoute(): RoutePath {
  const [route, setRoute] = useState<RoutePath>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

/** Paramètres de requête portés par le hash, ex. `#/lettre?merchant=Netflix`. */
export function parseHashParams(hash: string): URLSearchParams {
  const i = hash.indexOf('?');
  return new URLSearchParams(i >= 0 ? hash.slice(i + 1) : '');
}

export function useHashParams(): URLSearchParams {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return useMemo(() => parseHashParams(hash), [hash]);
}
