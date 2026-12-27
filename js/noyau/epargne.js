// Calculs d'épargne : enveloppes d'objectifs, virements du mois, historique et courbe.

import { estPlacement, totalAjustements, valeurPlacementAu } from "./comptes.js";
import { aujourdhui, dateDuMoment, dernierJourDuMois, moisCourant, moisEntre } from "./dates.js";
import { etat } from "./etat.js";

export function totalEnveloppes() {
  return etat.misesDeCote.reduce((somme, m) => somme + m.montant, 0);
}

export function totalMisDeCote(objectifId) {
  let total = 0;
  for (const m of etat.misesDeCote) {
    if (m.objectifId === objectifId) total += m.montant;
  }
  return total;
}

export function virementsVersLeMois(compteId, mois = moisCourant()) {
  return etat.virements
    .filter(v => v.date.startsWith(mois))
    .reduce((somme, v) => {
      if (v.versId === compteId) return somme + v.montant;
      if (v.depuisId === compteId) return somme - v.montant;
      return somme;
    }, 0);
}

export function toutesLesDates() {
  const dates = [];
  for (const liste of [etat.operations, etat.virements, etat.valorisations, etat.misesDeCote]) {
    for (const x of liste) dates.push(x.date);
  }
  return dates;
}

export function premiereUtilisation() {
  const moments = [];
  for (const liste of [etat.comptes, etat.operations, etat.virements,
                       etat.valorisations, etat.misesDeCote]) {
    for (const x of liste) {
      const m = x.creeLe;
      if (m > 1e12) moments.push(m);
    }
  }
  return moments.length > 0 ? dateDuMoment(Math.min(...moments)) : null;
}

export function soldeAu(compte, date) {
  if (estPlacement(compte)) return valeurPlacementAu(compte, date);
  let solde = compte.soldeDepart;
  for (const op of etat.operations) {
    if (op.compteId !== compte.id || op.date > date) continue;
    solde += op.sens === "revenu" ? op.montant : -op.montant;
  }
  for (const v of etat.virements) {
    if (v.date > date) continue;
    if (v.versId === compte.id) solde += v.montant;
    if (v.depuisId === compte.id) solde -= v.montant;
  }
  solde += totalAjustements(compte.id, date);
  return solde;
}

function debutHistorique() {
  const dates = toutesLesDates();
  for (const c of etat.comptes) {
    if (c.creeLe > 1e12) dates.push(dateDuMoment(c.creeLe));
  }
  return dates.length > 0 ? dates.sort()[0].slice(0, 7) : null;
}

// Épargne de fin de mois sur les 12 derniers mois (mois en cours : valeur à ce jour).
// Tous les mois suivent la même règle, comptes archivés compris : un compte archivé garde
// son historique, et son solde actuel (normalement nul) compte comme les autres.
export function serieEpargne() {
  const debut = debutHistorique();
  if (!debut) return [];
  const courant = moisCourant();
  return moisEntre(debut, courant).slice(-12).map(m => {
    const date = m === courant
      ? aujourdhui()
      : m + "-" + String(dernierJourDuMois(m)).padStart(2, "0");
    let total = 0;
    for (const c of etat.comptes) {
      if (c.type !== "courant" && c.type !== "externe") total += soldeAu(c, date);
    }
    return { mois: m, valeur: total };
  });
}
