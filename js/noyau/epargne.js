// Calculs d'épargne : enveloppes d'objectifs, virements et plans du mois, premières dates connues.

import { dateDuMoment, moisCourant } from "./dates.js";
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

// Plans d'épargne tenus un mois donné : { tenus, total }
export function plansDuMois(mois) {
  const plans = etat.plansEpargne.filter(p => etat.comptes.some(c => c.id === p.compteId && !c.archive));
  return { tenus: plans.filter(p => virementsVersLeMois(p.compteId, mois) >= p.montant).length, total: plans.length };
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
