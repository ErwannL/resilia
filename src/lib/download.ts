/**
 * Enregistre un contenu généré localement (Blob) sous forme de fichier, sans aucun envoi réseau.
 * Le lien est attaché au document le temps du clic et l'URL n'est libérée qu'après coup :
 * certains navigateurs (Firefox, anciens Safari) annulent le téléchargement sinon.
 */
export function saveBlob(content: BlobPart, type: string, filename: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
