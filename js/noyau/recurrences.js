// Calcul des opérations et virements récurrents qui attendent une validation.

import { ajouterMois, aujourdhui, dateEcheance, ecartMois, moisCourant, moisEntre } from "./dates.js";
import { porteeDuCompte } from "./comptes.js";
import { etat } from "./etat.js";

// Fréquences proposées : nombre de mois entre deux échéances
export const FREQUENCES = {
  1: "chaque mois",
  2: "tous les 2 mois",
  3: "chaque trimestre",
  6: "chaque semestre",
  12: "chaque année"
};

// Ce récurrent tombe-t-il ce mois-là ? (sans fréquence enregistrée = chaque mois, comme avant)
export function echeanceCeMois(r, mois) {
  const ecart = ecartMois(r.debut, mois);
  return ecart >= 0 && ecart % (r.frequence || 1) === 0;
}

// Identifiant de ce que crée la validation d'un récurrent pour un mois : toujours le même.
// Si vos deux téléphones valident sans s'être encore synchronisés, il ne reste qu'une seule écriture.
export function nouvelleEcheance(r, mois) {
  return { id: (r.type === "virement" ? "v" : "o") + r.id + mois.replace("-", ""), creeLe: Date.now() };
}

// Déjà validé (ou passé), ici ou sur l'autre téléphone ?
export function dejaTraite(r, mois) {
  const id = nouvelleEcheance(r, mois).id;
  return r.traites.includes(mois) || (r.type === "virement" ? etat.virements : etat.operations).some(x => x.id === id);
}

// Mois passés d'un récurrent jamais validés ni passés : l'argent n'a pas encore bougé dans l'appli
export function moisEnRetard(r, mois) {
  return moisEntre(r.debut, ajouterMois(mois, -1)).filter(m => echeanceCeMois(r, m) && !dejaTraite(r, m));
}

export function aValider() {
  const liste = [];
  for (const r of etat.recurrentes) {
    const ids = r.type === "virement" ? [r.depuisId, r.versId] : [r.compteId];
    const indisponible = ids.some(id => {
      const c = etat.comptes.find(x => x.id === id);
      return !c || c.archive || c.type === "externe";
    });
    if (indisponible) continue;
    for (const mois of moisEntre(r.debut, moisCourant())) {
      if (!echeanceCeMois(r, mois) || dejaTraite(r, mois)) continue;
      const date = dateEcheance(mois, r.jour);
      if (date <= aujourdhui()) liste.push({ r: r, mois: mois, date: date });
    }
  }
  return liste.sort((x, y) => x.date.localeCompare(y.date));
}

// Prochaine échéance d'un récurrent, à partir de ce mois-ci (un mois déjà validé ne compte plus)
export function prochaineEcheance(r, mois) {
  const f = r.frequence || 1;
  const ecart = ecartMois(r.debut, mois);
  if (ecart < 0) return r.debut;
  let prochaine = ajouterMois(r.debut, Math.ceil(ecart / f) * f);
  if (prochaine === mois && dejaTraite(r, mois)) prochaine = ajouterMois(prochaine, f);
  return prochaine;
}

// Dépenses rares (tous les 2 mois ou moins souvent) : ce qu'il faut mettre de côté chaque mois
// pour ne pas les subir d'un coup. Calculé à partir des récurrents, rien n'est enregistré.
export function provisions(mois = moisCourant()) {
  const liste = [];
  for (const r of etat.recurrentes) {
    const f = r.frequence || 1;
    if (r.type === "virement" || r.sens !== "depense" || f < 2) continue;
    const compte = etat.comptes.find(c => c.id === r.compteId);
    if (!compte || compte.archive) continue;
    const prochaine = prochaineEcheance(r, mois);
    const moisRestants = Math.max(0, ecartMois(mois, prochaine));
    const mensuel = Math.round(r.montant / f);
    // Avant le tout premier passage, on ne peut pas avoir « pris de retard » sur plus d'un cycle
    const ecoules = Math.max(0, Math.min(f, f - moisRestants));
    liste.push({
      r: r,
      portee: porteeDuCompte(r.compteId) || "perso",
      mensuel: mensuel,
      prochaine: prochaine,
      moisRestants: moisRestants,
      attendu: Math.round(r.montant * ecoules / f) // calculé sur le montant : pas d'erreur d'arrondi
    });
  }
  return liste.sort((a, b) => a.prochaine.localeCompare(b.prochaine));
}
