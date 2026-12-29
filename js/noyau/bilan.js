// Calendrier de l'Accueil : quels mois peut-on ouvrir ? (aucun affichage)

import { ajouterMois } from "./dates.js";

export const MOIS_A_VENIR = 12; // jusqu'où va la prévision mois par mois

// Les douze mois d'une année. type : "passe" (connus = mois qui ont des mouvements), "courant",
// "avenir" (prévision possible), ou null si le mois n'a rien à montrer.
export function moisDeLAnnee(annee, connus, courant) {
  const dernier = ajouterMois(courant, MOIS_A_VENIR);
  return Array.from({ length: 12 }, (_, i) => {
    const mois = annee + "-" + String(i + 1).padStart(2, "0");
    const type = mois === courant ? "courant"
      : mois < courant ? (connus.includes(mois) ? "passe" : null)
      : mois <= dernier ? "avenir" : null;
    return { mois, type };
  });
}
