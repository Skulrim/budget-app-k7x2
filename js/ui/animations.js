// Fait « compter » les montants marqués data-montant, de leur ancienne valeur à la nouvelle.

import { htmlMontant } from "../noyau/outils.js";

const affiches = new Map(); // data-cle -> dernière valeur affichée (en centimes)
const enCours = new Map();  // data-cle -> animation en cours
const DUREE = 600;

export function animerMontants() {
  const reduit = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  for (const el of document.querySelectorAll("[data-montant]")) {
    const cle = el.dataset.cle;
    const cible = Number(el.dataset.montant);
    const depart = affiches.has(cle) ? affiches.get(cle) : cible; // premier affichage : direct
    affiches.set(cle, cible);
    cancelAnimationFrame(enCours.get(cle));
    if (reduit || depart === cible) continue; // le rendu a déjà écrit la bonne valeur
    const t0 = performance.now();
    const image = (t) => {
      const p = Math.min(1, (t - t0) / DUREE);
      const doux = 1 - Math.pow(1 - p, 4); // démarre vite, ralentit nettement vers la fin
      el.innerHTML = htmlMontant(Math.round(depart + (cible - depart) * doux));
      if (p < 1) enCours.set(cle, requestAnimationFrame(image));
    };
    enCours.set(cle, requestAnimationFrame(image));
  }
}