// Montants qui « comptent » de leur ancienne valeur à la nouvelle, et disparition en douceur des messages.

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

const DUREE_SORTIE = 350; // comme l'animation .sortie de style.css
const sorties = new Map(); // élément -> minuterie de disparition

export function montrer(element) {
  clearTimeout(sorties.get(element));
  element.classList.remove("sortie");
  element.hidden = false;
}

// Joue l'animation de sortie, puis cache l'élément
export function cacherEnDouceur(element) {
  if (element.hidden || element.classList.contains("sortie")) return;
  element.classList.add("sortie");
  sorties.set(element, setTimeout(() => {
    element.hidden = true;
    element.classList.remove("sortie");
  }, DUREE_SORTIE));
}
